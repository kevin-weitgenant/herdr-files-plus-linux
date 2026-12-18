// The vscode-icons icon for a file or folder, picked like VS Code does: exact name,
// then the longest extension ("d.ts" before "ts"), then the default.
import { image } from "gpui-kit";
import ICONS from "./icons.js";
import { asset } from "./names.js";

export function iconFor(name, dir, open) {
  const n = name.toLowerCase();
  let icon;
  if (dir) {
    const d = ICONS.dirs[n];
    icon = d ? d[open ? 1 : 0] : open ? ICONS.folderOpen : ICONS.folder;
  } else {
    icon = ICONS.names[n];
    for (let i = n.indexOf("."); !icon && i >= 0; i = n.indexOf(".", i + 1)) icon = ICONS.exts[n.slice(i + 1)];
    icon ??= ICONS.file;
  }
  return image(asset(`icons/${icon}.svg`)).size(16).flex_none();
}
