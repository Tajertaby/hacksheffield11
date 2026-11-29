"use client";

// Microphone loudness for the mascot's ring and the waveform. iOS can't share the mic with speech
// recognition, so there it reports no live level and the UI animates instead.

import { useEffect, useState } from "react";

const BARS = 18;
const silent = { level: 0, bars: Array<number>(BARS).fill(0), live: false };

/**
 * Live microphone loudness (0..1) and a few frequency bars, for the mascot ring and waveform.
 * Opens its own audio stream only while `active`. iOS Safari can't share the microphone between
 * speech recognition and Web Audio, so there it reports `live: false` and the UI animates instead.
 */
export function useMicLevel(active: boolean) {
  const [state, setState] = useState(silent);
  useEffect(() => {
    const ios = typeof navigator !== "undefined" && /iPhone|iPad|iPod/.test(navigator.userAgent);
    if (!active || ios || !navigator.mediaDevices?.getUserMedia || typeof AudioContext === "undefined") {
      // Reset when the mic stops; the effect is the only place that knows.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setState(silent);
      return;
    }
    let stopped = false;
    let raf = 0;
    let stream: MediaStream | undefined;
    let ctx: AudioContext | undefined;
    navigator.mediaDevices
      .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      .then((s) => {
        if (stopped) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        ctx = new AudioContext();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.7;
        ctx.createMediaStreamSource(s).connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        let frame = 0;
        const tick = () => {
          if (stopped) return;
          raf = requestAnimationFrame(tick);
          if (frame++ % 2) return; // ~30 updates a second is plenty
          analyser.getByteFrequencyData(data);
          // Speech lives in the lower bins; spread them over the bars.
          const usable = Math.floor(data.length * 0.6);
          const per = Math.max(1, Math.floor(usable / BARS));
          const bars = Array.from({ length: BARS }, (_, i) => {
            let sum = 0;
            for (let j = 0; j < per; j++) sum += data[i * per + j];
            return Math.min(1, sum / per / 200);
          });
          const level = Math.min(1, bars.reduce((a, b) => a + b, 0) / BARS / 0.6);
          setState({ level, bars, live: true });
        };
        tick();
      })
      .catch(() => {
        /* no permission or no mic: the UI falls back to a gentle animation */
      });
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
      void ctx?.close();
    };
  }, [active]);
  return state;
}
