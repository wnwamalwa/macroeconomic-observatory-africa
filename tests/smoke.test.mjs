// Smoke test: open the built page in headless Chrome, visit every tab and fail
// on any JavaScript error or an empty main panel. Skips if Chrome is missing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdtempSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "../scripts/build.mjs";

export const TABS = ["overview", "shocks", "shock/energy", "shock/energy/transmission", "exposure",
  "transmission", "impact", "scenarios", "policy", "reports", "review", "decisions", "memory",
  "methods", "about", "kenya-sam", "overview"];

function findChrome() {
  const c = [process.env.CHROME_BIN, "google-chrome", "google-chrome-stable", "chromium", "chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].filter(Boolean);
  for (const b of c) {
    try { execFileSync(b, ["--version"], { stdio: "ignore" }); return b; } catch { /* next */ }
  }
  return null;
}

const chrome = findChrome();

test("every tab renders without JavaScript errors", { skip: !chrome && "Chrome not found" }, () => {
  const probe = `<script>window.__errs=[];addEventListener("error",function(e){__errs.push(String(e.message))});</script>`;
  const walk = `<script>(function(){var tabs=${JSON.stringify(TABS)},i=0,empty=[];
    function next(){ if(i>=tabs.length){ var d=document.createElement("pre"); d.id="__smoke";
        d.textContent=JSON.stringify({errs:window.__errs,empty:empty}); document.body.appendChild(d); return; }
      location.hash=tabs[i++]; setTimeout(function(){ var m=document.querySelector("main")||document.body;
        if(!m.textContent.trim()) empty.push(location.hash); next(); },150); }
    addEventListener("load",function(){setTimeout(next,300)}); })();</script>`;
  const html = build({ write: false })
    .replace("<head>", "<head>" + probe)
    .replace("</body>", walk + "</body>");
  const dir = mkdtempSync(join(tmpdir(), "obs-"));
  const file = join(dir, "index.html");
  writeFileSync(file, html);
  const dom = execFileSync(chrome, ["--headless", "--no-sandbox", "--disable-gpu",
    "--virtual-time-budget=15000", "--dump-dom", "file://" + file],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });
  const m = dom.match(/<pre id="__smoke">([\s\S]*?)<\/pre>/);
  assert.ok(m, "the tab walk did not finish");
  const r = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">"));
  assert.deepEqual(r.errs, [], "JavaScript errors: " + r.errs.join(" | "));
  assert.deepEqual(r.empty, [], "empty tabs: " + r.empty.join(", "));
  assert.ok(existsSync(file));
});
