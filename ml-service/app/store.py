"""Bandit arm counts, stored locally in SQLite (local-first: no cloud needed).

Set ML_DB_PATH to choose the file; ":memory:" keeps everything in RAM (used by tests).
"""

import os
import sqlite3
import threading


class ArmStore:
    """Bandit counts per student and arm in SQLite, so learning survives restarts without a
    server database.
    """
    def __init__(self, path: str | None = None):
        self.path = path or os.environ.get("ML_DB_PATH", "ml-service.sqlite3")
        self._lock = threading.Lock()
        self._conn = sqlite3.connect(self.path, check_same_thread=False)
        self._conn.execute(
            """CREATE TABLE IF NOT EXISTS hint_arms (
                 user_id   TEXT NOT NULL,
                 arm       TEXT NOT NULL,
                 successes INTEGER NOT NULL DEFAULT 0,
                 failures  INTEGER NOT NULL DEFAULT 0,
                 PRIMARY KEY (user_id, arm))"""
        )
        self._conn.commit()

    def get(self, user_id: str, arms: list[str]) -> dict[str, tuple[int, int]]:
        """Return {arm: (successes, failures)}, zeros for arms never tried."""
        with self._lock:
            rows = self._conn.execute(
                f"SELECT arm, successes, failures FROM hint_arms WHERE user_id = ? "
                f"AND arm IN ({','.join('?' * len(arms))})",
                [user_id, *arms],
            ).fetchall()
        found = {arm: (s, f) for arm, s, f in rows}
        return {arm: found.get(arm, (0, 0)) for arm in arms}

    def all_for_user(self, user_id: str) -> dict[str, tuple[int, int]]:
        with self._lock:
            rows = self._conn.execute(
                "SELECT arm, successes, failures FROM hint_arms WHERE user_id = ? ORDER BY arm",
                [user_id],
            ).fetchall()
        return {arm: (s, f) for arm, s, f in rows}

    def record(self, user_id: str, arm: str, reward: int) -> None:
        success, failure = (1, 0) if reward else (0, 1)
        with self._lock:
            self._conn.execute(
                """INSERT INTO hint_arms (user_id, arm, successes, failures) VALUES (?, ?, ?, ?)
                   ON CONFLICT (user_id, arm) DO UPDATE SET
                     successes = successes + excluded.successes,
                     failures  = failures  + excluded.failures""",
                [user_id, arm, success, failure],
            )
            self._conn.commit()

    def delete_user(self, user_id: str) -> int:
        with self._lock:
            cur = self._conn.execute("DELETE FROM hint_arms WHERE user_id = ?", [user_id])
            self._conn.commit()
            return cur.rowcount
