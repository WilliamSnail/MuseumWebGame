// 基金做高和放空基金的畫面（決定 0197）：基金明細和操作卡上的一顆鈕、下單小視窗、「我的基金」裡的部位清單。
// 錢怎麼算在 shared/casino/fund_lev.js；動作走 casinoCopy（lvOpen、lvClose、lvCancel）。
// 不 import bank_copy.js（不准繞圈）：送動作的 send 由 bank_copy.js 傳進來。
import { closeOnOutside, miniLayer, rerender } from "../../core/ui_core.js"; import { btn, h } from "../../core/ui_dom.js";
import { fundShort } from "./bank_fundinfo.js";

const fmt = n => (n == null ? "—" : Number(n).toLocaleString("en-US"));
const sideName = s => (s === "short" ? "放空" : "做高");
const MKT = { tw: "台股", us: "美股" };
export const lvOn = cfg => !!(cfg && cfg.lv && cfg.lv.on);
export const lvOf = R => (R && R.copy && R.copy.lv) || [];

// 下單小視窗：x 要有 uid、nick／short
export function lvPop(kit, v, cfg, x, send) {
  const C = cfg.lv, m = miniLayer(`做高・放空 ${fundShort(x)}`, `用保證金賭這檔基金的淨值漲跌，不是申購。你手上有 ${fmt(v.cash)} 籌碼。`);
  m.card.classList.add("bank-loan-pop", "bank-cp-pop");
  const st = { side: "long", lev: 2, margin: "" };
  const why = () => (v.cash < C.minMargin ? `保證金最少 ${fmt(C.minMargin)}，你的籌碼不夠。` : st.margin === "" || st.margin < C.minMargin ? `保證金最少 ${fmt(C.minMargin)}。` : st.margin > v.cash ? `籌碼不夠，最多 ${fmt(v.cash)}。` : "");
  const hint = h("p", { class: "bank-hint", role: "status" });
  const go = btn("下單", () => { if (why()) return; const d = { op: "lvOpen", uid: x.uid, side: st.side, lev: st.lev, margin: st.margin }; send(d).then(ok => { if (ok) { m.close(); rerender(); } }); }, "big bank-btn gold");
  const sync = () => { const w = why(); hint.textContent = w; go.disabled = !!w; go.textContent = w ? "下單" : `${sideName(st.side)} ${st.lev} 倍・${fmt(st.margin)}`; };
  const pick = (key, list) => {
    const bs = list.map(([t, val]) => h("button", { type: "button", class: "bank-cp-chip" + (st[key] === val ? " on" : ""), "aria-pressed": String(st[key] === val), onClick: () => { st[key] = val; bs.forEach((b, i) => { const on = list[i][1] === val; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); }); sync(); } }, t));
    return h("div", { class: "bank-cp-chips bank-lv-pick" }, bs);
  };
  const amt = kit.numField("保證金", "", y => { st.margin = y === "" ? "" : Math.floor(y); sync(); }, { min: C.minMargin, step: 1 });
  const set = n => { st.margin = n; amt.querySelector("input").value = String(n); sync(); };
  m.card.append(pick("side", [["做高（賭它漲）", "long"], ["放空（賭它跌）", "short"]]), pick("lev", Array.from({ length: C.max }, (_, i) => [`${i + 1} 倍`, i + 1])), amt,
    h("div", { class: "bank-cp-chips" }, [C.minMargin, 100000, 1000000].filter((n, i, a) => n <= v.cash && a.indexOf(n) === i).map(n => h("button", { type: "button", class: "bank-cp-chip", onClick: () => set(n) }, fmt(n)))),
    h("ul", { class: "bank-cp-rules" }, [
      "不是馬上成交：要等基金持有的市場開盤，照那時的淨值。平倉也壹樣。",
      `剩下的保證金只有開倉時的 ${C.forcePct}% 以下就強制平倉；淨值壹次跳太多，賠超過保證金的部分要自己補（不夠就記成借款）。`,
      "留過夜每天收費：做高收利息，放空收借券費。",
      "用的價不算別人申購贖回造成的淨值跳動，所以跟基金淨值可能差壹點。",
    ].map(t => h("li", null, t))),
    hint, h("div", { class: "bank-cp-acts" }, go, btn("取消", () => m.close(), "big bank-btn")));
  sync();
  closeOnOutside(m);
}

// 入口鈕（沒開放就不畫）
export const lvButton = (kit, v, cfg, x, send, cls, label) => (lvOn(cfg) ? btn(label || "做高・放空 →", () => lvPop(kit, v, cfg, x, send), cls || "bank-btn") : null);

// 我開著的部位和排隊中的單。沒有就回 null
export function lvPanel(kit, R, send) {
  const list = lvOf(R);
  if (!list.length) return null;
  const rows = [];
  for (const f of list) {
    for (const p of f.pos) rows.push(h("li", null,
      h("span", { class: "bank-fp-who" }, h("b", null, f.short, " ", h("i", { class: "bank-dir " + p.side }, `${sideName(p.side)} ${p.lev}×`)), h("small", null, `進場 ${p.entry.toFixed(2)}・現在 ${f.nav.toFixed(2)}・強平 ${p.liqNav.toFixed(2)}`)),
      h("span", { class: "bank-fp-val" }, h("b", null, fmt(p.value)), h("span", { class: "bank-fp-chg " + (p.pnl > 0 ? "up" : p.pnl < 0 ? "down" : "") }, `${p.pnl >= 0 ? "+" : "−"}${fmt(Math.abs(p.pnl))}`)),
      btn(p.closing ? "等成交" : "平倉", () => send({ op: "lvClose", uid: f.uid, no: p.no }), "bank-btn", { disabled: p.closing ? true : null })));
    for (const o of f.pend) rows.push(h("li", null,
      h("span", { class: "bank-fp-who" }, h("b", null, f.short, " ", o.k === "open" ? `${sideName(o.side)} ${o.lev}×` : "平倉"), h("small", null, o.wait.length ? `等${o.wait.map(k => MKT[k]).join("、")}開盤` : "下一分鐘成交")),
      h("span", { class: "bank-fp-val" }, h("b", null, o.k === "open" ? fmt(o.margin) : "—")),
      o.auto ? h("span", null, "自動") : btn("取消", () => send({ op: "lvCancel", uid: f.uid, no: o.no }), "bank-btn")));
  }
  return kit.panel("我的做高和放空", "照基金淨值算・成交要等開盤", h("ul", { class: "bank-lv-list" }, rows));
}
