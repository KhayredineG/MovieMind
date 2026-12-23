import { FormEvent, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowDown,
  ArrowRight,
  Bookmark,
  Check,
  Clock3,
  Play,
  Search,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import { getGenres, getMovieDetails, getPopularMovies, searchMovies } from "./lib/tmdb";
import { toMovie, toMovieFromDetails, type Movie } from "./lib/movies";
import { fetchModelPicks, type ModelPick } from "./lib/api";

const HERO_IMAGE =
  "https://images.pexels.com/photos/7991148/pexels-photo-7991148.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1200&w=2200";

const SAVED_KEY = "moviemind:saved";

const HAS_TMDB = Boolean(
  import.meta.env.TMDB_API_KEY ||
    import.meta.env.VITE_TMDB_TOKEN ||
    import.meta.env.TMDB_V3_KEY ||
    import.meta.env.VITE_TMDB_KEY,
);

const examplePrompts = [
  "Smart sci-fi, not too bleak",
  "A quiet film for a rainy night",
  "Darkly funny with a twist",
];

function loadSaved(): Movie[] {
  try {
    const raw = localStorage.getItem(SAVED_KEY);
    return raw ? (JSON.parse(raw) as Movie[]) : [];
  } catch {
    return [];
  }
}

function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <span />
      <span />
      <span />
    </span>
  );
}

