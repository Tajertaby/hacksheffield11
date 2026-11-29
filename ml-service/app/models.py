"""Request/response models. JSON uses camelCase to match src/shared/contract.ts."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel


class CamelModel(BaseModel):
    """Base model that reads and writes camelCase JSON, to match the TypeScript contract."""
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="ignore")


# ---------- Bandit (personalised analogy hints) ----------

ARM_PATTERN = r"^[^:\s][^:]*:[^:\s][^:]*$"  # "<interest>:<style>", e.g. "football:short"


class BanditPickRequest(CamelModel):
    """Which arms to choose from for a student."""
    user_id: str = Field(min_length=1, max_length=128)
    arms: list[str] = Field(min_length=1, max_length=50)


class ArmStats(CamelModel):
    """What the bandit knows about one arm."""
    arm: str
    successes: int
    failures: int
    mean: float  # posterior mean success rate


class BanditPickResponse(CamelModel):
    """The chosen arm plus the stats behind the choice."""
    arm: str
    stats: list[ArmStats]


class BanditRewardRequest(CamelModel):
    """Whether an arm helped (1) or not (0)."""
    user_id: str = Field(min_length=1, max_length=128)
    arm: str = Field(min_length=3, max_length=100, pattern=ARM_PATTERN)
    reward: Literal[0, 1]


class BanditStatsResponse(CamelModel):
    """Every arm's stats for a student."""
    user_id: str
    stats: list[ArmStats]


# ---------- Mastery (Bayesian Knowledge Tracing) ----------

TeachEventType = Literal[
    "explained",
    "missed_fact",
    "caught_mistake",
    "fell_for_mistake",
    "understood",
    "analogy_shown",
    "escalated",
]


class TeachEvent(CamelModel):
    """One teaching event, as sent by the app."""
    time: str
    concept_id: str = Field(min_length=1)
    event_type: TeachEventType
    score: float = Field(ge=0, le=1)


class MasteryRequest(CamelModel):
    """A student's events to trace."""
    events: list[TeachEvent] = Field(max_length=5000)


class ConceptMastery(CamelModel):
    """How likely the student knows one idea."""
    concept_id: str
    p_known: float
    status: Literal["red", "yellow", "green"]
    observations: int


class MasteryResponse(CamelModel):
    """Per-idea mastery, overall readiness and what to review next."""
    concepts: list[ConceptMastery]
    readiness: float  # mean p_known over concepts, 0..1
    review_next: list[str]  # concept ids, weakest first, only those not green


# ---------- Chapters (auto-timestamped sections) ----------


class TranscriptSegment(CamelModel):
    """A timed piece of the transcript."""
    start: float = Field(ge=0)
    end: float = Field(ge=0)
    text: str = Field(max_length=20_000)


class ChaptersRequest(CamelModel):
    """A transcript to split, optionally into a set number of chapters."""
    transcript: list[TranscriptSegment] = Field(min_length=1, max_length=2000)
    num_chapters: int | None = Field(default=None, ge=1, le=50)


class Chapter(CamelModel):
    """One chapter: its time range, segments and keywords."""
    t_start: float
    t_end: float
    first_segment: int
    last_segment: int
    keywords: list[str]


class ChaptersResponse(CamelModel):
    """The chapters found."""
    chapters: list[Chapter]
