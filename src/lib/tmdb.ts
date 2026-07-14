const API_BASE = "https://api.themoviedb.org/3";
const IMAGE_BASE = "https://image.tmdb.org/t/p";

export const TOKEN = import.meta.env.VITE_TMDB_TOKEN;

function imageUrl(path: string | null | undefined, size: string): string {
  if (!path) return "";
  return `${IMAGE_BASE}/${size}${path}`;
}

async function tmdbFetch<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  if (!TOKEN) {
    throw new Error(
      "Missing TMDB token. Set VITE_TMDB_TOKEN in your .env file or hosting provider.",
    );
  }

  const url = new URL(`${API_BASE}${path}`);
  url.searchParams.set("language", params.language ?? "en-US");
  for (const [key, value] of Object.entries(params)) {
    if (key === "language") continue;
    url.searchParams.set(key, value);
  }

  const response = await fetch(url.toString(), {
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      accept: "application/json",
    },
  });

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error("TMDB rejected the token. Check that VITE_TMDB_TOKEN is valid.");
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
