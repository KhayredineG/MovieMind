/** Vercel serverless function exposing the same recommender at /api/recommend. */
import { recommend } from "../server/recommender.mjs";

export default function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "s-maxage=300, stale-while-revalidate=600");
  const params = req.query || {};
  const query = String(params.query || "");
  const title = String(params.title || "");
  if (!query && !title) {
    res.status(400).json({ error: "Provide 'query' or 'title'" });
    return;
  }
  const mode = String(params.mode || "auto");
  const results = recommend({ query, title, mode, limit: String(params.limit || "8") });
  res.status(200).json({
    count: results.length,
    mode: mode === "auto" ? (title ? "similar" : "hybrid") : mode,
    results,
  });
}
