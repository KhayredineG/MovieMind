/** Measure real /api/recommend latency and write results/benchmark.json. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import app from "../server/index.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REQUESTS = Number(process.env.BENCH_REQUESTS || 200);

const queries = [
  "smart science fiction thoughtful space",
  "darkly funny crime mystery twist",
  "quiet rainy night drama",
  "animated family adventure",
];
const titles = ["Inception", "The Dark Knight", "Arrival", "Parasite"];

function percentile(sorted, p) {
  const i = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Number(sorted[i].toFixed(3));
}

const server = await new Promise((resolve) => {
  const s = app.listen(0, () => resolve(s));
});
const { port } = server.address();
const base = `http://127.0.0.1:${port}`;
const latencies = [];
const errors = [];

try {
  for (let i = 0; i < REQUESTS; i++) {
    const q = queries[i % queries.length];
    const t = titles[i % titles.length];
    const url = i % 2 === 0
      ? `${base}/api/recommend?query=${encodeURIComponent(q)}&limit=8`
      : `${base}/api/recommend?title=${encodeURIComponent(t)}&mode=similar&limit=8`;
    const start = performance.now();
    try {
      const res = await fetch(url);
      const body = await res.json();
      if (!res.ok || !body.results?.length) errors.push(`${res.status}: ${url}`);
      latencies.push(performance.now() - start);
    } catch (err) {
      errors.push(String(err));
    }
  }
} finally {
  server.close();
  server.closeAllConnections?.();
}

latencies.sort((a, b) => a - b);
const report = {
  measured_at: new Date().toISOString(),
  requests: REQUESTS,
  errors: errors.length,
  endpoint: "GET /api/recommend (Express, local loopback)",
  latency_ms: {
    min: Number(latencies[0].toFixed(3)),
    p50: percentile(latencies, 50),
    p95: percentile(latencies, 95),
    p99: percentile(latencies, 99),
    max: Number(latencies.at(-1).toFixed(3)),
  },
};
const outDir = path.join(ROOT, "results");
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "benchmark.json"), JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report, null, 2));
process.exit(0);
