export type ModelPick = {
  id: number;
  title: string;
  year: number | null;
  genres: string[];
  avgRating: number;
  ratingCount: number;
  tags: string[];
  similarity: number;
  score: number;
  mode: string;
  reason: string;
};

export type ModelResponse = {
  count: number;
  mode: string;
  results: ModelPick[];
};

let browserIndexPromise: Promise<unknown> | null = null;

async function recommendInBrowser(params: { query?: string; title?: string; mode: string; limit: number }): Promise<ModelResponse> {
  if (!browserIndexPromise) {
    browserIndexPromise = Promise.all([
      fetch("./data/index.json").then((r) => {
        if (!r.ok) throw new Error("Index unavailable");
        return r.json();
      }),
      import("../../server/recommender-core.mjs"),
    ]).then(([data, core]) => core.prepareIndex(data));
  }
  const idx = await browserIndexPromise;
  const mod = await import("../../server/recommender-core.mjs");
  const results = mod.scoreRecommendations(idx, params) as ModelPick[];
  return {
    count: results.length,
    mode: params.title && params.mode === "auto" ? "similar" : params.mode === "auto" ? "hybrid" : params.mode,
    results,
  };
}

async function getModelResponse(params: { query?: string; title?: string; mode: string; limit: number }): Promise<ModelResponse> {
  const qs = new URLSearchParams();
  if (params.query) qs.set("query", params.query);
  if (params.title) qs.set("title", params.title);
  qs.set("mode", params.mode);
  qs.set("limit", String(params.limit));
  try {
    const response = await fetch(`api/recommend?${qs.toString()}`);
    if (response.ok) return (await response.json()) as ModelResponse;
  } catch {
    // fall through to browser-side model (GitHub Pages / static hosting)
  }
  return recommendInBrowser(params);
}

export function fetchModelPicks(query: string, limit = 8): Promise<ModelResponse> {
  return getModelResponse({ query, mode: "auto", limit });
}

export function fetchSimilarTitles(title: string, limit = 4): Promise<ModelResponse> {
  return getModelResponse({ title, mode: "similar", limit });
}
