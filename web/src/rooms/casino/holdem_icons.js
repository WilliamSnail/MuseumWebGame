// ================================================================
//  德州的小圖示（12-25）：蓋牌、過牌、跟注、加注、全下，加兩個小的（時鐘、離座）。
//  「怎麼玩」和桌上的按鈕都從這裡拿，不要另外畫。米白的籌碼是你的，深藍是別人的。
//  只給眼睛看（aria-hidden），旁邊壹定要有字。
// ================================================================
import { h } from "../../core/ui_dom.js";

const CHIP = { me: ["#FFF3CF", "#C08A24", "#6B4A12"], them: ["#22335A", "#F3E6BE", "#0B1224"] }; // 面、邊紋、外框
// 壹疊籌碼：x 左邊、b 底、n 幾片、w 寬
const stack = (x, b, n, who, w = 17) => Array.from({ length: n }, (_, i) => {
  const y = b - 7.5 * (i + 1), [face, stripe, line] = CHIP[who];
  return `<rect x="${x}" y="${y}" width="${w}" height="7.5" rx="2.6" fill="${face}" stroke="${line}" stroke-width="1.2"/><path d="M${x + 4.4} ${y + 1}v5.5M${x + w - 4.4} ${y + 1}v5.5" stroke="${stripe}" stroke-width="2.8"/>`;
}).join("");
const back = (x, y, r) => `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="-8" y="-11" width="16" height="22" rx="2" fill="#FFF7E0" stroke="#3A0D12" stroke-width=".8"/><rect x="-6" y="-9" width="12" height="18" rx="1" fill="#B5303A"/><path d="M-6 -3L0 -9L6 -3M-6 3L0 -3L6 3M-6 9L0 3L6 9" fill="none" stroke="#F6C9A8" stroke-width="1.2"/></g>`;
const arrow = d => ["#1c1206", "#FFE27A"].map((c, i) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${i ? 2.6 : 5}" stroke-linecap="round" stroke-linejoin="round"${i ? "" : ' opacity=".55"'}/>`).join("");
const line = (d, color, w) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

const BIG = {
  fold: `<g transform="translate(-3 1) scale(1.18)">${back(15, 20, -22)}${back(26, 20, 6)}</g>` + arrow("M44 13V32M38 26.5L44 32.5L50 26.5"),
  check: `<ellipse cx="18" cy="30" rx="14" ry="8" fill="#0005" stroke="#FFF3CF" stroke-width="2.4" stroke-dasharray="5 3.6"/>` + arrow("M14 14C22 4 36 5 43 18M45.5 8L43.5 19L33 16"),
  call: stack(6, 40, 3, "them") + stack(29, 40, 3, "me") + `<path d="M3 12.5H49" stroke="#FFE27A" stroke-width="2.6" stroke-dasharray="6 4"/>`,
  raise: stack(1, 41, 2, "them") + stack(20, 41, 5, "me") + arrow("M45 34V11M39.5 17L45 11L50.5 17"),
  all: stack(1, 42, 3, "me", 16) + stack(18, 42, 5, "me", 16) + stack(35, 42, 4, "me", 16),
};
const SMALL = {
  clock: `<circle cx="14" cy="15" r="10.5" fill="#FFF3CF" stroke="#E0B04C" stroke-width="2.4"/>` + line("M14 8.5V15L18.5 18", "#6B2A12", 2.4) + line("M11 2.2H17", "#E0B04C", 2.6),
  leave: line("M5 4V24M5 14H14V24", "#E0B04C", 3) + line("M14 8H24M20 4L24.5 8L20 12", "#FFF3CF", 2.4),
};

export function holdemIcon(name) {
  const big = BIG[name];
  return h("span", { class: "hd-ico hd-ico-" + name, "aria-hidden": "true", html: `<svg viewBox="${big ? "0 0 52 44" : "0 0 28 28"}">${big || SMALL[name]}</svg>` });
}
