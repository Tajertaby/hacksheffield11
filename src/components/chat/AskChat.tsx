"use client";

// The Ask AI chat screen: saved chats, streaming answers, attachments and the answer-style
// feedback.

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { getUserId } from "@/lib/client/identity";
import { isOptimisable, optimiseImage } from "@/lib/client/image";

interface Attachment {
  id: string;
  name: string;
  mediaType: string;
  kind: "upload" | "generated";
}
interface Message {
  role: "user" | "assistant";
  content: string;
  attachments?: Attachment[];
  /** Files picked on this device, shown until the saved copies load. */
  local?: { name: string; mediaType: string; url: string }[];
  /** How this answer was written, picked by the ML bandit; rated once with 👍/👎. */
  style?: string;
  rated?: "up" | "down";
}

const ACCEPT =
  "image/png,image/jpeg,image/webp,image/gif,image/heic,image/heif,application/pdf,text/plain,text/markdown,text/csv,.md,.csv,.txt";
const MAX_FILES = 3;
const MAX_FILE_MB = 4;
interface ThreadSummary {
  id: string;
  title: string;
  updatedAt: string;
}

const EXAMPLES = [
  "Explain Big-O notation with an example",
  "Draw a simple diagram of a hash map with buckets",
  "How should I plan revision for three exams in two weeks?",
  "What's the difference between a process and a thread?",
];

const headers = () => ({ "x-clueless-user": getUserId() });

async function errorText(response: Response) {
  const data = await response.json().catch(() => null);
  return (data as { error?: { message: string } } | null)?.error?.message ?? "Something went wrong. Try again.";
}

/**
 * Owns the conversation state. Messages are marked translate="no" because answers are already in
 * the student's language.
 */
