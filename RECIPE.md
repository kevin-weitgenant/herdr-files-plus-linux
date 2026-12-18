# Files Plus for Linux

A Files panel that works like a small desktop file manager. It lists the focused pane's folder as
a tree with a full-color vscode-icons icon per file and folder and Git marks on the right. A click
on a web page, image, video, PDF or other document opens it in the desktop's default app; a click
on code or text previews it in the panel. Ctrl-click and Shift-click select several rows, and the
right-click menu, the keys and drag and drop act on the whole selection: move, copy, cut, paste,
duplicate, copy paths, move to the Trash. It takes the place of Herdr's own `files` mod in a
layout's panel and also works on remote machines.

![Files Plus for Linux](preview.png)

## What you see

One column, base type 13px. With `props.bare` (the panel sits in a layout surface) there is no
frame and the header is 32px with "Files" in medium weight; without it the column is on
`background` with radius 10 and a 1px `border`, the header 42px with "Files" semibold and a 1px
`border` line below. Top to bottom:

- **Header**, 14px side padding. "Files", then right-aligned and truncated at 12px: the root
  folder's name in `dim`, or `N selected` in `accent` when more than one row is selected. On the
  right two 24px buttons, `muted` with a `hover` background: `+` and a file outline (New file), `+`
  and a folder outline (New folder); they create in the cursor row's folder, else the root.
  While a preview shows: a `←` back button before "Files", the file's path instead of the folder
  name, and two `accent` 12px links on the right: **Edit** (editor tab) and, on this computer,
  **Open** (default app).
- **Navigation row** (8px side padding, above the search box): four 24px icon buttons (lucide
  arrow-left, arrow-right, arrow-up, house; `muted`, 40% opacity when unavailable), then the path
  bar: 26px, radius 6, 1px `input` border, 12px type. It shows the root as crumbs, `~` for the home
  folder or `/`, separated by `›` in `dim`; more than four parts show the first, `…`, and the last
  three. The last crumb is `foreground` and medium, the others `muted`. Clicking the bar's empty
  space (or `…`, or Ctrl+L) turns it into a text input with an `accent` border; a bad path turns
  the border `ansi1` with the error below it.
- **Follow line**, 22px, 11.5px: "Following the focused terminal" in `dim`; while browsing,
  "Browsing on your own" in `blocked` on `hover` with "Back to terminal folder" in `accent` on the
  right.
- **Search**, 8px side padding, 8px above, 4px below: an input 28px tall, radius 7, 1px border
  (`accent` while focused, else `input`), placeholder `Search…`, 12.5px, with a `×` (18px, `dim`)
  while it has text. Below it two pills 22px tall, radius 5, 11.5px, "File names" and "Inside
  files" (the chosen one `foreground` on `selected`, the other `muted`), and right-aligned at 11px
  `dim` the result count or `Searching…`.
- **Tree**, scrolling, 6px padding. Rows 28px tall, radius 7, 7px gaps, left padding 8px + 18px
  per level: a 12px chevron on folders (blank on files), the 16px icon (folders switch to their
  opened icon), the truncated name, and a Git mark at 11px: `A` `ansi2`, `M` `blocked`, `D`/`U`
  `ansi1`. Selected rows are on `selected`; others get `hover` under the pointer. With more than
  one row selected, the cursor row also has a 1px `border`. Cut items and dragged rows are at 50%
  opacity; a folder that would take the drop is on `selected` with a 1px `accent` border. Below
  the rows a 56px empty area takes drops for the root (the tree gets an `accent` border then) and
  clears the selection when clicked.
- **Results** while searching: rows without indentation, the name (at most 200px) then its folder
  at 11.5px `dim`; for text search one row per file with its hit count and under it 24px rows per
  hit (line number in 34px, the line cut to about 160 characters around the match, 12px `muted`).
- **Preview**: a read-only code editor in the person's font at 12px with theme syntax colors
  (keyword `ansi5`, string `ansi2`, comment `dim`, function `ansi4`, type `ansi3`, number `ansi1`,
  constant `ansi6`); text past 400,000 characters is cut.
- **Drag label**: a 26px chip at the pointer, `popover` with `shadow_md`, the item's icon and name
  (or `N items`), then `→ <folder>`, `copy to <folder>`, or `can't drop here` in `dim`.
- **Context menu**, a 240px popup, 5px padding, 12.5px: 26px rows, radius 6, key hints at 11px
  `dim` on the right, 1px `border` separators, disabled items `dim`, the delete item `ansi1`.
- **Dialogs**, 420px wide, 18px padding on `popover`. Rename / New file / New folder: title at
  15px semibold, `Esc` hint, `in <folder>`, an input 36px (radius 9, `accent` border, `ansi1` on
  error), the error, then Cancel (`raised`) and Rename/Create (`solid`). Rename preselects the name
  without its extension. Delete, 170px tall: `Move “name” to Trash?` / `Move N items to Trash?`
  with "You can restore it from the Trash in your file manager.", or without a Trash `Delete
  “name”?` / `Delete N items?` with "This deletes it (them) permanently[, with everything inside].
  It can't be undone."; Cancel and a red (`ansi1`) button.
