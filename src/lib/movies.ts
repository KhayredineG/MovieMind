import { imageUrl, type TmdbGenre, type TmdbMovieDetails, type TmdbMovieSummary } from "./tmdb";

export type Movie = {
  id: number;
  title: string;
  year: string;
  runtime: string;
  rating: string;
  match: number;
  genres: string;
  image: string;
  description: string;
  reason: string;
  keywords: string[];
};

function formatRuntime(minutes: number | undefined): string {
  if (!minutes) return "";
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

function genreNames(ids: number[], genreMap: Map<number, string>): string {
  return ids
    .map((id) => genreMap.get(id))
    .filter(Boolean)
    .join(" / ");
}

export function buildReason(movie: Movie): string {
  const genrePart = movie.genres ? `A ${movie.genres.toLowerCase()} film` : "A film worth your night";
  const tail =
    movie.rating && Number(movie.rating) >= 7.5
      ? ", and audiences clearly agree."
      : " that rewards the right mood.";
  return `${genrePart}${tail}`;
}

export function toMovie(
  summary: TmdbMovieSummary,
  genreMap: Map<number, string>,
): Movie {
  const genres = genreNames(summary.genre_ids ?? [], genreMap);
  const base: Movie = {
    id: summary.id,
    title: summary.title,
    year: (summary.release_date ?? "").slice(0, 4),
    runtime: "",
    rating: (summary.vote_average ?? 0).toFixed(1),
    match: Math.round((summary.vote_average ?? 0) * 10),
    genres,
    image: imageUrl(summary.poster_path, "w500"),
    description: summary.overview ?? "",
    reason: "",
    keywords: [],
  };
  base.reason = buildReason(base);
  return base;
}

export function toMovieFromDetails(details: TmdbMovieDetails): Movie {
  const genres = (details.genres ?? [])
    .map((genre: TmdbGenre) => genre.name)
    .join(" / ");
  const keywords = (details.keywords?.keywords ?? []).map((keyword) => keyword.name);
  const base: Movie = {
    id: details.id,
    title: details.title,
    year: (details.release_date ?? "").slice(0, 4),
    runtime: formatRuntime(details.runtime),
    rating: (details.vote_average ?? 0).toFixed(1),
    match: Math.round((details.vote_average ?? 0) * 10),
    genres,
    image: imageUrl(details.poster_path, "w500"),
    description: details.overview ?? "",
    reason: "",
    keywords,
  };
  base.reason = buildReason(base);
  return base;
}
