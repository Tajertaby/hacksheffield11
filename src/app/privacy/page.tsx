// "Your data": what Clueless keeps and the buttons to export or delete it.

import YourData from "@/components/privacy/YourData";

/** Browser tab title. */
export const metadata = { title: "Your data | Clueless" };

/** Explains what is stored, then the export and delete controls. */
export default function PrivacyPage() {
  return (
    <main className="page max-w-2xl">
      <h1 className="text-3xl font-extrabold tracking-tight">Your data</h1>
      <div className="mt-3 flex max-w-[62ch] flex-col gap-3 text-zinc-600">
        <p>Clueless keeps only what it needs to mark you and show your progress:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>your practice sessions and how each explanation was marked</li>
          <li>your Ask AI chats</li>
          <li>if you have an account: your name, username, email and phone number</li>
        </ul>
        <p>
          Signed out, your practice isn&apos;t saved: it&apos;s kept on the server for a few hours so you can read your
          report, then deleted. Ask AI chats are kept for this browser. Practising with{" "}
          <strong>On-device practice</strong> switched on keeps everything on your phone and sends nothing to the
          server.
        </p>
      </div>
      <YourData />
    </main>
  );
}
