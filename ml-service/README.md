# Clueless ML service (Python)

The machine-learning parts of Clueless, as a small FastAPI service beside the Next.js app. Runs
fully offline: no API keys, no cloud. Data is stored in a local SQLite file.

| Endpoint                 | What it does                                                                                              |
| ------------------------ | --------------------------------------------------------------------------------------------------------- |
| `POST /bandit/pick`      | Picks the hint style for a student (`"<interest>:<style>"`, e.g. `football:short`) with Thompson sampling |
| `POST /bandit/reward`    | Records whether that hint helped (`reward` 1 if the next score rose ≥0.2, else 0)                         |
| `GET /bandit/{userId}`   | Per-arm stats, for an "analogies that work for you" chart                                                 |
| `DELETE /users/{userId}` | Deletes everything stored for a student (privacy)                                                         |
| `POST /mastery`          | Bayesian Knowledge Tracing over teach events → P(knows it) per concept, readiness, what to review         |
| `POST /chapters`         | Splits a timestamped transcript into topic chapters with keywords (TF-IDF + TextTiling)                   |
| `GET /health`            | `{ "ok": true }`                                                                                          |

JSON is camelCase to match `src/shared/contract.ts`. Errors are `{ "error": { "code", "message" } }`.

## Run it

```bash
cd ml-service
python3.12 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt
.venv/bin/uvicorn app.main:app --reload --port 8000
```

Open http://localhost:8000/docs for interactive API docs.

Tests: `.venv/bin/python -m pytest -q`

Docker: `docker build -t clueless-ml ml-service && docker run -p 8000:8000 clueless-ml`.
To add it to the root `compose.yaml` (owner: P4), add a service like:

```yaml
ml:
  build: ./ml-service
  ports:
    - "127.0.0.1:8000:8000"
  volumes:
    - ml-data:/data
```

## Examples

```bash
curl -X POST localhost:8000/bandit/pick -H 'content-type: application/json' \
  -d '{"userId":"demo","arms":["football:short","gaming:examples"]}'

curl -X POST localhost:8000/mastery -H 'content-type: application/json' \
  -d '{"events":[{"time":"2026-11-28T10:00:00Z","conceptId":"hash","eventType":"understood","score":1}]}'

curl -X POST localhost:8000/chapters -H 'content-type: application/json' \
  -d '{"transcript":[{"start":0,"end":59,"text":"A hash function turns a key into an index."}],"numChapters":1}'
```

## Hooking it into the app (not done yet)

The Next.js app doesn't call this service yet. Agree with the owners first:

- **P3 Agents**: on an `analogy_hint`, call `/bandit/pick` with the student's interests × styles; after
  the next turn, call `/bandit/reward`.
- **P4 Data**: use `/mastery` for the report's mastery and readiness, and `/chapters` in ingest
  (P2) for the auto-timestamped sections.
- Add `ML_SERVICE_URL` to `.env.example`, and fall back to the current TypeScript logic if the
  service is down, so the demo never depends on it.

## How the ML works

- **Bandit**: every arm has a Beta(1 + successes, 1 + failures) belief. Each pick samples from every
  arm and takes the highest, so untried styles still get explored, and styles that work for this
  student get used more.
- **Knowledge tracing**: a hidden "knows it" state with learn (0.15), slip (0.1) and guess (0.2)
  rates. One lucky answer doesn't make a concept green. Statuses use the app's thresholds
  (<0.4 red, <0.75 yellow).
- **Chapters**: TF-IDF vectors per segment; similarity across each gap; the deepest dips become
  chapter breaks (at least 2 segments per chapter). Keywords are the chapter's top TF-IDF terms.
