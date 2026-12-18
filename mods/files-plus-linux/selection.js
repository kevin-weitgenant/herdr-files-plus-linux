// Multi-select, like a desktop file manager (no Herdr imports: tested in tests/).
// A selection is { items: Set of rel paths, anchor: rel | null (where Shift ranges start),
// cursor: rel | null (the row the arrow keys move) }. `order` is the rows as drawn.

export const empty = () => ({ items: new Set(), anchor: null, cursor: null });
export const only = (rel) => rel == null ? empty() : { items: new Set([rel]), anchor: rel, cursor: rel };

// A click on `rel`: plain selects it alone, Ctrl toggles it, Shift selects the range
// from the anchor (Ctrl+Shift adds that range to what is selected).
export function click(sel, rel, order, { ctrl = false, shift = false } = {}) {
  if (shift && sel.anchor != null && order.includes(sel.anchor)) {
    const a = order.indexOf(sel.anchor), b = order.indexOf(rel);
    const range = order.slice(Math.min(a, b), Math.max(a, b) + 1);
    const items = new Set(ctrl ? [...sel.items, ...range] : range);
    return { items, anchor: sel.anchor, cursor: rel };
  }
  if (ctrl) {
    const items = new Set(sel.items);
    if (items.has(rel)) items.delete(rel); else items.add(rel);
    return { items, anchor: rel, cursor: rel };
  }
  return only(rel);
}

// ↑/↓: move the cursor; with Shift, grow or shrink the range from the anchor.
export function step(sel, by, order, { shift = false } = {}) {
  if (!order.length) return sel;
  const at = order.indexOf(sel.cursor);
  const next = order[Math.max(0, Math.min(order.length - 1, at < 0 ? 0 : at + by))];
  return shift && sel.anchor != null ? click(sel, next, order, { shift: true }) : only(next);
}

export const all = (order) => ({ items: new Set(order), anchor: order[0] ?? null, cursor: order[order.length - 1] ?? null });

// Drops rows that are no longer drawn (a folder closed, a file deleted).
export function prune(sel, order) {
  const drawn = new Set(order);
  const items = new Set([...sel.items].filter(r => drawn.has(r)));
  return { items, anchor: drawn.has(sel.anchor) ? sel.anchor : null, cursor: drawn.has(sel.cursor) ? sel.cursor : null };
}

// The selected paths to act on, without any that sit inside another selected folder
// (moving or deleting the folder already takes them).
export function topLevel(rels) {
  const sorted = [...rels].sort();
  return sorted.filter(r => !sorted.some(o => o !== r && r.startsWith(o + "/")));
}
