#!/bin/sh
# Installs (or updates) the files-plus-linux mod into the Herdr app's home and checks it.
#   ./install.sh                 copy the mod in
#   ./install.sh --use <layout>  also point that layout's Files panel at it (a backup is kept)
# The mod is copied, not linked: Herdr doesn't load the mod's color icons through a symlink.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
home=${HERDR_APP_HOME:-$HOME/.config/herdr-app}
dest="$home/mods/files-plus-linux"

[ -d "$home" ] || { echo "No Herdr app home at $home"; exit 1; }
[ -L "$dest" ] && rm "$dest"
mkdir -p "$dest"
# Mirror the mod, keeping the type files Herdr writes into the folder.
rsync -a --delete --exclude gpui-kit.d.ts --exclude jsconfig.json "$here/mods/files-plus-linux/" "$dest/"
echo "Copied to $dest"

if command -v herdr-app >/dev/null 2>&1; then herdr-app check "$dest" 2>&1 | tail -1
else echo "herdr-app not on PATH: skipped the check"; fi

if [ "${1:-}" = "--use" ]; then
  layout="$home/layouts/${2:?--use needs a layout name, e.g. my-main}.json"
  [ -f "$layout" ] || { echo "No layout $layout (clone one first: herdr-app do layout.clone '{\"name\":\"main\",\"as\":\"my-main\"}')"; exit 1; }
  cp "$layout" "$layout.bak-files-plus-linux-$(date +%Y%m%d-%H%M%S)"
  # The Files panel block is the one with "id": "files"; its content names the mod.
  python3 - "$layout" <<'PY'
import json, sys
path = sys.argv[1]
doc = json.load(open(path))
found = []
def walk(node):
    if isinstance(node, dict):
        if node.get("id") == "files" and isinstance(node.get("content"), dict) and "mod" in node["content"]:
            found.append(node["content"]["mod"]); node["content"]["mod"] = "files-plus-linux"
        for v in node.values(): walk(v)
    elif isinstance(node, list):
        for v in node: walk(v)
walk(doc)
if not found: sys.exit("No block with \"id\": \"files\" in " + path)
json.dump(doc, open(path, "w"), indent=2); open(path, "a").write("\n")
print("Files panel in", path, "now uses files-plus-linux (was", ", ".join(found) + ")")
PY
fi