- **Editor tab** (Open in editor tab / Edit): a tab named after the file (`● name` while
  unsaved), a 30px bar with the icon, the path in `muted`, the save state, a find box, and the
  editable file below. Unchanged from Files Plus.

## How it behaves

- **Where it looks:** the focused pane's folder on its machine, else the space's folder. It
  follows focus and keeps each folder's open folders and preview. Reloads on a folder watch (this
  machine), every 10 s, and after any change it makes.
- **Browsing:** double-clicking a folder, a crumb, ↑ (Alt+↑ or Backspace), ⌂, a typed path or
  the menu's "Go into folder" makes that folder the root and stops following focus. ← and →
  (Alt+←/→) walk a 50-step history. Typed paths take `~`, `~/x`, absolute and relative paths and
  are checked with `sh` on the space's machine (`resolveDir`). "Back to terminal folder" follows
  focus again and puts the browsed folder on the history. A browsed folder at `/`, one level deep or
  the home folder isn't watched (the 10 s reload covers it). "Open terminal here" runs
  `terminal.open {folder, place: "tab"}`.
- **Click rule:** folders open and close. A file whose extension is a web page (`html htm xhtml
  mhtml`), image (`png jpg jpeg gif webp avif bmp ico tif tiff heic heif svg psd xcf raw cr2 nef`),
  video (`mp4 m4v mov mkv webm avi wmv flv mpg mpeg 3gp ogv`), audio (`mp3 wav flac ogg oga opus
  m4a aac wma aiff mid midi`), document (`pdf epub mobi djvu doc docx odt rtf xls xlsx ods ppt pptx
  odp numbers pages`), archive (`zip tar gz tgz bz2 xz zst 7z rar iso dmg deb rpm appimage`) or
  other binary (`ttf otf woff woff2 exe msi bin sqlite db`) opens in the default app. Anything else
  previews. If the preview finds a NUL byte, or the file can't be read as text (over 1 MiB), it
  goes to the default app instead. On a remote machine everything previews (no local app).
- **Default app:** Linux `setsid -f xdg-open <path>` (returns at once, the app outlives the
  panel); macOS `open`; Windows `cmd /c start`. **Show in file manager:** Linux calls
  `org.freedesktop.FileManager1.ShowItems` over `gdbus` (the item selected), else opens the
  folder; macOS `open -R`; Windows `explorer /select,`.
- **Selection:** a plain click selects one row (and opens it); Ctrl-click toggles a row; Shift-click
  selects from the anchor (the last plain or Ctrl click) to the row in drawing order; Ctrl+Shift
  adds that range. Ctrl and Shift clicks only select. ↑/↓ move the cursor and select it alone;
  Shift+↑/↓ extend from the anchor. Ctrl+A selects every drawn row. Rows that stop being drawn
  (a folder closed, a file gone) leave the selection. Esc clears it.
- **Acting on the selection:** a right-click on a selected row opens the menu for all selected
  rows; on an unselected row it selects just that row first. Rows inside a selected folder are
  dropped from the action (the folder carries them). Keys act on the cursor row's selection the
  same way.
- **Menu items:** Open and Open in editor tab (one file), Open with default app (this computer;
  `Open N items with default app`), New file… and New folder… (a folder or the root), Rename… (one
  item), Duplicate, Cut, Copy (`… N items`), Paste (`Paste N items`, disabled with nothing to
  paste or from another machine), Copy path / Copy N paths (newline-separated, absolute), Copy
  relative path, Show in file manager (this computer, one item), Move to Trash / Delete….
  ↑/↓ and Enter work in the menu. Paths go to the clipboard with `cx.write_to_clipboard` and a
  2.5 s notification.
- **Keys** after clicking a row: ↑/↓ (Shift extends), ←/→ close/open a folder (← on a file goes
  to its folder), Enter opens (the click rule), Space previews, F2 renames, Ctrl+A, Ctrl+C,
  Ctrl+X, Ctrl+V, Ctrl+Shift+C copy path, Ctrl+D duplicate, Delete or Ctrl+Backspace deletes,
  Esc clears the selection (or the search, or closes the preview). Ctrl+F focuses File names
  search, Ctrl+Shift+F Inside files. The platform key (Cmd) works as Ctrl.
- **Delete:** on this computer, when `gio`, `trash-put` or `trash` exists, items go to the Trash
  (`gio trash -- <path>`), checked once per machine with `command -v`. Without one, and on remote
  machines, the dialog says the delete is permanent and it runs `rm -rf --`. A trash request with
  no trash program fails with a message; it never falls back to `rm`.
- **Drag and drop:** press a row and move 5px. Dragging a selected row drags every selected
  top-level row; an unselected row is selected first. The target is the folder under the pointer,
  a file's folder, or the root below the list; a closed folder opens after 0.7 s. Release to move,
  Alt to copy. Refused: a folder into itself or its children, or a move where every item is
  already in the target. Items already in the target are skipped. Files dropped from outside the
  app are copied in (this computer only).
