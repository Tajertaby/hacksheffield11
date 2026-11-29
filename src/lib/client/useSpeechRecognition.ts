"use client";
// Minimal Web Speech API STT hook. Chrome/Edge/Safari expose it (often as webkitSpeechRecognition);
// Firefox does not, so callers must offer a typed fallback when `supported` is false.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};

interface RecognitionResult {
  isFinal: boolean;
  0: { transcript: string };
}
interface RecognitionEvent {
  resultIndex: number;
  results: ArrayLike<RecognitionResult>;
}
interface Recognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}
type RecognitionCtor = new () => Recognition;

function getCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function micError(code: string): string {
  switch (code) {
    case "not-allowed":
    case "NotAllowedError":
    case "SecurityError":
      return "Allow microphone access for this site and for your browser in your device settings, then tap the mic again.";
    case "audio-capture":
    case "NotFoundError":
    case "NotReadableError":
      return "The browser couldn’t open the microphone. Check your input device and try again.";
    case "network":
      return "The browser couldn’t reach its speech recognition service. Check your connection and try again.";
    case "service-not-allowed":
      return "Your browser has disabled speech recognition for this site. Try another browser or type your answer.";
    default:
      return `Speech recognition failed (${code}). Tap the mic to retry.`;
  }
}

/**
 * Live speech-to-text with the browser's own recogniser, in the lecture's language. Reports when
 * the network fails so the page can switch to recording instead.
 */
export function useSpeechRecognition(lang = "en-GB") {
  const supported = useSyncExternalStore(
    noopSubscribe,
    () => getCtor() !== null,
    () => false,
  );
  const [networkFailed, setNetworkFailed] = useState(false);
  const [listening, setListening] = useState(false);
  const [finalText, setFinalText] = useState("");
  const [interimText, setInterimText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<Recognition | null>(null);
  const finalRef = useRef("");
  const wantRef = useRef(false);
  const firstResultTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const interimRef = useRef("");
  const finishRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      clearTimeout(firstResultTimer.current);
      wantRef.current = false;
      const rec = recRef.current;
      recRef.current = null;
      rec?.abort();
      finishRef.current?.();
    };
  }, []);

  const start = useCallback(() => {
    const Ctor = getCtor();
    if (!Ctor || wantRef.current || finishRef.current) return;
    if (!window.isSecureContext) {
      setError("Open this lecture over HTTPS or localhost to use the microphone.");
      return;
    }
    finalRef.current = "";
    interimRef.current = "";
    setFinalText("");
    setInterimText("");
    setError(null);

    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = lang;
    rec.onresult = (e) => {
      if (recRef.current !== rec) return;
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalRef.current += r[0].transcript + " ";
        else interim += r[0].transcript;
      }
      interimRef.current = interim;
      if (finalRef.current.trim() || interim.trim()) clearTimeout(firstResultTimer.current);
      setFinalText(finalRef.current);
      setInterimText(interim);
    };
    rec.onerror = (e) => {
      if (recRef.current !== rec || !wantRef.current || e.error === "no-speech") return;
      wantRef.current = false;
      setListening(false);
      clearTimeout(firstResultTimer.current);
      setNetworkFailed(["network", "service-not-allowed"].includes(e.error));
      setError(micError(e.error));
    };
    const startRecognition = () => {
      try {
        rec.start();
        setListening(true);
      } catch (err) {
        wantRef.current = false;
        setListening(false);
        setError(micError(err instanceof Error ? err.name : "start failed"));
      }
    };
    // Browsers end recognition after pauses; restart while the user still wants to talk.
    rec.onend = () => {
      if (recRef.current !== rec) return;
      if (wantRef.current) startRecognition();
      else {
        finishRef.current?.();
        setListening(false);
      }
    };
    recRef.current = rec;
    wantRef.current = true;
    startRecognition();
    // Some browsers keep reporting "listening" when the remote recognizer never returns a result.
    clearTimeout(firstResultTimer.current);
    firstResultTimer.current = setTimeout(() => {
      if (!wantRef.current || recRef.current !== rec) return;
      wantRef.current = false;
      rec.abort();
      setListening(false);
      setNetworkFailed(true);
      setError("No live captions arrived. Record your answer or try the microphone again.");
    }, 15000);
  }, [lang]);

  /** Stop listening and return everything heard (final + any pending interim text). */
  const stop = useCallback(async (): Promise<string> => {
    clearTimeout(firstResultTimer.current);
    if (!wantRef.current || finishRef.current) return "";
    wantRef.current = false;
    const rec = recRef.current;
    if (rec) {
      // Final results can arrive between stop() and the end event.
      await new Promise<void>((resolve) => {
        const finish = () => {
          clearTimeout(timer);
          finishRef.current = null;
          resolve();
        };
        const timer = setTimeout(finish, 800);
        finishRef.current = finish;
        try {
          rec.stop();
        } catch {
          finish();
        }
      });
    }
    const text = (finalRef.current + " " + interimRef.current).replace(/\s+/g, " ").trim();
    setListening(false);
    setInterimText("");
    return text;
  }, []);

  return { supported, networkFailed, listening, transcript: (finalText + interimText).trim(), error, start, stop };
}
