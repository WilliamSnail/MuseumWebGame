// ================================================================
//  佩佩賽跑的小圖示（12-26）：四項能力（速度、耐力、衝刺、腳步）、三種狀態（很好、普通、想睡）。
//  右欄、看馬那塊、能力表、下壹場的表都從這裡拿，不要另外畫。
//  只給眼睛看（aria-hidden），旁邊壹定要有字。
// ================================================================
import { h } from "../../core/ui_dom.js";

const line = (d, color, w, more = "") => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${more}/>`;
const floor = `<ellipse cx="14" cy="26" rx="11" ry="1.8" fill="#000" opacity=".28"/>`;

// 狀態的臉：遊戲裡那種圓滾滾、眼睛長在頭頂的佩佩
const head = (skin = "#86C95C") => floor
  + `<path d="M3.5 16.5C3.5 11 5 8.5 6 7.5C6 3.5 12.5 3.2 13.4 7.2H14.6C15.5 3.2 22 3.5 22 7.5C23 8.5 24.5 11 24.5 16.5C24.5 22.5 20 25.5 14 25.5S3.5 22.5 3.5 16.5Z" fill="${skin}" stroke="#23441A" stroke-width="1.3" stroke-linejoin="round"/>`
  + `<path d="M5.6 19C7 23 10 24.3 14 24.3S21 23 22.4 19C20 21.5 8 21.5 5.6 19Z" fill="#000" opacity=".16"/>`
  + line("M7.2 6.4C8 5.2 9.6 4.9 10.8 5.4", "#fff", 1.1, ' opacity=".7"')
  + `<circle cx="6.6" cy="17" r="2" fill="#F08A7C" opacity=".75"/><circle cx="21.4" cy="17" r="2" fill="#F08A7C" opacity=".75"/>`;
const eye = x => `<circle cx="${x}" cy="9.2" r="3.1" fill="#fff" stroke="#23441A" stroke-width=".8"/><circle cx="${x}" cy="9.6" r="1.7" fill="#1C1208"/><circle cx="${x + .6}" cy="9" r=".6" fill="#fff"/>`;
const shut = x => line(`M${x - 2.8} 9.2C${x - 1.4} 11.4 ${x + 1.4} 11.4 ${x + 2.8} 9.2`, "#1C1208", 1.5);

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
  good: head() + eye(9.2) + eye(18.8) + `<path d="M9 16.5c0 7 10 7 10 0z" fill="#7A1F1F" stroke="#23441A" stroke-width="1" stroke-linejoin="round"/>`
    + `<path d="M24.5 0l1.1 2.9 2.9 1.1-2.9 1.1-1.1 2.9-1.100-2.900-2.900-1.100 2.900-1.100z" fill="#FFD85C" stroke="#4A2E05" stroke-width=".6"/>`,
  normal: head() + eye(9.2) + eye(18.8) + line("M10 18.500h8", "#23441A", 1.8),
  sleepy: head("#9DBE86") + shut(9.2) + shut(18.8) + `<ellipse cx="14" cy="18.800" rx="2" ry="1.700" fill="#7A1F1F"/>`
    + line("M20.500 1.500h6.5l-6.5 6.5h6.500", "#1D2A55", 3.6) + line("M20.500 1.500h6.5l-6.5 6.5h6.500", "#CFE0FF", 1.8),
};

// 圖的 SVG 字串（預覽、測試用）
export const raceSvg = name => `<svg viewBox="0 0 28 28">${ICONS[name]}</svg>`;
export const raceIcon = name => h("span", { class: "race-ico", "aria-hidden": "true", html: raceSvg(name) });
