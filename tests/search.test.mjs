import { test } from "node:test";
import assert from "node:assert/strict";
import { matchNames, parseGrep, snippet } from "../mods/files-plus-linux/search.js";

test("name matches rank name-prefix first, then shorter paths", () => {
  const { hits } = matchNames(["src/panel.js", "docs/old-panel.md", "panel.js", "lib/x/panel/y.js"], "panel");
  assert.deepEqual(hits.map(h => h.rel).slice(0, 3), ["panel.js", "lib/x/panel", "src/panel.js"]);
  assert.equal(hits.find(h => h.rel === "lib/x/panel").dir, true);
});

test("grep output groups by file and caps the lines", () => {
  const out = "./a.js:3:foo\nb/c.py:10:foo bar\na.js:7:foo again\nnot a match line";
  const { files, more } = parseGrep(out, 10);
  assert.deepEqual(files.map(f => [f.rel, f.hits.map(h => h.line)]), [["a.js", [3, 7]], ["b/c.py", [10]]]);
  assert.equal(more, false);
  assert.equal(parseGrep(out, 2).more, true);
});

test("long lines are cut around the match", () => {
  const s = snippet("x".repeat(300) + "NEEDLE" + "y".repeat(300), "needle");
  assert.ok(s.startsWith("…") && s.endsWith("…") && s.includes("NEEDLE"));
});
