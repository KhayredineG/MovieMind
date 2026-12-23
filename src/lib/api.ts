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

async function getModelResponse(url: string): Promise<ModelResponse> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Recommendation API failed (${response.status})`);
  }
  return (await response.json()) as ModelResponse;
}

export function fetchModelPicks(query: string, limit = 8): Promise<ModelResponse> {
  return getModelResponse(`/api/recommend?query=${encodeURIComponent(query)}&limit=${limit}`);
}

export function fetchSimilarTitles(title: string, limit = 4): Promise<ModelResponse> {
  return getModelResponse(
    `/api/recommend?title=${encodeURIComponent(title)}&mode=similar&limit=${limit}`,
  );
}
