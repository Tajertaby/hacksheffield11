"""Auto-chaptering: splits a timestamped transcript into topic sections (TextTiling-style).

1. Turn each transcript segment into a TF-IDF vector.
2. At every gap between segments, compare the text just before with the text just after.
3. Topic shifts show up as dips in similarity. Gaps with the deepest dips become chapter breaks.
Runs fully offline (no API calls). Gemini can then name each chapter from its keywords.
"""

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from .models import Chapter, ChaptersResponse, TranscriptSegment

WINDOW = 2  # segments compared on each side of a gap
MIN_SEGMENTS_PER_CHAPTER = 2
KEYWORDS_PER_CHAPTER = 3


def _depth_scores(sims: np.ndarray) -> np.ndarray:
    """How far each gap's similarity dips below the nearest peaks on its left and right."""
    depths = np.zeros_like(sims)
    for i, s in enumerate(sims):
        left = sims[: i + 1].max()
        right = sims[i:].max()
        depths[i] = (left - s) + (right - s)
    return depths


def _boundaries(depths: np.ndarray, n_segments: int, num_chapters: int | None) -> list[int]:
    """Return gap indices to cut at (gap i sits between segment i and i + 1)."""
    if num_chapters is not None:
        wanted = num_chapters - 1
    else:
        cutoff = depths.mean() + depths.std() / 2
        wanted = int((depths > cutoff).sum())

    chosen: list[int] = []
    for gap in np.argsort(-depths, kind="stable"):
        if len(chosen) >= wanted:
            break
        if depths[gap] <= 0:
            break
        cut = int(gap) + 1  # first segment of the new chapter
        edges = [0, *(c + 1 for c in chosen), n_segments]
        # keep every chapter at least MIN_SEGMENTS_PER_CHAPTER long
        prev = max(e for e in edges if e < cut)
        nxt = min(e for e in edges if e > cut)
        if cut - prev >= MIN_SEGMENTS_PER_CHAPTER and nxt - cut >= MIN_SEGMENTS_PER_CHAPTER:
            chosen.append(int(gap))
    return sorted(chosen)


def _keywords(vectorizer: TfidfVectorizer, texts: list[str]) -> list[str]:
    try:
        scores = vectorizer.transform([" ".join(texts)]).toarray()[0]
    except ValueError:
        return []
    terms = vectorizer.get_feature_names_out()
    top = [terms[i] for i in np.argsort(-scores) if scores[i] > 0]
    return top[:KEYWORDS_PER_CHAPTER]


def chapterize(segments: list[TranscriptSegment], num_chapters: int | None = None) -> ChaptersResponse:
    """Splits a transcript into chapters at the deepest dips in TF-IDF similarity between
    neighbouring segments.
    """
    segments = sorted(segments, key=lambda s: s.start)
    n = len(segments)
    texts = [s.text for s in segments]

    vectorizer = TfidfVectorizer(stop_words="english", ngram_range=(1, 2), sublinear_tf=True)
    try:
        matrix = vectorizer.fit_transform(texts)
    except ValueError:  # no usable words at all
        matrix = None

    cuts: list[int] = []
    if matrix is not None and n >= 2 * MIN_SEGMENTS_PER_CHAPTER and num_chapters != 1:
        sims = np.array(
            [
                cosine_similarity(
                    np.asarray(matrix[max(0, g - WINDOW + 1) : g + 1].sum(axis=0)),
                    np.asarray(matrix[g + 1 : g + 1 + WINDOW].sum(axis=0)),
                )[0, 0]
                for g in range(n - 1)
            ]
        )
        cuts = _boundaries(_depth_scores(sims), n, num_chapters)

    starts = [0, *(c + 1 for c in cuts)]
    ends = [*(c for c in cuts), n - 1]
    chapters = [
        Chapter(
            t_start=segments[a].start,
            t_end=segments[b].end,
            first_segment=a,
            last_segment=b,
            keywords=_keywords(vectorizer, texts[a : b + 1]) if matrix is not None else [],
        )
        for a, b in zip(starts, ends)
    ]
    return ChaptersResponse(chapters=chapters)
