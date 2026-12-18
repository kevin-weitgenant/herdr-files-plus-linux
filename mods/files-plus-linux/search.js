// Search results from raw lists (no Herdr imports: tested in tests/). The shell side is in ops.js.
export const MAX_NAME_HITS = 300;

// Files and folders whose path contains q, best first: name starts with it, name
// contains it, path contains it; shorter paths first.
export function matchNames(files, q) {
  const needle = q.toLowerCase(), all = new Map();
  for (const f of files) {
    all.set(f, false);
    for (let i = f.indexOf("/"); i > 0; i = f.indexOf("/", i + 1)) all.set(f.slice(0, i), true);
  }
  const hits = [];
  for (const [rel, dir] of all) {
    const p = rel.toLowerCase();
    if (!p.includes(needle)) continue;
    const name = p.slice(p.lastIndexOf("/") + 1);
    hits.push({ rel, dir, score: name.startsWith(needle) ? 0 : name.includes(needle) ? 1 : 2 });
  }
  hits.sort((a, b) => a.score - b.score || a.rel.length - b.rel.length || a.rel.localeCompare(b.rel));
  return { hits: hits.slice(0, MAX_NAME_HITS), more: hits.length > MAX_NAME_HITS };
}

// "path:line:text" lines (rg / git grep / grep -n) grouped by file.
export function parseGrep(out, max) {
  const files = new Map();
  let total = 0;
  for (const line of out.split("\n")) {
    const m = /^(?:\.\/)?(.+?):(\d+):(.*)$/.exec(line);
    if (!m || ++total > max) continue;
    if (!files.has(m[1])) files.set(m[1], []);
    files.get(m[1]).push({ line: Number(m[2]), text: m[3] });
  }
  return { files: [...files].map(([rel, hits]) => ({ rel, hits })), more: total > max };
}

// Shows a matched line: trimmed, and cut around the match when long.
export function snippet(text, q) {
  const s = text.trim(), at = s.toLowerCase().indexOf(q.toLowerCase());
  if (s.length <= 160) return s;
  const from = Math.max(0, at - 50);
  return (from ? "…" : "") + s.slice(from, from + 160) + "…";
}
