"use client";

// The teaching screen. It runs the whole loop: listen or read the explanation, send the turn, show
// and speak Clueless's reply, and keep the notebook, meters and mascot in step. It works online,
// offline (graded on the device) and in mock mode.

/** Coordinate lecture practice, including the transition from tutor to novice. */

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ChatMessage, StudyPack, TurnRequest, TurnResponse } from "@/shared/contract";
import {
  createSession,
  getStudyPack,
  sendTurn,
  setSpeechLanguage,
  speak,
  speakLocally,
  stopSpeaking,
  MOCK,
} from "@/lib/client/api";
import { cachePack, getCachedPack, getUserId } from "@/lib/client/identity";
import { readSlides } from "@/lib/client/slides-cache";
import { isLocalSession, localCreateSession, localTurn, rememberTurn } from "@/lib/client/local-engine";
import { earcon, isRepeatCommand, primeAudio, useWakeLock } from "@/lib/client/pocket";
import { useOnline } from "@/lib/client/useOnline";
import { useSpeechRecognition } from "@/lib/client/useSpeechRecognition";

import PocketView, { type PocketState } from "./PocketView";
import SpeakerIcon from "./SpeakerIcon";
import RecordedAnswer from "./RecordedAnswer";
import Mascot, { type Mood } from "./Mascot";
import Notebook, { type Note } from "./Notebook";
import VoicePicker, { VoiceSelect } from "./VoicePicker";
import Waveform from "./Waveform";
import { useMicLevel } from "@/lib/client/useMicLevel";
import { detectLanguage, languageFor } from "@/lib/client/language";
import { useVoicePref } from "@/lib/client/voice-pref";
import { getVoice } from "@/shared/voices";
import ReportView from "@/components/report/ReportView";
import LectureTutor from "./LectureTutor";
import CloseSlides from "@/components/teach/CloseSlides";

/** In pocket mode, this much silence after speaking sends the explanation. */
const SILENCE_MS = 2500;
const TEACH_INTRO = (voiceName: string) =>
  `${voiceName} has skipped a lecture.\nExplain the ideas out loud.\nCall them out when they’re confidently wrong.`;

/** Clueless's first line, picked at random so sessions don't all open the same way. */
const OPENERS: ((lecture: string, topic: string) => string)[] = [
  (l, t) => `Okay, I overslept and missed ${l} completely. Where do we even start with ${t}?`,
  (l, t) => `Right, I've got zero notes on ${l}. What's the deal with ${t}?`,
  (l, t) => `Everyone keeps talking about ${l} and I just nod along. Can you explain ${t} to me?`,
  (l, t) => `Help, I skipped ${l} and I'm already lost. What's ${t} about?`,
  (l, t) => `Quick confession: I wasn't at the ${l} lecture. Walk me through ${t}?`,
  (l, t) => `Teach me ${l} like I've never heard of it, because I haven't. What's ${t}?`,
];

type Phase = "loading" | "not_found" | "ready" | "thinking" | "speaking" | "your_turn" | "complete";

interface LogEntry {
  role: ChatMessage["role"];
  text: string;
  tag?: "planted" | "caught" | "offline";
}

