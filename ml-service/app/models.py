"""Request/response models. JSON uses camelCase to match src/shared/contract.ts."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel


class CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="ignore")


# ---------- Bandit (personalised analogy hints) ----------

ARM_PATTERN = r"^[^:\s][^:]*:[^:\s][^:]*$"  # "<interest>:<style>", e.g. "football:short"


class BanditPickRequest(CamelModel):
    user_id: str = Field(min_length=1, max_length=128)
    arms: list[str] = Field(min_length=1, max_length=50)


class ArmStats(CamelModel):
    arm: str
    successes: int
    failures: int
    mean: float  # posterior mean success rate


class BanditPickResponse(CamelModel):
    arm: str
    stats: list[ArmStats]


class BanditRewardRequest(CamelModel):
    user_id: str = Field(min_length=1, max_length=128)
    arm: str = Field(min_length=3, max_length=100, pattern=ARM_PATTERN)
    reward: Literal[0, 1]


class BanditStatsResponse(CamelModel):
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
    time: str
    concept_id: str = Field(min_length=1)
    event_type: TeachEventType
    score: float = Field(ge=0, le=1)


class MasteryRequest(CamelModel):
    events: list[TeachEvent] = Field(max_length=5000)


class ConceptMastery(CamelModel):
    concept_id: str
    p_known: float
    status: Literal["red", "yellow", "green"]
    observations: int


class MasteryResponse(CamelModel):
    concepts: list[ConceptMastery]
    readiness: float  # mean p_known over concepts, 0..1
    review_next: list[str]  # concept ids, weakest first, only those not green


# ---------- Chapters (auto-timestamped sections) ----------


class TranscriptSegment(CamelModel):
    start: float = Field(ge=0)
    end: float = Field(ge=0)
    text: str = Field(max_length=20_000)


class ChaptersRequest(CamelModel):
    transcript: list[TranscriptSegment] = Field(min_length=1, max_length=2000)
    num_chapters: int | None = Field(default=None, ge=1, le=50)


class Chapter(CamelModel):
    t_start: float
    t_end: float
    first_segment: int
    last_segment: int
    keywords: list[str]


class ChaptersResponse(CamelModel):
    chapters: list[Chapter]
