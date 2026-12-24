// The mod's name in one place: overlays, file tabs, asset paths and shared keys use it.
// Rename the folder? Change MOD here and nothing else.
export const MOD = "files-plus-linux";

export const asset = (path) => `mods/${MOD}/${path}`;
export const ICON = (name) => asset(`${name}.svg`);

// Keys of the state shared between the panel, its menu, its dialogs and its file tabs.
export const KEY = {
  chatFolders: "herdr-chat.folders", // written by herdr-chat's chats: pane id -> folder
  clipboard: `${MOD}.clipboard`, // { mode: "copy" | "cut", on, paths: [absolute] }
  rev: `${MOD}.rev`,             // bumped after any change: panels reload
  reveal: `${MOD}.reveal`,       // { key, rel, preview, n }: show a path in the panel
  tabs: `${MOD}.tabs`,           // "<machine>:<path>" -> tab id of its file tab
  goto: `${MOD}.goto`,
  navigate: `${MOD}.navigate`,   // { key, path, on, n }: make a folder the panel's top           // { key, line, n }: move a file tab to a line
};
