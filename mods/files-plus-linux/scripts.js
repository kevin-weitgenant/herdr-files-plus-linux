// The shell scripts behind every file operation (no Herdr imports: tests/ run them with sh).
// Each runs as `sh -c "<PRELUDE>{ <script>; } && printf '\n__ok__'" files-plus <args…>`;
// some remote transports drop stderr and exit codes, so success is the "__ok__" marker.
// Nothing ever overwrites: copies take a free name, moves and renames refuse a taken one.

export const PRELUDE = `exec 2>&1
taken() { [ -e "$1" ] || [ -L "$1" ]; }
free() { d=$1; b=$2; case "$b" in ?*.*) s=\${b%.*}; e=.\${b##*.};; *) s=$b; e=;; esac
  t="$d/$b"; n=1
  while taken "$t"; do if [ $n -eq 1 ]; then t="$d/$s copy$e"; else t="$d/$s copy $n$e"; fi; n=$((n+1)); done
  printf %s "$t"; }
`;

export const SCRIPTS = {
  // $1 source, $2 destination folder
  copy: `t=$(free "$2" "\${1##*/}") && cp -Rp "$1" "$t"`,
  // $1 source, $2 destination folder
  move: `t="$2/\${1##*/}"; if taken "$t"; then echo "\\"\${1##*/}\\" already exists there"; exit 1; fi; mv "$1" "$t"`,
  // $1 old path, $2 new path, $3 "case" when only the letter case changes
  rename: `if [ "$3" != case ] && taken "$2"; then echo "\\"\${2##*/}\\" already exists"; exit 1; fi; mv "$1" "$2"`,
  newFile: `if taken "$1"; then echo "\\"\${1##*/}\\" already exists"; exit 1; fi; : > "$1"`,
  newFolder: `if taken "$1"; then echo "\\"\${1##*/}\\" already exists"; exit 1; fi; mkdir "$1"`,
  // $1 path, $2 "trash" or "rm". Trash: gio (Linux desktops, restorable from the file
  // manager), trash-put (trash-cli), or macOS's trash. Never falls back to rm silently.
  delete: `if [ "$2" = trash ]; then
    if command -v gio >/dev/null 2>&1; then gio trash -- "$1"
    elif command -v trash-put >/dev/null 2>&1; then trash-put -- "$1"
    elif command -v trash >/dev/null 2>&1; then trash "$1"
    else echo "No trash command on this machine (install gio or trash-cli)"; exit 1; fi
  else rm -rf -- "$1"; fi`,
  // $1 a typed path (~, ~/x, absolute, or relative to $2), $2 the folder shown. Prints the
  // folder's absolute path, or fails when it isn't a folder.
  resolveDir: `p=$1; case "$p" in "~") p=$HOME;; "~/"*) p="$HOME/\${p#"~/"}";; /*) ;; *) p="$2/$p";; esac
  if [ -d "$p" ]; then cd -- "$p" && pwd; else echo "No folder \\"$1\\""; exit 1; fi`,
  // Prints "yes" when the delete script can use a trash.
  hasTrash: `if command -v gio >/dev/null 2>&1 || command -v trash-put >/dev/null 2>&1 || command -v trash >/dev/null 2>&1; then printf yes; fi`,
};

export const command = (op, args) =>
  ["-c", `${PRELUDE}{ ${SCRIPTS[op]}; } && printf '\\n__ok__'`, "files-plus", ...args];
