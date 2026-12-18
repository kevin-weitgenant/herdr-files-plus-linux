import { test } from "node:test";
import assert from "node:assert/strict";
import { clickKind, extension, languageOf, looksBinary } from "../mods/files-plus-linux/kinds.js";

test("pages, media and documents open in the default app", () => {
  for (const name of ["index.html", "PAGE.HTM", "clip.mp4", "movie.MKV", "photo.jpeg", "logo.svg", "song.mp3", "report.pdf", "deck.pptx", "sheet.xlsx", "backup.tar.gz"])
    assert.equal(clickKind(name), "external", name);
});

test("text and code preview in the panel", () => {
  for (const name of ["main.js", "README.md", "data.json", "Makefile", ".env", "server.key", "notes.txt", "style.css", "app.tsx"])
    assert.equal(clickKind(name), "preview", name);
});

test("a dot file has no extension", () => {
  assert.equal(extension(".bashrc"), "");
  assert.equal(extension("a.b.C"), "c");
});

test("editor languages", () => {
  assert.equal(languageOf("x.tsx"), "js");
  assert.equal(languageOf("x.py"), "python");
  assert.equal(languageOf("Makefile"), "txt");
  assert.equal(languageOf("x.rs"), "rs");
});

test("binary detection", () => {
  assert.equal(looksBinary("abc\0def"), true);
  assert.equal(looksBinary("plain text"), false);
});
