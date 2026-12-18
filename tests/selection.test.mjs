import { test } from "node:test";
import assert from "node:assert/strict";
import * as s from "../mods/files-plus-linux/selection.js";

const order = ["a", "b", "c", "d", "e"];
const items = (sel) => [...sel.items].sort();

test("a plain click selects one row", () => {
  const sel = s.click(s.only("a"), "c", order);
  assert.deepEqual(items(sel), ["c"]);
  assert.equal(sel.anchor, "c");
});

test("ctrl toggles rows in and out", () => {
  let sel = s.click(s.only("a"), "c", order, { ctrl: true });
  assert.deepEqual(items(sel), ["a", "c"]);
  sel = s.click(sel, "a", order, { ctrl: true });
  assert.deepEqual(items(sel), ["c"]);
});

test("shift selects the range from the anchor, either way", () => {
  assert.deepEqual(items(s.click(s.only("b"), "d", order, { shift: true })), ["b", "c", "d"]);
  assert.deepEqual(items(s.click(s.only("d"), "a", order, { shift: true })), ["a", "b", "c", "d"]);
});

test("shift keeps the anchor, so a second shift-click re-ranges", () => {
  let sel = s.click(s.only("c"), "e", order, { shift: true });
  sel = s.click(sel, "a", order, { shift: true });
  assert.deepEqual(items(sel), ["a", "b", "c"]);
});

test("ctrl+shift adds a range to the selection", () => {
  let sel = s.click(s.only("a"), "c", order, { ctrl: true });
  sel = s.click(sel, "e", order, { ctrl: true, shift: true });
  assert.deepEqual(items(sel), ["a", "c", "d", "e"]);
});

test("arrow keys move, shift+arrow extends", () => {
  let sel = s.step(s.only("b"), 1, order);
  assert.deepEqual(items(sel), ["c"]);
  sel = s.step(sel, 1, order, { shift: true });
  sel = s.step(sel, 1, order, { shift: true });
  assert.deepEqual(items(sel), ["c", "d", "e"]);
  sel = s.step(sel, 1, order, { shift: true }); // at the end: stays
  assert.equal(sel.cursor, "e");
  assert.deepEqual(items(s.step(s.empty(), 1, order)), ["a"]);
});

test("select all, and pruning rows no longer drawn", () => {
  assert.deepEqual(items(s.all(order)), order);
  const sel = s.prune(s.all(order), ["a", "c"]);
  assert.deepEqual(items(sel), ["a", "c"]);
  assert.equal(sel.cursor, null);
});

test("topLevel drops rows inside a selected folder", () => {
  assert.deepEqual(s.topLevel(["src", "src/a.js", "src/lib/b.js", "srcx/c.js", "README.md"]), ["README.md", "src", "srcx/c.js"]);
});
