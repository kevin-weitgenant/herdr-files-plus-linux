// What the panel's clicks, keys and right-click menu do. Shared by the panel and the menu overlay.
//
// ctx: { key, root, on, rel, dir, items, trash }
//   rel/dir: the row acted on ("" = the root folder)
//   items:   every selected row ([{ rel, dir }]); the menu and keys act on all of them
//   trash:   whether delete can use the Trash on this machine
import { previewHtml, zoomPreview, openLinuxBrowser } from './html.js';
import { appHome, readTextFile, hc, exec, window, spaces, panes, focused, run, shared, setShared, openOverlay, notify } from "herdr";
import * as ops from "./ops.js";
import { MOD, KEY } from "./names.js";
import { clickKind } from "./kinds.js";
import { topLevel } from "./selection.js";
import { openDefault, showInFileManager, fileManagerName } from "./platform.js";

export const joinPath = (root, rel) => rel ? `${root === "/" ? "" : root}/${rel}` : root;
export const abs = (ctx, rel = ctx.rel) => joinPath(ctx.root, rel);
export const folderOf = (ctx) => ctx.dir ? abs(ctx) : ops.parent(abs(ctx));
export const relOf = (ctx, path) => path === ctx.root ? "" : path.startsWith(ctx.root + "/") ? path.slice(ctx.root.length + 1) : null;
export const fail = (e) => notify({ title: "Files", body: String(e?.message ?? e), level: "error" });

// The rows an action takes: the selection, minus rows inside a selected folder.
export function targets(ctx) {
  const items = ctx.items?.length ? ctx.items : ctx.rel ? [{ rel: ctx.rel, dir: ctx.dir }] : [];
  const keep = new Set(topLevel(items.map(i => i.rel)));
  return items.filter(i => keep.has(i.rel));
}
const paths = (ctx) => targets(ctx).map(i => abs(ctx, i.rel));

// Asks the panel to show a path: expand its folders, select it, preview it if `preview`.
export function reveal(ctx, path, preview = false) {
  const rel = relOf(ctx, path);
  if (rel !== null) setShared(KEY.reveal, { key: ctx.key, rel, preview, n: Date.now() });
}

// ---- Files in their own editor tab ---------------------------------------------
// The tab's only pane is this mod with props { file, on, line }. KEY.tabs maps
// "<machine>:<path>" to that tab, so opening the file again selects it.
export const tabKey = (path, on) => `${on ?? ""}:${path}`;
// Tabs that hold a pane of this mod (a file tab; the panel lives in the layout, not a tab).
export const fileTabs = () => new Set(panes().filter(p => p.mod === MOD && !p.terminal).map(p => p.tab));
const lastOpen = new Map();
export function openInTab(path, on, line = 0) {
  const k = tabKey(path, on), id = (shared(KEY.tabs) ?? {})[k];
  const space = id && fileTabs().has(id) && spaces().find(s => s.tabs.some(t => t.id === id));
  if (space) {
    if (!space.active) run("space.select", { id: space.id });
    run("tab.select", { id });
    if (line > 0) setShared(KEY.goto, { key: k, line, n: Date.now() });
    return;
  }
  // A double-click sends two clicks: the tab from the first isn't registered yet.
  if (Date.now() - (lastOpen.get(k) ?? 0) < 1500) return;
  lastOpen.set(k, Date.now());
  run("tab.new", { name: ops.base(path), mod: MOD, props: { file: path, on: on ?? null, line } });
}

// A click on a file: HTML, images, video, PDFs… go to the default app; text previews in
// the panel. On another machine there is no local app, so everything previews.
export function openFile(ctx, rel, cx) {
  const path = abs(ctx, rel);
  if (!ctx.on && clickKind(path) === 'html') return cx.spawn(async task => {
    try {
      const address = await previewHtml({...ctx, rel}, {appHome, readTextFile, hc});
      await zoomPreview(address, ctx.tab, {focused, panes, run, sleep: ms => task.sleep(ms)});
    } catch (e) { fail(e); }
  });
  if (!ctx.on && clickKind(path) === "external") return openDefault(path).catch(fail);
  reveal(ctx, path, true);
}

const dialog = (props, height) => openOverlay({ mod: MOD, kind: "dialog", width: 420, ...(height ? { height } : {}), props });

