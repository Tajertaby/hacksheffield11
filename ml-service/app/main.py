"""Clueless ML service: the machine-learning parts, in Python, beside the Next.js app.

POST /bandit/pick      choose the hint arm ("<interest>:<style>") for a student
POST /bandit/reward    record whether that hint helped (reward 0 or 1)
GET  /bandit/{userId}  arm stats, for the "analogies that work for you" chart
DELETE /users/{userId} delete everything stored for a student (privacy)
POST /mastery          Bayesian Knowledge Tracing over teach events -> mastery + readiness
POST /chapters         split a timestamped transcript into topic chapters
GET  /health

Errors use the planned contract shape: {"error": {"code": ..., "message": ...}}.
"""

import re

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from . import bandit, chapters, mastery
from .models import (
    ARM_PATTERN,
    ArmStats,
    BanditPickRequest,
    BanditPickResponse,
    BanditRewardRequest,
    BanditStatsResponse,
    ChaptersRequest,
    ChaptersResponse,
    MasteryRequest,
    MasteryResponse,
)
from .store import ArmStore

_ARM_RE = re.compile(ARM_PATTERN)


def _stats(counts: dict[str, tuple[int, int]]) -> list[ArmStats]:
    return [
        ArmStats(arm=arm, successes=s, failures=f, mean=round(bandit.posterior_mean(s, f), 4))
        for arm, (s, f) in counts.items()
    ]


def _error(status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(status_code=status, content={"error": {"code": code, "message": message}})


def create_app(store: ArmStore | None = None) -> FastAPI:
    """Builds the FastAPI app; tests pass their own store so they never touch the real SQLite
    file.
    """
    app = FastAPI(title="Clueless ML service", version="0.1.0")
    app.state.store = store or ArmStore()

    @app.exception_handler(RequestValidationError)
    async def _validation(_: Request, exc: RequestValidationError):
        first = exc.errors()[0] if exc.errors() else {}
        where = ".".join(str(p) for p in first.get("loc", []) if p != "body")
        return _error(400, "invalid_request", f"{where}: {first.get('msg', 'invalid input')}")

    @app.exception_handler(HTTPException)
    async def _http(_: Request, exc: HTTPException):
        return _error(exc.status_code, "http_error", str(exc.detail))

    @app.exception_handler(Exception)
    async def _unexpected(_: Request, exc: Exception):
        return _error(500, "internal_error", "Something went wrong in the ML service")

    @app.get("/health")
    def health():
        return {"ok": True}

    @app.post("/bandit/pick", response_model=BanditPickResponse, response_model_by_alias=True)
    def pick(body: BanditPickRequest):
        arms = list(dict.fromkeys(body.arms))  # dedupe, keep order
        bad = [a for a in arms if not _ARM_RE.match(a)]
        if bad:
            return _error(400, "invalid_arm", f'arms must look like "<interest>:<style>": {bad[0]}')
        counts = app.state.store.get(body.user_id, arms)
        return BanditPickResponse(arm=bandit.pick_arm(counts), stats=_stats(counts))

    @app.post("/bandit/reward", status_code=204)
    def reward(body: BanditRewardRequest):
        app.state.store.record(body.user_id, body.arm, body.reward)

    @app.get("/bandit/{user_id}", response_model=BanditStatsResponse, response_model_by_alias=True)
    def stats(user_id: str):
        return BanditStatsResponse(user_id=user_id, stats=_stats(app.state.store.all_for_user(user_id)))

    @app.delete("/users/{user_id}")
    def delete_user(user_id: str):
        return {"deleted": app.state.store.delete_user(user_id)}

    @app.post("/mastery", response_model=MasteryResponse, response_model_by_alias=True)
    def score(body: MasteryRequest):
        return mastery.trace(body.events)

    @app.post("/chapters", response_model=ChaptersResponse, response_model_by_alias=True)
    def split(body: ChaptersRequest):
        bad = next((s for s in body.transcript if s.end < s.start), None)
        if bad:
            return _error(400, "invalid_segment", f"segment ends before it starts at {bad.start}s")
        return chapters.chapterize(body.transcript, body.num_chapters)

    return app


app = create_app()
