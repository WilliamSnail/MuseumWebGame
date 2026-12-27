// 基金做高和放空基金的畫面（決定 0197）：基金明細「做高・放空」那壹頁的表單、開著的部位、排隊中的單。
// 錢怎麼算在 shared/casino/fund_lev.js；動作走 casinoCopy（lvOpen、lvClose、lvCancel）。
// 不 import bank_copy.js、bank_funddesk.js（不准繞圈）：送動作的 send、確認視窗 ask、金額框由 bank_funddesk.js 傳進來。
import { UI, btn, h } from "../../core/ui_dom.js";

const fmt = n => (n == null ? "—" : Number(n).toLocaleString("en-US"));
export const sideName = s => (s === "short" ? "放空" : "做高");
const MKT = { tw: "台股", us: "美股" };
export const lvOn = cfg => !!(cfg && cfg.lv && cfg.lv.on);
export const lvOf = R => (R && R.copy && R.copy.lv) || [];
export const lvWait = o => (o.held ? "有股票暫停買賣，先等等" : o.wait.length ? `等${o.wait.map(k => MKT[k]).join("、")}開盤` : "下壹分鐘成交");
// 離強制平倉還有多遠（淨值要再動幾成）；0.1 以下算危險
export const lvRoom = (p, nav) => (nav > 0 ? Math.abs(nav - p.liqNav) / nav : 1);

// 下單表單。o：{ v, cfg, uid, name, send, ask, amountBox, chips }。手機不給 chips：少一排，金鈕才在第一屏
export function lvForm(o) {
  const C = o.cfg.lv, st = UI.fundLv || (UI.fundLv = { side: "long", lev: 2 });
  if (st.lev > C.max) st.lev = C.max;
  const hint = h("p", { class: "bank-fg-hint", role: "status" });
  let amt = 0;
  const why = () => (amt < C.minMargin ? `保證金最少 ${fmt(C.minMargin)}。` : amt > o.v.cash ? `籌碼不夠，最多 ${fmt(o.v.cash)}。` : "");
  const go = h("button", { type: "button", class: "bank-fg-go", onClick: () => {
    if (why()) return;
    const d = { op: "lvOpen", uid: o.uid, side: st.side, lev: st.lev, margin: amt };
    o.ask(`${sideName(st.side)} ${o.name}`, "用保證金賭這檔基金的淨值漲跌，不是申購。", [["保證金", fmt(amt)], ["倍數", `${st.lev} 倍`], ["成交", "開盤後照那時的淨值"], ["強制平倉", `保證金剩開倉時的 ${C.forcePct}% 以下`], ["經理人看得到", "你的暱稱、方向和倍數"]], `確認${sideName(st.side)}`, () => o.send(d));
  } });
  const sync = () => { const w = why(); go.disabled = !!w; go.textContent = `${sideName(st.side)} ${st.lev} 倍${w ? "" : `・${fmt(amt)}`}`; hint.textContent = w || `等開盤成交。淨值${st.side === "long" ? "漲就賺，跌" : "跌就賺，漲"}就賠，賺賠都是 ${st.lev} 倍。`; };
  const pick = (key, list, label) => {
    const bs = list.map(([t, val]) => h("button", { type: "button", role: "radio", class: st[key] === val ? "on" : "", "aria-checked": String(st[key] === val), onClick: () => { st[key] = val; bs.forEach((b, i) => { const on = list[i][1] === val; b.classList.toggle("on", on); b.setAttribute("aria-checked", String(on)); }); sync(); } }, t));
    return h("div", { class: "bank-fg-pick", role: "radiogroup", "aria-label": label }, bs);
  };
  const box = o.amountBox("lv", `保證金（手上有 ${fmt(o.v.cash)}）`, n => { amt = n; sync(); });
  return [h("div", { class: "bank-fg-lvrow" }, pick("side", [["做高（賭漲）", "long"], ["放空（賭跌）", "short"]], "方向"), pick("lev", Array.from({ length: C.max }, (_, i) => [`${i + 1} 倍`, i + 1]), "倍數")),
    box.el, !o.chips ? null : o.chips(box, [["1 萬", 10000], ["10 萬", 100000], ["100 萬", 1000000], ["壹半", o.v.cash / 2], ["全部", o.v.cash]], C.minMargin, o.v.cash), go, hint,
    h("details", { class: "bank-fc-more" }, h("summary", null, "做高、放空的規則"), h("ul", { class: "bank-cp-rules" }, [
      "不是馬上成交：要等基金持有的市場開盤，照那時的淨值。平倉也壹樣。",
      `剩下的保證金只有開倉時的 ${C.forcePct}% 以下就強制平倉；淨值壹次跳太多，賠超過保證金的部分要自己補（不夠就記成借款）。`,
      "留過夜每天收費：做高收利息，放空收借券費。",
      "用的價不算別人申購贖回造成的淨值跳動，所以跟基金淨值可能差壹點。"].map(t => h("li", null, t))))];
}

// 這壹檔開著的部位和排隊中的單。沒有就回空陣列
export function lvRows(f, send) {
  if (!f) return [];
  const row = (who, sub, val, act) => h("p", { class: "bank-fg-pend" }, h("span", null, who, h("small", null, sub)), val, act);
  const sideTag = p => h("i", { class: "bank-dir " + p.side }, `${sideName(p.side)} ${p.lev}×`);
  return f.pos.map(p => row(h("b", null, sideTag(p), ` ${fmt(p.value)} `, h("i", { class: "bank-fg-chg " + (p.pnl > 0 ? "up" : p.pnl < 0 ? "down" : "") }, `${p.pnl >= 0 ? "+" : "−"}${fmt(Math.abs(p.pnl))}`)), `進場 ${p.entry.toFixed(2)}・現在 ${f.nav.toFixed(2)}・到 ${p.liqNav.toFixed(2)} 強制平倉`, null,
    btn(p.closing ? "等成交" : "平倉", () => send({ op: "lvClose", uid: f.uid, no: p.no }), "bank-btn", { disabled: p.closing ? true : null, "data-id": "lv平倉" + p.no })))
    .concat(f.pend.map(o => row(h("b", null, o.k === "open" ? [sideTag(o), ` ${fmt(o.margin)}`] : "平倉"), lvWait(o), null, o.auto ? h("small", null, "自動") : btn("取消", () => send({ op: "lvCancel", uid: f.uid, no: o.no }), "bank-btn", { "data-id": "lv取消" + o.no }))));
}
