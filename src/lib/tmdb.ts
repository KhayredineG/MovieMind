const API_BASE = "https://api.themoviedb.org/3";
const IMAGE_BASE = "https://image.tmdb.org/t/p";

const V4_TOKEN = import.meta.env.TMDB_API_KEY || import.meta.env.VITE_TMDB_TOKEN || "";
const V3_KEY = import.meta.env.TMDB_V3_KEY || import.meta.env.VITE_TMDB_KEY || "";

type Auth = { type: "v4"; token: string } | { type: "v3"; key: string } | { type: "none" };

function resolveAuth(): Auth {
  if (V4_TOKEN && V4_TOKEN.startsWith("eyJ")) {
    return { type: "v4", token: V4_TOKEN };
  }
  if (V4_TOKEN) {
    return { type: "v3", key: V4_TOKEN };
  }
  if (V3_KEY) {
    return { type: "v3", key: V3_KEY };
  }
  return { type: "none" };
}

export const USING_V4 = resolveAuth().type === "v4";

function imageUrl(path: string | null | undefined, size: string): string {
  if (!path) return "";
  return `${IMAGE_BASE}/${size}${path}`;
}

async function tmdbFetch<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const auth = resolveAuth();
  if (auth.type === "none") {
    throw new Error("TMDB credentials not configured. Model picks still work without TMDB.");
  }
  const url = new URL(`${API_BASE}${path}`);
  url.searchParams.set("language", params.language ?? "en-US");
  if (auth.type === "v3") {
    url.searchParams.set("api_key", auth.key);
  }
  for (const [key, value] of Object.entries(params)) {
    if (key === "language") continue;
    url.searchParams.set(key, value);
  }

  const headers: Record<string, string> = { accept: "application/json" };
  if (auth.type === "v4") {
    headers.Authorization = `Bearer ${auth.token}`;
  }

  const response = await fetch(url.toString(), { headers });

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error("TMDB rejected the credentials. Check your API key or token.");
    }
    throw new Error(`TMDB request failed (${response.status}).`);
  }

  return (await response.json()) as T;
}

export type TmdbGenre = { id: number; name: string };

export type TmdbMovieSummary = {
  id: number;
  title: string;
  release_date: string;
  vote_average: number;
  genre_ids: number[];
  poster_path: string | null;
  overview: string;
  runtime?: number;
  genres?: TmdbGenre[];
  keywords?: { keywords: { id: number; name: string }[] };
};

export type TmdbMovieDetails = TmdbMovieSummary & {
  runtime: number;
  genres: TmdbGenre[];
  keywords: { keywords: { id: number; name: string }[] };
};

type GenreListResponse = { genres: TmdbGenre[] };
type MovieListResponse = { results: TmdbMovieSummary[] };
type MovieDetailsResponse = TmdbMovieDetails;

let genreCache: TmdbGenre[] | null = null;

export async function getGenres(): Promise<TmdbGenre[]> {
  if (genreCache) return genreCache;
  const data = await tmdbFetch<GenreListResponse>("/genre/movie/list");
  genreCache = data.genres;
  return genreCache;
}

export async function searchMovies(query: string, page = "1"): Promise<TmdbMovieSummary[]> {
  const data = await tmdbFetch<MovieListResponse>("/search/movie", {
    query,
    include_adult: "false",
    page,
  });
  return data.results;
}

export async function getPopularMovies(page = "1"): Promise<TmdbMovieSummary[]> {
  const data = await tmdbFetch<MovieListResponse>("/movie/popular", { page });
  return data.results;
}

export async function getMovieDetails(id: number): Promise<TmdbMovieDetails> {
  return tmdbFetch<MovieDetailsResponse>(`/movie/${id}`, {
    append_to_response: "keywords",
  });
}

export { imageUrl };
