/** Assemble the static GitHub Pages demo in docs/ from dist/ + data/. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const docs = path.join(ROOT, "docs");
fs.mkdirSync(path.join(docs, "data"), { recursive: true });
fs.copyFileSync(path.join(ROOT, "dist", "index.html"), path.join(docs, "index.html"));
fs.copyFileSync(path.join(ROOT, "data", "index.json"), path.join(docs, "data", "index.json"));
console.log("Built docs/index.html and docs/data/index.json");
