// ================================================================
//  看馬那壹步的大看板（翊文 12-27）：賽道圖、高低圖、七個數字。圖的算法在 race_board.js。
//    raceLook(v, t, { phone, tab, onTab }) → 元素。手機分「賽道／能力」兩頁（能力那頁由 ui_casino_race.js 的 detail 畫）。
// ================================================================
import { h } from "../../core/ui_dom.js";
import { boardFacts, boardMap, boardRoute } from "./race_board.js";
import { raceIcon } from "./race_icons.js";

const own = body => `<svg viewBox="0 0 28 28" aria-hidden="true">${body}</svg>`;
const OWN = {
  len: own(`<path d="M3 9h22v10H3z" fill="#E0B04C" stroke="#4A3208" stroke-width="1.3"/><path d="M7 9v4M11 9v6M15 9v4M19 9v6" stroke="#4A3208" stroke-width="1.4"/>`),
  down: own(`<g transform="translate(28 0) scale(-1 1)"><path d="M2 25L26 25L26 9z" fill="#3E7FB0" stroke="#0F2A40" stroke-width="1.4"/><path d="M4 7l11 9M9 19h8v-8" fill="none" stroke="#9FD4F7" stroke-width="3" stroke-linecap="round"/></g>`),
  bridge: own(`<path d="M2 11h24v5h-3v9h-4v-4a5 5 0 0 0-10 0v4H5v-9H2z" fill="#C79A5B" stroke="#3C1E0C" stroke-width="1.4"/><path d="M3 7h22M6 7v4M14 7v4M22 7v4" stroke="#F3E3B8" stroke-width="1.8"/>`),
};
const icoOf = k => (OWN[k] ? h("span", { class: "race-ico", html: OWN[k] }) : raceIcon(k));

// 點「上坡」「彎」「打蠟」那格：五隻的爬坡、轉彎、腳步壹起亮，圖上的坡和號碼也亮；再點壹次收掉
const POINTS = { climb: "climb", turn: "turn", feet: "feet" };
function tiles(v, t, phone, hl, onHl) {
  const F = boardFacts(t), up = F.slopes.filter(s => s.up).length;
  const list = [["len", "全長", v.L, "格"], ["turn", "彎", t.turns, "個", t.turns >= 8], ["climb", "上坡", up, "段", up > 0],
    ["down", "下坡", F.slopes.length - up, "段"], ["bridge", "橋", F.bridges.length, "座"], ["feet", "地板", v.wax ? "打蠟" : "乾", "", v.wax], v.aboutSec ? ["speed", "約", v.aboutSec, "秒"] : null].filter(Boolean);
  return h("ul", { class: "race-nums" }, list.map(([k, name, n, unit, lit]) => {
    const inner = [icoOf(k), phone ? null : h("span", null, name), h("b", null, String(n), !phone || k === "len" || k === "speed" ? h("small", null, unit) : null)];
    const label = `${name} ${n}${unit}`, cls = lit ? "lit" : null;
    return POINTS[k] && lit ? h("li", { class: cls }, h("button", { type: "button", "aria-label": label, "aria-pressed": String(hl === k), onClick: () => onHl(hl === k ? "" : k) }, inner))
      : h("li", { class: cls, "aria-label": label }, inner);
  }));
}

// 圖照框的實際大小畫，字才不會跟著圖縮小
function chart(cls, t, draw, phone, label) {
  const el = h("div", { class: cls, role: "img", "aria-label": label });
  let size = "";
  new ResizeObserver(() => {
    const w = el.clientWidth, high = el.clientHeight, now = `${w}x${high}`;
    if (!w || !high || now === size) return;
    size = now;
    el.innerHTML = draw(t, w, high, phone ? 12 : high > 300 ? 14 : 13).svg;
  }).observe(el);
  return el;
}

export function raceLook(v, t, { phone, tab, onTab, hl, onHl, say }) {
  if (!t) return h("div", { class: "race-look" });
  const map = () => chart("race-board-map", t, boardMap, phone, "賽道圖：上面看下去"), route = () => chart("race-board-route", t, boardRoute, phone, "高低圖：從旁邊看");
  if (!phone) return h("div", { class: "race-look" }, tiles(v, t, false, hl, onHl), map(), route());
  const pick = (k, name) => h("button", { type: "button", class: tab === k ? "on" : null, "aria-pressed": String(tab === k), onClick: () => onTab(k) }, name);
  return h("div", { class: "race-look" }, h("div", { class: "race-tabs", role: "group", "aria-label": "看什麼" }, h("p", { class: "race-lookdo" }, say), pick("track", "賽道"), pick("stats", "能力")),
    tab === "track" ? [map(), route(), tiles(v, t, true, hl, onHl)] : null);
}
