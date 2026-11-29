// The Postgres (Tiger Data) implementation of the database. Teach events go into a TimescaleDB
// hypertable, which makes the time-based progress queries cheap.

import { masteryStatus } from "@/shared/contract";
import { whileMigrating } from "./optional-schema";
import { Pool } from "pg";
import type { Db, GapReport, Session, StudyPack, TeachEvent } from "@/shared/contract";
import { buildGapReport } from "@/shared/engine";
import { PROGRESS_DAYS, type DailyConceptMastery, type ProgressReader } from "./progress";

/** Database access on Postgres. All queries are parameterised. */
export class PostgresDb implements Db, ProgressReader {
  constructor(private pool: Pool) {}

  static fromUrl(url: string) {
    return new PostgresDb(
      new Pool({
        connectionString: url,
        max: 5,
        connectionTimeoutMillis: 3000,
        // Tiger Cloud requires TLS; local Postgres usually doesn't.
        ssl: /localhost|127\.0\.0\.1/.test(url) ? undefined : { rejectUnauthorized: false },
      }),
    );
  }

  async saveStudyPack(pack: StudyPack) {
    await this.pool.query(
      `INSERT INTO study_packs (lecture_id, title, pack, created_at) VALUES ($1, $2, $3, $4)
       ON CONFLICT (lecture_id) DO UPDATE SET title = EXCLUDED.title, pack = EXCLUDED.pack`,
      [pack.lectureId, pack.title, JSON.stringify(pack), pack.createdAt],
    );
  }

  async getStudyPack(lectureId: string) {
    const r = await this.pool.query<{ pack: StudyPack }>(`SELECT pack FROM study_packs WHERE lecture_id = $1`, [
      lectureId,
    ]);
    return r.rows[0]?.pack ?? null;
  }

  async createSession(userId: string, lectureId: string): Promise<Session> {
    const r = await this.pool.query<{ session_id: string; created_at: Date }>(
      `INSERT INTO sessions (session_id, user_id, lecture_id) VALUES ($1, $2, $3) RETURNING session_id, created_at`,
      [crypto.randomUUID(), userId, lectureId],
    );
    return { sessionId: r.rows[0].session_id, userId, lectureId, createdAt: r.rows[0].created_at.toISOString() };
  }

  async getSession(sessionId: string): Promise<Session | null> {
    const r = await this.pool.query<{ session_id: string; user_id: string; lecture_id: string; created_at: Date }>(
      `SELECT session_id, user_id, lecture_id, created_at FROM sessions WHERE session_id = $1`,
      [sessionId],
    );
    const row = r.rows[0];
    return row
      ? {
          sessionId: row.session_id,
          userId: row.user_id,
          lectureId: row.lecture_id,
          createdAt: row.created_at.toISOString(),
        }
      : null;
  }

