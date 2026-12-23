"""Build a content-based cosine-similarity recommendation index from MovieLens.

Outputs a compact, portable JSON index consumed by the Express/Vercel API and a
measured evaluation report (leave-one-out Hit Rate@10 / Precision@10).

Dataset: MovieLens ml-latest-small (GroupLens, FHF/Grouplens research license).
"""

from __future__ import annotations

import argparse
import json
import re
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd
from scipy import sparse
from sklearn.feature_extraction.text import TfidfVectorizer

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_RAW = ROOT / "ml" / "data" / "raw" / "ml-latest-small"
DEFAULT_OUT = ROOT / "data"


def build_corpus(movies: pd.DataFrame, tags: pd.DataFrame) -> tuple[list[str], dict[int, list[str]]]:
    """Combine genres + aggregated user tags into one text document per movie."""
    tag_map: dict[int, list[str]] = {}
    if not tags.empty:
        cleaned = tags.copy()
        cleaned["tag"] = cleaned["tag"].astype(str).str.lower().str.replace(r"[^a-z0-9 ]+", " ", regex=True).str.strip()
        counts = cleaned.groupby(["movieId", "tag"]).size().reset_index(name="n")
        for mid, group in counts.sort_values(["movieId", "n"], ascending=[True, False]).groupby("movieId"):
            tag_map[int(mid)] = group["tag"].head(8).tolist()

    docs: list[str] = []
    for row in movies.itertuples(index=False):
        genres = [g.replace("-", " ") for g in str(row.genres).split("|") if g != "(no genres listed)"]
        year = re.search(r"\((\d{4})\)$", str(row.title))
        title = re.sub(r"\s*\(\d{4}\)$", "", str(row.title))
        parts = genres + [title.lower()] + tag_map.get(int(row.movieId), [])
        docs.append(" ".join(parts))
    return docs, tag_map


