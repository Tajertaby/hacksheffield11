-- Clueless schema for Tiger Data (Postgres + TimescaleDB). Idempotent: safe to re-run.

CREATE EXTENSION IF NOT EXISTS timescaledb;

-- Store the lecture content used to teach and grade each topic.
CREATE TABLE IF NOT EXISTS study_packs (
  lecture_id  text PRIMARY KEY,
  title       text NOT NULL,
  pack        jsonb NOT NULL,              -- full StudyPack (transcript + concepts)
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Associate a practice session with its learner and lecture.
CREATE TABLE IF NOT EXISTS sessions (
  session_id  text PRIMARY KEY,
  user_id     text NOT NULL,
  lecture_id  text NOT NULL REFERENCES study_packs (lecture_id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions (user_id, created_at DESC);

-- One row per thing that happened while teaching: a time series, so a hypertable.
CREATE TABLE IF NOT EXISTS teach_events (
  time        timestamptz NOT NULL,
  session_id  text NOT NULL,
  user_id     text NOT NULL,
  lecture_id  text NOT NULL,
  concept_id  text NOT NULL,
  event_type  text NOT NULL CHECK (event_type IN
                ('explained', 'missed_fact', 'caught_mistake', 'fell_for_mistake', 'understood')),
  score       double precision NOT NULL CHECK (score >= 0 AND score <= 1),
  detail      text
);
SELECT create_hypertable('teach_events', by_range('time'), if_not_exists => TRUE);
CREATE INDEX IF NOT EXISTS teach_events_session_idx ON teach_events (session_id, time);
CREATE INDEX IF NOT EXISTS teach_events_user_idx ON teach_events (user_id, lecture_id, time DESC);

-- Daily mastery per user + concept (continuous aggregate): powers "are you improving?" views.
CREATE MATERIALIZED VIEW IF NOT EXISTS daily_mastery
WITH (timescaledb.continuous) AS
SELECT
  time_bucket(INTERVAL '1 day', time)                                AS day,
  user_id,
  lecture_id,
  concept_id,
  max(CASE WHEN event_type = 'explained' THEN score END)             AS best_score,
  avg(CASE WHEN event_type = 'explained' THEN score END)             AS avg_score,
  sum(CASE WHEN event_type = 'explained' THEN 1 ELSE 0 END)          AS explanations,
  sum(CASE WHEN event_type = 'caught_mistake' THEN 1 ELSE 0 END)     AS mistakes_caught,
  sum(CASE WHEN event_type = 'fell_for_mistake' THEN 1 ELSE 0 END)   AS mistakes_missed,
  sum(CASE WHEN event_type = 'missed_fact' THEN 1 ELSE 0 END)        AS facts_missed
FROM teach_events
GROUP BY day, user_id, lecture_id, concept_id
WITH NO DATA;

SELECT add_continuous_aggregate_policy('daily_mastery',
  start_offset      => INTERVAL '30 days',
  end_offset        => NULL,
  schedule_interval => INTERVAL '15 minutes',
  if_not_exists     => TRUE);

-- Show today's (not yet materialized) data too.
ALTER MATERIALIZED VIEW daily_mastery SET (timescaledb.materialized_only = false);

-- Store account identities shared by login and progress.
CREATE TABLE IF NOT EXISTS learner_accounts (
  id text PRIMARY KEY,
  username text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Profile fields. Required at sign-up; nullable so accounts made before they existed still work.
ALTER TABLE learner_accounts ADD COLUMN IF NOT EXISTS email text;
ALTER TABLE learner_accounts ADD COLUMN IF NOT EXISTS full_name text;
-- International format, e.g. +447700900123.
ALTER TABLE learner_accounts ADD COLUMN IF NOT EXISTS phone text;
CREATE UNIQUE INDEX IF NOT EXISTS learner_accounts_email_key ON learner_accounts (lower(email));
-- Auth0 user id (e.g. "google-oauth2|123") for accounts that sign in through Auth0.
ALTER TABLE learner_accounts ADD COLUMN IF NOT EXISTS auth0_sub text;
CREATE UNIQUE INDEX IF NOT EXISTS learner_accounts_auth0_sub_key ON learner_accounts (auth0_sub);

-- Track expiring sign-in tokens for authenticated requests.
CREATE TABLE IF NOT EXISTS learner_logins (
  token_hash text PRIMARY KEY,
  account_id text NOT NULL REFERENCES learner_accounts(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);

-- Count recent authentication attempts for rate limiting.
CREATE TABLE IF NOT EXISTS learner_login_limits (
  bucket text PRIMARY KEY,
  attempts integer NOT NULL,
  resets_at timestamptz NOT NULL
);

-- "Ask AI" conversations. owner_id is an account id (acct-…) or a browser's anonymous id.
CREATE TABLE IF NOT EXISTS chat_threads (
  id text PRIMARY KEY,
  owner_id text NOT NULL,
  title text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chat_threads_owner_idx ON chat_threads (owner_id, updated_at DESC);

-- Keep the conversation history for signed-in learners.
CREATE TABLE IF NOT EXISTS chat_messages (
  id bigserial PRIMARY KEY,
  thread_id text NOT NULL REFERENCES chat_threads(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chat_messages_thread_idx ON chat_messages (thread_id, id);

-- Problem reports from the Contact page, read by the team.
CREATE TABLE IF NOT EXISTS contact_messages (
  id bigserial PRIMARY KEY,
  account_id text,
  name text,
  email text NOT NULL,
  topic text NOT NULL,
  page text,
  message text NOT NULL,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Files in Ask AI chats: what the student attached, and images the AI created.
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS attachments jsonb NOT NULL DEFAULT '[]'::jsonb;
-- Associate uploaded material with its saved conversation.
CREATE TABLE IF NOT EXISTS chat_attachments (
  id text PRIMARY KEY,
  thread_id text NOT NULL REFERENCES chat_threads(id) ON DELETE CASCADE,
  owner_id text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('upload', 'generated')),
  name text NOT NULL,
  media_type text NOT NULL,
  data bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chat_attachments_thread_idx ON chat_attachments (thread_id);

-- Website translations, shared by everyone: each English string is translated once per language.
CREATE TABLE IF NOT EXISTS ui_translations (
  lang text NOT NULL,
  source_hash text NOT NULL,
  source text NOT NULL,
  translated text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (lang, source_hash)
);

-- Remember each learner’s interests and explanation style.
CREATE TABLE IF NOT EXISTS learner_preferences (
  account_id text PRIMARY KEY REFERENCES learner_accounts(id) ON DELETE CASCADE,
  profile jsonb NOT NULL
);
-- Record how a teaching turn was assessed.
CREATE TABLE IF NOT EXISTS teaching_traces (
  turn_id uuid PRIMARY KEY,
  session_id text NOT NULL REFERENCES sessions(session_id) ON DELETE CASCADE,
  data jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS teaching_traces_session ON teaching_traces(session_id);
ALTER TABLE teaching_traces ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

-- Measure whether a hint improved the next explanation.
CREATE TABLE IF NOT EXISTS hint_trials (
  session_id text REFERENCES sessions(session_id) ON DELETE CASCADE,
  concept_id text NOT NULL, arm text NOT NULL, baseline float NOT NULL, reward boolean,
  PRIMARY KEY (session_id, concept_id)
);
-- Keep teaching assistant reviews linked to the corresponding practice turn.
CREATE TABLE IF NOT EXISTS teaching_reviews (
  id uuid PRIMARY KEY, session_id text NOT NULL REFERENCES sessions(session_id) ON DELETE CASCADE,
  concept_id text NOT NULL, reason text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz, score float CHECK(score BETWEEN 0 AND 1), guidance text,
  delivered boolean NOT NULL DEFAULT false,
  UNIQUE(session_id,concept_id)
);

-- Store one invitation per pair. Only its recipient may accept it.
CREATE TABLE IF NOT EXISTS learner_friendships (
  requester text NOT NULL REFERENCES learner_accounts(id) ON DELETE CASCADE,
  recipient text NOT NULL REFERENCES learner_accounts(id) ON DELETE CASCADE,
  accepted boolean NOT NULL DEFAULT false,
  CHECK (requester <> recipient),
  PRIMARY KEY (requester, recipient)
);
CREATE UNIQUE INDEX IF NOT EXISTS learner_friend_pair ON learner_friendships
  (least(requester,recipient), greatest(requester,recipient));
CREATE INDEX IF NOT EXISTS learner_friend_recipient ON learner_friendships (recipient);