export default function App() {
  const [query, setQuery] = useState("");
  const [activePrompt, setActivePrompt] = useState("");
  const [recommendations, setRecommendations] = useState<Movie[]>([]);
  const [savedMovies, setSavedMovies] = useState<Movie[]>(loadSaved);
  const [selectedMovie, setSelectedMovie] = useState<Movie | null>(null);
  const [loading, setLoading] = useState(true);
  const [listMode, setListMode] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [genreMap, setGenreMap] = useState<Map<number, string>>(new Map());
  const [modelPicks, setModelPicks] = useState<ModelPick[]>([]);
  const [modelPrompt, setModelPrompt] = useState("smart, character-driven drama");
  const [modelError, setModelError] = useState<string | null>(null);

  const savedIds = useMemo(() => new Set(savedMovies.map((movie) => movie.id)), [savedMovies]);

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify(savedMovies));
    } catch {
      /* storage unavailable */
    }
  }, [savedMovies]);

  useEffect(() => {
    if (!HAS_TMDB) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const [genres, popular] = await Promise.all([getGenres(), getPopularMovies()]);
        if (cancelled) return;
        const map = new Map(genres.map((genre) => [genre.id, genre.name]));
        setGenreMap(map);
        setRecommendations(popular.map((movie) => toMovie(movie, map)).filter((movie) => movie.image));
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Something went wrong.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchModelPicks("smart, character-driven drama")
      .then((model) => {
        if (!cancelled) {
          setModelPicks(model.results);
          setModelError(null);
        }
      })
      .catch(() => {
        if (!cancelled) setModelError("The similarity model is unavailable right now.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelectedMovie(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const ensureGenres = async (): Promise<Map<number, string>> => {
    if (genreMap.size > 0) return genreMap;
    const genres = await getGenres();
    const map = new Map(genres.map((genre) => [genre.id, genre.name]));
    setGenreMap(map);
    return map;
  };

  const scrollToResults = () => {
    document.getElementById("recommendations")?.scrollIntoView({ behavior: "smooth" });
  };

  const fetchRecommendations = async (prompt: string) => {
    setLoading(true);
    setListMode(false);
    setActivePrompt(prompt);
    scrollToResults();
    try {
      const model = await fetchModelPicks(prompt).catch(() => null);
      if (model) {
        setModelPicks(model.results);
        setModelPrompt(prompt);
        setModelError(null);
      } else {
        setModelError("The similarity model is unavailable right now.");
      }
      if (!HAS_TMDB) {
        setRecommendations([]);
        setError(null);
      } else {
        try {
          const map = await ensureGenres();
          const results = await searchMovies(prompt);
          setRecommendations(results.map((movie) => toMovie(movie, map)).filter((movie) => movie.image));
          setError(null);
        } catch (err) {
          setRecommendations([]);
          setError(err instanceof Error ? err.message : "TMDB search failed.");
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed.");
    } finally {
      setLoading(false);
    }
  };

  const submitQuery = (event: FormEvent) => {
    event.preventDefault();
    const prompt = query.trim() || "Something unforgettable for tonight";
    fetchRecommendations(prompt);
  };

  const runExample = (prompt: string) => {
    setQuery(prompt);
    fetchRecommendations(prompt);
  };

  const toggleSaved = (movie: Movie) => {
    setSavedMovies((current) =>
      current.some((item) => item.id === movie.id)
        ? current.filter((item) => item.id !== movie.id)
        : [...current, movie],
    );
  };

  const showSaved = () => {
    setListMode(true);
    scrollToResults();
  };

  const openDetails = async (movie: Movie) => {
    setSelectedMovie(movie);
    try {
      const details = await getMovieDetails(movie.id);
      setSelectedMovie((prev) => (prev && prev.id === movie.id ? toMovieFromDetails(details) : prev));
    } catch {
      /* keep the summary view if details fail */
    }
  };

  const visibleMovies = listMode ? savedMovies : recommendations;

  return (
    <main className="min-h-screen overflow-hidden bg-[#f3f0e8] text-[#171714]">
      <section className="hero-shell" id="top">
        <motion.img
          src={HERO_IMAGE}
          alt="A moviegoer watching a film in a dark cinema"
          className="hero-image"
          initial={{ scale: 1.08 }}
          animate={{ scale: 1 }}
          transition={{ duration: 2.2, ease: [0.22, 1, 0.36, 1] }}
        />
        <div className="hero-shade" />

        <motion.header
          className="hero-nav"
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.15 }}
        >
          <a href="#top" className="nav-logo" aria-label="MovieMind home">
            <BrandMark />
            MovieMind
          </a>
          <nav aria-label="Main navigation">
            <button
              type="button"
              onClick={() => {
                setListMode(false);
                scrollToResults();
              }}
            >
              Discover
            </button>
            <a href="#how-it-works">How it works</a>
            <button type="button" onClick={showSaved} className="saved-nav">
              My list
              {savedMovies.length > 0 && <span>{savedMovies.length}</span>}
            </button>
          </nav>
        </motion.header>

        <div className="hero-content">
          <motion.p
            className="hero-kicker"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.35 }}
          >
            Your personal film intelligence
          </motion.p>
          <motion.h1
            initial={{ opacity: 0, y: 35 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.9, delay: 0.42, ease: [0.22, 1, 0.36, 1] }}
          >
            <span>Movie</span>
            <span className="mind-line">Mind.</span>
          </motion.h1>
          <motion.div
            className="hero-action-row"
            initial={{ opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.62 }}
          >
            <p>
              Your taste is hard to explain.
              <br />
              MovieMind gets it.
            </p>
            <div className="search-area">
              <form className="search-form" onSubmit={submitQuery}>
                <Sparkles size={19} strokeWidth={1.7} aria-hidden="true" />
                <label htmlFor="movie-query" className="sr-only">
                  Describe what you want to watch
                </label>
                <input
                  id="movie-query"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Describe your perfect movie tonight..."
                  autoComplete="off"
                />
                <button type="submit" aria-label="Find movie recommendations">
                  <Search size={20} strokeWidth={2} />
                </button>
              </form>
              <div className="prompt-examples" aria-label="Example searches">
                {examplePrompts.map((prompt) => (
                  <button key={prompt} type="button" onClick={() => runExample(prompt)}>
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        </div>

        <a href="#recommendations" className="scroll-cue" aria-label="Scroll to recommendations">
          <ArrowDown size={18} />
        </a>
      </section>

      <section className="recommendations-section" id="recommendations">
        <div className="section-heading">
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.5 }}
            transition={{ duration: 0.65 }}
          >
            <p className="section-index">01 / YOUR NEXT WATCH</p>
            <h2>
              {listMode
                ? "Your saved films"
                : activePrompt
                  ? "Made for this mood"
                  : "Tonight's cut"}
            </h2>
          </motion.div>
          <p className="section-copy">
            {error
              ? error
              : !HAS_TMDB && !listMode
                ? "Live TMDB posters are optional. Add TMDB_API_KEY to enable them — the cosine-similarity engine below works offline."
                : listMode
                  ? savedMovies.length > 0
                    ? "The films you wanted to remember, all in one place."
                    : "Your list is waiting for its first great film."
                  : activePrompt
                    ? `Our read on: "${activePrompt}"`
                    : "A fresh selection of films chosen for their story, atmosphere, and ability to stay with you."}
          </p>
        </div>

        {!HAS_TMDB && !listMode && !error ? (
          <div className="tmdb-notice">
            <Sparkles size={26} strokeWidth={1.4} aria-hidden="true" />
            <h3>Model-powered discovery, no API key needed</h3>
            <p>
              Describe a mood above to re-rank 9,742 MovieLens films with TF-IDF cosine similarity.
              Set <code>TMDB_API_KEY</code> to add live posters and TMDB search.
            </p>
            <button
              type="button"
              className="text-link-button"
              onClick={() => document.getElementById("model-picks")?.scrollIntoView({ behavior: "smooth" })}
            >
              See model picks <ArrowRight size={16} />
            </button>
          </div>
        ) : error ? (
          <div className="empty-list">
            <X size={28} strokeWidth={1.4} />
            <h3>We hit a snag</h3>
            <p>{error}</p>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setListMode(false);
                setActivePrompt("");
                setLoading(true);
                getPopularMovies()
                  .then((popular) =>
                    setRecommendations(
                      popular.map((movie) => toMovie(movie, genreMap)).filter((movie) => movie.image),
                    ),
                  )
                  .catch(() => setError("Could not reach TMDB. Please try again."))
                  .finally(() => setLoading(false));
              }}
              className="text-link-button"
            >
              Try again <ArrowRight size={16} />
            </button>
          </div>
        ) : (
          <AnimatePresence mode="wait">
            {loading ? (
              <motion.div
                key="loader"
                className="recommendation-loader"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                <span className="loader-orbit">
                  <Sparkles size={20} />
                </span>
                <p>Reading the room...</p>
              </motion.div>
            ) : visibleMovies.length > 0 ? (
              <motion.div
                key={listMode ? "saved" : activePrompt || "default"}
                className="movie-grid"
                initial="hidden"
                animate="show"
                variants={{
                  hidden: {},
                  show: { transition: { staggerChildren: 0.11 } },
                }}
              >
                {visibleMovies.map((movie, index) => (
                  <motion.article
                    className="movie-item"
                    key={movie.id}
                    variants={{
                      hidden: { opacity: 0, y: 28 },
                      show: { opacity: 1, y: 0, transition: { duration: 0.65 } },
                    }}
                  >
                    <button
                      type="button"
                      className="poster-button"
                      onClick={() => openDetails(movie)}
                      aria-label={`View details for ${movie.title}`}
                    >
                      <img src={movie.image} alt={`${movie.title} poster`} />
                      <span className="poster-wash" />
                      <span className="match-score">TMDB {movie.rating}/10</span>
                      <span className="poster-play">
                        <Play size={17} fill="currentColor" />
                      </span>
                    </button>
                    <div className="movie-title-row">
                      <div>
                        <p className="movie-number">0{index + 1}</p>
                        <h3>{movie.title}</h3>
                        <p>
                          {movie.year} &nbsp; {movie.genres}
                        </p>
                      </div>
                      <button
                        type="button"
                        className={`save-button ${savedIds.has(movie.id) ? "is-saved" : ""}`}
                        onClick={() => toggleSaved(movie)}
                        aria-label={
                          savedIds.has(movie.id)
                            ? `Remove ${movie.title} from list`
                            : `Save ${movie.title}`
                        }
                      >
                        {savedIds.has(movie.id) ? <Check size={18} /> : <Bookmark size={18} />}
                      </button>
                    </div>
                  </motion.article>
                ))}
              </motion.div>
            ) : (
              <motion.div
                key="empty"
                className="empty-list"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
              >
                <Bookmark size={28} strokeWidth={1.4} />
                <h3>No films saved yet</h3>
                <p>Save a recommendation and it will be waiting here.</p>
                <button
                  type="button"
                  onClick={() => setListMode(false)}
                  className="text-link-button"
                >
                  Explore tonight's picks <ArrowRight size={16} />
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        )}
      </section>

      <section className="model-section" id="model-picks">
        <div className="section-heading">
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.5 }}
            transition={{ duration: 0.65 }}
          >
            <p className="section-index">02 / COSINE SIMILARITY ENGINE</p>
            <h2>Model picks</h2>
          </motion.div>
          <p className="section-copy">
            {modelError
              ? modelError
              : `TF-IDF + cosine similarity over 9,742 MovieLens films, ranked for "${modelPrompt}". Score blends content similarity (15%) with a popularity/quality prior (85%); the raw cosine score is shown per film (low values are expected for mood queries).`}
          </p>
        </div>
        {modelPicks.length > 0 && !modelError && (
          <motion.div
            className="model-grid"
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, amount: 0.2 }}
            variants={{ hidden: {}, show: { transition: { staggerChildren: 0.06 } } }}
          >
            {modelPicks.map((pick, index) => (
              <motion.article
                className="model-card"
                key={pick.id}
                variants={{
                  hidden: { opacity: 0, y: 18 },
                  show: { opacity: 1, y: 0, transition: { duration: 0.5 } },
                }}
              >
                <div className="model-card-top">
                  <span className="model-rank">0{index + 1}</span>
                  <span className="model-similarity">cosine {pick.similarity.toFixed(3)}</span>
                </div>
                <h3>{pick.title}</h3>
                <p className="model-meta">
                  {pick.year} · {pick.genres.slice(0, 3).join(" / ")} · MovieLens {pick.avgRating.toFixed(1)}/10
                </p>
                <p className="model-reason">
                  <Sparkles size={13} aria-hidden="true" /> {pick.reason}
                </p>
              </motion.article>
            ))}
          </motion.div>
        )}
      </section>

      <section className="how-section" id="how-it-works">
        <div className="how-intro">
          <motion.p
            className="section-index light"
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
          >
            03 / HOW IT WORKS
          </motion.p>
          <motion.h2
            initial={{ opacity: 0, y: 25 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.5 }}
            transition={{ duration: 0.7 }}
          >
            Less scrolling.
            <br />
            More watching.
          </motion.h2>
          <p>
            No genre maze. No endless rows. Just describe the feeling and let MovieMind pull from
            thousands of real films.
          </p>
        </div>
        <div className="steps-grid">
          {[
            ["01", "Say it naturally", "Describe the mood, a title you loved, or the themes you want tonight."],
            ["02", "Score with TF-IDF + cosine", "An Express API ranks 9,742 MovieLens films by cosine similarity over genres, titles and tags, blended with a popularity/quality prior."],
            ["03", "Enrich with TMDB", "Live TMDB search adds posters and metadata, while model picks explain which features matched."],
          ].map(([number, title, copy], index) => (
            <motion.div
              className="step-item"
              key={number}
              initial={{ opacity: 0, y: 22 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.5 }}
              transition={{ duration: 0.6, delay: index * 0.12 }}
            >
              <span>{number}</span>
              <h3>{title}</h3>
              <p>{copy}</p>
            </motion.div>
          ))}
        </div>
      </section>

      <section className="closing-section">
        <img
          src="https://images.pexels.com/photos/7991318/pexels-photo-7991318.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=900&w=1800"
          alt="Friends watching a movie together in a cinema"
        />
        <div className="closing-shade" />
        <motion.div
          className="closing-content"
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.5 }}
          transition={{ duration: 0.75 }}
        >
          <p>Ready when you are</p>
          <h2>
            Find the film
            <br />
            you will talk about tomorrow.
          </h2>
          <button
            type="button"
            onClick={() => {
              document.getElementById("top")?.scrollIntoView({ behavior: "smooth" });
              window.setTimeout(() => document.getElementById("movie-query")?.focus(), 450);
            }}
          >
            Start discovering <ArrowRight size={18} />
          </button>
        </motion.div>
      </section>

      <footer>
        <a href="#top" className="footer-brand">
          <BrandMark /> MovieMind
        </a>
        <p>Good films. Better nights.</p>
        <p className="copyright">2026 MovieMind</p>
      </footer>

      <AnimatePresence>
        {selectedMovie && (
          <motion.div
            className="modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setSelectedMovie(null);
            }}
          >
            <motion.div
              className="movie-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="movie-modal-title"
              initial={{ opacity: 0, y: 32, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.98 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            >
              <button
                className="modal-close"
                type="button"
                onClick={() => setSelectedMovie(null)}
                aria-label="Close details"
              >
                <X size={19} />
              </button>
              <div className="modal-poster">
                <img src={selectedMovie.image} alt="" />
              </div>
              <div className="modal-copy">
                <p className="modal-match">
                  <Sparkles size={14} /> TMDB rating {selectedMovie.rating}/10
                </p>
                <h2 id="movie-modal-title">{selectedMovie.title}</h2>
                <div className="movie-meta">
                  <span>{selectedMovie.year}</span>
                  {selectedMovie.runtime && (
                    <span>
                      <Clock3 size={14} /> {selectedMovie.runtime}
                    </span>
                  )}
                  <span>
                    <Star size={14} fill="currentColor" /> {selectedMovie.rating}
                  </span>
                </div>
                <p className="modal-description">{selectedMovie.description}</p>
                <div className="why-match">
                  <p>WHY IT MATCHES</p>
                  <span>{selectedMovie.reason}</span>
                </div>
                <button
                  className={`modal-save ${savedIds.has(selectedMovie.id) ? "is-saved" : ""}`}
                  type="button"
                  onClick={() => toggleSaved(selectedMovie)}
                >
                  {savedIds.has(selectedMovie.id) ? <Check size={18} /> : <Bookmark size={18} />}
                  {savedIds.has(selectedMovie.id) ? "Saved to my list" : "Save to my list"}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
