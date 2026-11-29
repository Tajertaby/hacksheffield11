// Read-only numbers for the /admin page. Server-only; every query is a SELECT.
import { accountPool, type Account } from "@/lib/auth/account";
import { demoPack } from "@/shared/fixtures/demo-pack";

/** Admins are the accounts named in ADMIN_USERNAMES (comma-separated). Nobody else. */
export function isAdmin(account: Account | null): boolean {
  if (!account) return false;
  const admins = (process.env.ADMIN_USERNAMES ?? "")
    .split(",")
    .map((u) => u.trim().toLowerCase())
    .filter(Boolean);
  return admins.includes(account.username.toLowerCase());
}

const WINDOW_DAYS = 30;

export interface AdminOverview {
  generatedAt: string;
  windowDays: number;
  usage: {
    accounts: number;
    newAccountsWeek: number;
    sessions: number;
    sessionsWeek: number;
    activeLearnersWeek: number;
    lectures: number;
    chats: number;
    contactMessages: number;
  };
  /** Ideas with the lowest average explanation score across learners: where the class is weakest. */
  weakestIdeas: {
    lecture: string;
    idea: string;
    averageScore: number;
    learners: number;
    caught: number;
    fellFor: number;
  }[];
  mostMissedFacts: { lecture: string; idea: string; fact: string; times: number }[];
  /** Planted mistakes students agreed with instead of correcting. */
  mistakesThatFooledStudents: { lecture: string; idea: string; mistake: string; times: number }[];
  contactMessages: {
    id: string;
    receivedAt: string;
    topic: string;
    page: string | null;
    name: string | null;
    email: string;
    message: string;
    fromAccount: boolean;
  }[];
}

type Names = Map<string, { title: string; ideas: Map<string, string> }>;

/** Lecture titles and idea names, so the page shows words instead of ids. */
async function namesFor(lectureIds: string[]): Promise<Names> {
  const names: Names = new Map([
    [demoPack.lectureId, { title: demoPack.title, ideas: new Map(demoPack.concepts.map((c) => [c.id, c.name])) }],
  ]);
  if (!lectureIds.length) return names;
  const rows = await accountPool().query<{
    lecture_id: string;
    title: string;
    concepts: { id: string; name: string }[] | null;
  }>("SELECT lecture_id, title, pack->'concepts' AS concepts FROM study_packs WHERE lecture_id = ANY($1)", [
    lectureIds,
  ]);
  for (const r of rows.rows) {
    names.set(r.lecture_id, { title: r.title, ideas: new Map((r.concepts ?? []).map((c) => [c.id, c.name])) });
  }
  return names;
}

/** Everything the admin page shows, gathered in a few counting queries. */
export async function adminOverview(): Promise<AdminOverview> {
  const db = accountPool();
  const n = (v: string | number | null) => Number(v ?? 0);

  const usage = (
    await db.query<Record<string, string>>(
      `SELECT
         (SELECT count(*) FROM learner_accounts) AS accounts,
         (SELECT count(*) FROM learner_accounts WHERE created_at > now() - interval '7 days') AS new_accounts_week,
         (SELECT count(*) FROM sessions) AS sessions,
         (SELECT count(*) FROM sessions WHERE created_at > now() - interval '7 days') AS sessions_week,
         (SELECT count(DISTINCT user_id) FROM sessions WHERE created_at > now() - interval '7 days') AS active_week,
         (SELECT count(*) FROM study_packs) AS lectures,
         (SELECT count(*) FROM chat_threads) AS chats,
         (SELECT count(*) FROM contact_messages) AS contact_messages`,
    )
  ).rows[0];

  const ideas = await db.query<{
    lecture_id: string;
    concept_id: string;
    avg_score: number | null;
    learners: string;
    caught: string;
    fell: string;
  }>(
    `SELECT lecture_id, concept_id,
            avg(score) FILTER (WHERE event_type = 'explained') AS avg_score,
            count(DISTINCT user_id) AS learners,
            count(*) FILTER (WHERE event_type = 'caught_mistake') AS caught,
            count(*) FILTER (WHERE event_type = 'fell_for_mistake') AS fell
     FROM teach_events
     WHERE time > now() - make_interval(days => $1)
     GROUP BY lecture_id, concept_id
     HAVING count(*) FILTER (WHERE event_type = 'explained') > 0
     ORDER BY avg_score ASC
     LIMIT 10`,
    [WINDOW_DAYS],
  );

  const missed = await db.query<{ lecture_id: string; concept_id: string; detail: string; times: string }>(
    `SELECT lecture_id, concept_id, detail, count(*) AS times
     FROM teach_events
     WHERE event_type = 'missed_fact' AND detail IS NOT NULL AND detail <> ''
       AND time > now() - make_interval(days => $1)
     GROUP BY lecture_id, concept_id, detail
     ORDER BY times DESC
     LIMIT 10`,
    [WINDOW_DAYS],
  );

  const fooled = await db.query<{ lecture_id: string; concept_id: string; detail: string; times: string }>(
    `SELECT lecture_id, concept_id, detail, count(*) AS times
     FROM teach_events
     WHERE event_type = 'fell_for_mistake' AND detail IS NOT NULL AND detail <> ''
       AND time > now() - make_interval(days => $1)
     GROUP BY lecture_id, concept_id, detail
     ORDER BY times DESC
     LIMIT 10`,
    [WINDOW_DAYS],
  );

  const contact = await db.query<{
    id: string;
    created_at: Date;
    topic: string;
    page: string | null;
    name: string | null;
    email: string;
    message: string;
    account_id: string | null;
  }>(
    "SELECT id, created_at, topic, page, name, email, message, account_id FROM contact_messages ORDER BY id DESC LIMIT 50",
  );

  const lectureIds = [...new Set([...ideas.rows, ...missed.rows, ...fooled.rows].map((r) => r.lecture_id))];
  const names = await namesFor(lectureIds);
  const label = (lectureId: string, conceptId: string) => ({
    lecture: names.get(lectureId)?.title ?? lectureId,
    idea: names.get(lectureId)?.ideas.get(conceptId) ?? conceptId,
  });

  return {
    generatedAt: new Date().toISOString(),
    windowDays: WINDOW_DAYS,
    usage: {
      accounts: n(usage.accounts),
      newAccountsWeek: n(usage.new_accounts_week),
      sessions: n(usage.sessions),
      sessionsWeek: n(usage.sessions_week),
      activeLearnersWeek: n(usage.active_week),
      lectures: n(usage.lectures),
      chats: n(usage.chats),
      contactMessages: n(usage.contact_messages),
    },
    weakestIdeas: ideas.rows.map((r) => ({
      ...label(r.lecture_id, r.concept_id),
      averageScore: Math.round((r.avg_score ?? 0) * 100) / 100,
      learners: n(r.learners),
      caught: n(r.caught),
      fellFor: n(r.fell),
    })),
    mostMissedFacts: missed.rows.map((r) => ({
      ...label(r.lecture_id, r.concept_id),
      fact: r.detail,
      times: n(r.times),
    })),
    mistakesThatFooledStudents: fooled.rows.map((r) => ({
      ...label(r.lecture_id, r.concept_id),
      mistake: r.detail,
      times: n(r.times),
    })),
    contactMessages: contact.rows.map((r) => ({
      id: String(r.id),
      receivedAt: r.created_at.toISOString(),
      topic: r.topic,
      page: r.page,
      name: r.name,
      email: r.email,
      message: r.message,
      fromAccount: Boolean(r.account_id),
    })),
  };
}
