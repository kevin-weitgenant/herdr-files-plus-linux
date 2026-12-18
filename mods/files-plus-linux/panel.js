// The Files panel: a tree of the focused pane's folder.
//
// Mouse: click a folder to open it; click a file to open it (HTML, images, video, PDFs… in
// the default app, text as a preview here). Ctrl-click adds to the selection, Shift-click
// selects a range. Drag rows onto a folder to move them (Alt copies). Right-click for the menu.
// Keys (after clicking a row): ↑/↓ move (Shift extends), ←/→ fold, Enter open, Space preview,
// F2 rename, Ctrl+A all, Ctrl+C/X/V copy/cut/paste, Ctrl+Shift+C copy path, Ctrl+D duplicate,
// Delete trash, Esc clear. Ctrl+F filters by name, Ctrl+Shift+F searches inside files.
import { div, svg } from "gpui-kit";
import { v_flex, h_flex, Editor, EditorState, InputState, Input } from "gpui-base";
import { spaces, panes, focused, readTextFile, watchFolder, theme, settings, window, props, shared, openOverlay, checking } from "herdr";
import * as ops from "./ops.js";
import { MOD, KEY, ICON } from "./names.js";
import { languageOf, looksBinary, clickKind } from "./kinds.js";
import * as select from "./selection.js";
import { matchNames, snippet, MAX_NAME_HITS } from "./search.js";
import { act, abs, openInTab, reveal, fail } from "./actions.js";
import { openDefault } from "./platform.js";
import { iconFor } from "./icons-for.js";

const PER_FOLDER = 500, TOTAL = 5000;

function location() {
  const space = spaces().find(s => s.active), f = focused();
  const pane = f?.pane ? panes().find(p => p.pane === f.pane) : null;
  const on = f?.pane === null ? (f.terminal?.includes("/") ? f.terminal.split("/")[0] : null) : space?.machine ?? null;
  return { cwd: pane?.cwd || f?.cwd || space?.folder, on, space: space?.id };
}
const where = () => JSON.stringify(location());

export class Panel {
  constructor(cx) {
    this.handle = cx.focus_handle();
    this.saved = new Map();
    this.entries = new Map(); this.folders = new Set(); this.pending = new Set(); this.marks = {};
    this.visible = []; this.overN = 0; this.sel = select.empty(); this.trash = false;
    this.rev = shared(KEY.rev); this.revealN = shared(KEY.reveal)?.n;
    // Search: mode "name" filters by file name, "text" searches inside files.
    this.mode = "name"; this.query = ""; this.found = null; this.searchN = 0;
    this.search = InputState.new({ placeholder: "Search…" });
    this.search.on("change", (_e, cx) => { this.query = this.search.value(); this.schedule(cx); cx.notify(); });
    this.search.on("submit", (_e, cx) => { this.schedule(cx, 0); });
    this.search.on("focus", (_e, cx) => { this.searchFocused = true; cx.notify(); });
    this.search.on("blur", (_e, cx) => { this.searchFocused = false; cx.notify(); });
    this.refresh(cx);
    cx.timer.every(10000, cx => this.refresh(cx));
  }

  close() { this.code?.release(); this.search.release(); }

  // ---- Context for actions ------------------------------------------------------

  // The rows drawn and selected, in drawing order.
  selectedItems() {
    return this.visible.filter(v => this.sel.items.has(v.rel)).map(v => ({ rel: v.rel, dir: v.dir }));
  }

  // Acting on a row that is part of the selection acts on the whole selection.
  ctx(rel, dir) {
    const items = rel && this.sel.items.has(rel) ? this.selectedItems() : rel ? [{ rel, dir }] : [];
    return { key: this.context.key, root: this.root, on: this.on ?? null, rel, dir, items, trash: this.trash };
  }

  cursorCtx() {
    const row = this.visible.find(v => v.rel === this.sel.cursor);
    return row ? this.ctx(row.rel, row.dir) : null;
  }

  menu(rel, dir) {
    if (!this.root) return;
    if (rel && !this.sel.items.has(rel)) this.sel = select.only(rel);
    if (!rel) this.sel = select.empty();
    openOverlay({ mod: MOD, kind: "popup", width: 240, props: { menu: true, ctx: this.ctx(rel, dir) } });
  }