export default function AskChat() {
  const [threads, setThreads] = useState<ThreadSummary[] | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [listOpen, setListOpen] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const bottom = useRef<HTMLDivElement>(null);

  const [preparing, setPreparing] = useState(0);

  /** Pictures are shrunk first (see optimiseImage), so big phone photos fit and less is uploaded and stored. */
  async function addFiles(list: FileList | File[]) {
    const picked = [...list];
    const maxBytes = MAX_FILE_MB * 1024 * 1024;
    setPreparing((n) => n + 1);
    try {
      const ready: File[] = [];
      for (const f of picked) {
        if (isOptimisable(f)) {
          try {
            ready.push(await optimiseImage(f, maxBytes));
          } catch (err) {
            setError(err instanceof Error ? err.message : `"${f.name}" couldn't be opened.`);
          }
        } else if (f.size > maxBytes) {
          setError(`"${f.name}" is over ${MAX_FILE_MB} MB.`);
        } else {
          ready.push(f);
        }
      }
      setFiles((current) => {
        const next = [...current, ...ready];
        if (next.length > MAX_FILES) setError(`Attach up to ${MAX_FILES} files at a time.`);
        return next.slice(0, MAX_FILES);
      });
    } finally {
      setPreparing((n) => n - 1);
    }
  }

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
    setMessages(thread.messages.map(({ role, content, attachments }) => ({ role, content, attachments })));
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
    const sending = files;
    if ((!text && !sending.length) || busy || preparing > 0) return;
    setBusy(true);
    setError("");
    setDraft("");
    setFiles([]);
    const local = sending.map((f) => ({ name: f.name, mediaType: f.type, url: URL.createObjectURL(f) }));
    setMessages((m) => [...m, { role: "user", content: text, local }, { role: "assistant", content: "" }]);
    try {
      let body: BodyInit;
      const init: Record<string, string> = headers();
      if (sending.length) {
        const form = new FormData();
        form.set("message", text);
        if (activeId) form.set("threadId", activeId);
        for (const f of sending) form.append("files", f);
        body = form; // the browser sets the multipart content type
      } else {
        init["content-type"] = "application/json";
        body = JSON.stringify({ threadId: activeId, message: text });
      }
      const response = await fetch("/api/chat", { method: "POST", headers: init, body });
      if (!response.ok || !response.body) throw new Error(await errorText(response));
      const id = response.headers.get("X-Thread-Id");
      const style = response.headers.get("X-Answer-Style") ?? undefined;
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
      // Reload the saved chat: it has the stored files and any image the AI created.
      const threadId = id ?? activeId;
      const saved = threadId
        ? await fetch(`/api/chat?threadId=${encodeURIComponent(threadId)}`, { headers: headers() })
        : null;
      if (saved?.ok) {
        const thread = (await saved.json()) as { messages: Message[] };
        const reloaded: Message[] = thread.messages.map(({ role, content, attachments }) => ({
          role,
          content,
          attachments,
        }));
        const last = reloaded[reloaded.length - 1];
        if (last?.role === "assistant") last.style = style;
        setMessages(reloaded);
        local.forEach((f) => URL.revokeObjectURL(f.url));
      } else if (received.trim()) {
        setMessages((m) => m.map((msg, i) => (i === m.length - 1 ? { ...msg, style } : msg)));
      } else if (!received.trim()) {
        setMessages((m) => m.slice(0, -1));
        setError("No answer came back. Try asking again.");
      }
      void loadThreads();
    } catch (err) {
      setMessages((m) => (m[m.length - 1]?.content ? m : m.slice(0, -1)));
      setError(err instanceof Error ? err.message : "Couldn't reach the server.");
      setDraft(text);
      setFiles(sending);
    } finally {
      setBusy(false);
    }
  }

  async function rate(index: number, helpful: boolean) {
    const style = messages[index]?.style;
    if (!style) return;
    setMessages((m) => m.map((msg, i) => (i === index ? { ...msg, rated: helpful ? "up" : "down" } : msg)));
    await fetch("/api/chat/feedback", {
      method: "POST",
      headers: { ...headers(), "content-type": "application/json" },
      body: JSON.stringify({ style, helpful }),
    }).catch(() => {});
    void loadFavourite();
  }

  const [favourite, setFavourite] = useState<string | null>(null);
  const loadFavourite = useCallback(async () => {
    const r = await fetch("/api/chat/feedback", { headers: headers() }).catch(() => null);
    const d = (await r?.json().catch(() => null)) as { favourite: { label: string } | null } | null;
    setFavourite(d?.favourite?.label ?? null);
  }, []);
  useEffect(() => {
    // The learned style comes from the ML service, so it's fetched after mount.
    void loadFavourite();
  }, [loadFavourite]);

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
      {favourite && (
        <p className="mt-2 text-sm text-zinc-600">
          Ask AI has learned you like <strong className="text-ink">{favourite}</strong>.
        </p>
      )}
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
    <div className="mx-auto flex h-[calc(100dvh-var(--site-header,3.5rem))] w-full max-w-6xl">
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
                <li key={i} className={m.role === "user" ? "flex flex-col items-end gap-2" : "flex flex-col gap-3"}>
                  {Boolean(m.attachments?.length || m.local?.length) && (
                    <div className={`flex flex-wrap gap-2 ${m.role === "user" ? "justify-end" : ""}`}>
                      {m.attachments?.map((a) => (
                        <AttachmentView key={a.id} file={a} />
                      ))}
                      {!m.attachments?.length &&
                        m.local?.map((f) => (
                          <AttachmentView key={f.url} file={{ ...f, id: f.url, kind: "upload" }} localUrl={f.url} />
                        ))}
                    </div>
                  )}
                  {m.role === "user" ? (
                    m.content && (
                      <p
                        translate="no"
                        className="max-w-[85%] rounded-md bg-ink px-4 py-2.5 whitespace-pre-wrap text-white"
                      >
                        {m.content}
                      </p>
                    )
                  ) : (
                    <>
                      <div translate="no" className="max-w-[70ch] leading-relaxed whitespace-pre-wrap text-ink">
                        {m.content ||
                          (busy && i === messages.length - 1 ? <span className="text-zinc-500">Thinking…</span> : null)}
                      </div>
                      {m.style && m.content && (
                        <div className="flex items-center gap-1 text-sm text-zinc-500">
                          {m.rated ? (
                            <span role="status">Thanks: Ask AI will learn from that.</span>
                          ) : (
                            <>
                              <span className="me-1">Was this explained well for you?</span>
                              <button
                                type="button"
                                onClick={() => void rate(i, true)}
                                aria-label="Yes, this was explained well"
                                className="flex h-11 w-11 items-center justify-center rounded-md hover:bg-zinc-100"
                              >
                                👍
                              </button>
                              <button
                                type="button"
                                onClick={() => void rate(i, false)}
                                aria-label="No, explain things differently"
                                className="flex h-11 w-11 items-center justify-center rounded-md hover:bg-zinc-100"
                              >
                                👎
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </>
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
          {preparing > 0 && (
            <p role="status" className="mx-auto mb-2 max-w-3xl text-sm text-zinc-500">
              Preparing image…
            </p>
          )}
          {files.length > 0 && (
            <ul className="mx-auto mb-2 flex max-w-3xl flex-wrap gap-2" aria-label="Files to send">
              {files.map((f, i) => (
                <li
                  key={f.name + i}
                  className="flex items-center gap-1 rounded-md border border-rule bg-white py-1 pr-1 pl-3 text-sm"
                >
                  <span className="max-w-[12rem] truncate">{f.name}</span>
                  <button
                    type="button"
                    onClick={() => setFiles((list) => list.filter((_, j) => j !== i))}
                    aria-label={`Remove ${f.name}`}
                    className="flex h-9 w-9 items-center justify-center text-zinc-500 hover:text-pen"
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form
            className="mx-auto flex max-w-3xl gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void ask(draft);
            }}
          >
            <input
              ref={fileInput}
              type="file"
              multiple
              accept={ACCEPT}
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              onChange={(e) => {
                if (e.target.files) void addFiles(e.target.files);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              disabled={busy || files.length >= MAX_FILES}
              aria-label="Attach pictures or files"
              title="Attach pictures or files (images, PDF, text)"
              className="btn btn-secondary min-h-11 self-end px-3"
            >
              <svg
                aria-hidden
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="m18.4 11.6-6.8 6.8a4.5 4.5 0 0 1-6.4-6.4l7.4-7.4a3 3 0 0 1 4.2 4.2l-7.3 7.3a1.5 1.5 0 0 1-2.1-2.1l6.7-6.7"
                />
              </svg>
            </button>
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
              onPaste={(e) => {
                const pasted = [...e.clipboardData.files];
                if (pasted.length) {
                  e.preventDefault();
                  void addFiles(pasted);
                }
              }}
              rows={2}
              maxLength={2000}
              placeholder="Ask a question, attach a file, or ask for a picture…"
              className="input flex-1 resize-none"
            />
            <button
              className="btn btn-primary min-h-11 self-end"
              disabled={busy || preparing > 0 || (!draft.trim() && !files.length)}
            >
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

/** An attachment or created image. Fetched with the owner header, since <img> can't send it. */
function AttachmentView({ file, localUrl }: { file: Attachment; localUrl?: string }) {
  const [url, setUrl] = useState<string | null>(localUrl ?? null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (localUrl) return;
    let active = true;
    let made: string | null = null;
    fetch(`/api/chat/file?id=${encodeURIComponent(file.id)}`, { headers: headers() })
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then((blob) => {
        made = URL.createObjectURL(blob);
        if (active) setUrl(made);
      })
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [file.id, localUrl]);

  if (file.mediaType.startsWith("image/")) {
    if (failed) return <span className="text-sm text-zinc-500">Image unavailable</span>;
    if (!url)
      return <span className="block h-40 w-56 animate-pulse rounded-md bg-zinc-200" aria-label="Loading image" />;
    return (
      <a href={url} target="_blank" rel="noreferrer" className="block">
        {/* eslint-disable-next-line @next/next/no-img-element -- a private blob URL, not an optimisable asset */}
        <img
          src={url}
          alt={file.kind === "generated" ? `Image created by AI: ${file.name}` : file.name}
          className={`rounded-md border border-rule bg-white object-contain ${file.kind === "generated" ? "max-h-[28rem] w-full max-w-md" : "max-h-48 max-w-[14rem]"}`}
        />
      </a>
    );
  }
  return (
    <a
      href={url ?? undefined}
      target="_blank"
      rel="noreferrer"
      aria-disabled={!url}
      className="flex min-h-11 items-center gap-2 rounded-md border border-rule bg-white px-3 py-2 text-sm text-ink hover:border-ink"
    >
      <span aria-hidden className="rounded bg-zinc-100 px-1.5 py-0.5 text-xs font-bold text-zinc-600">
        {file.mediaType === "application/pdf" ? "PDF" : "TXT"}
      </span>
      <span className="max-w-[14rem] truncate">{file.name}</span>
    </a>
  );
}
