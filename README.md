# MovieMind

MovieMind helps you find your next favorite film from the mood, story, or feeling you describe. This is the redesigned front end: a React + Vite + Tailwind single-page app that pulls live movie data from [The Movie Database (TMDB)](https://www.themoviedb.org/).

## How it works

- On load, MovieMind shows a fresh selection of **popular films**.
- Describe a mood or title and it runs a live **TMDB search**, mapping the results into the curated UI.
- Open any film for full details (runtime, rating, overview, keywords).
- Save films to **My list** — persisted in your browser's `localStorage`.

The recommendation is a real TMDB text search (TMDB has no "mood" endpoint), and the "taste match" percentage is derived from each film's `vote_average`.

## Environment setup

The app reads a TMDB **v4 Read Access Token** from `TMDB_API_KEY` (with `VITE_TMDB_TOKEN` as a fallback for local dev).

1. Copy the example file:
   ```bash
   cp .env.example .env
   ```
2. Paste your TMDB v4 Read Access Token into `.env`:
   ```
   TMDB_API_KEY=your_token_here
   ```

On Vercel (or any host), set the variable name `TMDB_API_KEY` in the project's environment settings (the `TMDB_` prefix is exposed to the client via Vite's `envPrefix`). The token is exposed to the browser (standard for a static TMDB demo), so use a **read-only** token.

## Scripts

```bash
npm install      # install dependencies
npm run dev      # local development server
npm run build    # production build (single-file output)
npm run preview  # preview the production build
```

## Project structure

```
src/
  App.tsx          # UI, state, TMDB data flow
  lib/
    tmdb.ts        # TMDB v4 API client
    movies.ts      # mapping TMDB -> app Movie model
  index.css        # design system / styles
  main.tsx         # entry point
```

## Notes

- Built with React 19, Vite 7, Tailwind 4, Framer Motion, and `vite-plugin-singlefile`.
- The saved list is stored locally per browser; it is not synced across devices.
