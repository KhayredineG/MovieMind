/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly TMDB_API_KEY?: string;
  readonly VITE_TMDB_TOKEN?: string;
  readonly TMDB_V3_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
