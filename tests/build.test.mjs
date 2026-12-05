import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "../scripts/build.mjs";

test("build resolves every include and embeds valid data", () => {
  const html = build({ write: false });
  assert.ok(!/\/\*@(inline|json)/.test(html), "unresolved include marker");
  const between = (a, b) => {
    const i = html.indexOf(a);
    assert.ok(i >= 0, `${a} not found`);
    return html.slice(i + a.length, html.indexOf(b, i));
  };
  JSON.parse(between("var DATA=", ";var MAP="));
  JSON.parse(between("var MAP=", ";var SIGNALS="));
  JSON.parse(between("var SIGNALS=", ";var KSAM=").replace(/<\\\//g, "</"));
  JSON.parse(between("var KSAM=", ";</script>"));
  assert.ok(html.startsWith("<!doctype html>"));
  assert.ok(html.includes("Macroeconomic Observatory – Africa"));
});

test("country data covers all 54 African countries", () => {
  const html = build({ write: false });
  const data = JSON.parse(html.match(/var DATA=([\s\S]*?);var MAP=/)[1]);
  const list = Array.isArray(data) ? data : (data.countries ?? Object.values(data).find(Array.isArray));
  assert.ok(Array.isArray(list), "could not find the country list in data/countries.json");
  assert.equal(list.length, 54);
});
