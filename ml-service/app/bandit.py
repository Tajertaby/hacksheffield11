"""Thompson-sampling bandit: learns which "<interest>:<style>" hint helps each student.

Each arm has a Beta(1 + successes, 1 + failures) posterior. To pick, sample once from every
arm and take the highest. Arms with little data get explored; arms that work get used more.
Reward = 1 when the student's next score on that concept rises by >= 0.2 (decided by the caller).
"""

import random


def posterior_mean(successes: int, failures: int) -> float:
    """Expected success rate of an arm: the mean of its Beta(1 + successes, 1 + failures) belief."""
    return (1 + successes) / (2 + successes + failures)


def pick_arm(counts: dict[str, tuple[int, int]], rng: random.Random | None = None) -> str:
    """Thompson sampling: draw from each arm's belief and take the best, so untried arms still
    get explored.
    """
    rng = rng or random.Random()
    best_arm, best_draw = None, -1.0
    for arm, (s, f) in counts.items():
        draw = rng.betavariate(1 + s, 1 + f)
        if draw > best_draw:
            best_arm, best_draw = arm, draw
    assert best_arm is not None, "counts must not be empty"
    return best_arm
