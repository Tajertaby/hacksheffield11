# Clueless demo

**0:00–0:20 · Hook.** “Have you ever reread a slide, recognised every word, then drawn a blank when someone asked you to explain it? Clueless is the classmate who missed the lecture. You teach it, and it gives you a reason to listen carefully.”

**0:20–1:10 · Give the judge the mic.** Open the saved _How Hash Maps Work_ lecture. Invite a judge to explain what a hash function does. Let Clueless make its first confident mistake. Ask the judge whether they agree. Give them time to correct it aloud. If venue audio fails, let them type the same correction.

**1:10–1:45 · Show the consequence.** Finish the remaining concepts, then open the gap report. Point to the mistake counter and one concept's score. Expand the timestamp to read the relevant part of the lecture. For a slide-only pack, show the concept summary instead.

**1:45–2:15 · Take it offline.** Open a previously saved lecture from the offline page. Start a typed on-device session. Explain that answers stay on the device and that keyword grading can miss paraphrases. Cloud transcription is an online option.

**2:15–2:40 · Show the evidence.** Run `npm run eval`. Point to the refusal and correction conversations. State that these are deterministic fallback evaluations. Separately, the live Gemini API scored an uncertain answer zero and a complete correction one in three acceptance sessions.

**2:40–2:55 · Close.** “A green score is a practice signal. The timestamp lets you check the lecture yourself. When the network disappears the night before an exam, your saved pack is still there.”

## Devpost draft

**Clueless — teach the classmate who missed your lecture**

Clueless turns a lecture recording, PDF slides, or both into a study pack. Students teach the material back to an AI classmate. Sometimes the classmate confidently repeats a misconception from the lecture pack. Catching it gives the student a way to demonstrate understanding beyond repeating a definition.

After a session, the report shows which ideas the student explained, what they missed, and which part of the lecture to revisit. Saved packs support typed practice and local grading offline. Online voice transcription is optional.

We built the app with Next.js, Mastra, Gemini, ElevenLabs and Postgres with TimescaleDB. One challenge was making a session survive a connection drop without losing evidence from earlier turns. Another was keeping the classmate curious without giving away the answer. The deterministic evaluation covers refusals, grading and planted-mistake corrections. The offline grader uses keyword overlap and can miss a correct paraphrase.

Repository: [Clueless on GitHub](https://github.com/Tajertaby/hacksheffield11).

## Social draft

We built Clueless at HackSheffield. Feed it a lecture and teach the classmate who missed it. Sometimes it gets an idea confidently wrong. Can you catch it? Try the demo on our Devpost project and leave a like if you enjoyed it.
