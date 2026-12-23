import assert from "node:assert/strict";
import { test } from "node:test";
import app from "../server/index.mjs";
import { loadIndex, recommend } from "../server/recommender.mjs";

test("index loads full MovieLens catalog", () => {
  const idx = loadIndex();
  assert.equal(idx.movies.length, 9742);
  assert.ok(idx.vocabulary.length > 5000);
  assert.equal(idx.popularity.length, idx.movies.length);
});

test("mood query returns ranked cosine-similarity recommendations", () => {
  const results = recommend({ query: "smart science fiction space", limit: 8 });
  assert.equal(results.length, 8);
  for (const r of results) {
    assert.ok(r.similarity >= 0 && r.similarity <= 1);
    assert.ok(r.reason.length > 0);
  }
  for (let i = 1; i < results.length; i++) {
    assert.ok(results[i - 1].score >= results[i].score);
  }
});

test("title seed excludes itself and returns similar films", () => {
  const results = recommend({ title: "Inception", mode: "similar", limit: 5 });
  assert.equal(results.length, 5);
  assert.ok(!results.some((r) => r.title === "Inception"));
  assert.ok(results.every((r) => r.mode === "similar"));
});

test("unknown query returns empty list", () => {
  assert.deepEqual(recommend({ query: "zzzznotarealterm" }), []);
});

test("Express API health and recommend endpoints", async () => {
  const server = await new Promise((r) => {
    const s = app.listen(0, () => r(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const health = await (await fetch(`${base}/api/health`)).json();
    assert.equal(health.status, "ok");
    assert.equal(health.movies, 9742);

    const bad = await fetch(`${base}/api/recommend`);
    assert.equal(bad.status, 400);

    const good = await (await fetch(`${base}/api/recommend?query=crime%20mystery&limit=4`)).json();
    assert.equal(good.count, 4);
    assert.equal(good.mode, "hybrid");
  } finally {
    server.close();
    server.closeAllConnections?.();
  }
});
