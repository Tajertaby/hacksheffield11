// Where Ask AI chats and their files are kept: Postgres for signed-in users, memory (with an
// expiry) for guests. Every read and write is scoped to the chat's owner.

import { randomUUID } from "node:crypto";
import { accountPool } from "@/lib/auth/account";
import { GUEST_TTL_MS } from "@/lib/db/guest";

/** A file shown with a message: something the student attached, or an image the AI made. */
export interface AttachmentRef {
  id: string;
  name: string;
  mediaType: string;
  kind: "upload" | "generated";
}
/** One message in a saved chat, with any files attached to it. */
export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  attachments: AttachmentRef[];
}
/** A chat in the list: id, title and when it last changed. */
export interface ChatThreadSummary {
  id: string;
  title: string;
  updatedAt: string;
}
/** A chat with all of its messages. */
export interface ChatThread extends ChatThreadSummary {
  messages: ChatMessage[];
}
/** A file about to be saved with a message. */
export interface NewAttachment {
  name: string;
  mediaType: string;
  kind: AttachmentRef["kind"];
  data: Uint8Array;
}

/** Saved "Ask AI" conversations. Every read and write is scoped to the owner. */
export interface ChatStore {
  listThreads(ownerId: string): Promise<ChatThreadSummary[]>;
  getThread(ownerId: string, threadId: string): Promise<ChatThread | null>;
  createThread(ownerId: string, title: string): Promise<string>;
  addMessage(
    threadId: string,
    role: ChatMessage["role"],
    content: string,
    attachments?: AttachmentRef[],
  ): Promise<void>;
  deleteThread(ownerId: string, threadId: string): Promise<boolean>;
  /** Deletes every chat the owner has (messages and files go with them). Returns how many chats. */
  deleteAllThreads(ownerId: string): Promise<number>;
  saveAttachment(ownerId: string, threadId: string, file: NewAttachment): Promise<AttachmentRef>;
  /** The file's bytes, only for its owner. */
  getAttachment(ownerId: string, id: string): Promise<(AttachmentRef & { data: Uint8Array }) | null>;
}

/** A short title from the first question. */
export function titleFrom(question: string) {
  const oneLine = question.replace(/\s+/g, " ").trim();
  return oneLine.length > 60 ? oneLine.slice(0, 57).trimEnd() + "…" : oneLine || "New chat";
}

class PostgresChatStore implements ChatStore {
  private get db() {
    return accountPool();
  }
  async listThreads(ownerId: string) {
    const r = await this.db.query<{ id: string; title: string; updated_at: Date }>(
      "SELECT id,title,updated_at FROM chat_threads WHERE owner_id=$1 ORDER BY updated_at DESC LIMIT 100",
      [ownerId],
    );
    return r.rows.map((t) => ({ id: t.id, title: t.title, updatedAt: t.updated_at.toISOString() }));
  }
  async getThread(ownerId: string, threadId: string) {
    const t = await this.db.query<{ id: string; title: string; updated_at: Date }>(
      "SELECT id,title,updated_at FROM chat_threads WHERE id=$1 AND owner_id=$2",
      [threadId, ownerId],
    );
    if (!t.rows[0]) return null;
    const m = await this.db.query<{
      role: ChatMessage["role"];
      content: string;
      created_at: Date;
      attachments: AttachmentRef[] | null;
    }>("SELECT role,content,created_at,attachments FROM chat_messages WHERE thread_id=$1 ORDER BY id", [threadId]);
    return {
      id: t.rows[0].id,
      title: t.rows[0].title,
      updatedAt: t.rows[0].updated_at.toISOString(),
      messages: m.rows.map((r) => ({
        role: r.role,
        content: r.content,
        createdAt: r.created_at.toISOString(),
        attachments: r.attachments ?? [],
      })),
    };
  }
  async createThread(ownerId: string, title: string) {
    const id = "chat-" + randomUUID();
    await this.db.query("INSERT INTO chat_threads(id,owner_id,title) VALUES($1,$2,$3)", [id, ownerId, title]);
    return id;
  }
  async addMessage(threadId: string, role: ChatMessage["role"], content: string, attachments: AttachmentRef[] = []) {
    await this.db.query("INSERT INTO chat_messages(thread_id,role,content,attachments) VALUES($1,$2,$3,$4)", [
      threadId,
      role,
      content,
      JSON.stringify(attachments),
    ]);
    await this.db.query("UPDATE chat_threads SET updated_at=now() WHERE id=$1", [threadId]);
  }
  async deleteThread(ownerId: string, threadId: string) {
    const r = await this.db.query("DELETE FROM chat_threads WHERE id=$1 AND owner_id=$2", [threadId, ownerId]);
    return Boolean(r.rowCount);
  }
  async deleteAllThreads(ownerId: string) {
    const r = await this.db.query("DELETE FROM chat_threads WHERE owner_id=$1", [ownerId]);
    return r.rowCount ?? 0;
  }
  async saveAttachment(ownerId: string, threadId: string, file: NewAttachment) {
    const id = "file-" + randomUUID();
    await this.db.query(
      "INSERT INTO chat_attachments(id,thread_id,owner_id,kind,name,media_type,data) VALUES($1,$2,$3,$4,$5,$6,$7)",
      [id, threadId, ownerId, file.kind, file.name, file.mediaType, Buffer.from(file.data)],
    );
    return { id, name: file.name, mediaType: file.mediaType, kind: file.kind };
  }
  async getAttachment(ownerId: string, id: string) {
    const r = await this.db.query<{ name: string; media_type: string; kind: AttachmentRef["kind"]; data: Buffer }>(
      "SELECT name,media_type,kind,data FROM chat_attachments WHERE id=$1 AND owner_id=$2",
      [id, ownerId],
    );
    const a = r.rows[0];
    return a ? { id, name: a.name, mediaType: a.media_type, kind: a.kind, data: new Uint8Array(a.data) } : null;
  }
}

