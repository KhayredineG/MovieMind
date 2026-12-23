/** Express REST API wrapping the content-based recommender. */
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { loadIndex, recommend } from "./recommender.mjs";

const app = express();
const port = Number(process.env.PORT || 3001);

app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

app.get("/api/health", (req, res) => {
  const idx = loadIndex();
  res.json({ status: "ok", movies: idx.movies.length, vocabulary: idx.vocabulary.length });
});

app.get("/api/recommend", (req, res) => {
  const { query = "", title = "", mode = "auto", limit = "8" } = req.query;
  if (!query && !title) {
    return res.status(400).json({ error: "Provide 'query' or 'title'" });
  }
  const results = recommend({
    query: String(query),
    title: String(title),
    mode: String(mode),
    limit: String(limit),
  });
  res.json({ count: results.length, mode: mode === "auto" ? (title ? "similar" : "hybrid") : mode, results });
});

const invokedDirectly =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  app.listen(port, () => console.log(`MovieMind API listening on http://localhost:${port}`));
}

export default app;