def evaluate_leave_one_out(
    matrix: sparse.csr_matrix,
    movie_ids: list[int],
    ratings: pd.DataFrame,
    popularity_score: np.ndarray,
    alpha: float = 0.15,
    k: int = 10,
    min_user_ratings: int = 10,
) -> dict[str, float]:
    """Seed each user with their latest highly-rated film; measure retrieval of other liked films.

    alpha=1.0 -> pure content cosine; alpha=0.0 -> popularity/quality baseline.
    """
    id_to_idx = {mid: i for i, mid in enumerate(movie_ids)}
    liked = ratings[ratings["rating"] >= 4.0].sort_values(["userId", "timestamp"])
    hits = precision_sum = evaluated = 0.0

    for _, group in liked.groupby("userId"):
        if len(group) < 2:
            continue
        user_all = ratings[ratings["userId"] == group["userId"].iloc[0]]
        if len(user_all) < min_user_ratings:
            continue
        seed_idx = id_to_idx.get(int(group["movieId"].iloc[-1]))
        if seed_idx is None:
            continue
        relevant = {id_to_idx[int(m)] for m in group["movieId"].iloc[:-1] if int(m) in id_to_idx}
        if not relevant:
            continue
        sims = (matrix @ matrix[seed_idx].T).toarray().ravel()
        score = alpha * sims + (1 - alpha) * popularity_score
        score[seed_idx] = -1.0
        top = np.argpartition(-score, min(k, len(score) - 1))[:k]
        found = len(relevant.intersection(top.tolist()))
        hits += int(found > 0)
        precision_sum += found / k
        evaluated += 1

    return {
        "evaluated_users": int(evaluated),
        "hit_rate_at_10": round(hits / evaluated, 4) if evaluated else 0.0,
        "precision_at_10": round(precision_sum / evaluated, 4) if evaluated else 0.0,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--raw-dir", type=Path, default=DEFAULT_RAW)
    parser.add_argument("--out-dir", type=Path, default=DEFAULT_OUT)
    args = parser.parse_args()

    movies = pd.read_csv(args.raw_dir / "movies.csv")
    tags = pd.read_csv(args.raw_dir / "tags.csv")
    ratings = pd.read_csv(args.raw_dir / "ratings.csv")

    stats = ratings.groupby("movieId")["rating"].agg(["mean", "count"]).reset_index()
    movies = movies.merge(stats, on="movieId", how="left")
    movies["mean"] = movies["mean"].fillna(0.0)
    movies["count"] = movies["count"].fillna(0).astype(int)

    docs, tag_map = build_corpus(movies, tags)
    vectorizer = TfidfVectorizer(ngram_range=(1, 2), min_df=2, sublinear_tf=True, stop_words="english")
    matrix = vectorizer.fit_transform(docs).tocsr()
    vocab = vectorizer.get_feature_names_out().tolist()
    idf = vectorizer.idf_.tolist()

    catalog: list[dict[str, object]] = []
    vectors: list[list[list[object]]] = []
    for row, doc_vec in zip(movies.itertuples(index=False), matrix):
        mid = int(row.movieId)
        year_match = re.search(r"\((\d{4})\)$", str(row.title))
        catalog.append(
            {
                "id": mid,
                "title": re.sub(r"\s*\(\d{4}\)$", "", str(row.title)),
                "year": int(year_match.group(1)) if year_match else None,
                "genres": [g for g in str(row.genres).split("|") if g != "(no genres listed)"],
                "avgRating": round(float(row.mean), 2),
                "ratingCount": int(row.count),
                "tags": tag_map.get(mid, [])[:8],
            }
        )
        start, end = doc_vec.indptr[0], doc_vec.indptr[1]
        vectors.append(
            [[int(doc_vec.indices[j]), round(float(doc_vec.data[j]), 5)] for j in range(start, end)]
        )

    popularity = np.array([m["ratingCount"] for m in catalog], dtype=float)
    log_pop = np.log1p(popularity) / np.log1p(popularity.max())
    quality = np.array([m["avgRating"] for m in catalog], dtype=float) / 10.0
    popularity_score = 0.7 * log_pop + 0.3 * quality

    movie_ids = [m["id"] for m in catalog]
    eval_purity = evaluate_leave_one_out(matrix, movie_ids, ratings, popularity_score, alpha=1.0)
    eval_hybrid = evaluate_leave_one_out(matrix, movie_ids, ratings, popularity_score, alpha=0.15)
    eval_baseline = evaluate_leave_one_out(matrix, movie_ids, ratings, popularity_score, alpha=0.0)

    index = {
        "meta": {
            "dataset": "MovieLens ml-latest-small (GroupLens)",
            "movies": len(catalog),
            "vocabulary": len(vocab),
            "avgNonzeros": round(float(np.mean([len(v) for v in vectors])), 2),
        },
        "vocabulary": vocab,
        "idf": [round(float(x), 5) for x in idf],
        "popularity": [round(float(x), 5) for x in popularity_score],
        "movies": catalog,
        "vectors": vectors,
    }
    args.out_dir.mkdir(parents=True, exist_ok=True)
    (args.out_dir / "index.json").write_text(json.dumps(index, separators=(",", ":")), encoding="utf-8")

    metrics = {
        "built_at": datetime.now(timezone.utc).isoformat(),
        "dataset": "MovieLens ml-latest-small (100,836 ratings, 9,742 movies, 610 users)",
        "method": "TF-IDF (genres + title + tags, 1-2 grams, sublinear TF, English stop words) + L2-normalized cosine similarity; leave-one-out evaluation on users with >=10 ratings, seed = most recent rating >= 4.0, relevant = other ratings >= 4.0; hybrid = 0.15*cosine + 0.85*(0.7*log_popularity + 0.3*quality)",
        "movies": len(catalog),
        "vocabulary": len(vocab),
        "ratings": int(len(ratings)),
        "users": int(ratings["userId"].nunique()),
        "evaluation": {
            "pure_content": eval_purity,
            "hybrid": eval_hybrid,
            "popularity_baseline": eval_baseline,
        },
        "index_bytes": (args.out_dir / "index.json").stat().st_size,
    }
    (args.out_dir / "metrics.json").write_text(json.dumps(metrics, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(metrics, indent=2))


if __name__ == "__main__":
    main()
