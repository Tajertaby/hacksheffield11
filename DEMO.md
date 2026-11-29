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

**Clueless: teach the classmate who missed your lecture**

### Inspiration

You can reread a slide, recognise every word, and still go blank when someone asks you to explain it. Explaining is where the gaps show up, so we built a classmate to explain things to.

### What it does

Clueless turns a lecture recording, PDF slides, or both into a study pack. You explain the lecture out loud to Clueless, a classmate who missed it. It asks naive questions, and now and then it states a misconception with total confidence to see if you catch it. Each answer is graded against what the lecturer actually said. At the end, a gap report shows which ideas you explained, what you missed, and the part of the recording to rewatch.

It also has an Ask AI study helper that reads screenshots, slides and PDFs, a progress page that tracks your mastery over days, and a teaching assistant view for disputed grades. Saved lectures work offline: the browser grades the session itself. Guests can use everything without an account, and nothing they say is saved.

### How we built it

- Gemini reads the slides and recordings to build each study pack, transcribes recorded answers, grades every explanation, writes Clueless's replies, and powers Ask AI.
- Mastra runs each turn as a workflow. The student's words are screened, a lecture search tool finds the passages that matter, then a grader agent and the Clueless agent run in parallel. Plain code picks the next move, so the teaching rules stay predictable. A turn takes about a second.
- ElevenLabs gives Clueless three voices, with the browser's own speech as a fallback.
- Tiger Data stores accounts, sessions and chats. Teaching events go into a TimescaleDB hypertable, and a continuous aggregate of daily mastery drives the progress chart.
- Auth0 adds "Continue with Auth0" sign-in alongside our own accounts.
- We used Entire to link our AI coding sessions to the commits they produced, and its Graph and Brain to give coding agents a map of the codebase and of past decisions.
- A small Python service does knowledge tracing, splits recordings into chapters, and learns which answer style each student prefers.

### Challenges we ran into

Keeping Clueless curious without giving the answer away: every reply is checked for key facts the student hasn't said yet. Making a session survive a dropped connection without losing earlier turns. Keeping turns fast on Gemini's free tier, which sometimes stalls, so slow calls are retried in parallel and a keyword grader takes over if the model is unavailable.

### What we learned

A confident wrong statement is a better test of understanding than a question. Students have to know the idea to push back on it.

### What's next

Better offline grading. The offline grader matches keywords, so it can miss a correct paraphrase.

Repository: [Clueless on GitHub](https://github.com/Tajertaby/hacksheffield11).

## DEV post draft

**We built a classmate who gets things confidently wrong, so you can learn by correcting it**

At HackSheffield11 we built Clueless, a study app where you explain your lecture to an AI classmate who missed it. Halfway through, it says something wrong with total confidence. If you understood the lecture, you catch it. If you didn't, the gap report shows you where to rewatch.

The interesting part was making the AI wrong on purpose and on cue. We split each turn into two Gemini agents in a Mastra workflow: a grader that marks every key fact against the lecture transcript and cites the passage it used, and a persona that writes in-character replies for every move the turn could make. Plain TypeScript then picks the move. Keeping the decision out of the model kept the rules testable: one planted mistake per concept, never more than four turns, and never a reply that leaks a fact the student hasn't said.

The demo also had to survive a hackathon venue. If the database goes down, the app keeps going in memory. If the voice API fails, the browser speaks. If Gemini stalls, a second identical request races the first. With no network at all, the browser grades the session on the device.

If you want to try it, the code is on GitHub: [Clueless](https://github.com/Tajertaby/hacksheffield11).

## Social draft

We built Clueless at HackSheffield. Feed it a lecture and teach the classmate who missed it. Sometimes it gets an idea confidently wrong. Can you catch it? Try the demo on our Devpost project and leave a like if you enjoyed it.
