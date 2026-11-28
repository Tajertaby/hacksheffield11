import random

import pytest
from fastapi.testclient import TestClient

from app import bandit, mastery
from app.chapters import chapterize
from app.main import create_app
from app.models import TeachEvent, TranscriptSegment
from app.store import ArmStore


@pytest.fixture
def client():
    return TestClient(create_app(ArmStore(":memory:")))


# ---------- bandit ----------


def test_bandit_prefers_the_arm_that_works():
    counts = {"football:short": (12, 1), "cooking:short": (1, 12)}
    rng = random.Random(0)
    picks = [bandit.pick_arm(counts, rng) for _ in range(200)]
    assert picks.count("football:short") > 190


def test_bandit_still_explores_untried_arms():
    counts = {"football:short": (2, 2), "gaming:examples": (0, 0)}
    rng = random.Random(1)
    picks = {bandit.pick_arm(counts, rng) for _ in range(100)}
    assert picks == {"football:short", "gaming:examples"}


def test_bandit_api_learns_per_user(client):
    for _ in range(8):
        assert client.post("/bandit/reward", json={"userId": "u1", "arm": "football:short", "reward": 1}).status_code == 204
        client.post("/bandit/reward", json={"userId": "u1", "arm": "music:short", "reward": 0})

    stats = {s["arm"]: s for s in client.get("/bandit/u1").json()["stats"]}
    assert stats["football:short"]["successes"] == 8
    assert stats["music:short"]["failures"] == 8
    assert stats["football:short"]["mean"] > stats["music:short"]["mean"]

    res = client.post("/bandit/pick", json={"userId": "u1", "arms": ["football:short", "music:short"]})
    assert res.status_code == 200 and res.json()["arm"] in {"football:short", "music:short"}
    assert client.get("/bandit/u2").json()["stats"] == []  # other users unaffected


def test_bandit_rejects_bad_arm(client):
    res = client.post("/bandit/pick", json={"userId": "u1", "arms": ["football"]})
    assert res.status_code == 400
    assert res.json()["error"]["code"] == "invalid_arm"


def test_delete_user_removes_data(client):
    client.post("/bandit/reward", json={"userId": "u9", "arm": "f1:short", "reward": 1})
    assert client.delete("/users/u9").json() == {"deleted": 1}
    assert client.get("/bandit/u9").json()["stats"] == []


# ---------- mastery ----------


def ev(t: int, concept: str, kind: str, score: float = 0.5) -> TeachEvent:
    return TeachEvent(time=f"2026-11-28T10:{t:02d}:00Z", concept_id=concept, event_type=kind, score=score)


def test_mastery_rises_with_good_explanations_and_falls_with_mistakes():
    good = mastery.trace([ev(1, "hash", "explained", 0.9), ev(2, "hash", "caught_mistake"), ev(3, "hash", "understood")])
    bad = mastery.trace([ev(1, "coll", "missed_fact"), ev(2, "coll", "fell_for_mistake")])
    assert good.concepts[0].status == "green"
    assert bad.concepts[0].status == "red"
    assert good.concepts[0].p_known > bad.concepts[0].p_known


def test_mastery_ignores_non_evidence_and_ranks_review():
    res = mastery.trace(
        [
            ev(1, "a", "explained", 0.9),
            ev(2, "a", "understood"),
            ev(3, "a", "understood"),
            ev(4, "b", "analogy_shown"),
            ev(5, "c", "missed_fact"),
        ]
    )
    by_id = {c.concept_id: c for c in res.concepts}
    assert by_id["b"].observations == 0 and by_id["b"].p_known == pytest.approx(mastery.P_INIT)
    assert res.review_next[0] == "c"  # weakest first
    assert "a" not in res.review_next  # green concepts aren't listed
    assert 0 < res.readiness < 1


def test_mastery_api_uses_camel_case(client):
    res = client.post(
        "/mastery",
        json={"events": [{"time": "2026-11-28T10:00:00Z", "conceptId": "x", "eventType": "understood", "score": 1}]},
    )
    body = res.json()
    assert res.status_code == 200
    assert body["concepts"][0]["conceptId"] == "x" and "pKnown" in body["concepts"][0]
    assert "reviewNext" in body


def test_mastery_rejects_unknown_event_type(client):
    res = client.post("/mastery", json={"events": [{"time": "t", "conceptId": "x", "eventType": "nope", "score": 1}]})
    assert res.status_code == 400
    assert res.json()["error"]["code"] == "invalid_request"


# ---------- chapters ----------

HASH_LECTURE = [
    "A hash function turns a key into an index in the array.",
    "Good hash functions spread keys evenly across the array index range.",
    "The hash function must be fast and always give the same index for the same key.",
    "When two keys land on the same slot we get a collision.",
    "Chaining handles a collision by keeping a linked list of entries in each slot.",
    "Open addressing handles a collision by probing for the next free slot.",
    "The load factor is the number of entries divided by the number of buckets.",
    "When the load factor gets too high we resize the table and rehash every entry.",
    "Resizing usually doubles the buckets so the load factor drops again.",
]


def segs(texts: list[str]) -> list[TranscriptSegment]:
    return [TranscriptSegment(start=i * 60, end=i * 60 + 59, text=t) for i, t in enumerate(texts)]


def test_chapters_find_the_three_topics():
    res = chapterize(segs(HASH_LECTURE), num_chapters=3)
    assert [(c.first_segment, c.last_segment) for c in res.chapters] == [(0, 2), (3, 5), (6, 8)]
    assert res.chapters[1].t_start == 180 and res.chapters[1].t_end == 359
    assert any("collision" in k for k in res.chapters[1].keywords)
    assert any("load" in k or "factor" in k or "resiz" in k for k in res.chapters[2].keywords)


def test_chapters_auto_count_covers_whole_transcript():
    res = chapterize(segs(HASH_LECTURE))
    assert res.chapters[0].first_segment == 0 and res.chapters[-1].last_segment == len(HASH_LECTURE) - 1
    assert 1 <= len(res.chapters) <= 4
    for a, b in zip(res.chapters, res.chapters[1:]):
        assert b.first_segment == a.last_segment + 1


def test_chapters_handle_tiny_or_empty_text():
    assert len(chapterize(segs(["hi"])).chapters) == 1
    assert len(chapterize(segs(["the", "and", "of", "a"])).chapters) == 1


def test_chapters_api_validates_segments(client):
    res = client.post("/chapters", json={"transcript": [{"start": 10, "end": 5, "text": "x"}]})
    assert res.status_code == 400 and res.json()["error"]["code"] == "invalid_segment"
    ok = client.post("/chapters", json={"transcript": [{"start": 0, "end": 5, "text": "hash maps"}]})
    assert ok.status_code == 200 and ok.json()["chapters"][0]["tStart"] == 0
