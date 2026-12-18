// File operations, run with `sh` on the space's machine (`on`, null = this computer).
// The scripts themselves are in scripts.js; listing and searching are here too.
import { exec, shared, setShared } from "herdr";
import { command } from "./scripts.js";
import { KEY } from "./names.js";
import { parseGrep } from "./search.js";

async function sh(op, args, on) {
  const r = await exec("sh", command(op, args), { on, timeout: 600000 });
  if (!r.stdout.includes("__ok__")) throw new Error((r.stdout || r.stderr || `${op} failed`).trim());
  return r.stdout;
}

export const parent = (abs) => abs.slice(0, abs.lastIndexOf("/")) || "/";
export const base = (abs) => abs.slice(abs.lastIndexOf("/") + 1);
// Tells every panel and tab that something changed.
export const changed = () => setShared(KEY.rev, (shared(KEY.rev) ?? 0) + 1);

export function checkName(name) {
  if (!name.trim()) return "Type a name";
  if (name.includes("/")) return "A name can't contain /";
  if (name === "." || name === "..") return "That name is reserved";
  return null;
}

export const copy = (src, dir, on) => sh("copy", [src, dir], on);
export const move = (src, dir, on) => sh("move", [src, dir], on);
export const remove = (abs, trash, on) => sh("delete", [abs, trash ? "trash" : "rm"], on);
export const create = (abs, folder, on) => sh(folder ? "newFolder" : "newFile", [abs], on);
export const rename = (abs, name, on) =>
  sh("rename", [abs, `${parent(abs)}/${name}`, base(abs).toLowerCase() === name.toLowerCase() ? "case" : ""], on);

// The absolute folder a typed path names (~ is that machine's home); throws "No folder".
export async function resolveDir(path, base, on) {
  const out = await sh("resolveDir", [path, base ?? "/"], on);
  return out.slice(0, out.lastIndexOf("__ok__")).trim().split("\n").pop();
}

// Whether `on` has a trash command; asked once per machine.
const trashKnown = new Map();
export function hasTrash(on) {
  const k = on ?? "";
  if (!trashKnown.has(k)) trashKnown.set(k, sh("hasTrash", [], on).then(out => out.startsWith("yes"), () => false));
  return trashKnown.get(k);
}

// Pastes the shared clipboard ({mode, on, paths}) into dir. Returns how many went in.
export async function paste(dir, on) {
  const clip = shared(KEY.clipboard);
  if (!clip?.paths?.length) return 0;
  if ((clip.on ?? null) !== (on ?? null)) throw new Error("Copying between machines isn't supported");
  let n = 0;
  for (const src of clip.paths) {
    if (clip.mode === "cut") {
      if (dir === src || dir.startsWith(src + "/")) throw new Error(`Can't move "${base(src)}" into itself`);
      if (parent(src) === dir) continue;
      await sh("move", [src, dir], on);
    } else await sh("copy", [src, dir], on);
    n++;
  }
  if (clip.mode === "cut") setShared(KEY.clipboard, null);
  return n;
}

// ---- Listing ----------------------------------------------------------------

