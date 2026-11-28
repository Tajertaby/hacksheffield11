// Seed the demo pack plus two weeks of practice history for a demo user, so the daily_mastery
// aggregate has a visible "getting better" trend. Usage: npx tsx scripts/seed.ts
import "./env";
import { Client } from "pg";
import { isValidId } from "@/lib/db/validate";
import { demoPack } from "@/shared/fixtures/demo-pack";

// Pass your browser's id (localStorage "clueless:userId") to see the progress chart on your own reports.
const USER_ID = process.argv[2] ?? "demo-user";

async function main() {
  if (!isValidId(USER_ID)) {
    console.error(`Not a valid user id: ${USER_ID}`);
    process.exit(1);
  }
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is not set (the in-memory db already contains the demo pack).");
    process.exit(1);
  }

  const client = new Client({
    connectionString: url,
    ssl: /localhost|127\.0\.0\.1/.test(url) ? undefined : { rejectUnauthorized: false },
  });
  await client.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [USER_ID]);
    await client.query(
      `INSERT INTO study_packs (lecture_id, title, pack, created_at) VALUES ($1, $2, $3, $4)
       ON CONFLICT (lecture_id) DO UPDATE SET title = EXCLUDED.title, pack = EXCLUDED.pack`,
      [demoPack.lectureId, demoPack.title, JSON.stringify(demoPack), demoPack.createdAt],
    );

    // Only replace earlier seeded history, never the user's real sessions.
    await client.query(`DELETE FROM teach_events WHERE user_id = $1 AND session_id LIKE 'seed-%'`, [USER_ID]);
    await client.query(`DELETE FROM sessions WHERE user_id = $1 AND session_id LIKE 'seed-%'`, [USER_ID]);

    const days = 14;
    let rows = 0;
    for (let d = days; d >= 1; d--) {
      const sessionId = `seed-${d}-${USER_ID}`;
      const day = new Date(Date.now() - d * 86_400_000);
      await client.query(`INSERT INTO sessions (session_id, user_id, lecture_id, created_at) VALUES ($1, $2, $3, $4)`, [
        sessionId,
        USER_ID,
        demoPack.lectureId,
        day,
      ]);
      const progress = (days - d) / (days - 1); // 0 → 1 over two weeks
      for (const [i, c] of demoPack.concepts.entries()) {
        const score = Math.min(1, Math.round((0.2 + 0.7 * progress - i * 0.1 + Math.random() * 0.1) * 100) / 100);
        const t = new Date(day.getTime() + i * 120_000);
        const ev = (type: string, s: number, detail: string | null = null) =>
          client
            .query(
              `INSERT INTO teach_events (time, session_id, user_id, lecture_id, concept_id, event_type, score, detail)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
              [t, sessionId, USER_ID, demoPack.lectureId, c.id, type, Math.max(0, s), detail],
            )
            .then(() => rows++);
        await ev("explained", score);
        if (i === 0) await ev(progress > 0.4 ? "caught_mistake" : "fell_for_mistake", score, c.misconceptions[0]);
        const missed = c.keyFacts.slice(Math.round(score * c.keyFacts.length));
        for (const f of missed) await ev("missed_fact", score, f);
        await ev("understood", score);
      }
    }
    await client.query("COMMIT");
    await client.query(`CALL refresh_continuous_aggregate('daily_mastery', NULL, NULL)`);
    console.log(`✓ seeded demo pack + ${days} days of history (${rows} events) for user "${USER_ID}"`);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
