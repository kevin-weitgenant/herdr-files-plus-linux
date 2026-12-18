// Files Plus for Linux: Herdr's Files panel, grown into a small file manager.
// One mod, several faces, picked by props:
//   (none)          the panel in the layout          panel.js
//   { file }        a file in an editor tab          filetab.js
//   { menu }        the right-click menu             overlays.js
//   { dialog }      rename / new / delete dialogs    overlays.js
// What clicks, keys and menu items do is in actions.js; file operations in ops.js
// (their shell scripts in scripts.js); the default app and file manager in platform.js.
import { View } from "gpui-kit";
import { props } from "herdr";
import { Panel } from "./panel.js";
import { FileTab } from "./filetab.js";
import { Menu, NameDialog, DeleteDialog } from "./overlays.js";

export default class FilesPlus extends View {
  init(_props, cx) {
    const p = props();
    this.part = p?.file ? new FileTab(cx)
      : p?.menu ? new Menu(cx)
      : p?.dialog === "delete" ? new DeleteDialog(cx)
      : p?.dialog ? new NameDialog(cx)
      : new Panel(cx);
  }

  async close(cx) { await this.part?.close?.(cx); }

  render(cx) { return this.part.render(cx); }
}
