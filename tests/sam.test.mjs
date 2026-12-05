// The simulator must reproduce the GAMS model (expected values from the
// Python replication in github.com/wnwamalwa/macroeconomic-observatory-kenya).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const K = JSON.parse(readFileSync(new URL("../data/kenya_sam.json", import.meta.url), "utf8"));
const ctx = { globalThis: {} };
vm.runInNewContext(readFileSync(new URL("../src/js/sam.js", import.meta.url), "utf8"), ctx);
const { model } = ctx.globalThis.KSAMcore;
const M = model(K);
const near = (a, b, tol = 1e-3) => assert.ok(Math.abs(a - b) < tol, `${a} vs ${b}`);

test("SAM is balanced", () => {
  K.accounts.forEach((_, i) => {
    const row = K.sam[i].reduce((s, v) => s + v, 0);
    const col = K.sam.reduce((s, r) => s + r[i], 0);
    near(row, col, 0.05);
  });
});

test("multipliers match the GAMS / Python model", () => {
  const exp = { agr: [3.6337, 1.2516, 2.1220, 1.8597], man: [3.1181, 1.5956, 1.3490, 1.1886],
    con: [4.3144, 1.7929, 2.2301, 1.9684], pub: [4.0392, 1.4489, 2.2692, 2.0222] };
  for (const m of M.mult) if (exp[m.id]) {
    const [o, io, g, h] = exp[m.id];
    near(m.output, o, 0.005); near(m.io, io, 0.005); near(m.gdp, g, 0.005); near(m.hh, h, 0.005);
  }
});

test("school-meals scenario matches and leakages add up to the spending", () => {
  const r = M.run(10, K.presets.f4e.shares);
  near(r.output, 36.0002, 0.02); near(r.gdp, 19.3969, 0.02); near(r.hh, 17.0537, 0.02); near(r.tax, 3.1493, 0.01);
  for (const k of Object.keys(K.presets)) {
    const x = M.run(25, K.presets[k].shares);
    near(x.tax + x.savings + x.imports, 25, 1e-6);
    const sh = Object.values(K.presets[k].shares).reduce((s, v) => s + v, 0);
    near(sh, 1, 1e-9);
  }
});
