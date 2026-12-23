/** Content-based TF-IDF cosine similarity recommender over the MovieLens index. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const INDEX_PATH = process.env.MOVIEMIND_INDEX || path.join(ROOT, "data", "index.json");

const STOPWORDS = new Set(
  ("a about above after again against all am an and any are as at be because been before being below between both but by " +
   "can could did do does doing down during each few for from further had has have having he her here hers herself him himself " +
   "his how i if in into is it its itself just me more most my myself no nor not of off on once only or other ought our ours " +
   "ourselves out over own same she should so some such than that the their theirs them themselves then there these they this " +
   "those through to too under until up very was we were what when where which while who whom why will with you your yours " +
   "yourself yourselves film movie movies feel feeling like want something tonight good quiet dark smart funny bleak rainy").split(" ")
);

let cached = null;

export function loadIndex() {
  if (cached) return cached;
  const index = JSON.parse(fs.readFileSync(INDEX_PATH, "utf8"));
  const vocabMap = new Map(index.vocabulary.map((term, i) => [term, i]));
  const titleMap = new Map(
    index.movies.map((m, i) => [m.title.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").trim(), i])
  );
  cached = { ...index, vocabMap, titleMap };
  return cached;
}

function tokenize(text) {
  const words = String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOPWORDS.has(w));
  const grams = [...words];
  for (let i = 0; i < words.length - 1; i++) grams.push(`${words[i]} ${words[i + 1]}`);
  return grams;
}

function queryVector(query, idx) {
  const counts = new Map();
  for (const gram of tokenize(query)) {
    const termIdx = idx.vocabMap.get(gram);
    if (termIdx !== undefined) counts.set(termIdx, (counts.get(termIdx) || 0) + 1);
  }
  const entries = [];
  let normSq = 0;
  for (const [termIdx, tf] of counts) {
    const w = (1 + Math.log(tf)) * idx.idf[termIdx];
    entries.push([termIdx, w]);
    normSq += w * w;
  }
  const norm = Math.sqrt(normSq) || 1;
  return entries.map(([i, w]) => [i, w / norm]);
}

function dot(sparseA, sparseB) {
  let sum = 0;
  let i = 0;
  let j = 0;
  while (i < sparseA.length && j < sparseB.length) {
    const a = sparseA[i];
    const b = sparseB[j];
    if (a[0] === b[0]) {
      sum += a[1] * b[1];
      i++;
      j++;
    } else if (a[0] < b[0]) i++;
    else j++;
  }
  return sum;
}

export function recommend({ query = "", title = "", mode = "hybrid", limit = 8 } = {}) {
  const idx = loadIndex();
  const n = Math.max(1, Math.min(50, Number(limit) || 8));
  let qVec;
  let seedIdx = -1;

  if (title) {
    const key = title.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").trim();
    seedIdx = idx.titleMap.get(key) ?? idx.movies.findIndex((m) => m.title.toLowerCase().includes(key));
    if (seedIdx < 0) return [];
    qVec = idx.vectors[seedIdx];
    if (!mode || mode === "auto") mode = "similar";
  } else if (query) {
    qVec = queryVector(query, idx);
    if (!qVec.length) return [];
    if (!mode || mode === "auto") mode = "hybrid";
  } else {
    return [];
  }

  const alpha = mode === "similar" ? 1.0 : 0.15;
  const qTerms = new Map(qVec);
  const scored = [];

  for (let i = 0; i < idx.movies.length; i++) {
    if (i === seedIdx) continue;
    const cosine = dot(qVec, idx.vectors[i]);
    const score = alpha * cosine + (1 - alpha) * idx.popularity[i];
    const matches = [];
    for (const [termIdx, weight] of idx.vectors[i]) {
      if (qTerms.has(termIdx)) matches.push([termIdx, weight * qTerms.get(termIdx)]);
    }
    matches.sort((a, b) => b[1] - a[1]);
    const reason = matches
      .slice(0, 3)
      .map(([termIdx]) => idx.vocabulary[termIdx])
      .join(" · ");
    scored.push({
      ...idx.movies[i],
      similarity: Number(cosine.toFixed(4)),
      score: Number(score.toFixed(4)),
      mode,
      reason: reason || "Catalog match",
    });
  }

  scored.sort((a, b) => b.score - a.score || b.similarity - a.similarity);
  return scored.slice(0, n);
}
