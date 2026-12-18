// Handing files to the desktop: the default app, the file manager. This computer only.
// Linux uses xdg-open (your default browser for .html, your player for .mp4, …),
// started with setsid so the app outlives the panel and exec returns at once.
import { exec, window } from "herdr";

const platform = () => window()?.platform ?? "linux";

export async function openDefault(path) {
  const p = platform();
  if (p === "macos") return check(await exec("open", [path]));
  if (p === "windows") return check(await exec("cmd", ["/c", "start", "", path]));
  return check(await exec("sh", ["-c", 'command -v xdg-open >/dev/null || { echo "xdg-open is not installed"; exit 1; }; setsid -f xdg-open "$1" >/dev/null 2>&1', "files-plus", path]));
}

// Opens the file manager at the item's folder, with the item selected when it can.
export async function showInFileManager(path, dir) {
  const p = platform();
  if (p === "macos") return check(await exec("open", ["-R", path]));
  if (p === "windows") return exec("explorer", [`/select,${path.replace(/\//g, "\\")}`]);
  // Linux: the FileManager1 D-Bus interface selects the item (Nautilus, Dolphin, Nemo,
  // Thunar…); without it, open the folder itself.
  const uri = "file://" + encodeURI(path).replace(/#/g, "%23").replace(/\?/g, "%3F").replace(/'/g, "%27");
  const r = await exec("gdbus", ["call", "--session", "--dest", "org.freedesktop.FileManager1",
    "--object-path", "/org/freedesktop/FileManager1", "--method", "org.freedesktop.FileManager1.ShowItems",
    `['${uri}']`, ""], { timeout: 5000 }).catch(() => null);
  if (r?.code === 0) return;
  return openDefault(dir ? path : path.slice(0, path.lastIndexOf("/")) || "/");
}

export const fileManagerName = () => ({ macos: "Finder", windows: "Explorer" })[platform()] ?? "file manager";

function check(r) {
  if (r && r.code !== 0) throw new Error((r.stdout || r.stderr || "Could not open it").trim());
}
