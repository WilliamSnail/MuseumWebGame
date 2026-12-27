// 賽馬四種押法的圖示、獎牌和怎麼玩那幾列（翊文 12-27：不要只寫字要有圖示）。押的鈕、卡片、怎麼玩都從這裡拿，不要另外畫。
// 圖示只給眼睛看（aria-hidden），旁邊壹定要有字。佩佩用館裡現成的畫法轉成米白，不指定是哪壹隻。
import { NUM } from "../../../../shared/core/config.js";
import { h } from "../../core/ui_dom.js";
import { itemHTML } from "../../core/ui_core.js";

export const BET_KINDS = {
  first: ["第壹", "牠跑第壹"],
  two: ["前兩名", "牠進前二"],
  pair: ["連贏", "兩隻進前二"],
  order: ["照順序", "順序都要對"],
};

const PICK = { 稀有度: "普通", 心情: "開心", 顏色: "綠", 帽子: "沒有", 姿勢: "站著" };
let art = null; // 畫壹次就好
const pepe = (x, y, w) => {
  art = art || itemHTML({ kind: "pepe", key: "", pick: PICK }, { noBg: true });
  return `<g class="rbet-pepe">${art.replace("<svg", () => `<svg x="${x}" y="${y}" width="${w}" height="${w}"`)}</g>`;
};

const line = (d, color, w) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const arrow = (d, color) => line(d, "#2A1608", 4.4) + line(d, color, 2.3);
const step = (x, y, w, hh, lit) => `<rect x="${x}" y="${y}" width="${w}" height="${hh}" rx="2.5" fill="${lit ? "#FFD452" : "#4A3A2A"}" stroke="#2A1608" stroke-width="1.6"/>`
  + (lit ? `<rect x="${x + 2}" y="${y + 1.8}" width="${w - 4}" height="2.2" rx="1" fill="#FFF6C8"/>` : "");
const FIRST = [1, 27, 23, 13], SECOND = [25, 31, 23, 9]; // 兩格頒獎台
const coin = (x, y, n) => `<circle cx="${x}" cy="${y}" r="5.6" fill="${n === 1 ? "#FFF0A8" : "#E4E9F1"}" stroke="#2A1608" stroke-width="1.3"/>`
  + `<text x="${x}" y="${y + 3.4}" text-anchor="middle" font-size="9.6" font-weight="900" fill="#2A1608" font-family="Georgia,serif">${n}</text>`;
// 前兩名：壹隻在上面中間，兩支箭頭各指壹格
const down = (x1, y1, x2, y2) => {
  const an = Math.atan2(y2 - y1, x2 - x1), p = t => `${(x2 - 4.6 * Math.cos(an + t)).toFixed(1)} ${(y2 - 4.6 * Math.sin(an + t)).toFixed(1)}`;
  return arrow(`M${x1} ${y1}L${x2} ${y2}M${p(0.65)}L${x2} ${y2}L${p(-0.65)}`, "#FFD85C");
};
const both = () => step(...FIRST, true) + step(...SECOND, true) + pepe(-1, 3, 26) + pepe(24.5, 7, 26);

const DRAW = {
  first: () => step(...FIRST, true) + step(...SECOND, false) + pepe(-1.5, 1.5, 28),
  two: () => step(...FIRST, true) + step(...SECOND, true) + pepe(11, -5, 27) + down(13, 15, 8, 24.5) + down(35, 15, 40, 27.5),
  // 左右對調的兩支：跟「照順序」那支箭頭差不多粗、差不多大
  pair: () => both() + arrow("M18.5 4H30M26.5 .8L30.5 4l-4 3.2", "#7FD0FF") + arrow("M30.5 11.5H19M22.5 8.3l-4 3.2 4 3.2", "#7FD0FF"),
  order: () => both() + coin(12.5, 33.6, 1) + coin(36.5, 35.4, 2) + arrow("M17 9h14M26 4.5L31.5 9 26 13.5", "#FFD85C"),
};
const svg = (box, cls, body) => {
  const el = h("span", { class: cls, "aria-hidden": "true" });
  el.innerHTML = `<svg viewBox="${box}">${body}</svg>`;
  return el;
};
export const betIcon = kind => svg("-1 -4 51 46", "rbet-ico", DRAW[kind]());

// 大按鈕兩張臉中間那支箭頭：跟圖示上的同壹支
export const betArrow = kind => (kind === "order" ? svg("15 2 19 14", "rbet-arrow", arrow("M17 9h14M26 4.5L31.5 9 26 13.5", "#FFD85C"))
  : svg("16 -2 17 18", "rbet-arrow", arrow("M18.5 4H30M26.5 .8L30.5 4l-4 3.2", "#7FD0FF") + arrow("M30.5 11.5H19M22.5 8.3l-4 3.2 4 3.2", "#7FD0FF")));

// 卡片上選好的記號：照順序是金牌、銀牌；連贏兩隻用同壹個圓記號
export const betMedal = n => svg("0 0 14 17", "rbet-medal", `<path d="M2 0h4l2 6H5zM12 0H8L6 6h3z" fill="#C8322A"/><circle cx="7" cy="11" r="5.4" fill="${n === 1 ? "#FFD24A" : "#D7DCE4"}" stroke="#2A1608" stroke-width="1"/>`
  + `<text x="7" y="13.9" text-anchor="middle" font-size="8" font-weight="900" fill="#2A1608" font-family="Georgia,serif">${n}</text>`);
export const betPairMark = () => svg("0 0 14 14", "rbet-medal rbet-pair", `<circle cx="7" cy="7" r="6.2" fill="#1F5A8A" stroke="#2A1608" stroke-width="1"/>`
  + line("M3.5 5h6M8 3l2 2-2 2", "#BFE9FF", 1.3) + line("M10.5 9h-6M6 7L4 9l2 2", "#BFE9FF", 1.3));

// 怎麼玩裡的幾列：圖示＋名字＋怎樣算中＋最高幾倍。猜兩隻的開著才列
export function betHow() {
  const C = NUM.casino.race, kinds = Object.keys(BET_KINDS);
  return h("dl", { class: "rbet-how" }, kinds.map(k => h("div", null, betIcon(k),
    h("dt", null, BET_KINDS[k][0]),
    h("dd", null, `${BET_KINDS[k][1]}${k === "pair" ? "，誰第壹都可以" : ""}。最高 ×${(C.combo.top[k] || C.top)}`))));
}
