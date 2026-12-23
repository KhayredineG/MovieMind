"""Sanity checks for the committed MovieLens recommendation index."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent


@pytest.fixture(scope="module")
def index():
    return json.loads((ROOT / "data" / "index.json").read_text(encoding="utf-8"))


@pytest.fixture(scope="module")
def metrics():
    return json.loads((ROOT / "data" / "metrics.json").read_text(encoding="utf-8"))


def test_index_shape(index):
    assert index["meta"]["movies"] == 9742
    assert len(index["movies"]) == 9742
    assert len(index["vectors"]) == 9742
    assert len(index["vocabulary"]) == len(index["idf"])
    assert len(index["popularity"]) == 9742
    assert index["meta"]["vocabulary"] > 5000


def test_metrics_contain_real_evaluation(metrics):
    assert metrics["ratings"] == 100836
    assert metrics["users"] == 610
    ev = metrics["evaluation"]
    assert ev["hybrid"]["evaluated_users"] == 608
    assert 0 < ev["hybrid"]["hit_rate_at_10"] <= 1
    assert ev["hybrid"]["hit_rate_at_10"] >= ev["popularity_baseline"]["hit_rate_at_10"]
    assert 0 < ev["pure_content"]["hit_rate_at_10"] < ev["hybrid"]["hit_rate_at_10"]


def test_benchmark_artifact_exists():
    bench = json.loads((ROOT / "results" / "benchmark.json").read_text(encoding="utf-8"))
    assert bench["requests"] >= 100
    assert bench["errors"] == 0
    assert 0 < bench["latency_ms"]["p95"] < 1000
