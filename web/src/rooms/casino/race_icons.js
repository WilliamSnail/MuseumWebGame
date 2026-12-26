// ================================================================
//  佩佩賽跑的小圖示（12-26）：四項能力（速度、耐力、衝刺、腳步）、三種狀態（很好、普通、想睡）。
//  右欄、看馬那塊、能力表、下壹場的表都從這裡拿，不要另外畫。
//  只給眼睛看（aria-hidden），旁邊壹定要有字。
// ================================================================
import { h } from "../../core/ui_dom.js";

const line = (d, color, w, more = "") => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${more}/>`;
const floor = `<ellipse cx="14" cy="26" rx="11" ry="1.8" fill="#000" opacity=".28"/>`;

const ICONS = {
  speed: floor
    + `<path d="M11.5 1.5h5v3h-5z" fill="#E0B04C" stroke="#4A3208" stroke-width=".8"/>` + line("M21.5 6.5l2.4-2.4", "#4A3208", 3) + line("M21.5 6.5l2.2-2.2", "#E0B04C", 1.4)
    + `<circle cx="14" cy="15" r="11" fill="#E0B04C" stroke="#4A3208" stroke-width="1.2"/><circle cx="14" cy="15" r="8.2" fill="#FFF8E6" stroke="#8A5E12" stroke-width=".7"/>`
    + line("M14 8.2v1.6M14 20.2v1.6M7.2 15h1.6M19.2 15h1.6", "#8A5E12", 1.1) + line("M14 15l4.2-4.2", "#C8322A", 2) + `<circle cx="14" cy="15" r="1.4" fill="#4A3208"/>`
    + line("M5.4 11.5C6.6 8 9 6 12 5.3", "#FFF4C2", 1.3),
  stamina: floor
    + `<path d="M11 1.5h6v3.6h-6z" fill="#E7E9EF" stroke="#1B3550" stroke-width="1"/>`
    + `<path d="M10.5 5.1h7v2.2c2.2 1 2.8 2.4 2.8 4.4v11.6c0 1.6-1 2.4-2.6 2.4h-7.4c-1.6 0-2.6-.8-2.6-2.4V11.7c0-2 .6-3.4 2.8-4.4z" fill="#CFEAF7" stroke="#1B3550" stroke-width="1.2" stroke-linejoin="round"/>`
    + `<path d="M8.3 14.5c3.6-1.6 7.8 1.6 11.4 0v8.8c0 1.2-.7 1.8-1.9 1.8h-7.6c-1.2 0-1.9-.6-1.9-1.8z" fill="#3E93D6"/>`
    + `<path d="M17.2 8.5c1.4.8 1.8 1.8 1.8 3.4v11.4c0 .8-.4 1.3-1 1.5z" fill="#000" opacity=".18"/>` + line("M10.4 11v11.5", "#fff", 1.6, ' opacity=".8"'),
  dash: floor
    + line("M11 3v22.5", "#4A3208", 3) + line("M11 3v22.5", "#E0B04C", 1.4)
    + `<path d="M11.5 4c4-2 7 2 14.5 0v11.5c-7.500 2-10.500-2-14.500 0z" fill="#FFF8E6" stroke="#22150A" stroke-width="1.1" stroke-linejoin="round"/>`
    + `<path d="M11.5 4c1.600-.800 3.200-.800 4.800-.500v3.900c-1.600-.300-3.200-.300-4.800.500zM21 4.700c1.600 0 3.200-.200 5-.700v3.900c-1.800.5-3.400.700-5 .700zM16.300 7.400c1.600.400 3.100 1 4.700 1.2v3.900c-1.6-.2-3.100-.8-4.7-1.2zM11.500 11.7c1.6-.8 3.200-.8 4.8-.5v3.8c-1.6-.3-3.2-.3-4.8.5zM21 12.500c1.6 0 3.2-.2 5-.7v3.7c-1.800.5-3.400.7-5 .7z" fill="#22150A"/>`
    + line("M1.5 8h6M3 13h5.500M1.5 18h6", "#FFD85C", 2),
  feet: `<rect x="1.500" y="19.500" width="25" height="7" rx="1.500" fill="#A8632F" stroke="#3C1E0C" stroke-width=".9"/>`
    + `<path d="M5 22.2h9l-3 3H3.5zM19 21h5l-4 4.5h-3z" fill="#FFF1D2" opacity=".55"/>` + line("M2.5 20.7h23", "#FFE7B8", .9)
    + `<path d="M4 8.5c2.2-.8 4.3-.3 5.3.9l2.2-2c1.5-.9 3 0 3.6 1.3 1.6 3.3 5 3.6 8 4.8 1.6.7 2.1 2 1.9 4H3.6c-.9-3-.6-6.6.4-9z" fill="#D8453A" stroke="#3C0E0A" stroke-width="1.2" stroke-linejoin="round"/>`
    + `<path d="M3.400 17h21.700c0 1.600-.800 2.500-2.400 2.500H5.600c-1.4 0-2.200-.900-2.200-2.500z" fill="#FFF8E6" stroke="#3C0E0A" stroke-width="1"/>`
    + line("M12.5 10.2l2.6 1.4M11.3 12l2.8 1.4", "#FFF8E6", 1.2) + line("M5 10.500c1.5-.4 2.8 0 3.6.8", "#FF9C8C", 1.1),
  // 喊加油的大聲公
  yell: `<path d="M3 11h5l10-6v18l-10-6H3z" fill="#D8453A" stroke="#3C0E0A" stroke-width="1.3" stroke-linejoin="round"/><path d="M7 17.5l2 7h4l-2-6" fill="#FFF8E6" stroke="#3C0E0A" stroke-width="1.2" stroke-linejoin="round"/>` + line("M21.5 10c2 2.4 2 5.6 0 8M24.5 7c3.4 4 3.4 10 0 14", "#8A5C12", 1.8),
  // 跑的時候丟的兩樣
  pillow: `<path d="M3.500 7c4 1.6 6.500 2 10.500 2s6.500-.4 10.500-2c-1.400 3-1.800 4.6-1.800 7s.4 4.600 1.800 7.600c-4-1.600-6.500-2-10.500-2s-6.500.4-10.500 2c1.400-3 1.800-5.200 1.800-7.600S4.900 10 3.500 7z" fill="#B9A0EE" stroke="#2E1F55" stroke-width="1.3" stroke-linejoin="round"/><circle cx="14" cy="14" r="1.8" fill="#2E1F55"/>` + line("M8 11.500c2 .6 3.500.7 5 .7", "#fff", 1.3, ' opacity=".7"'),
  banana: `<path d="M14 3.500c1.800 3 2.200 6 1.600 8.500 3.600 1 7.4 4.600 9.400 11-3.600-2.400-6.400-3.6-9-3.800l-2 5.300-2-5.300c-2.600.2-5.400 1.400-9 3.800 2-6.400 5.8-10 9.400-11-.6-2.500-.2-5.5 1.6-8.500z" fill="#FFD34D" stroke="#4A3208" stroke-width="1.3" stroke-linejoin="round"/>` + line("M14 12.500v7", "#8A5E12", 1.2),
  // 爬坡：斜坡加往上的箭頭。轉彎：直角彎的藍箭頭
  climb: `<path d="M2 25L26 25L26 9z" fill="#A8632F" stroke="#3C1E0C" stroke-width="1.4" stroke-linejoin="round"/>` + line("M4 16L15 7M9.5 3.5h10v10", "#22150A", 5) + line("M4 16L15 7M9.5 3.5h10v10", "#FFD85C", 2.4),
  turn: line("M7 26V13q0-5 5-5h7", "#1B3550", 8) + `<path d="M17 1l10 7-10 7z" fill="#5FB8F0" stroke="#1B3550" stroke-width="1.6" stroke-linejoin="round"/>` + line("M7 26V13q0-5 5-5h7", "#5FB8F0", 4.5),
  // 三種狀態不畫臉：綠色的臉排在紅佩佩、黃佩佩旁邊，會被看成綠佩佩
  good: `<path d="M14 2l3.5 7.6 8.3.9-6.2 5.6 1.7 8.2L14 20.1l-7.3 4.2 1.7-8.2-6.2-5.6 8.3-.9z" fill="#FFD34D" stroke="#4A2E05" stroke-width="1.3" stroke-linejoin="round"/>` + line("M9.5 11.8l3-.5 1.3-3", "#FFF4C2", 1.4),
  normal: `<rect x="3" y="11" width="22" height="7" rx="3.5" fill="#B9BEC6" stroke="#2F343C" stroke-width="1.3"/>` + line("M7 13.3h9", "#fff", 1.2, ' opacity=".7"'),
  sleepy: `<path d="M13.5 5C6.8 5 2.5 9.600 2.500 15.500S7 26 13.500 26c4 0 7.3-1.9 9.3-5-8 1.6-13.3-3.4-11.800-10.500.4-2.200 1.200-4 2.500-5.500z" fill="#AFC3F5" stroke="#1D2A55" stroke-width="1.3" stroke-linejoin="round"/>`
    + line("M18 3h8l-8 8h8", "#1D2A55", 4) + line("M18 3h8l-8 8h8", "#E3ECFF", 2),
};

// 圖的 SVG 字串（預覽、測試用）
export const raceSvg = name => `<svg viewBox="0 0 28 28">${ICONS[name]}</svg>`;
export const raceIcon = name => h("span", { class: "race-ico", "aria-hidden": "true", html: raceSvg(name) });
