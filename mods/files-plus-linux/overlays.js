// The right-click menu and the dialogs. Each is this mod opened as an overlay
// (props.menu / props.dialog), see main.js.
import { div } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import { theme, props, shared, setShared, closeOverlay } from "herdr";
import * as ops from "./ops.js";
import { KEY } from "./names.js";
import { act, menuItems, abs, targets, reveal } from "./actions.js";

export function button(id, text, primary, action, danger = false) {
  const t = theme(), bg = danger ? t.ansi1 : primary ? t.solid : t.raised;
  return h_flex().id(id).h(32).px(14).items_center().rounded(8)
    .border_1().border_color(primary ? bg : t.input).bg(bg)
    .text_color(danger ? t.background : primary ? t.solid_foreground : t.foreground).text_size(12.5).font_medium().cursor_pointer()
    .hover(s => s.opacity(0.88)).on_click(action).child(text);
}

export class Menu {
  constructor(cx) { this.handle = cx.focus_handle(); this.handle.focus(); this.at = -1; }
  render(cx) {
    const t = theme(), p = props(), items = menuItems(p.ctx);
    const choose = (it, cx) => { closeOverlay(p.overlay); act(it[0], p.ctx, cx); };
    const runnable = items.map((it, i) => (it !== "-" && !it[3] ? i : -1)).filter(i => i >= 0);
    return v_flex().id("fp-menu").track_focus(this.handle).size_full().p(5).bg(t.popover).text_size(12.5).text_color(t.foreground)
      .on_key_down((e, cx) => {
        const k = e.key, at = runnable.indexOf(this.at), n = runnable.length;
        if ((k === "down" || k === "up") && n) this.at = runnable[at < 0 ? (k === "down" ? 0 : n - 1) : (at + (k === "down" ? 1 : n - 1)) % n];
        else if (k === "enter" && this.at >= 0) choose(items[this.at], cx);
        else if (k === "escape") closeOverlay(p.overlay);
        else return;
        cx.stop_propagation(); cx.notify();
      })
      .children(items.map((it, i) => it === "-"
        ? div().h(1).my(4).mx(6).flex_none().bg(t.border)
        : h_flex().id(`fp-mi-${it[0]}`).h(26).flex_none().px(9).gap(8).items_center().rounded(6)
          .bg(this.at === i ? t.hover : t.popover)
          .text_color(it[3] ? t.dim : it[4] ? t.ansi1 : t.foreground)
          .when(!it[3], el => el.cursor_pointer().hover(s => s.bg(t.hover)).on_click((_e, cx) => choose(it, cx)))
          .child(div().flex_1().truncate().child(it[1]))
          .when(Boolean(it[2]), el => el.child(div().text_size(11).text_color(t.dim).child(it[2])))));
  }
}

