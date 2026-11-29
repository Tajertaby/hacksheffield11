// Client for the Python ML service in ml-service/. Optional: with no ML_SERVICE_URL, or the service
// down or slow, every call returns null and the app carries on without it.

// Client for the Python ML service (ml-service/). Server-only.
// Optional by design: with ML_SERVICE_URL unset, or the service down or slow, every call returns
// null and the app keeps using its TypeScript logic. The demo never depends on Python.

const TIMEOUT_MS = 1500;

/** True when ML_SERVICE_URL is set. */
export const mlEnabled = () => Boolean(process.env.ML_SERVICE_URL);

async function call<T>(method: "GET" | "POST" | "DELETE", path: string, body?: unknown): Promise<T | null> {
  const base = process.env.ML_SERVICE_URL;
  if (!base) return null;
  try {
    const response = await fetch(new URL(path, base), {
      method,
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      console.error(`[ml] ${method} ${path} → ${response.status}`);
      return null;
    }
    return response.status === 204 ? ({} as T) : ((await response.json()) as T);
  } catch (err) {
    console.error(`[ml] ${method} ${path} failed:`, err instanceof Error ? err.message : String(err));
    return null;
  }
}

// ---------- Bayesian Knowledge Tracing ----------

export interface MlTeachEvent {
  time: string;
  conceptId: string;
  eventType: string;
  score: number;
}
/**
 * Knowledge tracing's answer: how likely the student knows each idea, overall readiness, and what
 * to review next.
 */
export interface MlMastery {
  concepts: { conceptId: string; pKnown: number; status: "red" | "yellow" | "green"; observations: number }[];
  readiness: number;
  reviewNext: string[];
}
/** P(student knows each concept) from their whole event history, plus overall readiness. */
export const traceMastery = (events: MlTeachEvent[]) =>
  events.length ? call<MlMastery>("POST", "/mastery", { events: events.slice(-5000) }) : Promise.resolve(null);

// ---------- Auto-chaptering (TF-IDF + TextTiling) ----------

export interface MlChapter {
  tStart: number;
  tEnd: number;
  firstSegment: number;
  lastSegment: number;
  keywords: string[];
}
/** Splits a transcript into topic chapters. */
export const chapterize = (transcript: { start: number; end: number; text: string }[], numChapters?: number) =>
  transcript.length
    ? call<{ chapters: MlChapter[] }>("POST", "/chapters", { transcript: transcript.slice(0, 2000), numChapters })
    : Promise.resolve(null);

// ---------- Thompson-sampling bandit ----------

export interface MlArmStats {
  arm: string;
  successes: number;
  failures: number;
  mean: number;
}
/** Asks the bandit which arm (e.g. answer style) to try for this student. */
export const pickArm = (userId: string, arms: string[]) =>
  call<{ arm: string; stats: MlArmStats[] }>("POST", "/bandit/pick", { userId, arms });
/** Tells the bandit whether that arm helped. */
export const rewardArm = (userId: string, arm: string, reward: 0 | 1) =>
  call<object>("POST", "/bandit/reward", { userId, arm, reward });
/** What the bandit has learned about this student. */
export const armStats = (userId: string) =>
  call<{ userId: string; stats: MlArmStats[] }>("GET", `/bandit/${encodeURIComponent(userId)}`);

// ---------- Privacy ----------

export const forgetUser = (userId: string) =>
  call<{ deleted: number }>("DELETE", `/users/${encodeURIComponent(userId)}`);