export async function act(name, ctx, cx) {
  try {
    switch (name) {
      case "open": return openFile(ctx, ctx.rel, cx);
      case "edit": return openInTab(abs(ctx), ctx.on);
      case "goInto": return setShared(KEY.navigate, { key: ctx.key, path: abs(ctx), on: ctx.on ?? null, n: Date.now() });
      case "terminalHere": return run("terminal.open", { folder: folderOf(ctx), place: "tab" });
      case 'openBrowser':
        if (ctx.on || ctx.dir || clickKind(ctx.rel) !== 'html') return;
        return await (window()?.platform === 'linux' ? openLinuxBrowser(abs(ctx), exec) : openDefault(abs(ctx)));
      case "openDefault": for (const p of paths(ctx)) await openDefault(p); return;
      case "showInFileManager": return showInFileManager(abs(ctx), ctx.dir);
      case "rename": return dialog({ dialog: "rename", ctx, value: ops.base(abs(ctx)) });
      case "newFile": case "newFolder":
        return dialog({ dialog: name, ctx: { ...ctx, rel: relOf(ctx, folderOf(ctx)), dir: true, items: [] }, value: "" });
      case "delete": return targets(ctx).length && dialog({ dialog: "delete", ctx }, 170);
      case "copy": case "cut": return setShared(KEY.clipboard, { mode: name, on: ctx.on ?? null, paths: paths(ctx) });
      case "paste": {
        const n = await ops.paste(folderOf(ctx), ctx.on);
        if (n) { ops.changed(); if (ctx.dir && ctx.rel) reveal(ctx, folderOf(ctx)); }
        return;
      }
      case "duplicate": for (const p of paths(ctx)) await ops.copy(p, ops.parent(p), ctx.on); return ops.changed();
      case "copyPath": case "copyRelPath": {
        const list = name === "copyPath" ? paths(ctx) : targets(ctx).map(i => i.rel);
        const text = list.length ? list.join("\n") : abs(ctx);
        cx?.write_to_clipboard(text);
        return notify({ title: list.length > 1 ? `${list.length} paths copied` : "Path copied", body: text, timeout: 2500 });
      }
    }
  } catch (e) { ops.changed(); fail(e); }
}

// An item is [action, label, hint, disabled, danger]; "-" is a separator.
export function menuItems(ctx) {
  const clip = shared(KEY.clipboard), top = !ctx.rel, local = !ctx.on;
  const n = targets(ctx).length, many = n > 1;
  const html = local && !many && !ctx.dir && clickKind(ctx.rel) === 'html';
  const canPaste = Boolean(clip?.paths?.length) && (clip.on ?? null) === (ctx.on ?? null);
  const count = (label) => many ? `${label} ${n} items` : label;
  return [
    !many && !top && ctx.dir && ["goInto", "Go into folder", "Double-click"],
    !many && ["terminalHere", "Open terminal here"],
    !many && "-",
    !many && !ctx.dir && ["open", html ? "Preview in Herdr" : "Open", "↩"],
    !many && !ctx.dir && ["edit", "Open in editor tab"],
    html && ['openBrowser', 'Open in default browser'],
    local && !html && !top && ["openDefault", many ? `Open ${n} items with default app` : "Open with default app"],
    !many && (ctx.dir || top) && ["newFile", "New file…"],
    !many && (ctx.dir || top) && ["newFolder", "New folder…"],
    "-",
    !top && !many && ["rename", "Rename…", "F2"],
    !top && ["duplicate", count("Duplicate"), "Ctrl+D"],
    !top && "-",
    !top && ["cut", count("Cut"), "Ctrl+X"],
    !top && ["copy", count("Copy"), "Ctrl+C"],
    ["paste", clip?.paths?.length > 1 ? `Paste ${clip.paths.length} items` : "Paste", "Ctrl+V", !canPaste],
    "-",
    ["copyPath", many ? `Copy ${n} paths` : "Copy path", "Ctrl+Shift+C"],
    !top && ["copyRelPath", many ? `Copy ${n} relative paths` : "Copy relative path"],
    local && !many && ["showInFileManager", `Show in ${fileManagerName()}`],
    !top && "-",
    !top && ["delete", ctx.trash ? (many ? `Move ${n} items to Trash` : "Move to Trash") : count("Delete") + "…", "Del", false, true],
  ].filter(Boolean).filter((it, i, all) => it !== "-" || (i > 0 && all[i - 1] !== "-" && i < all.length - 1));
}