// One folder's entries ({ name, dir }), at most 501 (the caller caps at 500).
export async function directory(path, on, platform) {
  const windowsDirectory = async () => {
    // Windows PowerShell otherwise uses the console code page; exec decodes UTF-8.
    // Links keep directory attributes even when dangling; check their target.
    // Other reparse points (OneDrive's folders) have no LinkType and are folders.
    // PowerShell reads curly single quotes as quotes too, so they're doubled like '.
    const r = await exec("powershell", ["-NoProfile", "-Command", "[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false); & { param($p) @(Get-ChildItem -LiteralPath $p -Force -ErrorAction Stop | Where-Object Name -ne '.git' | Select-Object -First 501 | ForEach-Object { @{ name=$_.Name; dir=($_.PSIsContainer -and (-not ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) -or -not $_.LinkType -or ($_.Target -and [IO.Directory]::Exists(([IO.Path]::Combine([IO.Path]::GetDirectoryName($_.FullName), $_.Target[0])))))) } }) | ConvertTo-Json -Compress } '" + path.replace(/['‘’‚‛]/g, "$&$&") + "'"], { on });
    if (r.code !== 0) throw new Error(r.stderr || "Cannot list this folder");
    const result = JSON.parse(r.stdout || "[]");
    return Array.isArray(result) ? result : [result];
  };
  if (!on && platform === "windows") return windowsDirectory();
  const script = 'n=0; for p in "$1"/* "$1"/.[!.]* "$1"/..?*; do [ -e "$p" ] || [ -L "$p" ] || continue; name=${p##*/}; [ "$name" = .git ] && continue; if [ -d "$p" ]; then kind=d; else kind=f; fi; printf "%s\\0%s\\0" "$kind" "$name"; n=$((n+1)); [ "$n" -gt 500 ] && break; done; test -d "$1"';
  let r;
  try { r = await exec("sh", ["-c", script, "files", path], { on }); }
  catch (e) {
    if (on && String(e).includes("cannot start sh: program not found")) return windowsDirectory();
    throw e;
  }
  if (r.code !== 0) throw new Error(r.stderr || "Cannot list this folder");
  const fields = r.stdout.split("\0"), out = [];
  for (let i = 0; i + 1 < fields.length; i += 2) out.push({ name: fields[i + 1], dir: fields[i] === "d" });
  return out;
}

// Git marks for files under cwd: { "<absolute path>": "A" | "M" | "D" | "U" }.
export async function gitMarks(cwd, on, limit) {
  const top = await exec("git", ["rev-parse", "--show-toplevel"], { cwd, on }).catch(() => null);
  const marks = {};
  if (top?.code !== 0) return marks;
  // Writes nothing under .git (index lock, fsmonitor cookie): the folder watch would refresh again.
  const status = await exec("git", ["--no-optional-locks", "-c", "core.fsmonitor=false", "status", "--porcelain=v1", "-z", "--no-renames", "--untracked-files=all"], { cwd, on }).catch(() => null);
  if (status?.code === 0) for (const entry of status.stdout.split("\0").filter(Boolean).slice(0, limit)) {
    const xy = entry.slice(0, 2);
    marks[`${top.stdout.trim()}/${entry.slice(3)}`] = xy === "??" || xy.includes("A") ? "A" : xy.includes("U") ? "U" : xy.includes("D") ? "D" : "M";
  }
  return marks;
}

// ---- Search -----------------------------------------------------------------
export const MAX_FILES = 20000, MAX_TEXT_HITS = 2000;

// Every file under root, relative to it: Git's view when it's a repo (tracked and
// untracked, minus ignored and deleted), else find without .git and node_modules.
export async function listFiles(root, on) {
  const script = `{ if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then { git ls-files -co --exclude-standard; git ls-files -d; git ls-files -d; } | sort | uniq -u; else find . \\( -name .git -o -name node_modules \\) -prune -o -type f -print | sed 's#^\\./##'; fi; } 2>/dev/null | head -n ${MAX_FILES}; printf '__ok__'`;
  const r = await exec("sh", ["-c", script], { cwd: root, on, timeout: 60000 });
  if (!r.stdout.endsWith("__ok__")) throw new Error(r.stderr || "Cannot list files");
  return r.stdout.slice(0, -6).split("\n").filter(Boolean);
}

// Lines containing q (case-insensitive, literal): ripgrep, else git grep, else grep.
export async function grepFiles(root, on, q) {
  const script = `{ if command -v rg >/dev/null 2>&1; then rg -n -i -F --no-heading --color never -M 400 --max-count 50 -e "$1" .
elif git rev-parse --is-inside-work-tree >/dev/null 2>&1; then git grep -n -I -i -F --untracked --exclude-standard -e "$1"
else grep -rnIiF --exclude-dir=.git --exclude-dir=node_modules -e "$1" .; fi; } 2>/dev/null | head -n ${MAX_TEXT_HITS + 1}; printf '__ok__'`;
  const r = await exec("sh", ["-c", script, "files-plus", q], { cwd: root, on, timeout: 60000 });
  if (!r.stdout.endsWith("__ok__")) throw new Error(r.stderr || "Search failed");
  return parseGrep(r.stdout.slice(0, -6), MAX_TEXT_HITS);
}