  async logTeachEvent(e: TeachEvent) {
    await this.pool.query(
      `INSERT INTO teach_events (time, session_id, user_id, lecture_id, concept_id, event_type, score, detail)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [e.time, e.sessionId, e.userId, e.lectureId, e.conceptId, e.eventType, e.score, e.detail ?? null],
    );
  }

  async getSessionEvents(sessionId: string): Promise<TeachEvent[]> {
    const r = await this.pool.query<{
      time: Date;
      session_id: string;
      user_id: string;
      lecture_id: string;
      concept_id: string;
      event_type: TeachEvent["eventType"];
      score: number;
      detail: string | null;
    }>(
      `SELECT time, session_id, user_id, lecture_id, concept_id, event_type, score, detail
       FROM teach_events WHERE session_id = $1 ORDER BY time`,
      [sessionId],
    );
    return r.rows.map((row) => ({
      time: row.time.toISOString(),
      sessionId: row.session_id,
      userId: row.user_id,
      lectureId: row.lecture_id,
      conceptId: row.concept_id,
      eventType: row.event_type,
      score: row.score,
      ...(row.detail ? { detail: row.detail } : {}),
    }));
  }

  async exportUserData(userId: string) {
    const sessions = await this.pool.query<{ session_id: string; lecture_id: string; created_at: Date }>(
      "SELECT session_id, lecture_id, created_at FROM sessions WHERE user_id = $1 ORDER BY created_at",
      [userId],
    );
    const events = await this.pool.query<{
      time: Date;
      session_id: string;
      lecture_id: string;
      concept_id: string;
      event_type: string;
      score: number;
      detail: string | null;
    }>(
      `SELECT time, session_id, lecture_id, concept_id, event_type, score, detail
       FROM teach_events WHERE user_id = $1 ORDER BY time LIMIT 50000`,
      [userId],
    );
    const coaching = userId.startsWith("acct-")
      ? (
          await this.pool
            .query(
              `SELECT
      (SELECT profile FROM learner_preferences WHERE account_id=$1) AS preferences,
      (SELECT jsonb_agg(t.data) FROM teaching_traces t JOIN sessions USING(session_id) WHERE user_id=$1) AS traces,
      (SELECT jsonb_agg(to_jsonb(h)) FROM hint_trials h JOIN sessions USING(session_id) WHERE user_id=$1) AS hints,
      (SELECT jsonb_agg(to_jsonb(r)) FROM teaching_reviews r JOIN sessions USING(session_id) WHERE user_id=$1) AS reviews`,
              [userId],
            )
            .catch(whileMigrating({ rows: [] }))
        ).rows[0]
      : undefined;
    return {
      ...(coaching ? { coaching } : {}),
      sessions: sessions.rows.map((s) => ({
        sessionId: s.session_id,
        lectureId: s.lecture_id,
        createdAt: s.created_at.toISOString(),
      })),
      events: events.rows.map((e) => ({
        time: e.time.toISOString(),
        sessionId: e.session_id,
        lectureId: e.lecture_id,
        conceptId: e.concept_id,
        eventType: e.event_type,
        score: e.score,
        detail: e.detail,
      })),
    };
  }
  async deleteUserData(userId: string) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const events = await client.query("DELETE FROM teach_events WHERE user_id = $1", [userId]);
      const sessions = await client.query("DELETE FROM sessions WHERE user_id = $1", [userId]);
      await client.query("COMMIT");
      return { sessions: sessions.rowCount ?? 0, events: events.rowCount ?? 0 };
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }
  async deleteUserLecture(userId: string, lectureId: string) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const events = await client.query("DELETE FROM teach_events WHERE user_id = $1 AND lecture_id = $2", [
        userId,
        lectureId,
      ]);
      const sessions = await client.query("DELETE FROM sessions WHERE user_id = $1 AND lecture_id = $2", [
        userId,
        lectureId,
      ]);
      await client.query("COMMIT");
      return { sessions: sessions.rowCount ?? 0, events: events.rowCount ?? 0 };
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }
  async listPractisedLectures(userId: string) {
    const r = await this.pool.query<{ lecture_id: string; sessions: string; last: Date }>(
      `SELECT lecture_id, count(*) AS sessions, max(created_at) AS last
       FROM sessions WHERE user_id = $1 GROUP BY lecture_id ORDER BY last DESC LIMIT 20`,
      [userId],
    );
    return r.rows.map((row) => ({
      lectureId: row.lecture_id,
      sessions: Number(row.sessions),
      lastPractised: row.last.toISOString(),
    }));
  }
  async getDailyMastery(userId: string, lectureId: string): Promise<DailyConceptMastery[]> {
    const r = await this.pool.query<{
      day: Date;
      concept_id: string;
      best_score: number | null;
      explanations: string;
      mistakes_caught: string;
      mistakes_missed: string;
    }>(
      // Past days come from the daily_mastery aggregate. Today is computed from the raw events:
      // the refresh policy materialises the current (unfinished) day every 15 minutes, so the
      // aggregate alone would hide anything taught since the last refresh from the live progress page.
      `SELECT day, concept_id, best_score, explanations, mistakes_caught, mistakes_missed
       FROM daily_mastery
       WHERE user_id = $1 AND lecture_id = $2 AND day >= now() - make_interval(days => $3)
         AND day < time_bucket(INTERVAL '1 day', now())
       UNION ALL
       SELECT time_bucket(INTERVAL '1 day', time) AS day, concept_id,
              max(CASE WHEN event_type = 'explained' THEN score END) AS best_score,
              sum(CASE WHEN event_type = 'explained' THEN 1 ELSE 0 END) AS explanations,
              sum(CASE WHEN event_type = 'caught_mistake' THEN 1 ELSE 0 END) AS mistakes_caught,
              sum(CASE WHEN event_type = 'fell_for_mistake' THEN 1 ELSE 0 END) AS mistakes_missed
       FROM teach_events
       WHERE user_id = $1 AND lecture_id = $2 AND time >= time_bucket(INTERVAL '1 day', now())
       GROUP BY 1, 2
       ORDER BY day`,
      [userId, lectureId, PROGRESS_DAYS],
    );
    // sum() comes back as bigint, which pg returns as a string.
    return r.rows.map((row) => ({
      day: row.day.toISOString(),
      conceptId: row.concept_id,
      bestScore: row.best_score,
      explanations: Number(row.explanations),
      mistakesCaught: Number(row.mistakes_caught),
      mistakesMissed: Number(row.mistakes_missed),
    }));
  }

  async getGapReport(sessionId: string): Promise<GapReport | null> {
    const s = await this.getSession(sessionId);
    if (!s) return null;
    const pack = await this.getStudyPack(s.lectureId);
    if (!pack) return null;
    const report = buildGapReport(pack, sessionId, await this.getSessionEvents(sessionId));
    if (sessionId.startsWith("acct-")) {
      const reviewed = await this.pool
        .query("SELECT concept_id,score FROM teaching_reviews WHERE session_id=$1 AND resolved_at IS NOT NULL", [
          sessionId,
        ])
        .catch(whileMigrating({ rows: [] }));
      for (const row of reviewed.rows) {
        const concept = report.concepts.find((c) => c.conceptId === row.concept_id);
        if (concept) {
          concept.mastery = row.score;
          concept.status = masteryStatus(row.score);
          if (row.score === 1) concept.gaps = [];
        }
      }
    }
    return report;
  }
}
