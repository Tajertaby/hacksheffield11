"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { getUserId } from "@/lib/client/identity";

interface Message {
  role: "user" | "assistant";
  content: string;
}
interface ThreadSummary {
  id: string;
  title: string;
  updatedAt: string;
}

const EXAMPLES = [
  "Explain Big-O notation with an example",
  "How should I plan revision for three exams in two weeks?",
  "What's the difference between a process and a thread?",
];

const headers = () => ({ "x-clueless-user": getUserId() });

async function errorText(response: Response) {
  const data = await response.json().catch(() => null);
  return (data as { error?: string } | null)?.error ?? "Something went wrong. Try again.";
}

export default function AskChat() {
  const [threads, setThreads] = useState<ThreadSummary[] | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [listOpen, setListOpen] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);

  const loadThreads = useCallback(async () => {
    try {
      const response = await fetch("/api/chat", { headers: headers(), cache: "no-store" });
      if (!response.ok) throw new Error(await errorText(response));
      const data = (await response.json()) as { threads: ThreadSummary[]; signedIn: boolean };
      setThreads(data.threads);
      setSignedIn(data.signedIn);
    } catch (err) {
      setThreads([]);
      setError(err instanceof Error ? err.message : "Couldn't load your chats.");
    }
  }, []);

  useEffect(() => {
    // Loads the saved chat list from the server once the browser id is available.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadThreads();
  }, [loadThreads]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  async function openThread(id: string) {
    setListOpen(false);
    setError("");
    setActiveId(id);
    setMessages([]);
    const response = await fetch(`/api/chat?threadId=${encodeURIComponent(id)}`, { headers: headers() });
    if (!response.ok) return setError(await errorText(response));
    const thread = (await response.json()) as { messages: Message[] };
    setMessages(thread.messages.map(({ role, content }) => ({ role, content })));
  }

  function newChat() {
    setListOpen(false);
    setActiveId(null);
    setMessages([]);
    setError("");
  }

  async function remove(id: string) {
    const response = await fetch(`/api/chat?threadId=${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: headers(),
    });
    if (!response.ok) return setError(await errorText(response));
    if (id === activeId) newChat();
    setThreads((list) => list?.filter((t) => t.id !== id) ?? null);
  }

  async function ask(question: string) {
    const text = question.trim();
    if (!text || busy) return;
    setBusy(true);
    setError("");
    setDraft("");
    setMessages((m) => [...m, { role: "user", content: text }, { role: "assistant", content: "" }]);
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { ...headers(), "content-type": "application/json" },
        body: JSON.stringify({ threadId: activeId, message: text }),
      });
      if (!response.ok || !response.body) throw new Error(await errorText(response));
      const id = response.headers.get("X-Thread-Id");
      if (id) setActiveId(id);
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let received = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        received += value;
        setMessages((m) => {
          const copy = [...m];
          copy[copy.length - 1] = { role: "assistant", content: copy[copy.length - 1].content + value };
          return copy;
        });
      }
      if (!received.trim()) {
        setMessages((m) => m.slice(0, -1));
        setError("No answer came back. Try asking again.");
      }
      void loadThreads();
    } catch (err) {
      setMessages((m) => (m[m.length - 1]?.content ? m : m.slice(0, -1)));
      setError(err instanceof Error ? err.message : "Couldn't reach the server.");
      setDraft(text);
    } finally {
      setBusy(false);
    }
  }

  const list = (
    <nav aria-label="Saved chats" className="flex min-h-0 flex-1 flex-col">
      <button type="button" onClick={newChat} className="btn btn-primary min-h-11 w-full">
        New chat
      </button>
      <p className="mt-3 text-sm text-zinc-500">
        {signedIn ? (
          "Saved to your account."
        ) : (
          <>
            Saved on this device.{" "}
            <Link href="/sign-in" className="font-semibold text-ink underline underline-offset-2">
              Sign in
            </Link>{" "}
            to keep chats across devices.
          </>
        )}
      </p>
      <ul className="mt-3 min-h-0 flex-1 overflow-y-auto border-t border-rule">
        {threads === null && <li className="py-3 text-sm text-zinc-500">Loading chats…</li>}
        {threads?.length === 0 && <li className="py-3 text-sm text-zinc-500">Your chats will appear here.</li>}
        {threads?.map((t) => (
          <li key={t.id} className="flex items-center gap-1 border-b border-rule">
            <button
              type="button"
              onClick={() => void openThread(t.id)}
              aria-current={t.id === activeId ? "true" : undefined}
              className={`min-h-11 flex-1 truncate py-2 text-left ${t.id === activeId ? "font-bold text-ink" : "text-zinc-700 hover:text-ink"}`}
            >
              {t.title}
            </button>
            <button
              type="button"
              onClick={() => void remove(t.id)}
              aria-label={`Delete chat: ${t.title}`}
              className="flex h-11 w-11 shrink-0 items-center justify-center text-zinc-400 hover:text-pen"
            >
              <svg
                aria-hidden
                viewBox="0 0 24 24"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path strokeLinecap="round" d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );

  return (
    <div className="mx-auto flex h-[calc(100dvh-3.5rem)] w-full max-w-6xl">
      <aside className="hidden w-72 shrink-0 flex-col border-r border-rule p-5 lg:flex">{list}</aside>

      {listOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Saved chats">
          <div className="flex w-[min(20rem,85vw)] flex-col bg-paper p-5 shadow-xl">
            <button
              type="button"
              onClick={() => setListOpen(false)}
              className="mb-3 min-h-11 self-end font-semibold text-zinc-600"
            >
              Close
            </button>
            {list}
          </div>
          <button
            type="button"
            aria-label="Close saved chats"
            className="flex-1 bg-ink/30"
            onClick={() => setListOpen(false)}
          />
        </div>
      )}

      <section className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-rule px-5 py-3 sm:px-8">
          <h1 className="text-lg font-extrabold tracking-tight">Ask AI</h1>
          <div className="flex gap-2 lg:hidden">
            <button type="button" onClick={() => setListOpen(true)} className="btn btn-secondary min-h-11 px-3 py-1.5">
              Chats{threads?.length ? ` (${threads.length})` : ""}
            </button>
            <button type="button" onClick={newChat} className="btn btn-secondary min-h-11 px-3 py-1.5">
              New
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-6 sm:px-8" aria-live="polite">
          {messages.length === 0 ? (
            <div className="mx-auto flex max-w-xl flex-col gap-4 pt-4">
              <p className="text-2xl font-extrabold tracking-tight">What do you want to know?</p>
              <p className="text-zinc-600">
                Ask anything: a concept from a lecture, a worked example, or how to plan your revision. Every chat is
                saved so you can come back to it.
              </p>
              <ul className="flex flex-col gap-2">
                {EXAMPLES.map((q) => (
                  <li key={q}>
                    <button
                      type="button"
                      onClick={() => void ask(q)}
                      className="min-h-11 w-full rounded-md border border-rule bg-white px-4 py-2 text-left hover:border-ink"
                    >
                      {q}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <ol className="mx-auto flex max-w-3xl flex-col gap-5">
              {messages.map((m, i) => (
                <li key={i} className={m.role === "user" ? "flex justify-end" : ""}>
                  {m.role === "user" ? (
                    <p className="max-w-[85%] rounded-md bg-ink px-4 py-2.5 whitespace-pre-wrap text-white">
                      {m.content}
                    </p>
                  ) : (
                    <div className="max-w-[70ch] leading-relaxed whitespace-pre-wrap text-ink">
                      {m.content || <span className="text-zinc-500">Thinking…</span>}
                    </div>
                  )}
                </li>
              ))}
            </ol>
          )}
          <div ref={bottom} />
        </div>

        <footer className="border-t border-rule px-5 py-3 sm:px-8">
          {error && (
            <p role="alert" className="mb-2 text-sm text-pen">
              {error}
            </p>
          )}
          <form
            className="mx-auto flex max-w-3xl gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void ask(draft);
            }}
          >
            <label htmlFor="ask-input" className="sr-only">
              Your question
            </label>
            <textarea
              id="ask-input"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void ask(draft);
                }
              }}
              rows={2}
              maxLength={2000}
              placeholder="Ask a question…"
              className="input flex-1 resize-none"
            />
            <button className="btn btn-primary min-h-11 self-end" disabled={busy || !draft.trim()}>
              {busy ? "Answering…" : "Ask"}
            </button>
          </form>
          <p className="mx-auto mt-2 max-w-3xl text-xs text-zinc-500">
            AI answers can be wrong. Check anything important against your lecture notes.
          </p>
        </footer>
      </section>
    </div>
  );
}
