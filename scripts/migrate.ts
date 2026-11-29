// Applies db/schema.sql to the database in DATABASE_URL. The schema is idempotent (CREATE ... IF
// NOT EXISTS), so running this again after pulling is safe and only adds what's missing.

import "./env";
import { readFileSync } from "node:fs";
import { Client } from "pg";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is not set (the app will use the in-memory db).");
    process.exit(1);
  }

  const client = new Client({
    connectionString: url,
    ssl: /localhost|127\.0\.0\.1/.test(url) ? undefined : { rejectUnauthorized: false },
  });
  await client.connect();
  try {
    await client.query(readFileSync("db/schema.sql", "utf8"));
    console.log("✓ schema applied");
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
