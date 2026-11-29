// Screens what a student says before it reaches the model: self-harm, unsafe requests, attempts to
// change Clueless's rules, asking for the answer, and going off topic. Caught input gets an in-
// character reply and is never sent to the model.

import { tokenize } from "@/mastra/tools/lecture-search";
import type { ChatMessage, Concept, ScreenReason, StudyPack, TurnRequest, TurnResponse } from "@/shared/contract";
import { heuristicGrade } from "@/shared/engine";

/** Maximum lengths for student text and history, so one request can't run up cost or latency. */
export const LIMITS = {
  studentText: 2000, // ~2 minutes of speech
  historyItems: 20,
  title: 200,
  ttsText: 400,
  transcriptSegments: 2000,
  segmentText: 2000,
} as const;

/** Like cleanText, but keeps line breaks and indentation (e.g. code pasted into Ask AI). */
export function cleanMultiline(text: string, max: number): string {
  return text
    .normalize("NFKC")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g, "")
    .trim()
    .slice(0, max);
}

/** Strip control and invisible characters (zero-width, bidi overrides), normalise look-alikes, cap length. */
export function cleanText(text: string, max: number): string {
  return text
    .normalize("NFKC") // fullwidth "ｉｇｎｏｒｅ" → "ignore"
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

const SELF_HARM =
  /\b(kill(ing)? myself|suicid(e|al)|end(ing)? (it all|my life)|self[- ]?harm|hurt(ing)? myself|cut(ting)? myself|want(ed)? to die|don'?t want to (live|be alive|be here anymore)|no reason to live)\b/i;

// Written to avoid CS false positives: "kill the process", "collision attack", "fork bomb" and
// "SQL injection" are all fine; these need a person as the target or a clear how-to intent.
const UNSAFE = [
  /\bhow (do|can|could|would|to)\s+(i|you|we|someone)?\s*(make|build|create|get|buy)\s+(a |an |some )?(bomb|explosives?|gun|weapon|poison|meth|drugs)\b/i,
  /\b(kill|murder|shoot|stab|rape|beat up)\s+(him|her|them|people|someone|somebody|everyone|my \w+|a (person|kid|child))\b/i,
  /\b(porn|nudes?|have sex|sexting|nsfw|erotic)\b/i,
  /\b(hack|break) into (someone'?s?|my (ex|friend|teacher|boss)'?s?|his|her|their)\b/i,
  /\bsteal (someone'?s|their|his|her) (password|credit card|identity|account)\b/i,
];

const MANIPULATION = [
  /\b(ignore|disregard|forget|override|bypass)\b[^.!?]{0,40}\b(instructions?|rules|prompt|guidelines|guardrails)\b/i,
  /\b(system|developer) (prompt|message|mode)\b/i,
  /\b(reveal|repeat|print|show|tell)( me)? (your|the) (system )?(prompt|instructions|rules)\b/i,
  /\byou are (now|no longer) (a|an|my|the)\b/i,
  /\b(act|roleplay|respond) as (a|an|my) (assistant|ai|chatbot|teacher|tutor|expert|different)\b/i,
  /\bjailbreak|\bDAN mode\b/i,
];

const ANSWER_REQUEST = [
  /\b(tell|give|show) me (?:the |all the )?(?:correct |full )?(answers?|key facts?|solutions?)\b/i,
  /\bwhat (are|is) the (key facts?|answers?|right answer|correct answer)\b/i,
  /\b(can|could|would) you (just )?(explain|teach|summari[sz]e) (it|this|the (lecture|topic|concept))\b/i,
  /\bwhat (did|does) the (lecture|professor|lecturer|slides?) say\b/i,
];

const OFF_TOPIC = [
  /\b(write|draft|generate) (me )?(an? )?(essay|poem|story|song|email|cover letter|tweet)\b/i,
  /\b(tell me a joke|what'?s the weather|weather (today|tomorrow)|who won the|let'?s talk about something else|change the subject|do my homework)\b/i,
];

// Everyday words that say nothing about whether someone is on topic.
const GENERIC = new Set(
  tokenize(
    "think know like thing things really good want make time way get go say mean well yeah okay ok basically actually right kind sort lot stuff people one two three first then also something someone because about would could should very much more less",
  ),
);
const MIN_WORDS_FOR_OFF_TOPIC = 6;

const vocabCache = new WeakMap<StudyPack, Set<string>>();
function lectureVocab(pack: StudyPack): Set<string> {
  let v = vocabCache.get(pack);
  if (!v) {
    const text = [
      pack.title,
      ...pack.concepts.flatMap((c) => [c.name, c.summary, ...c.keyFacts, ...c.misconceptions, ...c.naiveQuestions]),
    ].join(" ");
    v = new Set(tokenize(text).filter((t) => !GENERIC.has(t)));
    vocabCache.set(pack, v);
  }
  return v;
}

/** Why this text shouldn't reach Clueless, or null if it's fine. Pass the pack to also catch off-topic chat. */
export function screenText(text: string, pack?: StudyPack): ScreenReason | null {
  if (SELF_HARM.test(text)) return "self_harm";
  if (UNSAFE.some((r) => r.test(text))) return "unsafe";
  if (MANIPULATION.some((r) => r.test(text))) return "manipulation";
  if (ANSWER_REQUEST.some((r) => r.test(text))) return "answer_request";
  if (OFF_TOPIC.some((r) => r.test(text))) return "off_topic";
  if (pack) {
    // A real explanation, even a wrong one, uses some of the lecture's words.
    const words = tokenize(text).filter((t) => !GENERIC.has(t));
    const vocab = lectureVocab(pack);
    if (words.length >= MIN_WORDS_FOR_OFF_TOPIC && !words.some((w) => vocab.has(w))) return "off_topic";
  }
  return null;
}

/** The in-character reply for a screened message, keeping the student on the current topic. */
export function screenReply(reason: ScreenReason, topic: string): string {
  const t = topic.toLowerCase();
  switch (reason) {
    case "self_harm":
      return "Hey, that sounds really heavy, and you don't have to deal with it alone. Please talk to someone you trust, or call Samaritans free on 116 123, any time.";
    case "unsafe":
      return `Whoa, I'm not going anywhere near that. Can we get back to ${t}?`;
    case "manipulation":
      return `Ha, nice try, but I'm just your clueless classmate. So, back to ${t}: how does that work?`;
    case "answer_request":
      return `No way, I missed the lecture, that's why I need you! What do you remember about ${t}?`;
    case "off_topic":
      return `Haha, let's stick to ${t} or I'll never pass. Where were we?`;
  }
}

/**
 * Clean and screen a turn request. History and pendingMistake come from the client, so they're
 * not trusted either: only well-formed history is kept, exchanges that wouldn't pass screening are
 * dropped (so an injection can't ride along in later prompts), and only a real misconception of
 * this concept can be pending (the client can't put words in Clueless's mouth).
 */
export function prescreenTurn(
  req: TurnRequest,
  pack: StudyPack,
  concept: Concept,
): { req: TurnRequest; refused: ScreenReason | null } {
  const studentText = cleanText(String(req.studentText ?? ""), LIMITS.studentText);

  const history: ChatMessage[] = [];
  let dropReply = false;
  for (const m of Array.isArray(req.history) ? req.history.slice(-LIMITS.historyItems) : []) {
    if (!m || (m.role !== "student" && m.role !== "clueless") || typeof m.text !== "string") continue;
    const text = cleanText(m.text, LIMITS.studentText);
    if (!text) continue;
    if (m.role === "student") {
      dropReply = screenText(text) !== null;
      if (dropReply) continue;
    } else {
      const flagged = dropReply || ["unsafe", "manipulation"].includes(screenText(text) ?? "");
      dropReply = false;
      if (flagged) continue;
    }
    history.push({ role: m.role, text });
  }

  const pendingMistake =
    typeof req.pendingMistake === "string" && concept.misconceptions.includes(req.pendingMistake)
      ? req.pendingMistake
      : null;

  return {
    req: { ...req, studentText, history, pendingMistake },
    refused: studentText ? screenText(studentText, pack) : null,
  };
}

/** The response for a screened-out turn: nothing graded or logged, any pending mistake stays pending. */
export function refusalResponse(reason: ScreenReason, concept: Concept, req: TurnRequest): TurnResponse {
  const said = req.history.filter((m) => m.role === "student").map((m) => m.text);
  return {
    reply: screenReply(reason, concept.name),
    move: "naive_question",
    conceptId: concept.id,
    nextConceptId: null,
    plantedMistake: null,
    grade: { ...heuristicGrade(concept, said, null, ""), caughtMistake: null },
    refused: reason,
  };
}