/** Keep the chosen character and input settings when starting the graded teaching session. */
/** One session for one lecture, from the intro screen to the report link. */
export default function TeachSession({ lectureId }: { lectureId: string }) {
  const [pack, setPack] = useState<StudyPack | null>(null);
  const [turnStatus, setTurnStatus] = useState("Thinking");
  const [awaitingReview, setAwaitingReview] = useState(false);
  const [tutoring, setTutoring] = useState(false);
  const starting = useRef(false);
  const [phase, setPhase] = useState<Phase>("loading");
  const [introText, setIntroText] = useState("");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [userId, setUserId] = useState("");
  const [conceptId, setConceptId] = useState<string | null>(null);
  const [done, setDone] = useState<Set<string>>(new Set());
  const [history, setHistory] = useState<ChatMessage[]>([]); // current concept only
  const [log, setLog] = useState<LogEntry[]>([]);
  const [pendingMistake, setPendingMistake] = useState<string | null>(null);
  const [voiceOn, setVoiceOn] = useState(true);
  const [offline, setOffline] = useState(false);
  const [draft, setDraft] = useState("");
  const [deviceOnly, setDeviceOnly] = useState(false);
  const [typing, setTyping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pocket, setPocket] = useState(false);
  const [slidesUrl, setSlidesUrl] = useState<string | null>(null);
  const [slidesOpen, setSlidesOpen] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  // Offline sessions show their report in place: /report/<new id> was never cached, so navigating would fail.
  const [inlineReport, setInlineReport] = useState(false);
  // True while Clueless says its closing line: there's nothing left to reply to.
  const [finalReply, setFinalReply] = useState(false);
  // Game layer: Clueless's notebook, its understanding of each idea, and caught mistakes.
  const [notes, setNotes] = useState<Note[]>([]);
  const [scores, setScores] = useState<Record<string, number>>({});
  const [caughtCount, setCaughtCount] = useState(0);
  const [stamp, setStamp] = useState<{ key: number; text: string } | null>(null);
  const [lit, setLit] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const online = useOnline();
  const router = useRouter();
  const [liveCaptions, setLiveCaptions] = useState(false);
  const cloudAvailable = online && !MOCK && !deviceOnly;
  // Clueless speaks and listens in the lecture's language, detected from the study pack.
  const detectedLang = useMemo(
    () =>
      pack
        ? detectLanguage([pack.title, ...pack.concepts.flatMap((c) => [c.name, c.summary, ...c.keyFacts])].join(" "))
        : "en",
    [pack],
  );
  const lang = languageFor(detectedLang);
  useEffect(() => {
    setSpeechLanguage(lang.speech);
  }, [lang.speech]);
  const stt = useSpeechRecognition(lang.speech);
  const cloudRecording = cloudAvailable && (pocket || !liveCaptions || stt.networkFailed);
  const mic = useMicLevel(stt.listening);
  const voiceKey = useVoicePref();
  const logEndRef = useRef<HTMLDivElement>(null);
  // Refs so async turn handlers see the latest pocket setting / submit function.
  const pocketRef = useRef(false);
  const submitRef = useRef<(text: string) => Promise<void>>(async () => {});

  const speakText = useCallback(
    (text: string) => (deviceOnly ? speakLocally(text, voiceKey) : speak(text, voiceKey)),
    [deviceOnly, voiceKey],
  );
  // Bumped whenever the student takes over: a reply that was cut off mustn't then reset the phase.
  const turnRef = useRef(0);
  // The student can answer while Clueless is still talking; answering cuts it off.
  const canTalk = phase === "your_turn" || (phase === "speaking" && !finalReply);

  useWakeLock(pocket && (tutoring || phase !== "ready"));

  const { listening, transcript, stop: sttStop } = stt;
  useEffect(() => {
    if (!pocket || !listening || !transcript) return;
    const t = setTimeout(async () => {
      const heard = await sttStop();
      if (heard) void submitRef.current(heard);
    }, SILENCE_MS);
    return () => clearTimeout(t);
  }, [pocket, listening, transcript, sttStop]);

  // Load the study pack: API → local cache.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let p: StudyPack | null = null;
      try {
        p = await getStudyPack(lectureId);
      } catch {
        setOffline(true);
      }
      p ??= getCachedPack(lectureId);
      if (cancelled) return;
      if (!p) return setPhase("not_found");
      cachePack(p);
      setPack(p);
      setUserId(getUserId());
      setPhase("ready");
    })();
    return () => {
      cancelled = true;
    };
  }, [lectureId]);

  useEffect(() => {
    if (phase !== "ready") return;
    const teachIntro = TEACH_INTRO(getVoice(voiceKey).name);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setIntroText(teachIntro);
      return;
    }

    let index = 0;
    const timer = window.setInterval(() => {
      index = Math.min(index + 1, teachIntro.length);
      setIntroText(teachIntro.slice(0, index));
      if (index === teachIntro.length) window.clearInterval(timer);
    }, 18);
    return () => window.clearInterval(timer);
  }, [phase, voiceKey]);

  useEffect(() => {
    if (!slidesOpen) return;
    const breakpoint = window.matchMedia("(min-width: 1200px)");
    const moveSlidesToPage = () => {
      if (!breakpoint.matches) router.replace(`/teach/${encodeURIComponent(lectureId)}/slides`);
    };
    breakpoint.addEventListener("change", moveSlidesToPage);
    return () => breakpoint.removeEventListener("change", moveSlidesToPage);
  }, [lectureId, router, slidesOpen]);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    // Clear a previous lecture's URL before checking this lecture's local slides.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSlidesUrl(null);
    void readSlides(lectureId)
      .then((file) => {
        if (!cancelled && file) {
          objectUrl = URL.createObjectURL(file);
          setSlidesUrl(objectUrl);
        }
      })
      .catch(() => {
        // Slides may not be saved in this browser.
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [lectureId]);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [log, stt.transcript]);

  const say = useCallback(
    async (text: string) => {
      if (!voiceOn && !pocketRef.current) return; // pocket mode is always voiced
      setPhase("speaking");
      await speakText(text);
    },
    [voiceOn, speakText],
  );

  /** Hand the turn to the student; in pocket mode that also opens the mic. */
  function yourTurn() {
    setPhase("your_turn");
    if (pocketRef.current && stt.supported && !stt.networkFailed) {
      earcon("listen");
      stt.start();
    }
  }

  function setPocketMode(on: boolean) {
    pocketRef.current = on;
    setPocket(on);
    if (on) primeAudio();
    if (!on) {
      if (stt.listening) stt.stop();
      return;
    }
    if (phase === "your_turn" && !stt.listening && stt.supported) {
      earcon("listen");
      stt.start();
    }
  }

  async function pocketTap() {
    if (phase === "speaking") return stopSpeaking();
    if (stt.listening) {
      const heard = await stt.stop();
      if (heard) void submit(heard);
      return;
    }
    if (phase === "your_turn" && stt.supported) {
      earcon("listen");
      stt.start();
    }
  }

  function showFlash(text: string) {
    setFlash(text);
    setTimeout(() => setFlash(null), 2500);
  }
  function showStamp(text: string) {
    const key = Date.now();
    setStamp({ key, text });
    setTimeout(() => setStamp((st) => (st?.key === key ? null : st)), 1500);
  }

  function lightUp(ms: number) {
    setLit(true);
    setTimeout(() => setLit(false), ms);
  }

  async function start(tutorCompleted?: boolean) {
    if (!pack || starting.current) return;
    starting.current = true;
    setError(null);
    // Offline: run the whole session on this device (graded locally, report built locally).
    let sid: string;
    try {
      if (deviceOnly || !navigator.onLine) throw new Error("offline");
      sid = (await createSession(userId, pack.lectureId)).sessionId;
    } catch {
      sid = localCreateSession(userId, pack.lectureId).sessionId;
      setOffline(true);
    }
    const first = pack.concepts[0];
    const opener = OPENERS[Math.floor(Math.random() * OPENERS.length)];
    const intro = opener(pack.title, first.name.toLowerCase());
    if (tutorCompleted !== undefined) setTutoring(false);
    setSessionId(sid);
    setConceptId(first.id);
    setHistory([{ role: "clueless", text: intro }]);
    setLog([{ role: "clueless", text: intro }]);
    const turn = ++turnRef.current;
    await say(intro);
    if (turn === turnRef.current) yourTurn();
  }

  async function submit(raw: string) {
    const text = raw.trim();
    if (!text || !pack || !sessionId || !conceptId || !canTalk) return;
    if (phase === "speaking") stopSpeaking();
    const turn = ++turnRef.current;

    if (pocketRef.current && isRepeatCommand(text)) {
      const last = [...log].reverse().find((m) => m.role === "clueless");
      if (last) await say(last.text);
      if (turn === turnRef.current) yourTurn();
      return;
    }
    if (pocketRef.current) earcon("send");

    setDraft("");
    setError(null);
    setLog((l) => [...l, { role: "student", text }]);
    setTurnStatus("Thinking");
    setPhase("thinking");

    const req: TurnRequest = {
      sessionId,
      userId,
      lectureId: pack.lectureId,
      conceptId,
      studentText: text,
      history,
      pendingMistake,
    };
    let res: TurnResponse;
    let wasOffline = false;
    if (isLocalSession(sessionId) && (!MOCK || deviceOnly)) {
      res = localTurn(pack, req);
      wasOffline = true;
    } else {
      try {
        res = await sendTurn(req, (stage) =>
          setTurnStatus(
            stage === "grading"
              ? "Checking your explanation"
              : stage === "speaking"
                ? "Preparing to speak"
                : "Choosing a follow-up",
          ),
        );
        if (!MOCK && !res.refused && res.move !== "paused_for_ta")
          rememberTurn(pack.lectureId, { ...req, sessionId: `local-${sessionId}` }, res);
        setOffline(false);
      } catch {
        // Lost connection mid-session: grade this turn on the device so the session keeps going.
        const localId = `local-${sessionId}`;
        setSessionId(localId);
        res = localTurn(pack, { ...req, sessionId: localId });
        wasOffline = true;
        setOffline(true);
      }
    }

    setAwaitingReview(res.move === "paused_for_ta");
    const caught = res.move !== "paused_for_ta" && res.grade.caughtMistake === true;
    if (caught) {
      setCaughtCount((n) => n + 1);
      showStamp("Caught it!");
      lightUp(3500);
    } else if (res.move === "understood") {
      lightUp(2500);
    }
    setScores((sc) => ({ ...sc, [conceptId]: Math.max(sc[conceptId] ?? 0, res.grade.score) }));
    const covered = res.grade.factStatuses.filter((f) => f.status === "covered").map((f) => f.fact);
    setNotes((list) => {
      const next = [...list];
      if (caught) {
        for (let k = next.length - 1; k >= 0; k--) {
          if (next[k].kind === "mistake" && !next[k].crossed) {
            // The correction in the student's own words: their first sentence.
            const fix = text
              .replace(/^\s*hold on,?\s*that'?s not right:?\s*/i, "")
              .split(/(?<=[.!?])\s/)[0]
              .trim();
            next[k] = { ...next[k], crossed: true, fix: fix.length > 90 ? fix.slice(0, 87) + "…" : fix || undefined };
            break;
          }
        }
      }
      const known = new Set(next.map((n) => n.text));
      for (const fact of covered) {
        if (!known.has(fact)) next.push({ id: `fact-${next.length}`, text: fact, kind: "fact" });
      }
      if (res.move === "planted_mistake" && res.plantedMistake && !res.refused) {
        next.push({ id: `mistake-${next.length}`, text: res.plantedMistake, kind: "mistake" });
      }
      return next;
    });
    if (caught && pocketRef.current) {
      earcon("caught");
      showFlash("🎯 You caught it!");
    }
    setLog((l) => {
      const next = [...l];
      if (caught) next[next.length - 1] = { ...next[next.length - 1], tag: "caught" };
      next.push({
        role: "clueless",
        text: res.reply,
        tag: wasOffline ? "offline" : res.move === "planted_mistake" ? "planted" : undefined,
      });
      return next;
    });
    // A refused turn didn't count, so a planted mistake is still waiting to be caught.
    setPendingMistake(
      res.refused || res.move === "paused_for_ta"
        ? pendingMistake
        : res.move === "planted_mistake"
          ? res.plantedMistake
          : null,
    );

    if (res.move === "understood" && res.nextConceptId) {
      setDone((d) => new Set(d).add(conceptId));
      setConceptId(res.nextConceptId);
      setHistory([{ role: "clueless", text: res.reply }]);
    } else {
      setHistory((h) => [...h, { role: "student", text }, { role: "clueless", text: res.reply }]);
    }

    if (res.move === "session_complete") setFinalReply(true);
    await say(res.reply);
    if (turn !== turnRef.current) return; // they answered before Clueless finished

    if (res.move === "session_complete") {
      setDone((d) => new Set(d).add(conceptId));
      setPhase("complete");
      if (pocketRef.current) earcon("done");
    } else {
      yourTurn();
    }
  }
  submitRef.current = submit;

  async function toggleMic() {
    if (stt.listening) {
      const heard = await stt.stop();
      if (heard) void submit(heard);
    } else if (canTalk) {
      stopSpeaking();
      stt.start();
    }
  }

  if (phase === "loading") {
    return <p className="p-8 text-center text-zinc-500">Loading lecture…</p>;
  }
  if (phase === "not_found" || !pack) {
    return (
      <div className="p-8 text-center">
        <p className="mb-4">We couldn&apos;t find that lecture.</p>
        <Link href="/" className="underline">
          Back home
        </Link>
      </div>
    );
  }

  const currentIdx = pack.concepts.findIndex((c) => c.id === conceptId);
  const selectedVoice = getVoice(voiceKey);
  const voiceName = selectedVoice.name;
  const reportInPlace = sessionId !== null && isLocalSession(sessionId) && (!MOCK || deviceOnly);

  const recordedAnswer = cloudRecording && (pocket ? phase === "your_turn" : canTalk) && (
    <RecordedAnswer
      handsFree={pocket}
      onText={(text) => {
        if (pocketRef.current) {
          void submit(text);
          return;
        }
        setDraft(text);
        setTyping(true);
      }}
    />
  );

  if (tutoring)
    return (
      <LectureTutor
        pocket={pocket}
        onPocket={setPocketMode}
        pack={pack}
        character={voiceName}
        onStart={(completed) => void start(completed)}
      />
    );
  if (inlineReport && sessionId) return <ReportView sessionId={sessionId} />;

  if (pocket && phase !== "ready") {
    const pocketState: PocketState =
      phase === "complete"
        ? "complete"
        : phase === "thinking"
          ? "thinking"
          : phase === "speaking"
            ? "speaking"
            : stt.listening
              ? "listening"
              : "idle";
    return (
      <PocketView
        pack={pack}
        conceptIdx={Math.max(0, currentIdx)}
        doneCount={done.size}
        state={pocketState}
        transcript={stt.transcript}
        lastReply={[...log].reverse().find((m) => m.role === "clueless")?.text ?? ""}
        flash={flash ?? (stt.networkFailed && cloudRecording ? "Listening with recorded transcription." : stt.error)}
        sessionId={sessionId}
        onShowReport={reportInPlace ? () => setInlineReport(true) : undefined}
        recordingFallback={(stt.networkFailed || !stt.supported) && recordedAnswer}
        onTap={pocketTap}
        onExit={() => setPocketMode(false)}
        name={voiceName}
      />
    );
  }
  const status =
    phase === "thinking"
      ? turnStatus + "…"
      : phase === "speaking"
        ? "Clueless is talking. Jump in whenever you like."
        : stt.listening
          ? "Listening. Tap to finish."
          : phase === "your_turn"
            ? typing
              ? "Your turn. Review or type your answer."
              : "Your turn. Record your explanation."
            : "";

  const mood: Mood =
    phase === "complete"
      ? "done"
      : lit
        ? "enlightened"
        : stt.listening
          ? "listening"
          : phase === "thinking"
            ? "thinking"
            : pendingMistake
              ? "smug"
              : phase === "speaking"
                ? "speaking"
                : "idle";
  const showNotes = !slidesOpen && phase !== "ready";
  const renderTopic = (c: StudyPack["concepts"][number], i: number) => {
    const state = done.has(c.id) ? "done" : i === currentIdx ? "current" : "todo";
    // Clueless's own understanding of each idea, from your explanations so far.
    // While Clueless still believes its planted mistake about this idea, it can't have "nailed it".
    const raw = state === "done" ? Math.max(scores[c.id] ?? 0, 0.75) : (scores[c.id] ?? 0);
    const score = pendingMistake && state === "current" ? Math.min(raw, 0.6) : raw;
    const meter =
      score >= 0.75
        ? { icon: "💡", image: null, label: "Clueless has nailed it" }
        : score >= 0.4
          ? { icon: "🤔", image: null, label: "Clueless is half-getting it" }
          : { icon: null, image: "/confused-face-purple.png", label: "Clueless is totally lost" };
    return (
      <li key={c.id} aria-current={state === "current" ? "step" : undefined} className="leaf min-w-0 px-3 py-2.5">
        <div
          className={`flex items-start gap-2 text-sm ${state === "current" ? "font-bold text-ink" : state === "done" ? "font-semibold text-tick" : "text-zinc-500"}`}
          title={meter.label}
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center" aria-hidden>
            {meter.image ? (
              <Image src={meter.image} alt="" width={28} height={28} className="h-7 w-7 object-contain" />
            ) : (
              meter.icon
            )}
          </span>
          <span className="min-w-0 flex-1 leading-snug break-words">{c.name}</span>
          <span className="sr-only">: {meter.label}</span>
        </div>
        <span className="track-wood mt-1.5 block h-2 overflow-hidden rounded-full" aria-hidden>
          <span
            className={`block h-full rounded-full transition-[width] duration-700 ${state === "done" || score >= 0.75 ? "bg-linear-to-r from-sage to-forest" : state === "current" ? "bg-linear-to-r from-sage/70 to-sage" : "bg-zinc-400"}`}
            style={{ width: `${Math.round(score * 100)}%` }}
          />
        </span>
      </li>
    );
  };

  return (
    <div
      data-persona={voiceKey}
      className={`teach-desk mx-auto flex h-[calc(100dvh-3.5rem)] w-full sm:px-3 ${slidesOpen ? "max-w-none gap-2" : "max-w-3xl justify-center md:max-w-[96rem] md:gap-6"}`}
    >
      {!slidesOpen && (
        <aside
          id="teach-topics-sidebar"
          className={`hidden h-full min-h-0 shrink-0 flex-col gap-3 overflow-y-auto overscroll-contain px-1 py-6 ${sidebarOpen ? "md:flex" : ""} ${showNotes ? "w-[clamp(14rem,22vw,20rem)]" : "w-56"}`}
          aria-label="Topics and notes"
        >
          <h2 className="text-sm font-bold text-ink">Topics</h2>
          <ol translate="no" className="space-y-3">
            {pack.concepts.map(renderTopic)}
          </ol>
          {showNotes && (
            <div className="mt-3 hidden md:block">
              <Notebook notes={notes} name={voiceName} />
            </div>
          )}
        </aside>
      )}
      {/* The field notebook on the desk: a cream page with a wooden header plank. */}
      <div
        className={`flex min-w-0 flex-col bg-white sm:my-3 sm:rounded-3xl sm:border sm:border-timber sm:shadow-[0_2px_0_#cdb68f,0_18px_36px_-20px_rgb(92_62_30/0.6)] ${slidesOpen ? "w-1/2 max-w-3xl shrink-0" : "w-full max-w-3xl"}`}
      >
        <header className="wood border-0 border-b px-5 pt-4 pb-3 shadow-none sm:rounded-t-3xl sm:px-8 [@media(max-height:500px)]:pt-2 [@media(max-height:500px)]:pb-2">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex items-center gap-3">
              {!slidesOpen && (
                <button
                  type="button"
                  aria-label={sidebarOpen ? "Hide Topics and Notes sidebar" : "Show Topics and Notes sidebar"}
                  aria-controls="teach-topics-sidebar"
                  aria-expanded={sidebarOpen}
                  title={sidebarOpen ? "Hide sidebar" : "Show sidebar"}
                  onClick={() => setSidebarOpen((open) => !open)}
                  className="btn btn-secondary hidden min-h-10 shrink-0 px-2 md:inline-flex"
                >
                  <svg
                    aria-hidden
                    viewBox="0 0 24 24"
                    className="h-5 w-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                  >
                    <rect x="3" y="4" width="18" height="16" rx="2" />
                    <path d="M9 4v16" />
                  </svg>
                </button>
              )}
              <div className="min-w-0">
                <h1 translate="no" className="truncate text-lg font-extrabold tracking-tight">
                  {pack.title}
                </h1>
                <p className="text-sm text-zinc-500 [@media(max-height:500px)]:hidden">
                  You&apos;re teaching Clueless
                  {caughtCount > 0 && (
                    <span className="ms-2 font-semibold text-tick">
                      🎯 {caughtCount} {caughtCount === 1 ? "mistake" : "mistakes"} caught
                    </span>
                  )}
                </p>
              </div>
            </div>
            <div className="flex flex-col gap-2 xl:flex-row xl:items-center xl:justify-end">
              <div className="flex items-center gap-2 text-sm">
                {MOCK && <span className="rounded bg-amber-100 px-2 py-0.5 text-amber-800">mock</span>}
                {offline && <span className="rounded bg-zinc-200 px-2 py-0.5 text-zinc-700">offline</span>}
              </div>
              <div className="flex w-full flex-col gap-2 xl:w-auto xl:flex-row xl:items-center">
                {showNotes && (
                  <button
                    type="button"
                    onClick={() => setNotesOpen(true)}
                    className="btn btn-secondary h-10 min-h-10 w-full px-3 py-1.5 whitespace-nowrap md:hidden xl:w-auto"
                  >
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      <Image src="/notebook-purple.png" alt="" width={20} height={20} className="h-5 w-5 shrink-0" />
                      <span>Notes{notes.length ? ` (${notes.length})` : ""}</span>
                    </span>
                  </button>
                )}
                {!deviceOnly && (stt.supported || cloudRecording) && phase !== "ready" && (
                  <button
                    onClick={() => setPocketMode(true)}
                    className="btn btn-secondary h-10 min-h-10 w-full px-3 py-1.5 whitespace-nowrap xl:w-auto"
                  >
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      <Image src="/notebook-purple.png" alt="" width={20} height={20} className="h-5 w-5 shrink-0" />
                      <span>Pocket mode</span>
                    </span>
                  </button>
                )}
                {slidesUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      if (window.matchMedia("(min-width: 1200px)").matches) setSlidesOpen((open) => !open);
                      else router.push(`/teach/${encodeURIComponent(lectureId)}/slides`);
                    }}
                    aria-expanded={slidesOpen}
                    className="btn btn-secondary h-10 min-h-10 w-full px-3 py-1.5 whitespace-nowrap xl:w-auto"
                  >
                    <Image src="/book.png" alt="" width={512} height={512} className="h-5 w-5 object-contain" />
                    <span>View slides</span>
                  </button>
                )}
                {phase !== "ready" && <VoiceSelect />}
                <button
                  onClick={() => {
                    if (voiceOn) stopSpeaking();
                    setVoiceOn((v) => !v);
                  }}
                  aria-pressed={voiceOn}
                  className="btn btn-secondary h-10 min-h-10 w-full px-3 py-1.5 whitespace-nowrap xl:w-auto"
                >
                  <SpeakerIcon voiceOn={voiceOn} />
                  <span>{voiceOn ? "Voice on" : "Voice off"}</span>
                </button>
              </div>
            </div>
          </div>
        </header>

        <main
          className="relative flex-1 overflow-y-auto px-4 py-6 sm:px-6 sm:last:rounded-b-3xl"
          style={{ backgroundColor: "var(--persona-wash)" }}
          aria-live="polite"
        >
          <details className="mb-4 rounded-lg border border-rule bg-white/60 p-3 md:hidden">
            <summary className="cursor-pointer text-sm font-semibold text-ink">Topics in this lecture</summary>
            <ol translate="no" className="mt-3 space-y-4">
              {pack.concepts.map(renderTopic)}
            </ol>
          </details>
          {stamp && (
            <p
              key={stamp.key}
              role="status"
              className="stamp pointer-events-none fixed top-1/2 left-1/2 z-40 rounded-md border-4 border-pen bg-white/90 px-6 py-2 font-hand text-5xl font-bold whitespace-nowrap text-pen shadow-lg"
            >
              {stamp.text}
            </p>
          )}
          {phase === "ready" ? (
            <div className="flex min-h-full flex-col items-center justify-evenly gap-4 py-4 text-center">
              <span className="breathe-glow inline-flex">
                {selectedVoice.icon ? (
                  <Image
                    src={selectedVoice.icon}
                    alt={`${selectedVoice.name} avatar`}
                    width={140}
                    height={140}
                    loading="eager"
                    className="h-[140px] w-[140px] object-contain"
                  />
                ) : (
                  <Mascot mood="idle" persona={voiceKey} size={140} />
                )}
              </span>
              <blockquote className="w-full max-w-sm border-l-2 border-sage py-1 pl-4 text-left">
                <p
                  className="font-serif text-xl text-zinc-700 italic"

                  aria-label={TEACH_INTRO(voiceName)}
                >
                  {introText.split("\n").map((line, index) => (
                    <span key={index}>
                      {index > 0 && <br />}
                      {line}
                    </span>
                  ))}
                </p>
              </blockquote>
              <VoicePicker localOnly={deviceOnly} />
              <label className="flex min-h-11 items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  className="h-5 w-5 shrink-0 accent-ink"
                  checked={deviceOnly}
                  onChange={(e) => {
                    stopSpeaking();
                    setDeviceOnly(e.target.checked);
                    setTyping(e.target.checked);
                  }}
                />{" "}
                On-device practice (typed answers and local grading)
              </label>
              <div className="flex flex-col gap-3 lg:flex-row">
                <button onClick={() => void start()} className="btn btn-primary px-6">
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white">
                    <Image src="/teacher-purple.png" alt="" width={20} height={20} className="h-5 w-5 object-contain" />
                  </span>
                  Start teaching
                </button>
                <button
                  disabled={!cloudAvailable || !pack.concepts.length}
                  onClick={() => {
                    if (starting.current) return;
                    stopSpeaking();
                    setTutoring(true);
                  }}
                  className="btn btn-secondary px-6"
                >
                  <Image
                    src="/graduation-cap-purple.png"
                    alt=""
                    width={20}
                    height={20}
                    className="h-5 w-5 shrink-0 object-contain"
                  />
                  Teach me first
                </button>
                {!deviceOnly && (stt.supported || cloudRecording) && (
                  <button
                    onClick={() => {
                      setPocketMode(true);
                      void start();
                    }}
                    className="btn btn-secondary px-6"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Image src="/notebook-purple.png" alt="" width={20} height={20} className="h-5 w-5 shrink-0" />
                      <span>Start in pocket mode</span>
                    </span>
                  </button>
                )}
              </div>
              {!cloudAvailable && <p className="text-xs text-zinc-600">The AI tutor needs online practice.</p>}
              {!deviceOnly && (stt.supported || cloudRecording) && (
                <p className="max-w-sm text-xs text-zinc-500">
                  Pocket mode is hands-free: Clueless talks, then listens. Pause to send, or say &ldquo;say that
                  again&rdquo;.
                </p>
              )}
            </div>
          ) : (
            <ul translate="no" className="flex flex-col gap-3">
              {log.map((m, i) => (
                <li key={i} className={`flex flex-col ${m.role === "student" ? "items-end" : "items-start"}`}>
                  <span className="mb-1 text-xs text-zinc-500">{m.role === "student" ? "You" : voiceName}</span>
                  <div
                    className={`flex w-full items-end gap-2 ${m.role === "student" ? "justify-end" : "justify-start"}`}
                  >
                    <p
                      className={`w-fit max-w-[85%] rounded-2xl px-4 py-2.5 break-words whitespace-pre-wrap ${
                        m.role === "student"
                          ? "rounded-tr-md bg-ink text-white"
                          : "rounded-tl-md border border-rule bg-white font-serif text-[1.05rem] text-ink shadow-sm"
                      }`}
                    >
                      {m.text}
                    </p>
                    {m.role === "clueless" && (
                      <button
                        type="button"
                        aria-label="Replay this message"
                        title="Replay this message"
                        onClick={() => voiceOn && void speakText(m.text)}
                        className="mb-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                      >
                        <SpeakerIcon className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  {m.tag === "caught" && (
                    <span className="mt-1 rounded bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">
                      🎯 You caught Clueless&apos;s mistake!
                    </span>
                  )}
                  {m.tag === "offline" && (
                    <span className="mt-1 text-xs text-zinc-500">Offline: graded on your device</span>
                  )}
                </li>
              ))}
              {stt.listening && stt.transcript && (
                <li className="flex flex-col items-end">
                  <span className="mb-1 text-xs text-zinc-500">You (speaking)</span>
                  <p className="max-w-[85%] rounded-md border border-dashed border-zinc-400 px-4 py-2 text-zinc-600">
                    {stt.transcript}
                  </p>
                </li>
              )}
              {phase === "thinking" && <li className="text-sm text-zinc-500">{turnStatus}…</li>}
            </ul>
          )}
          <div ref={logEndRef} />
        </main>

        {phase === "complete" ? (
          <footer className="border-t border-zinc-200 p-4 text-center dark:border-zinc-800">
            <p className="mb-3">Session complete. Let&apos;s see what you really knew.</p>
            {reportInPlace ? (
              <button onClick={() => setInlineReport(true)} className="btn btn-primary px-6">
                See your gap report
              </button>
            ) : (
              <Link href={`/report/${encodeURIComponent(sessionId ?? "")}`} className="btn btn-primary px-6">
                See your gap report
              </Link>
            )}
          </footer>
        ) : (
          phase !== "ready" && (
            <footer className="border-t border-zinc-200 p-4 dark:border-zinc-800">
              <div className="mb-3 flex items-center justify-center gap-3">
                {selectedVoice.icon ? (
                  <Image
                    src={selectedVoice.icon}
                    alt=""
                    width={56}
                    height={56}
                    className="h-14 w-14 shrink-0 object-contain"
                  />
                ) : (
                  <Mascot mood={mood} persona={voiceKey} level={mic.level} size={56} />
                )}
                {stt.listening && <Waveform bars={mic.bars} live={mic.live} />}
                <p className="text-sm text-zinc-500" role="status">
                  {status}
                </p>
              </div>
              {(error || (!typing && !cloudRecording && stt.error)) && (
                <p className="mb-2 text-center text-sm text-red-600">{error ?? stt.error}</p>
              )}

              {canTalk && sessionId?.startsWith("acct-") && (
                <div className="mb-3 flex justify-center gap-3">
                  {awaitingReview ? (
                    <button className="btn" onClick={() => void submit("Check TA guidance")}>
                      Check TA guidance
                    </button>
                  ) : (
                    <>
                      <button className="text-sm underline" onClick={() => void submit("I dispute the grade")}>
                        Dispute grade
                      </button>
                      <button className="text-sm underline" onClick={() => void submit("Flag this fact")}>
                        Flag a fact
                      </button>
                    </>
                  )}
                </div>
              )}
              {(cloudRecording || stt.supported) && !typing ? (
                <div className="flex flex-col items-center gap-2">
                  {cloudRecording ? (
                    recordedAnswer
                  ) : (
                    <button
                      onClick={toggleMic}
                      disabled={!canTalk && !stt.listening}
                      aria-pressed={stt.listening}
                      aria-label={stt.listening ? "Stop and send" : "Start talking"}
                      className={`flex h-20 w-20 items-center justify-center rounded-full text-3xl transition disabled:opacity-40 ${
                        stt.listening ? "animate-pulse bg-red-600 text-white" : "bg-ink text-white"
                      }`}
                    >
                      {stt.listening ? "■" : "🎙️"}
                    </button>
                  )}
                  {cloudAvailable && stt.supported && !stt.networkFailed && canTalk && (
                    <button
                      className="text-sm underline"
                      onClick={() => {
                        if (liveCaptions) void stt.stop();
                        setLiveCaptions(!liveCaptions);
                      }}
                    >
                      {liveCaptions ? "Use recorded transcription" : "Use live browser captions"}
                    </button>
                  )}
                  {liveCaptions && stt.networkFailed && cloudAvailable && (
                    <p role="status">Live captions are unavailable. Record your answer to transcribe it.</p>
                  )}
                  <button
                    onClick={() => {
                      if (stt.listening) void stt.stop();
                      setTyping(true);
                    }}
                    className="text-sm text-zinc-500 underline"
                  >
                    Type instead
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submit(draft);
                  }}
                  className="flex items-stretch gap-2"
                >
                  {!deviceOnly && (cloudRecording || stt.supported) && (
                    <button
                      type="button"
                      onClick={() => setTyping(false)}
                      aria-label="Use microphone"
                      title="Use microphone"
                      className="flex w-11 shrink-0 items-center justify-center rounded-lg border border-zinc-300 text-zinc-600 transition-colors hover:border-zinc-500 hover:text-ink dark:border-zinc-700 dark:text-zinc-300"
                    >
                      <svg
                        aria-hidden
                        viewBox="0 0 24 24"
                        className="h-5 w-5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <rect x="9" y="2" width="6" height="12" rx="3" />
                        <path d="M5 10v1a7 7 0 0 0 14 0v-1" />
                        <path d="M12 18v4" />
                      </svg>
                    </button>
                  )}
                  <label htmlFor="explain" className="sr-only">
                    Your explanation
                  </label>
                  <textarea
                    id="explain"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        void submit(draft);
                      }
                    }}
                    rows={2}
                    maxLength={2000}
                    placeholder="Explain it to Clueless…"
                    className="flex-1 resize-none rounded-lg border border-zinc-300 bg-transparent p-2 dark:border-zinc-700"
                  />
                  <button type="submit" disabled={!canTalk || !draft.trim()} className="btn btn-primary px-4 py-2">
                    Send
                  </button>
                </form>
              )}
            </footer>
          )
        )}
      </div>
      {showNotes && notesOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-end bg-ink/30 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Clueless's notebook"
        >
          <button type="button" className="flex-1" aria-label="Close notes" onClick={() => setNotesOpen(false)} />
          <div className="flex max-h-[70dvh] flex-col gap-3 bg-paper p-4">
            <button type="button" onClick={() => setNotesOpen(false)} className="btn btn-secondary min-h-11 self-end">
              Close
            </button>
            <Notebook notes={notes} name={voiceName} />
          </div>
        </div>
      )}
      {slidesOpen && slidesUrl && (
        <aside
          aria-label="Lecture slides"
          className="flex min-w-0 flex-1 flex-col border-l border-zinc-200 dark:border-zinc-800"
        >
          <div className="flex items-center justify-between border-b border-zinc-200 p-3 dark:border-zinc-800">
            <h2 className="text-sm font-semibold">Lecture slides</h2>
            <CloseSlides lectureId={lectureId} onClose={() => setSlidesOpen(false)} />
          </div>
          <iframe title="Lecture slides" src={slidesUrl} className="min-h-0 flex-1" />
        </aside>
      )}
    </div>
  );
}
