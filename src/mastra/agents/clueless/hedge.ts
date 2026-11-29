// Hedged requests: Gemini's free tier usually answers in ~1-1.5s but occasionally stalls for
// 5-90s. If the first attempt is slow, start an identical second one and take whichever
// succeeds first. Errors never trigger a hedge (a quota error would just fail twice).

export interface HedgeResult<T> {
  value: T;
  attempts: number; // 1 = no hedge was needed
  winner: number; // which attempt won (1 or 2)
}

/**
 * Runs a slow model call with a backup started after a short delay, and takes whichever answers
 * first. It trims tail latency to keep turns under the 2.5 s target.
 */
export function hedged<T>(
  run: (signal: AbortSignal) => Promise<T>,
  { hedgeAfterMs, timeoutMs }: { hedgeAfterMs: number; timeoutMs: number },
): Promise<HedgeResult<T>> {
  return new Promise((resolve, reject) => {
    const controllers: AbortController[] = [];
    let settled = false;
    let running = 0;
    let hedgePending = true;
    let lastError: unknown;

    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(hedgeTimer);
      clearTimeout(timeoutTimer);
      for (const c of controllers) c.abort();
      fn();
    };

    const start = () => {
      const c = new AbortController();
      controllers.push(c);
      const n = controllers.length;
      running++;
      run(c.signal).then(
        (value) => finish(() => resolve({ value, attempts: controllers.length, winner: n })),
        (err) => {
          running--;
          lastError = err;
          // First attempt failed outright (not slow): fail now rather than hedge into the same error.
          if (n === 1 && hedgePending) {
            clearTimeout(hedgeTimer);
            hedgePending = false;
          }
          // Everything started has failed and nothing more will start.
          if (running === 0 && !hedgePending) finish(() => reject(lastError));
        },
      );
    };

    const hedgeTimer = setTimeout(() => {
      hedgePending = false;
      if (!settled) start();
    }, hedgeAfterMs);
    const timeoutTimer = setTimeout(
      () => finish(() => reject(new Error(`LLM timed out after ${timeoutMs}ms`))),
      timeoutMs,
    );
    start();
  });
}
