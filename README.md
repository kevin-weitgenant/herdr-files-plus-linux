# Files Plus for Linux

A [Herdr](https://herdr.dev) mod: the Files panel as a small file manager that works on Linux.
Click an `.html` and it opens in a Herdr browser pane, a video in your player, a PDF in your viewer; code
and text preview right in the panel. Select several files with Ctrl and Shift, then move, copy,
cut, paste, duplicate or trash them together. Right-click for everything else.

<table>
  <tr>
    <td align="center"><img src="preview.png" width="260" alt="Files Plus for Linux panel"><br><sub>Path bar: go anywhere on your computer</sub></td>
    <td align="center"><img src="screenshots/right-click-menu.png" width="260" alt="Right-click menu on a file"><br><sub>Right-click a file</sub></td>
    <td align="center"><img src="screenshots/multi-select.png" width="260" alt="Seven folders selected, with the menu acting on all of them"><br><sub>Select several: the menu acts on all of them</sub></td>
  </tr>
</table>

Based on [samucars/herdr-files-plus](https://github.com/samucars/herdr-files-plus) (MIT), which
brought the editing panel, drag to move, search and the vscode-icons. This version adds the
default-app clicks, multi-select, the Linux Trash and file manager, and splits the code into modules
with tests.

## What it does

- **Local HTML:** single-click `.html` or `.htm` to open a focused browser pane, automatically zoomed to fill the current Herdr tab. Use Herdr’s usual pane-zoom shortcut to return to the split. This reuses Herdr Chat’s single-file preview helper and requires its `herdr-browser` setup. For a page with separate CSS, JS, or images, or to use your normal browser profile, right-click → **Open in default browser**. Remote HTML stays a source preview.
- **Click other files:** images, video, audio, PDFs, Office files and
  archives open in the app your desktop uses for them (`xdg-open`). Everything else previews in
  the panel, read-only; **Edit** in the preview's header opens it in an editor tab (Ctrl+S saves),
  **Open** sends it to the default app. A file that turns out to be binary goes to the default app.
- **Select several:** Ctrl-click adds or removes a row, Shift-click selects a range, Ctrl+A selects
  everything shown, Shift+↑/↓ extends. The header says how many are selected.
- **Act on the selection:** right-click a selected row and the menu acts on all of them: open with
  default app, duplicate, cut, copy, copy paths, move to Trash. Drag a selected row and the whole
  selection moves (hold Alt to copy).
- **Right-click menu:** Open, Open in editor tab, Open with default app, New file, New folder,
  Rename, Duplicate, Cut, Copy, Paste, Copy path, Copy relative path, Show in file manager,
  Move to Trash. Right-click the empty area for the folder you are in.
- **Trash, not rm:** on Linux, delete uses `gio trash` (or `trash-put`), so you can restore from
  your file manager's Trash. If neither exists it says so; it never falls back to deleting quietly.
  On another machine (ssh) there is no Trash, and the dialog says the delete is permanent.
- **Never overwrites:** copies become `name copy.ext`, `name copy 2.ext`; moves and renames refuse a
  name that is taken.
- **Go anywhere:** the path bar shows where you are (`~ › Desktop › jamef`); click a part to
  jump there, or click the empty space (Ctrl+L) and type a path like `~/Downloads` or `/etc`.
  ← → ↑ ⌂ go back, forward, up and home (Alt+←/→/↑, Backspace). Double-click a folder to go into
  it. While you browse, the panel stops following the terminal; **Back to terminal folder** follows
  it again. Right-click has **Go into folder** and **Open terminal here**.
- **Search:** *File names* filters the whole tree (it respects `.gitignore`); *Inside files* finds
  text with `rg`, `git grep` or `grep`.
- Git marks, the vscode-icons icon set, remote machines, and drops from your file manager, as in
  Files Plus.

### Keys

After clicking a row: ↑/↓ move (Shift extends) · ←/→ close/open · Enter open · Space preview ·
F2 rename · Ctrl+A select all · Ctrl+C / Ctrl+X / Ctrl+V copy, cut, paste · Ctrl+Shift+C copy path ·
Ctrl+D duplicate · Delete trash · Esc clear · Alt+←/→ back/forward · Alt+↑ or Backspace up ·
Ctrl+L type a path. Ctrl+F searches names, Ctrl+Shift+F inside files.

## Install

```sh
git clone https://github.com/kevin-weitgenant/herdr-files-plus-linux
cd herdr-files-plus-linux
./install.sh --use my-main
```

`install.sh` copies `mods/files-plus-linux` into `~/.config/herdr-app/mods/` and runs
`herdr-app check`. With `--use <layout>` it also points that layout's Files panel (the block with
`"id": "files"`) at the mod, keeping a backup of the layout. Herdr's shipped layouts are read-only, so
clone one first if you don't have your own:

```sh
herdr-app do layout.clone '{"name":"main","as":"my-main"}'
```

Run `./install.sh` again to update. Copy the folder rather than symlinking it: Herdr doesn't load
the mod's color icons through a symlink.

Or ask the agent in your Herdr window: *"Add the mod herdr.dev/mods/kevin-weitgenant/herdr-files-plus-linux
and use it as my Files panel."*

To go back, set the Files block's `"mod"` to what it was (the backup has it), or `files` for Herdr's own.

**Heads-up:** this mod runs programs (`sh`, `git`, `cp`, `mv`, `gio`, `xdg-open`, `gdbus`, `rg`/`grep`)
and changes files in the folder you are looking at. It doesn't use the network.

## Requirements

- Linux with `xdg-open` (default apps) and `gio` or `trash-cli` (Trash). Show in file manager uses
  the `org.freedesktop.FileManager1` D-Bus interface when your file manager offers it, else opens
  the folder.
- macOS works too (`open`, `trash`); Windows only for browsing, as upstream.

## Develop

```sh
npm test          # selection, click rules, search parsing, and the real shell scripts on a temp folder
./install.sh      # copy into Herdr; the panel reloads by itself
```

| File | What it holds |
| --- | --- |
| `main.js` | Entry: picks the panel, an editor tab, the menu or a dialog from `props()` |
| `panel.js` | The Files panel: tree, selection, keys, drag and drop, preview, search |
| `actions.js` | What clicks, keys and menu items do; the menu's items |
| `overlays.js` | The right-click menu and the rename / new / delete dialogs |
| `filetab.js` | A file in an editor tab (Ctrl+S, find) |
| `ops.js` | File operations, listing, Git marks and search, run with `sh` on the space's machine |
| `scripts.js` | The shell scripts behind each operation (tested directly) |
| `platform.js` | Default app and file manager, per OS |
| `kinds.js` | Which files open in the default app and which preview |
| `selection.js` | Multi-select rules (Ctrl, Shift, arrows) |
| `search.js` | Ranking name matches, parsing grep output |
| `names.js` | The mod's name and its shared-state keys, in one place |
| `icons-for.js`, `icons.js`, `icons/` | vscode-icons lookup and the icons |

See [RECIPE.md](RECIPE.md) for the full behavior.

## License

MIT. Icons from [vscode-icons](https://github.com/vscode-icons/vscode-icons) (MIT).
