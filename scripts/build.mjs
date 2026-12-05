// Build the Observatory into a single self-contained page: dist/index.html.
//
//   node scripts/build.mjs
//
// src/index.html holds the page markup with include markers:
//   /*@inline <path under src/>*/   replaced with that file's text (CSS or JS)
//   /*@json <path under repo>*/     replaced with that JSON file, validated first
// No dependencies: runs on plain Node 18+ locally, in CI and on Vercel.
import { readFileSync, writeFileSync, mkdirSync, cpSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "src");
const DIST = join(ROOT, "dist");

export function build({ write = true } = {}) {
  let html = readFileSync(join(SRC, "index.html"), "utf8");

  html = html.replace(/\/\*@inline ([^*]+)\*\//g, (_, p) => {
    const text = readFileSync(join(SRC, p.trim()), "utf8");
    if (/<\/script/i.test(text) && p.endsWith(".js")) throw new Error(`${p} contains </script>`);
    return text;
  });

  html = html.replace(/\/\*@json ([^*]+)\*\//g, (_, p) => {
    const file = join(ROOT, p.trim());
    const text = readFileSync(file, "utf8");
    JSON.parse(text); // throws with the file's error if invalid
    return text.trim().replace(/<\//g, "<\\/"); // never close the <script> early
  });

  const left = html.match(/\/\*@(inline|json) [^*]+\*\//);
  if (left) throw new Error(`unresolved include: ${left[0]}`);

  if (write) {
    mkdirSync(DIST, { recursive: true });
    writeFileSync(join(DIST, "index.html"), html);
    if (existsSync(join(ROOT, "public"))) cpSync(join(ROOT, "public"), DIST, { recursive: true });
  }
  return html;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const html = build();
  const sig = JSON.parse(readFileSync(join(ROOT, "data", "signals.json"), "utf8"));
  console.log(`dist/index.html written: ${html.length.toLocaleString()} bytes; signals as of ${sig.asof}`);
}
