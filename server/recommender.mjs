/** Node loader for the shared TF-IDF cosine recommender. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { prepareIndex, scoreRecommendations } from "./recommender-core.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const INDEX_PATH = process.env.MOVIEMIND_INDEX || path.join(ROOT, "data", "index.json");

let cached = null;

export function loadIndex() {
  if (!cached) {
    cached = prepareIndex(JSON.parse(fs.readFileSync(INDEX_PATH, "utf8")));
  }
  return cached;
}

export function recommend(params) {
  return scoreRecommendations(loadIndex(), params);
}
