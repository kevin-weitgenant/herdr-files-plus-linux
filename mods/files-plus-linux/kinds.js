// What a click on a file does, decided by its name alone (no Herdr imports: tested in tests/).
//   "external": open it in the system's default app (a browser for HTML, a player for video…)
//   "preview":  show its text in the panel
// A file previewed that turns out to be binary is sent to the default app too (see panel.js).

const EXTERNAL = new Set([
  // web pages: the browser shows them as pages
  "xhtml", "mhtml",
  // images
  "png", "jpg", "jpeg", "gif", "webp", "avif", "bmp", "ico", "tif", "tiff", "heic", "heif", "svg", "psd", "xcf", "raw", "cr2", "nef",
  // video
  "mp4", "m4v", "mov", "mkv", "webm", "avi", "wmv", "flv", "mpg", "mpeg", "3gp", "ogv",
  // audio
  "mp3", "wav", "flac", "ogg", "oga", "opus", "m4a", "aac", "wma", "aiff", "mid", "midi",
  // documents
  "pdf", "epub", "mobi", "djvu",
  "doc", "docx", "odt", "rtf", "xls", "xlsx", "ods", "ppt", "pptx", "odp", "numbers", "pages",
  // archives and disk images
  "zip", "tar", "gz", "tgz", "bz2", "xz", "zst", "7z", "rar", "iso", "dmg", "deb", "rpm", "appimage",
  // fonts and other binaries
  "ttf", "otf", "woff", "woff2", "exe", "msi", "bin", "sqlite", "db",
]);

export function extension(name) {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

export function clickKind(name) {
  if (/\.html?$/i.test(name)) return 'html'; // local: Herdr browser pane; remote: source preview
  return EXTERNAL.has(extension(name)) ? "external" : "preview";
}

// Herdr's editor knows languages by name; map the extensions it would miss.
const LANG = { ts: "js", tsx: "js", mts: "js", cts: "js", jsx: "js", mjs: "js", cjs: "js", toml: "yaml", jsonc: "json", svelte: "html", vue: "html", py: "python", sh: "bash", zsh: "bash", bash: "bash" };
export function languageOf(name) {
  const ext = extension(name) || "txt";
  return LANG[ext] ?? ext;
}

// Text is a preview; a NUL byte means binary.
export const looksBinary = (text) => text.includes("\0");