  // ---- Loading ------------------------------------------------------------------

  watch(root, cx) {
    if (this.on || this.watched === root) return;
    this.watched = root;
    const context = this.context;
    cx.spawn(async cx => {
      try { while (this.context === context) { await watchFolder(root); if (this.current(context)) this.refresh(cx); } }
      catch { if (this.context === context) this.watched = null; }
    });
  }

  current(context) {
    return this.context === context && where() === context.key;
  }

  async loadFolder(path, context) {
    const { on, cwd: root } = context;
    const entries = await ops.directory(path ? `${root}/${path}` : root, on, window()?.platform);
    if (!this.current(context) || (path && !this.folders.has(path))) return;
    const used = [...this.entries.entries()].filter(([p]) => p !== path).reduce((n, [, e]) => n + e.length, 0);
    this.entries.set(path, entries.slice(0, Math.max(0, Math.min(PER_FOLDER, TOTAL - used))).sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name)));
    if (entries.length > PER_FOLDER || used + entries.length > TOTAL) this.limited = true;
  }

  refresh(cx) {
    const { cwd, on } = location(), next = where();
    if (next !== this.context?.key) {
      if (this.context) this.saved.set(this.context.key, { folders: this.folders, file: this.file });
      const saved = this.saved.get(next);
      this.context = { key: next, cwd, on }; this.root = cwd; this.on = on; this.entries = new Map(); this.folders = new Set(saved?.folders);
      this.pending = new Set(); this.marks = {}; this.show(null); this.watched = null; this.error = null; this.limited = false;
      this.loading = false; this.again = false; this.sel = select.empty();
      this.files = null; this.found = null; if (this.query.trim()) this.schedule(cx, 0);
      if (saved?.file) this.show(saved.file, cx);
      // Delete goes to the Trash when this computer has one; elsewhere it is permanent.
      this.trash = false;
      if (!on && !checking()) { const context = this.context; ops.hasTrash(null).then(yes => { if (this.context === context) { this.trash = yes; cx.notify(); } }); }
    }
    if (!cwd) return;
    // A change while loading: load again when this one ends.
    if (this.loading) { this.again = true; return; }
    const context = this.context;
    this.loading = true;
    this.limited = false;
    cx.spawn(async cx => {
      try {
        await this.loadFolder("", context);
        for (const path of [...this.folders]) {
          if (!this.current(context)) return;
          // A folder that was renamed, moved or deleted just closes.
          try { await this.loadFolder(path, context); }
          catch { this.folders.delete(path); this.entries.delete(path); }
        }
        const marks = await ops.gitMarks(cwd, on, TOTAL);
        if (!this.current(context)) return;
        this.marks = marks; this.error = null; this.watch(cwd, cx);
      } catch (e) { if (this.current(context)) this.error = String(e); }
      finally {
        if (this.context === context) {
          this.loading = false;
          if (this.again) { this.again = false; this.refresh(cx); }
        }
        cx.notify(); this.redrawSoon(cx);
      }
    });
  }

  // open: true only opens, false only closes, undefined flips.
  toggle(path, cx, open) {
    if (this.folders.has(path)) {
      if (open === true) return;
      for (const folder of [...this.folders]) if (folder === path || folder.startsWith(path + "/")) {
        this.folders.delete(folder);
        this.entries.delete(folder);
      }
    } else {
      if (open === false) return;
      this.folders.add(path);
      if (!this.entries.has(path) && !this.pending.has(path)) {
        const context = this.context;
        this.pending.add(path);
        cx.spawn(async cx => {
          try { await this.loadFolder(path, context); }
          catch (e) { if (this.current(context)) this.error = String(e); }
          finally { if (this.context === context) this.pending.delete(path); cx.notify(); this.redrawSoon(cx); }
        });
      }
    }
    cx.notify();
  }

  // File icons load in the background and nothing redraws the panel when they arrive
  // (until the mouse moves over it): draw again shortly after new rows appear.
  redrawSoon(cx) {
    cx.timer.after(300, cx => cx.notify());
    cx.timer.after(1200, cx => cx.notify());
  }

  // ---- Search -------------------------------------------------------------------

  // Searches after a short pause in typing; a newer search makes older results stale.
  schedule(cx, delay = 250) {
    const n = ++this.searchN;
    if (!this.query.trim()) { this.found = null; this.searching = false; return; }
    cx.timer.after(delay, cx => { if (n === this.searchN) this.runSearch(n, cx); });
  }

  runSearch(n, cx) {
    const q = this.query.trim(), mode = this.mode, context = this.context, root = this.root, on = this.on;
    if (!q || !root) return;
    this.searching = true; cx.notify();
    cx.spawn(async cx => {
      try {
        let found;
        if (mode === "name") {
          // The file list is kept until something changes (rev) or 15 s pass.
          if (!this.files || this.files.rev !== this.rev || Date.now() - this.files.at > 15000)
            this.files = { list: await ops.listFiles(root, on), rev: this.rev, at: Date.now() };
          found = { mode, q, ...matchNames(this.files.list, q) };
        } else found = { mode, q, ...(await ops.grepFiles(root, on, q)) };
        if (n !== this.searchN || !this.current(context)) return;
        this.found = found; this.searchError = null;
      } catch (e) { if (n === this.searchN) this.searchError = String(e?.message ?? e); }
      finally { if (n === this.searchN) this.searching = false; cx.notify(); }
    });
  }

  setMode(mode, cx) {
    if (this.mode === mode) return;
    this.mode = mode; this.found = null; this.schedule(cx, 0); this.search.focus();
  }

  clearSearch(cx) {
    this.search.set_value(""); this.query = ""; this.found = null; this.searchN++; this.searching = false;
    this.handle.focus(); cx.notify();
  }

  // ---- Preview ------------------------------------------------------------------

  // Shows a file's text in the panel (read-only). A binary file on this computer goes to
  // the default app instead.
  show(path, cx, line) {
    this.code?.release(); this.code = null; this.file = path; this.fileError = null;
    if (!path || !cx) return;
    const context = this.context, root = this.root, on = this.on;
    cx.spawn(async cx => {
      try {
        const text = await readTextFile(`${root}/${path}`, { on });
        if (this.file !== path || !this.current(context)) return;
        if (text === null) { this.fileError = "This file is no longer available"; return; }
        if (looksBinary(text)) {
          if (on) { this.fileError = "Binary file · no text preview"; return; }
          this.show(null);
          return openDefault(`${root}/${path}`).catch(fail);
        }
        const t = theme();
        this.code = EditorState.new({ language: languageOf(path), readonly: true,
          value: text.length > 400000 ? text.slice(0, 400000) + "\n… (file truncated)" : text,
          font_family: settings().font_family, font_size: 12,
          syntax: { keyword: t.ansi5, string: t.ansi2, comment: t.dim, function: t.ansi4, type: t.ansi3, number: t.ansi1, constant: t.ansi6 } });
        // From a text search: select the matched line (offsets are UTF-16, like JS strings).
        if (line > 0) {
          let start = 0;
          for (let i = 1; i < line && start >= 0; i++) start = text.indexOf("\n", start) + 1 || -1;
          if (start >= 0 && start < 400000) {
            const end = text.indexOf("\n", start);
            this.code.set_selected_range({ start, end: end < 0 ? text.length : end });
          }
        }
      } catch {
        if (this.file !== path || !this.current(context)) return;
        // Over 1 MiB or not UTF-8: let the system open it.
        if (!on) { this.show(null); return openDefault(`${root}/${path}`).catch(fail); }
        this.fileError = "Cannot preview this file (binary, too large, or unreadable)";
      } finally { cx.notify(); }
    });
  }

  // Requests from the menu and dialogs: reload after a change, show a path.
  sync(cx) {
    const rev = shared(KEY.rev);
    if (rev !== this.rev) { this.rev = rev; if (this.context) { this.refresh(cx); if (this.query.trim()) this.schedule(cx, 0); } }
    const r = shared(KEY.reveal);
    if (r && r.n !== this.revealN) {
      this.revealN = r.n;
      if (r.key !== this.context?.key) return;
      const parts = r.rel.split("/");
      for (let i = 1; i < parts.length; i++) this.toggle(parts.slice(0, i).join("/"), cx, true);
      this.sel = select.only(r.rel || null);
      if (r.preview) this.show(r.rel, cx);
    }
  }

  // ---- Keys -----------------------------------------------------------------------

  key(e, cx) {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key, m = e.modifiers ?? {}, cmd = m.platform || m.control;
    if (this.drag && k === "escape") { this.endDrag(cx); cx.stop_propagation(); return; }
    if (cmd && k === "f") { this.show(null); this.setMode(m.shift ? "text" : "name", cx); this.search.focus(); cx.stop_propagation(); cx.notify(); return; }
    if (this.file) { if (k === "escape") { this.show(null); cx.notify(); cx.stop_propagation(); } return; }
    // Typing in the search box: only Esc (clear) and ↓ (into the results) are ours.
    if (this.searchFocused) {
      if (k === "escape") this.clearSearch(cx);
      else if (k === "down" && this.visible.length) { this.handle.focus(); this.sel = select.only(this.visible[0].rel); }
      else return;
      cx.stop_propagation(); cx.notify(); return;
    }
    if (k === "escape" && this.query) { this.clearSearch(cx); cx.stop_propagation(); return; }
    const order = this.visible.map(v => v.rel), row = this.visible.find(v => v.rel === this.sel.cursor);
    const ctx = this.cursorCtx(), here = ctx ?? (this.root ? this.ctx("", true) : null);
    if (k === "down" || k === "up") this.sel = select.step(this.sel, k === "down" ? 1 : -1, order, { shift: m.shift });
    else if ((k === "right" || k === "left") && row?.dir && this.folders.has(row.rel) === (k === "left")) this.toggle(row.rel, cx, k === "right");
    else if (k === "left" && row?.rel.includes("/")) this.sel = select.only(row.rel.slice(0, row.rel.lastIndexOf("/")));
    else if (k === "enter" && row) this.open(row, cx);
    else if (k === "space" && row && !row.dir) this.show(row.rel, cx, row.line);
    else if (k === "f2" && ctx) act("rename", ctx, cx);
    else if (cmd && k === "a") this.sel = select.all(order);
    else if (cmd && m.shift && k === "c" && ctx) act("copyPath", ctx, cx);
    else if (cmd && k === "c" && ctx) act("copy", ctx, cx);
    else if (cmd && k === "x" && ctx) act("cut", ctx, cx);
    else if (cmd && k === "v" && here) act("paste", here, cx);
    else if (cmd && k === "d" && ctx) act("duplicate", ctx, cx);
    else if ((k === "delete" || (cmd && k === "backspace")) && ctx) act("delete", ctx, cx);
    else if (k === "escape") this.sel = select.empty();
    else return;
    cx.stop_propagation(); cx.notify();
  }

  // A plain click or Enter: folders fold, files open (default app or preview).
  open(row, cx) {
    if (row.dir) return this.toggle(row.rel, cx);
    if (!this.on && clickKind(row.rel) === "external") return openDefault(`${this.root}/${row.rel}`).catch(fail);
    this.show(row.rel, cx, row.line);
  }

  // Clicks on a row, tree or search results alike.
  click(row, e, cx) {
    if (Date.now() - (this.dropAt ?? 0) < 400) return;
    this.handle.focus();
    const m = e.modifiers ?? {}, ctrl = m.control || m.platform;
    this.sel = select.click(this.sel, row.rel, this.visible.map(v => v.rel), { ctrl, shift: m.shift });
    // Ctrl/Shift only select. A double click's second click doesn't open twice.
    if (!ctrl && !m.shift && e.click_count < 2) this.open(row, cx);
    cx.notify();
  }

  // ---- Drag and drop ----------------------------------------------------------
  // Press a row, move 5 px, release over a folder (or a file: its folder; or the space
  // below the list: the root). Dragging a selected row drags the whole selection. Alt
  // copies instead of moving. Built from mouse events: native drags (drag_paths) only
  // reach terminals. Files dropped from the system's file manager are copied in.

  dragTarget(rel, dir) {
    return dir ? rel : rel.includes("/") ? rel.slice(0, rel.lastIndexOf("/")) : "";
  }

  canDrop(target, copy) {
    const d = this.drag;
    if (!d || target == null) return false;
    if (d.items.some(i => i.dir && (target === i.rel || target.startsWith(i.rel + "/")))) return false;
    return copy || d.items.some(i => target !== this.dragTarget(i.rel, false));
  }

  startDrag() {
    const p = this.press;
    if (!this.sel.items.has(p.rel)) this.sel = select.only(p.rel);
    const items = this.ctx(p.rel, p.dir).items;
    this.drag = { ...p, items: items.filter(i => select.topLevel(items.map(x => x.rel)).includes(i.rel)) };
  }

  over(target, cx) {
    if (!this.drag || this.dropTarget === target) return;
    this.dropTarget = target; cx.notify();
    // Hovering a closed folder opens it after a moment.
    const n = ++this.overN;
    if (target && !this.folders.has(target) && this.canDrop(target, true))
      cx.timer.after(700, cx => { if (n === this.overN && this.drag && this.dropTarget === target) this.toggle(target, cx, true); });
  }

  endDrag(cx) {
    if (this.drag) this.dropAt = Date.now();
    this.press = null; this.drag = null; this.dropTarget = null; this.dragPos = null; this.overN++;
    cx.notify();
  }

  drop(copy, cx) {
    const d = this.drag, target = this.dropTarget, ok = this.canDrop(target, copy);
    this.endDrag(cx);
    if (!d || !ok) return;
    const ctx = this.ctx(d.rel, d.dir), dir = target ? `${this.root}/${target}` : this.root;
    cx.spawn(async () => {
      try {
        for (const item of d.items) {
          const from = abs(ctx, item.rel);
          if (!copy && ops.parent(from) === dir) continue;
          await (copy ? ops.copy : ops.move)(from, dir, ctx.on);
        }
        ops.changed();
        reveal(ctx, d.items.length === 1 && !copy ? `${dir}/${d.name}` : dir);
      } catch (e) { ops.changed(); fail(e); }
    });
  }

  dropFiles(paths, target, cx) {
    if (!paths?.length || !this.root) return;
    if (this.on) return fail("Dropping files from this computer onto another machine isn't supported");
    const dir = target ? `${this.root}/${target}` : this.root;
    cx.spawn(async () => {
      try { for (const p of paths) if (ops.parent(p) !== dir) await ops.copy(p, dir, null); ops.changed(); }
      catch (e) { ops.changed(); fail(e); }
    });
  }

  // ---- Drawing ------------------------------------------------------------------

  rowStyle(el, t, rel, cut) {
    const selected = this.sel.items.has(rel), cursor = this.sel.cursor === rel && this.sel.items.size > 1;
    return el.bg(selected ? t.selected : t.background).hover(s => s.bg(selected ? t.selected : t.hover))
      .when(cursor, el => el.border_1().border_color(t.border))
      .when(Boolean(cut?.has(`${this.root}/${rel}`)), el => el.opacity(0.5));
  }

  rows(prefix, depth, out, t, cut) {
    if (out.length >= TOTAL || depth > 40) return out;
    for (const entry of this.entries.get(prefix) ?? []) {
      if (out.length >= TOTAL) break;
      const path = prefix ? `${prefix}/${entry.name}` : entry.name, open = this.folders.has(path), mark = this.marks[`${this.root}/${path}`];
      const dragged = this.drag?.items.some(i => i.rel === path), isTarget = entry.dir && this.dropTarget === path && this.canDrop(path, this.dragCopy);
      const row = { rel: path, dir: entry.dir };
      this.visible.push(row);
      out.push(this.rowStyle(h_flex().id(`file-${path}`).h(28).flex_none().pl(8 + depth * 18).pr(8).gap(7).items_center().rounded(7).cursor_pointer(), t, path, cut)
        .when(Boolean(dragged), el => el.opacity(0.5))
        .when(isTarget, el => el.bg(t.selected).border_1().border_color(t.accent))
        .on_mouse_down("left", e => { this.press = { rel: path, dir: entry.dir, name: entry.name, x: e.position.x, y: e.position.y }; })
        .on_mouse_move((_e, cx) => this.over(this.dragTarget(path, entry.dir), cx))
        .on_mouse_up("left", (e, cx) => { if (this.drag) this.drop(e.modifiers?.alt, cx); })
        .on_drop((e, cx) => this.dropFiles(e.paths, this.dragTarget(path, entry.dir), cx))
        .on_click((e, cx) => this.click(row, e, cx))
        .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); this.handle.focus(); this.menu(path, entry.dir); cx.notify(); })
        .child(entry.dir ? svg(ICON(`chevron-${open ? "down" : "right"}`)).size(12).flex_none().text_color(t.dim) : div().w(12).flex_none())
        .child(iconFor(entry.name, entry.dir, open))
        .child(div().flex_1().min_w(0).truncate().child(entry.name))
        .when(Boolean(mark), el => el.child(div().text_size(11).text_color(mark === "A" ? t.ansi2 : mark === "D" || mark === "U" ? t.ansi1 : t.blocked).child(mark))));
      if (entry.dir && open) this.rows(path, depth + 1, out, t, cut);
    }
    return out;
  }

  // Search results, flat: name hits as rows, text hits grouped under their file.
  results(t, cut) {
    const f = this.found, q = this.query.trim(), out = [];
    if (!f || f.q !== q || f.mode !== this.mode) return out;
    const line = (rel, dir, extra) => {
      const name = rel.slice(rel.lastIndexOf("/") + 1), folder = rel.includes("/") ? rel.slice(0, rel.lastIndexOf("/")) : "";
      return this.rowStyle(h_flex().id(`fp-r-${rel}`).h(28).flex_none().px(8).gap(7).items_center().rounded(7).cursor_pointer(), t, rel, cut)
        .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); this.handle.focus(); this.menu(rel, dir); cx.notify(); })
        .child(iconFor(name, dir, false))
        .child(div().flex_none().max_w(200).truncate().child(name))
        .child(div().flex_1().min_w(0).truncate().text_size(11.5).text_color(t.dim).child(folder))
        .when(extra != null, el => el.child(div().flex_none().text_size(11).text_color(t.dim).child(String(extra))));
    };
    if (f.mode === "name") {
      for (const h of f.hits) {
        const row = { rel: h.rel, dir: h.dir };
        this.visible.push(row);
        out.push(line(h.rel, h.dir).on_click((e, cx) => {
          // A folder found by name: leave the search and show it in the tree.
          if (h.dir && !e.modifiers?.control && !e.modifiers?.shift) { const ctx = this.ctx(h.rel, true); this.clearSearch(cx); reveal(ctx, abs(ctx)); return; }
          this.click(row, e, cx);
        }));
      }
    } else {
      for (const file of f.files) {
        const row = { rel: file.rel, dir: false, line: file.hits[0].line };
        this.visible.push(row);
        out.push(line(file.rel, false, file.hits.length).on_click((e, cx) => this.click(row, e, cx)));
        for (const hit of file.hits) out.push(h_flex().id(`fp-t-${file.rel}:${hit.line}`).h(24).flex_none().pl(29).pr(8).gap(8).items_center().rounded(6).cursor_pointer()
          .text_size(12).hover(s => s.bg(t.hover))
          .on_click((_e, cx) => { this.handle.focus(); this.sel = select.only(file.rel); this.show(file.rel, cx, hit.line); cx.notify(); })
          .child(div().w(34).flex_none().text_right().text_size(11).text_color(t.dim).child(String(hit.line)))
          .child(div().flex_1().min_w(0).truncate().text_color(t.muted).child(snippet(hit.text, q))));
      }
    }
    return out;
  }

  searchSummary() {
    const f = this.found, q = this.query.trim();
    if (this.searchError) return this.searchError;
    if (!f || f.q !== q || f.mode !== this.mode) return this.searching ? "Searching…" : "";
    if (f.mode === "name") return f.hits.length ? `${f.hits.length}${f.more ? "+" : ""} match${f.hits.length === 1 ? "" : "es"}` : "No file names match";
    const n = f.files.reduce((s, x) => s + x.hits.length, 0);
    return n ? `${n}${f.more ? "+" : ""} result${n === 1 ? "" : "s"} in ${f.files.length} file${f.files.length === 1 ? "" : "s"}` : "No files contain this";
  }

  render(cx) {
    if (where() !== this.context?.key) this.refresh(cx);
    this.sync(cx);
    const t = theme(), bare = props()?.bare === true;
    const clip = shared(KEY.clipboard);
    const cut = clip?.mode === "cut" && (clip.on ?? null) === (this.on ?? null) ? new Set(clip.paths) : null;
    this.visible = [];
    const searching = Boolean(this.query.trim());
    const rows = this.file ? [] : searching ? this.results(t, cut) : this.rows("", 0, [], t, cut);
    if (!this.file && !this.loading) {
      const pruned = select.prune(this.sel, this.visible.map(v => v.rel));
      if (pruned.items.size !== this.sel.items.size || pruned.cursor !== this.sel.cursor) this.sel = pruned;
    }
    const pill = (id, mode, label) => h_flex().id(id).h(22).px(8).flex_none().items_center().rounded(5).cursor_pointer().text_size(11.5)
      .bg(this.mode === mode ? t.selected : t.background).text_color(this.mode === mode ? t.foreground : t.muted)
      .hover(s => s.text_color(t.foreground)).on_click((_e, cx) => { this.setMode(mode, cx); cx.notify(); }).child(label);
    const summary = searching ? this.searchSummary() : "";
    const target = () => this.cursorCtx() ?? this.ctx("", true);
    const tool = (id, icon, action) => h_flex().id(id).h(24).px(5).gap(2).flex_none().items_center().rounded(6).cursor_pointer()
      .text_size(12).text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground))
      .on_click((_e, cx) => { action(); cx.notify(); })
      .child("+").child(svg(ICON(icon)).size(13));
    const link = (id, label, action) => div().id(id).flex_none().cursor_pointer().text_size(12).text_color(t.accent).hover(s => s.opacity(0.8)).on_click(action).child(label);
    const d = this.drag, rootName = this.root?.split(/[\\/]/).pop() ?? "";
    const droppable = d && this.canDrop(this.dropTarget, this.dragCopy);
    const ghost = () => h_flex().absolute().left(this.dragPos.x + 14).top(this.dragPos.y + 8).h(26).px(8).gap(6).items_center()
      .rounded(7).border_1().border_color(droppable ? t.accent : t.border).bg(t.popover).shadow_md().text_size(12)
      .child(iconFor(d.name, d.dir, false))
      .child(div().max_w(160).truncate().child(d.items.length > 1 ? `${d.items.length} items` : d.name))
      .child(div().text_color(droppable ? t.muted : t.dim).child(droppable
        ? `${this.dragCopy ? "copy to" : "→"} ${this.dropTarget ? this.dropTarget.split("/").pop() : rootName}`
        : "can't drop here"));
    const rootDrop = !searching && d && this.dropTarget === "" && droppable;
    const count = this.sel.items.size;
    const heading = this.file ?? (count > 1 ? `${count} selected` : rootName);
    return v_flex().id("files").relative().track_focus(this.handle).on_key_down((e, cx) => this.key(e, cx))
      .on_mouse_move((e, cx) => {
        if (!this.press) return;
        if (!this.drag) {
          if (Math.hypot(e.position.x - this.press.x, e.position.y - this.press.y) < 5) return;
          if (this.query.trim() || this.file) { this.press = null; return; }
          this.startDrag();
        }
        this.dragPos = e.local_position; this.dragCopy = Boolean(e.modifiers?.alt); cx.notify();
      })
      // Released where nothing takes the drop: end it after the rows had their turn.
      .on_mouse_up("left", (_e, cx) => {
        const dragging = this.drag;
        if (!dragging) { this.press = null; return; }
        cx.timer.after(0, cx => { if (this.drag === dragging) this.endDrag(cx); });
      })
      .on_hover((hovered, cx) => { if (!hovered && (this.drag || this.press)) this.endDrag(cx); })
      .size_full().min_h(0).overflow_hidden().text_color(t.foreground).text_size(13)
      .when(!bare, el => el.rounded(10).bg(t.background).border_1().border_color(t.border))
      .child(h_flex().h(bare ? 32 : 42).flex_none().px(14).gap(6).items_center()
        .when(!bare, el => el.border_b(1).border_color(t.border))
        .when(Boolean(this.file), el => el.child(div().id("files-back").w(20).cursor_pointer().text_color(t.muted).on_click((_e, cx) => { this.show(null); cx.notify(); }).child("←")))
        .child((bare ? div().font_medium() : div().font_semibold()).child("Files"))
        .child(div().flex_1().min_w(0).truncate().text_right().text_size(12).text_color(count > 1 && !this.file ? t.accent : t.dim).child(heading))
        .when(Boolean(this.file), el => el
          .child(link("fp-edit", "Edit", () => openInTab(`${this.root}/${this.file}`, this.on)))
          .when(!this.on, el => el.child(link("fp-open-app", "Open", () => openDefault(`${this.root}/${this.file}`).catch(fail)))))
        .when(!this.file && Boolean(this.root), el => el
          .child(tool("fp-new-file", "file", () => act("newFile", target())))
          .child(tool("fp-new-folder", "folder", () => act("newFolder", target())))))
      .when(!this.file && Boolean(this.root), el => el.child(v_flex().flex_none().px(8).pt(8).pb(4).gap(6)
        .child(h_flex().gap(6).items_center()
          .child(Input.new(this.search).flex_1().min_w(0).h(28).px(8).rounded(7).border_1()
            .border_color(this.searchFocused ? t.accent : t.input).bg(t.background).text_size(12.5).text_color(t.foreground))
          .when(searching, el => el.child(div().id("fp-clear").w(18).flex_none().cursor_pointer().text_color(t.dim).hover(s => s.text_color(t.foreground))
            .on_click((_e, cx) => this.clearSearch(cx)).child("×"))))
        .child(h_flex().gap(4).items_center()
          .child(pill("fp-mode-name", "name", "File names"))
          .child(pill("fp-mode-text", "text", "Inside files"))
          .child(div().flex_1().min_w(0).truncate().text_right().text_size(11).text_color(t.dim).child(summary)))))
      .when(!this.file, el => el.child(v_flex().id("files-tree").flex_1().min_h(0).overflow_y_scrollbar().p(6)
        .when(Boolean(rootDrop), el => el.border_1().border_color(t.accent))
        .on_click(() => this.handle.focus())
        .on_mouse_down("right", (_e, cx) => { this.menu("", true); cx.notify(); })
        .children(rows)
        // The space below the list: drops here go to the root folder; a click clears the selection.
        .when(!searching, el => el.child(div().id("fp-drop-root").flex_1().min_h(56)
          .on_click((_e, cx) => { this.sel = select.empty(); cx.notify(); })
          .on_mouse_move((_e, cx) => this.over("", cx))
          .on_mouse_up("left", (e, cx) => { if (this.drag) this.drop(e.modifiers?.alt, cx); })
          .on_drop((e, cx) => this.dropFiles(e.paths, "", cx))))
        .when(!searching && (Boolean(this.error) || !this.entries.get("")?.length), el => el.child(div().p(8).text_size(12).text_color(t.dim).child(this.error || (this.loading ? "Loading files…" : this.root ? "No files" : "No folder"))))
        .when(!searching && this.limited, el => el.child(div().p(8).text_size(11).text_color(t.dim).child("File list limited to 500 entries per folder and 5,000 total")))
        .when(searching && this.found?.more, el => el.child(div().p(8).text_size(11).text_color(t.dim).child(this.mode === "name" ? `Showing the first ${MAX_NAME_HITS} matches` : "Showing the first 2,000 lines")))))
      .when(Boolean(this.file), el => el.child(this.code ? Editor.new(this.code).flex_1().min_h(0) : div().p(12).text_color(t.dim).child(this.fileError || "Loading file…")))
      .when(Boolean(d && this.dragPos), el => el.child(ghost()));
  }
}