// Rename, New file, New folder: one name field.
export class NameDialog {
  constructor(cx) {
    const p = props();
    this.text = p.value ?? "";
    this.input = InputState.new({ value: this.text });
    const dot = this.text.lastIndexOf(".");
    if (this.text) this.input.set_selected_range({ start: 0, end: dot > 0 ? dot : this.text.length });
    this.input.on("change", (_e, cx) => { this.text = this.input.value(); this.error = null; cx.notify(); });
    this.input.on("submit", (_e, cx) => this.submit(cx));
    this.input.focus();
    cx.timer.after(600, () => this.input.focus());
  }
  submit(cx) {
    const p = props(), ctx = p.ctx, name = this.text.trim();
    if (this.busy) return;
    this.error = ops.checkName(name);
    if (this.error) return cx.notify();
    if (p.dialog === "rename" && name === ops.base(abs(ctx))) return closeOverlay(p.overlay);
    this.busy = true; cx.notify();
    const target = p.dialog === "rename" ? `${ops.parent(abs(ctx))}/${name}` : `${abs(ctx)}/${name}`;
    cx.spawn(async cx => {
      try {
        if (p.dialog === "rename") await ops.rename(abs(ctx), name, ctx.on);
        else await ops.create(target, p.dialog === "newFolder", ctx.on);
        closeOverlay(p.overlay); ops.changed(); reveal(ctx, target);
      } catch (e) { this.error = String(e?.message ?? e); }
      finally { this.busy = false; cx.notify(); }
    });
  }
  render(cx) {
    const t = theme(), p = props();
    const title = { rename: "Rename", newFile: "New file", newFolder: "New folder" }[p.dialog];
    const where = p.dialog === "rename" ? ops.parent(abs(p.ctx)) : abs(p.ctx);
    return v_flex().id("fp-name").w_full().p(18).bg(t.popover).text_color(t.foreground)
      .on_key_down((e, cx) => { if (e.key === "escape") { closeOverlay(p.overlay); cx.stop_propagation(); } })
      .child(h_flex().items_center().child(div().flex_1().text_size(15).font_semibold().child(title)).child(div().text_size(11).text_color(t.dim).child("Esc")))
      .child(div().pt(4).text_size(11.5).text_color(t.dim).truncate().child(`in ${where}`))
      .child(Input.new(this.input).mt(14).h(36).px(10).rounded(9).border_1().border_color(this.error ? t.ansi1 : t.accent).bg(t.background).text_size(12.8).text_color(t.foreground))
      .when(Boolean(this.error), el => el.child(div().pt(6).text_size(11.5).text_color(t.ansi1).child(this.error)))
      .child(h_flex().pt(18).gap(8).justify_end()
        .child(button("fp-cancel", "Cancel", false, () => closeOverlay(p.overlay)))
        .child(button("fp-save", this.busy ? "Saving…" : p.dialog === "rename" ? "Rename" : "Create", true, (_e, cx) => this.submit(cx))));
  }
}

// Delete one or many: to the Trash when this machine has one, else permanently (and says so).
export class DeleteDialog {
  constructor(cx) { this.handle = cx.focus_handle(); this.handle.focus(); }
  yes(cx) {
    const p = props(), ctx = p.ctx;
    if (this.busy) return;
    this.busy = true; cx.notify();
    cx.spawn(async cx => {
      const gone = [];
      try {
        for (const item of targets(ctx)) {
          await ops.remove(abs(ctx, item.rel), ctx.trash, ctx.on);
          gone.push(abs(ctx, item.rel));
        }
        closeOverlay(p.overlay);
      } catch (e) { this.error = String(e?.message ?? e); }
      finally {
        const clip = shared(KEY.clipboard);
        if (clip?.paths?.some(x => gone.includes(x))) setShared(KEY.clipboard, null);
        if (gone.length) ops.changed();
        this.busy = false; cx.notify();
      }
    });
  }
  render(cx) {
    const t = theme(), p = props(), trash = p.ctx.trash, items = targets(p.ctx), n = items.length;
    const what = n === 1 ? `“${ops.base(abs(p.ctx, items[0].rel))}”` : `${n} items`;
    const folders = items.some(i => i.dir);
    return v_flex().id("fp-delete").track_focus(this.handle).size_full().p(18).gap(10).bg(t.popover).text_size(13)
      .on_key_down((e, cx) => {
        if (e.key === "enter") this.yes(cx);
        else if (e.key === "escape") closeOverlay(p.overlay);
        else return;
        cx.stop_propagation();
      })
      .child(div().text_size(15).font_semibold().text_color(t.foreground).truncate().child(trash ? `Move ${what} to Trash?` : `Delete ${what}?`))
      .child(div().flex_1().text_color(this.error ? t.ansi1 : t.muted).child(this.error ?? (trash
        ? "You can restore it from the Trash in your file manager."
        : `This deletes ${n === 1 ? "it" : "them"} permanently${folders ? ", with everything inside" : ""}. It can't be undone.`)))
      .child(h_flex().justify_end().gap(8)
        .child(button("fp-no", "Cancel", false, () => closeOverlay(p.overlay)))
        .child(button("fp-yes", this.busy ? "Deleting…" : trash ? "Move to Trash" : "Delete", true, (_e, cx) => this.yes(cx), true)));
  }
}
