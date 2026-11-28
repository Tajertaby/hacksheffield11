# hacksheffield11

## Run the isolated demo stack

Run `docker compose up --build` to start Clueless at `http://localhost:3000`. Set `CLUELESS_PORT` to use another port. Compose starts a private TimescaleDB database, applies the schema, and seeds the demo learner. The progress page at `/progress` shows the two-week history. The app can read provider keys from a local `.env` file. The Compose database is independent of any database URL in that file.

Run `npm run eval` to replay the ten golden conversations against the deterministic fallback. Run `npm run check` for formatting, lint and unit tests.

### Learner accounts

Open `/sign-in` to create a username and password or return to a saved account. Signed-in online practice sessions appear under **Recent practice**. Guest and on-device practice remain available. Accounts require PostgreSQL. Compose applies the schema at startup. For an existing database, apply the additive account tables with `npx tsx scripts/migrate.ts` before using sign-in. Use HTTPS when hosting the app.
