# Clueless demo

**0:00–0:20 · Hook.** “Have you ever reread a slide, recognised every word, then drawn a blank when someone asked you to explain it? Clueless is the classmate who missed the lecture. You teach it, and it gives you a reason to listen carefully.”

**0:20–1:10 · Give the judge the mic.** Open the saved _How Hash Maps Work_ lecture. Invite a judge to explain what a hash function does. Let Clueless make its first confident mistake. Ask the judge whether they agree. Give them time to correct it aloud. If venue audio fails, let them type the same correction.

**1:10–1:45 · Show the consequence.** Finish the remaining concepts, then open the gap report. Point to the mistake counter and one concept's score. Expand the timestamp to read the relevant part of the lecture. For a slide-only pack, show the concept summary instead.

**1:45–2:15 · Take it offline.** Open a previously saved lecture from the offline page. Start a typed on-device session. Explain that answers stay on the device and that keyword grading can miss paraphrases. Cloud transcription is an online option.

**2:15–2:40 · Show the evidence.** Run `npm run eval`. Point to the refusal and correction conversations. State that these are deterministic fallback evaluations. Separately, the live Gemini API scored an uncertain answer zero and a complete correction one in three acceptance sessions.

**2:40–2:55 · Close.** “A green score is a practice signal. The timestamp lets you check the lecture yourself. When the network disappears the night before an exam, your saved pack is still there.”

## Narration

Have you ever recognised every word on a slide, then drawn a blank when somebody asked you to explain it? Clueless is the classmate who missed your lecture. It builds a study pack from your slides, a recording, or both. You teach the classmate what it missed.

Would you explain how a hash map finds a value? Listen to what our classmate says back. Does that sound right? Try correcting it in your own words.

Here’s the result of that conversation. The counter shows whether we caught the mistake. Each concept has a score and a list of gaps. This timestamp takes us straight to the relevant part of the recording. If an explanation still feels abstract, we can open it in our preferred style.

What happens when the network disappears? Here’s the saved lecture. I can still practise on this device. The offline grader looks for keywords, so it can miss a good paraphrase.

Our evaluation replays ten conversations, including attempts to get the answer and corrections of planted mistakes. A teaching assistant can review a disputed grade and send guidance. The score is a practice signal. The timestamp takes you back to the source.

The synthesized read at 150 words per minute took 65 seconds. Budget up to 105 seconds for the judge and screen changes, giving a 2 minute 50 second run. The keyboard and offline walkthrough is saved in the local backup file `docs/demo-backup.webm`.

## Devpost draft

**Clueless — teach the classmate who missed your lecture**

Clueless turns a lecture recording, PDF slides, or both into a study pack. Students teach the material back to an AI classmate. Sometimes the classmate confidently repeats a misconception from the lecture pack. Catching it gives the student a way to demonstrate understanding beyond repeating a definition.

After a session, the report shows which ideas the student explained, what they missed, and which part of the lecture to revisit. Saved packs support typed practice and local grading offline. Online voice transcription is optional.

We built the app with Next.js, Mastra, Gemini, ElevenLabs and Postgres with TimescaleDB. One challenge was making a session survive a connection drop without losing evidence from earlier turns. Another was keeping the classmate curious without giving away the answer. The deterministic evaluation covers refusals, grading and planted-mistake corrections. The offline grader uses keyword overlap and can miss a correct paraphrase.

Repository: [Clueless on GitHub](https://github.com/Tajertaby/hacksheffield11).

## Social draft

We built Clueless at HackSheffield. Feed it a lecture and teach the classmate who missed it. Sometimes it gets an idea confidently wrong. Can you catch it? Try the demo on our Devpost project and leave a like if you enjoyed it.
