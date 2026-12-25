// ================================================================
//  德州的小圖示（12-25）：蓋牌、過牌、跟注、加注、全下，加兩個小的（時鐘、離座）。
//  「怎麼玩」和桌上的按鈕都從這裡拿，不要另外畫。米白的籌碼是你的，深藍是別人的。
//  只給眼睛看（aria-hidden），旁邊壹定要有字。
// ================================================================
import { h } from "../../core/ui_dom.js";

const CHIP = { // top 上面、side 側面、mark 邊塊、line 外框和中間那條線
  me: { top: "#E9BC4E", side: "#C8922A", mark: "#FFF6DA", line: "#4A3208" },
  them: { top: "#3B5488", side: "#22345A", mark: "#E8ECF6", line: "#080E1E" },
};
const shade = (cx, cy, rx) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="2.8" fill="#000" opacity=".32"/>`;
// 壹疊籌碼：x 左邊、b 底、n 幾片、w 寬。每片兩塊白邊（上下片錯開）、中間壹條深線，最上面那片看得到面
function stack(x, b, n, who, w = 17) {
  const c = CHIP[who], H = 6.6, ry = 2.6, r = w / 2;
  let out = shade(x + r, b + 1.4, r + 1.6);
  for (let i = 0; i < n; i++) {
    const y = b - H * (i + 1) - 1, at = i % 2 ? [.34, .76] : [.14, .56]; // 兩塊白邊的位置，單雙片錯開
    out += `<path d="M${x} ${y}v${H}a${r} ${ry} 0 0 0 ${w} 0v-${H}z" fill="${c.side}" stroke="${c.line}" stroke-width=".8"/>`
      + at.map(t => `<path d="M${x + w * t} ${y + 2}h2.8v${H - .4}h-2.8z" fill="${c.mark}"/>`).join("")
      + `<path d="M${x} ${y + H / 2}a${r} ${ry} 0 0 0 ${w} 0" fill="none" stroke="${c.line}" stroke-width="1"/><path d="M${x + w - 1.6} ${y + 2.4}v${H - 1.6}" stroke="#000" stroke-width="1.6" opacity=".22"/>`;
  }
  const top = b - H * n - 1;
  return out + `<ellipse cx="${x + r}" cy="${top}" rx="${r}" ry="${ry}" fill="${c.top}" stroke="${c.line}" stroke-width=".8"/>`
    + `<ellipse cx="${x + r}" cy="${top}" rx="${r * .6}" ry="${ry * .58}" fill="none" stroke="${c.mark}" stroke-width=".9" stroke-dasharray="2.2 1.3"/>`;
}
// 牌背：陰影、白邊、紅底、金框、中間壹個菱形
const back = (x, y, r) => `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="-7" y="-10" width="16" height="23" rx="2.4" fill="#000" opacity=".35"/><rect x="-8" y="-11.5" width="16" height="23" rx="2.4" fill="#FFF9E8" stroke="#3A0D12" stroke-width=".7"/><rect x="-6.3" y="-9.8" width="12.6" height="19.6" rx="1.5" fill="#A92A36"/><rect x="-5.1" y="-8.6" width="10.2" height="17.2" rx="1" fill="none" stroke="#F2C66A" stroke-width=".7"/><path d="M-5 -3.6L0 -8.5L5 -3.6M-5 3.6L0 8.5L5 3.6" fill="none" stroke="#E9A08A" stroke-width=".8"/><path d="M0 -4.6L3.6 0L0 4.6L-3.6 0Z" fill="#F2C66A"/><path d="M0 -2.2L1.7 0L0 2.2L-1.7 0Z" fill="#A92A36"/></g>`;
// 實心的金色箭頭
const gold = d => `<path d="${d}" fill="#FFD85C" stroke="#4A2E05" stroke-width="1.3" stroke-linejoin="round"/>`;
const line = (d, color, w, more = "") => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${more}/>`;

const BIG = {
  fold: `<g transform="translate(-3 1) scale(1.18)">${back(14.5, 20, -22)}${back(25.5, 19.5, 7)}</g>` + gold("M42 11.5h4.6v13.5h3.9L44.3 34L38.1 25H42Z") + line("M43.6 13.5v11", "#FFF4C2", 1),
  check: `<ellipse cx="18.5" cy="31" rx="15.5" ry="9" fill="#000" opacity=".24"/><ellipse cx="18.5" cy="31" rx="14" ry="7.8" fill="none" stroke="#FFF3CF" stroke-width="2.2" stroke-dasharray="4.6 3.2"/><ellipse cx="18.5" cy="31" rx="9" ry="4.6" fill="none" stroke="#FFF3CF" stroke-width=".8" opacity=".55"/>`
    + line("M13 18C18 5.5 35 3.5 42.5 16", "#4A2E05", 5.6) + line("M13 18C18 5.5 35 3.5 42.5 16", "#FFD85C", 3.2) + gold("M48 11.5L45.6 24L35.2 17.8Z"),
  call: stack(5.5, 40, 3, "them") + stack(29.5, 40, 3, "me") + line("M3 12H49", "#4A2E05", 4.4, ' opacity=".6"') + line("M3 12H49", "#FFD85C", 2.2, ' stroke-dasharray="5 4"') + line("M3 8.8v6.4M49 8.8v6.4", "#FFD85C", 2.2),
  raise: stack(1, 41, 2, "them") + stack(20, 41, 5, "me") + gold("M42.8 35h4.4V18h3.8L45 8.2L39 18h3.8Z") + line("M44.3 33.5v-15", "#FFF4C2", 1),
  all: stack(1, 41, 3, "me", 15.5) + stack(35.5, 41, 4, "me", 15.5) + stack(18, 41.5, 5, "me", 16),
};
const SMALL = {
  clock: `<path d="M11.4 1.8h5.2v3.4h-5.2z" fill="#E0B04C" stroke="#4A3208" stroke-width=".7"/><circle cx="14" cy="15.5" r="11" fill="#E0B04C" stroke="#4A3208" stroke-width=".9"/><circle cx="14" cy="15.5" r="8.4" fill="#FFF6DA" stroke="#8A5E12" stroke-width=".6"/>`
    + line("M14 8.4v1.5M14 21.1v1.5M6.9 15.5h1.5M19.6 15.5h1.5", "#8A5E12", 1) + line("M14 10.8v4.7l3.6 2.4", "#6B2A12", 1.9) + `<circle cx="14" cy="15.5" r="1.3" fill="#6B2A12"/>`,
  leave: line("M5 3.5v21M5 14h9.5v10.5M9 14v7", "#4A3208", 4.4) + line("M5 3.5v21M5 14h9.5v10.5M9 14v7", "#E0B04C", 2.6) + line("M4 4.5h3M4 8.5h3", "#E0B04C", 1.6) + gold("M13.5 6h6.5V2.6L26.5 8L20 13.4V10h-6.5Z"),
};

// 圖的 SVG 字串（預覽、測試用）
export const holdemSvg = name => `<svg viewBox="${BIG[name] ? "0 0 52 44" : "0 0 28 28"}">${BIG[name] || SMALL[name]}</svg>`;
export const holdemIcon = name => h("span", { class: "hd-ico hd-ico-" + name, "aria-hidden": "true", html: holdemSvg(name) });
