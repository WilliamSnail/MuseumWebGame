// 大廳的手機直拿版面（翊文 12-22：「整個博物館大廳的手機的首頁也要如此重塑一下」＝壹次看得懂全部事項）：375×740 壹屏放完。
// 由上到下：壹條要聞（活動開始了就換成活動）→ 現在做什麼（壹張大卡）→ 導覽圖＋右邊壹排小格。
// 導覽圖是直的、窄的，兩邊以前空著：把空的收成右邊壹排，放積分、委託、收藏、館內人數、館友。導覽圖不比以前小（11-16 翊文嫌太小）。
// 不 import ui_lobby.js（不准繞圈）：要用的東西由 lobby2() 用參數傳進來。
import { h } from "../../core/ui_dom.js";

const tile = (label, main, sub, onClick, o = {}) => h("button", { type: "button", class: "lp-tile " + (o.cls || ""), title: o.tip || null, "aria-label": o.tip ? `${o.tip} ${main}${sub || ""}` : null, onClick },
  h("small", null, label), h("b", null, main, sub ? h("i", null, sub) : null), o.pct == null ? null : h("u", { "aria-hidden": "true" }, h("s", { style: `width:${Math.max(0, Math.min(100, Math.round(o.pct * 100)))}%` })));

// 現在做什麼：todayItems 排第壹張的那件；都做完了就說做完了
function nowCard(x) {
  const c = x.cards.find(k => k.todo), left = x.cards.filter(k => k.todo).length - 1;
  if (!c) return h("div", { class: "lp-now done" }, h("span", { class: "lp-now-t" }, h("b", null, x.free ? "自由模式：到手作坊捏佩佩" : "今天的事都做完了"), h("small", null, x.free ? "所有選項都打開了。" : "點地圖上的房間，隨便逛逛。")));
  return h("button", { type: "button", class: "lp-now", onClick: () => c.go && c.go() }, c.giver ? x.face(c.giver) : null,
    h("span", { class: "lp-now-t" }, h("b", null, c.t), c.s ? h("small", null, c.s) : null), h("span", { class: "lp-now-go", "aria-hidden": "true" }, "→"), left > 0 ? h("span", { class: "lp-now-n" }, `還有 ${left} 件`) : null);
}

// 下壹件：高的手機才看得到（lobby_phone.css）
const nextCard = x => { const c = x.cards.filter(k => k.todo)[1]; return c ? h("button", { type: "button", class: "lp-now next", onClick: () => c.go && c.go() }, h("span", { class: "lp-now-t" }, h("b", null, c.t)), h("span", { class: "lp-now-n", "aria-hidden": "true" }, "→")) : h("span", { hidden: true }); };

// 右邊那排。x.pts：{ td, cap, wk, goal }；x.hallBar、x.mates 是原本就會自己更新的節點，換個樣子放進來
function rail(x) {
  return h("aside", { class: "lp-rail", "aria-label": "今天的狀況" },
    h("button", { type: "button", class: "lp-tile lp-me", onClick: x.goPass, "aria-label": "打開館友證" }, x.avatar, h("small", null, x.free ? "自由模式" : `第 ${x.dayNo} 天`)),
    x.pts ? tile("積分", x.pts.td, `／${x.pts.cap}`, x.goToday, { cls: "i-day", tip: "今天的積分", pct: x.pts.td / x.pts.cap }) : null,
    x.pts ? tile("這週", x.pts.wk, `／${x.pts.goal}`, x.goToday, { cls: "i-week", tip: "這週的積分", pct: x.pts.wk / x.pts.goal }) : null,
    x.jobs ? tile("委託", x.jobs.left, `／${x.jobs.total}`, x.goJobs, { cls: "i-jobs" + (x.jobs.left ? "" : " ok"), tip: "今天還剩幾件委託" }) : null,
    tile("收藏", x.have, x.total ? `／${x.total}` : "", x.goCodex, { cls: "i-codex" }),
    x.hallBar, x.mates);
}

export function lobbyPhone(x) {
  const t0 = x.todo(), draw = { now: nowCard(t0), next: nextCard(t0), rail: rail(x.stats()) };
  const box = h("div", { class: "l2 lp" + (x.pet ? " has-pet" : "") }, h("div", { class: "l2-strips" }, x.strips), x.live, draw.now, draw.next, x.pet, h("div", { class: "lp-body" }, h("div", { class: "l2-mapbox" }, x.map), draw.rail));
  box._redraw = () => { const t = x.todo(), n = { now: nowCard(t), next: nextCard(t), rail: rail(x.stats()) }; Object.keys(n).forEach(k => { draw[k].replaceWith(n[k]); draw[k] = n[k]; }); };
  return box;
}