/** Used for signed-out users, and when there's no DATABASE_URL (local demo, tests). Lost on restart. */
export class MemoryChatStore implements ChatStore {
  private threads = new Map<string, ChatThread & { ownerId: string }>();
  private files = new Map<string, AttachmentRef & { ownerId: string; threadId: string; data: Uint8Array }>();
  /** With a TTL, chats untouched for that long are forgotten. */
  constructor(private ttlMs?: number) {}
  async listThreads(ownerId: string) {
    return [...this.threads.values()]
      .filter((t) => t.ownerId === ownerId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map(({ id, title, updatedAt }) => ({ id, title, updatedAt }));
  }
  async getThread(ownerId: string, threadId: string) {
    const t = this.threads.get(threadId);
    if (!t || t.ownerId !== ownerId) return null;
    return { id: t.id, title: t.title, updatedAt: t.updatedAt, messages: [...t.messages] };
  }
  async createThread(ownerId: string, title: string) {
    if (this.ttlMs) {
      const cutoff = new Date(Date.now() - this.ttlMs).toISOString();
      for (const [id, t] of this.threads) {
        if (t.updatedAt >= cutoff) continue;
        this.threads.delete(id);
        for (const [fileId, f] of this.files) if (f.threadId === id) this.files.delete(fileId);
      }
    }
    const id = "chat-" + randomUUID();
    this.threads.set(id, { id, ownerId, title, updatedAt: new Date().toISOString(), messages: [] });
    return id;
  }
  async addMessage(threadId: string, role: ChatMessage["role"], content: string, attachments: AttachmentRef[] = []) {
    const t = this.threads.get(threadId);
    if (!t) return;
    const now = new Date().toISOString();
    t.messages.push({ role, content, createdAt: now, attachments });
    t.updatedAt = now;
  }
  async deleteThread(ownerId: string, threadId: string) {
    const t = this.threads.get(threadId);
    if (!t || t.ownerId !== ownerId) return false;
    for (const [id, f] of this.files) if (f.threadId === threadId) this.files.delete(id);
    return this.threads.delete(threadId);
  }
  async deleteAllThreads(ownerId: string) {
    let n = 0;
    for (const [id, t] of this.threads) if (t.ownerId === ownerId && (await this.deleteThread(ownerId, id))) n++;
    return n;
  }
  async saveAttachment(ownerId: string, threadId: string, file: NewAttachment) {
    const ref = { id: "file-" + randomUUID(), name: file.name, mediaType: file.mediaType, kind: file.kind };
    this.files.set(ref.id, { ...ref, ownerId, threadId, data: file.data });
    return ref;
  }
  async getAttachment(ownerId: string, id: string) {
    const f = this.files.get(id);
    if (!f || f.ownerId !== ownerId) return null;
    return { id: f.id, name: f.name, mediaType: f.mediaType, kind: f.kind, data: f.data };
  }
}

// On globalThis so every route (chat, export, delete) shares the same in-memory chats, even in dev.
const g = globalThis as unknown as { __cluelessChats?: ChatStore; __cluelessGuestChats?: ChatStore };

/** Signed-in users' chats are saved; signed-out users' chats live in memory only and expire. */
export function getChatStore(signedIn: boolean): ChatStore {
  if (!signedIn) return (g.__cluelessGuestChats ??= new MemoryChatStore(GUEST_TTL_MS));
  return (g.__cluelessChats ??= process.env.DATABASE_URL ? new PostgresChatStore() : new MemoryChatStore());
}
