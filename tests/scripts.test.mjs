// Runs the real shell scripts from scripts.js against a temporary folder.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, mkdirSync, existsSync, readFileSync, readdirSync, chmodSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { command } from "../mods/files-plus-linux/scripts.js";

let dir;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), "files-plus-test-")); });

function run(op, args, env = {}) {
  const r = spawnSync("/bin/sh", command(op, args), { encoding: "utf8", env: { ...process.env, ...env } });
  return { ok: r.stdout.includes("__ok__"), out: r.stdout.replace("__ok__", "").trim() };
}
const ls = (d = dir) => readdirSync(d).sort();

test("copy never overwrites: name copy.ext, then name copy 2.ext", () => {
  writeFileSync(join(dir, "a.txt"), "x");
  assert.ok(run("copy", [join(dir, "a.txt"), dir]).ok);
  assert.ok(run("copy", [join(dir, "a.txt"), dir]).ok);
  assert.deepEqual(ls(), ["a copy 2.txt", "a copy.txt", "a.txt"]);
});

test("copy a folder with its contents", () => {
  mkdirSync(join(dir, "src")); writeFileSync(join(dir, "src", "f"), "1");
  mkdirSync(join(dir, "dest"));
  assert.ok(run("copy", [join(dir, "src"), join(dir, "dest")]).ok);
  assert.equal(readFileSync(join(dir, "dest", "src", "f"), "utf8"), "1");
});

test("move refuses a taken name and keeps both files", () => {
  mkdirSync(join(dir, "to"));
  writeFileSync(join(dir, "f"), "new"); writeFileSync(join(dir, "to", "f"), "old");
  const r = run("move", [join(dir, "f"), join(dir, "to")]);
  assert.equal(r.ok, false);
  assert.match(r.out, /already exists/);
  assert.equal(readFileSync(join(dir, "to", "f"), "utf8"), "old");
  assert.ok(existsSync(join(dir, "f")));
});

test("move into a folder", () => {
  mkdirSync(join(dir, "to")); writeFileSync(join(dir, "f"), "x");
  assert.ok(run("move", [join(dir, "f"), join(dir, "to")]).ok);
  assert.deepEqual(ls(join(dir, "to")), ["f"]);
});

test("rename refuses a taken name, allows a case-only change", () => {
  writeFileSync(join(dir, "a"), "1"); writeFileSync(join(dir, "b"), "2");
  assert.equal(run("rename", [join(dir, "a"), join(dir, "b"), ""]).ok, false);
  assert.ok(run("rename", [join(dir, "a"), join(dir, "A"), "case"]).ok);
  assert.ok(existsSync(join(dir, "A")));
});

test("new file and new folder refuse existing names", () => {
  assert.ok(run("newFile", [join(dir, "n.txt")]).ok);
  assert.equal(run("newFile", [join(dir, "n.txt")]).ok, false);
  assert.ok(run("newFolder", [join(dir, "d")]).ok);
  assert.equal(run("newFolder", [join(dir, "d")]).ok, false);
});

test("names with spaces, quotes and dollars survive", () => {
  const odd = join(dir, `it's a "$HOME" file.txt`);
  assert.ok(run("newFile", [odd]).ok);
  assert.ok(run("copy", [odd, dir]).ok);
  assert.deepEqual(ls(), [`it's a "$HOME" file copy.txt`, `it's a "$HOME" file.txt`]);
});

test("delete without trash removes permanently", () => {
  mkdirSync(join(dir, "d")); writeFileSync(join(dir, "d", "f"), "x");
  assert.ok(run("delete", [join(dir, "d"), "rm"]).ok);
  assert.deepEqual(ls(), []);
});

// A stand-in gio on PATH records what it was asked, so the real Trash is untouched.
test("delete to trash uses gio trash", () => {
  const bin = join(dir, "bin"); mkdirSync(bin);
  writeFileSync(join(bin, "gio"), `#!/bin/sh\nprintf '%s\\n' "$@" > "${join(dir, "gio-args")}"\n`); chmodSync(join(bin, "gio"), 0o755);
  writeFileSync(join(dir, "f"), "x");
  assert.ok(run("delete", [join(dir, "f"), "trash"], { PATH: `${bin}:${process.env.PATH}` }).ok);
  assert.deepEqual(readFileSync(join(dir, "gio-args"), "utf8").trim().split("\n"), ["trash", "--", join(dir, "f")]);
  assert.ok(existsSync(join(dir, "f")), "the stand-in doesn't really trash it");
});

test("delete to trash with no trash command fails instead of deleting", () => {
  writeFileSync(join(dir, "f"), "x");
  const r = run("delete", [join(dir, "f"), "trash"], { PATH: "/nonexistent" });
  assert.equal(r.ok, false);
  assert.ok(existsSync(join(dir, "f")));
});

test("hasTrash reports gio", () => {
  const bin = join(dir, "bin"); mkdirSync(bin);
  writeFileSync(join(bin, "gio"), "#!/bin/sh\n"); chmodSync(join(bin, "gio"), 0o755);
  assert.equal(run("hasTrash", [], { PATH: bin }).out, "yes");
  assert.equal(run("hasTrash", [], { PATH: "/nonexistent" }).out, "");
  rmSync(bin, { recursive: true });
});

test("resolveDir: ~, absolute, relative and missing folders", () => {
  mkdirSync(join(dir, "sub"));
  const home = { HOME: dir };
  assert.equal(run("resolveDir", ["~", "/"], home).out, dir);
  assert.equal(run("resolveDir", ["~/sub", "/"], home).out, join(dir, "sub"));
  assert.equal(run("resolveDir", [join(dir, "sub"), "/"]).out, join(dir, "sub"));
  assert.equal(run("resolveDir", ["sub", dir]).out, join(dir, "sub"));
  assert.equal(run("resolveDir", ["..", join(dir, "sub")]).out, dir);
  const missing = run("resolveDir", ["nope", dir]);
  assert.equal(missing.ok, false);
  assert.match(missing.out, /No folder "nope"/);
  writeFileSync(join(dir, "f"), "");
  assert.equal(run("resolveDir", ["f", dir]).ok, false);
});