- **Name clashes:** copies and duplicates take a free name (`name copy.ext`, `name copy 2.ext`);
  move, rename and new refuse a taken name. Renaming only the letter case works.
- **Clipboard:** Copy/Cut keep absolute paths and the machine in shared state; a paste on another
  machine is refused; a paste after Cut empties it.
- **Search:** as Files Plus. File names: `git ls-files` (minus ignored and deleted) or `find`,
  case-insensitive substring of the path, best first. Inside files: `rg`, else `git grep`, else
  `grep`, at most 50 hits per file and 2,000 lines. A text hit previews the file with that line
  selected; Ctrl/Shift on a result selects it.
- Errors show as a `notify` titled "Files" at level error.

## Built from

- One mod folder `mods/files-plus-linux/`, `mod.json` `{ "place": "none", "version": "1.0.0" }`.
  `main.js` is one `View` that becomes the panel (no props), an editor tab (`{ file, on, line }`),
  the menu (`{ menu: true, ctx }`, popup) or a dialog (`{ dialog, ctx, value }`).
  `ctx` = `{ key, root, on, rel, dir, items, trash }`.
- Modules: `panel.js` (the panel), `actions.js` (what each action does, the menu's items),
  `overlays.js` (menu, dialogs), `filetab.js` (editor tab), `ops.js` (operations, listing, Git
  marks, search over `exec` on the space's machine), `scripts.js` (the shell scripts; success is
  a `__ok__` marker on stdout because remote transports can drop stderr and exit codes),
  `platform.js` (default app, file manager), `kinds.js` (click rule), `selection.js` (selection
  rules), `search.js` (ranking and grep parsing), `names.js` (mod name and shared keys),
  `icons-for.js` + `icons.js` + `icons/` (1,310 vscode-icons 13.0.0 SVGs, built by
  `scripts/build_icons.py`). `kinds.js`, `selection.js`, `search.js` and `scripts.js` import
  nothing from Herdr, so `node --test tests/` runs them.
- `herdr`: `spaces`, `panes`, `focused`, `exec`, `readTextFile`, `writeTextFile`, `watchFolder`,
  `theme`, `settings`, `window` (`platform`), `props`, `shared`/`setShared`
  (`files-plus-linux.clipboard`, `.rev`, `.reveal`, `.tabs`, `.goto`), `openOverlay`,
  `closeOverlay`, `notify`, `run` (`tab.new`, `tab.select`, `space.select`, `tab.rename`),
  `checking`. `gpui-kit`: `View`, `div`, `svg`, `image`; `gpui-base`: `v_flex`, `h_flex`,
  `Editor`, `EditorState`, `InputState`, `Input`, `v_virtual_list`, `VirtualListScrollHandle`,
  `Scrollbar`.
- Programs: `sh`, `git`, `find`, `cp`, `mv`, `mkdir`, `rm`, `gio`/`trash-put`/`trash`,
  `rg`/`grep`, `xdg-open`, `setsid`, `gdbus` (macOS `open`; Windows `cmd`, `explorer`,
  `powershell` for listing).
- Wiring: the layout's panel block `{ "id": "files", "type": "block", "content": { "mod":
  "files-plus-linux", "props": { "bare": true } } }`. `install.sh --use <layout>` sets it.

## Watch out

- Install by copying the folder. Through a symlinked mod folder `image()` doesn't load the color
  icons (`svg()` still does), so the tree shows names without icons.
- Icons load in the background and nothing redraws the panel when they arrive; the panel redraws
  0.3 s and 1.2 s after rows load, or they would stay blank until the mouse moves over it.
- Drag and drop is built from mouse down/move/up: `drag_paths` drags only reach terminals and
  `on_drop` only gets files from outside. A release outside a row ends on the next tick so rows
  handle it first; a click within 400 ms of a drop is ignored.
- The panel and its overlays are separate instances of one mod and talk only through `shared`.
- `e.key` for letters is lower-cased before matching so Ctrl+Shift+C is seen as `c`.
- Limits: 500 entries per folder, 5,000 in the tree; 20,000 files for the name search; previews
  cut at 400,000 characters; editor tabs and previews read at most 1 MiB. No copy or move between
  machines; files on other machines are read-only in the editor.

## Done when

- `npm test` passes and `herdr-app check` on the installed folder passes; the Files panel shows
  colored icons within a couple of seconds.
- Clicking an `.html` opens it in the default browser, an `.mp4` in the default player, a `.md`
  previews in the panel; Edit opens it in a tab and Ctrl+S saves.
- Ctrl-click three files, right-click one: the menu says `Move 3 items to Trash`, and after
  confirming they are in the desktop Trash and restorable.
- Shift-click selects a range; dragging it onto a folder moves all of them; with Alt it copies
  them as `name copy.ext` where names clash.
- F2 renames; renaming onto a taken name is refused in the dialog.
- Copy path on two selected rows puts both absolute paths, one per line, on the clipboard.
