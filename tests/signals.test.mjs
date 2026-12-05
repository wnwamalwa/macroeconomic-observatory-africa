// Enforces the rules for data/signals.json written in README.md (the weekly
// refresh edits only this file, so it gets the strictest checks).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const S = JSON.parse(readFileSync(new URL("../data/signals.json", import.meta.url), "utf8"));
const FROZEN = JSON.parse(readFileSync(new URL("./fixtures/predicted-frozen.json", import.meta.url), "utf8"));
const OUTCOMES = ["pending", "hit", "partial", "false alarm", "missed"];

test("top-level fields are present", () => {
  for (const k of ["asof", "pinkSheet", "brentSpot", "icpac", "events", "warnLog", "changes"]) {
    assert.ok(k in S, `missing ${k}`);
  }
  assert.match(S.asof, /^\d{1,2} [A-Z][a-z]{2} \d{4}$/, "asof should look like '11 Nov 2026'");
});

test("Pink Sheet prices are positive numbers with a source", () => {
  const p = S.pinkSheet;
  for (const c of ["brent", "cocoa", "copper", "wheat", "maize"]) {
    assert.ok(p[c] && typeof p[c].m === "number" && p[c].m > 0, `${c}.m must be a positive number`);
  }
  assert.ok(p.issue && p.url && p.month && p.prevMonth && p.yagoLabel);
  assert.ok(S.brentSpot.value > 0 && S.brentSpot.date && S.brentSpot.src);
});

test("warning log entries follow the resolution rules", () => {
  for (const w of S.warnLog) {
    assert.ok(OUTCOMES.includes(w.outcome), `${w.id}: unknown outcome '${w.outcome}'`);
    assert.ok(w.criterion && w.check && w.issued, `${w.id}: criterion, check and issued are required`);
    if (w.outcome === "pending") {
      assert.equal(w.resolved, "", `${w.id}: pending warnings must not have a resolved date`);
      assert.equal(w.actual, null, `${w.id}: actual is filled only when resolving`);
    } else {
      assert.ok(w.resolved && w.note, `${w.id}: resolved warnings need a resolved date and a note citing evidence`);
      assert.ok(w.leadWeeks != null, `${w.id}: resolved warnings need leadWeeks`);
    }
    if (w.actual) assert.ok(/https?:\/\//.test(w.actual.text), `${w.id}: actual must cite an official source URL`);
  }
});

test("model predictions are frozen and never edited", () => {
  for (const w of S.warnLog) {
    if (FROZEN[w.id]) assert.deepEqual(w.predicted, FROZEN[w.id], `${w.id}: predicted was edited`);
  }
});

test("every refresh is logged in changes", () => {
  assert.ok(S.changes.length > 0);
  for (const c of S.changes) assert.ok(c.date && c.by && c.text, "each change needs date, by and text");
});
