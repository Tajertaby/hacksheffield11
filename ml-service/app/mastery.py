"""Bayesian Knowledge Tracing: estimates P(student really knows each concept) from teach events.

Plain averages treat one lucky answer like real understanding. BKT models a hidden "knows it"
state with slip (knew it, still got it wrong) and guess (didn't know it, still got it right)
probabilities, and updates after every observation. Statuses use the same thresholds as
src/shared/contract.ts: < 0.4 red, < 0.75 yellow, else green.
"""

from collections import OrderedDict

from .models import ConceptMastery, MasteryResponse, TeachEvent

P_INIT = 0.2  # chance they already knew it before teaching
P_LEARN = 0.15  # chance they learn it between observations
P_SLIP = 0.1
P_GUESS = 0.2

CORRECT_SCORE = 0.6  # an "explained" event at or above this counts as a correct observation


def observation(event: TeachEvent) -> bool | None:
    """Map an event to correct (True) / incorrect (False) / not evidence (None)."""
    match event.event_type:
        case "caught_mistake" | "understood":
            return True
        case "missed_fact" | "fell_for_mistake":
            return False
        case "explained":
            return event.score >= CORRECT_SCORE
        case _:
            return None  # analogy_shown, escalated: not evidence of knowledge


def update(p_known: float, correct: bool) -> float:
    """One knowledge-tracing step: update P(knows it) from a single observation, allowing for
    slips and guesses.
    """
    if correct:
        evidence = p_known * (1 - P_SLIP)
        posterior = evidence / (evidence + (1 - p_known) * P_GUESS)
    else:
        evidence = p_known * P_SLIP
        posterior = evidence / (evidence + (1 - p_known) * (1 - P_GUESS))
    return posterior + (1 - posterior) * P_LEARN


def status(p: float) -> str:
    """Red, yellow or green, using the app's own thresholds."""
    if p < 0.4:
        return "red"
    if p < 0.75:
        return "yellow"
    return "green"


def trace(events: list[TeachEvent]) -> MasteryResponse:
    """Runs knowledge tracing over a student's events and returns mastery, readiness and what to
    review.
    """
    state: OrderedDict[str, tuple[float, int]] = OrderedDict()
    for event in sorted(events, key=lambda e: e.time):
        p, n = state.get(event.concept_id, (P_INIT, 0))
        obs = observation(event)
        if obs is not None:
            p, n = update(p, obs), n + 1
        state[event.concept_id] = (p, n)

    concepts = [
        ConceptMastery(concept_id=cid, p_known=round(p, 4), status=status(p), observations=n)
        for cid, (p, n) in state.items()
    ]
    readiness = round(sum(c.p_known for c in concepts) / len(concepts), 4) if concepts else 0.0
    review = [c.concept_id for c in sorted(concepts, key=lambda c: c.p_known) if c.status != "green"]
    return MasteryResponse(concepts=concepts, readiness=readiness, review_next=review)
