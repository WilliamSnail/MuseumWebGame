// ================================================================
//  大廳導覽圖上的小東西：有幾天地上、桌上會多壹樣，過幾天就收掉。只是畫，不能按、不發光、不寫說明。
//  位置用底圖的座標：land 是 land.webp（1024×572）、port 是 port.webp（572×1024）；[中心 x, 中心 y, 寬, 轉幾度]。
//  手機的圖縮得小，寬要給大壹點才看得到。早上 05:00 換日出現、收掉（from 那天有，to 那天沒有）。
//  本機看：#lobbytrace:名字（debug_boot.js）
// ================================================================
import { UI, h } from "../../core/ui_dom.js";
import { ADDONS } from "../../core/ui_core.js";
import { todayStr } from "../../../../shared/core/logic_base.js";

// 線條和底圖壹樣：深褐的墨線、偏暗的顏色、光從左上來
const ART = {
  bead: { box: "0 0 82 50", svg: `
    <path d="M47 18c7-4.400 19-4 25 1.600 6.400 6 5.800 15.600-1.400 20.400-7.200 4.600-19 4.200-24.800-1.600-6-6-5.400-16 1.200-20.400z" fill="#4a2510" fill-opacity=".26"/>
    <path d="M47 18c7-4.400 19-4 25 1.600 6.400 6 5.800 15.600-1.400 20.400-7.200 4.600-19 4.200-24.800-1.600-6-6-5.400-16 1.200-20.400z" fill="none" stroke="#3a1c0a" stroke-opacity=".5" stroke-width="2.600" stroke-dasharray="46 4 30 7"/>
    <path d="M49.500 20.800c5.400-3 14-2.800 19 .8M50 38.400c5 2.600 12.600 2.400 17.400-.4" fill="none" stroke="#fff0cf" stroke-opacity=".6" stroke-width="1.700" stroke-linecap="round"/>
    <ellipse cx="21.500" cy="29" rx="16" ry="6.500" fill="#1a0c05" fill-opacity=".5"/>
    <path d="M3 18C6.800 9.600 12.600 5 20 5s13.200 4.600 17 13C33.200 26.600 27.400 31 20 31S6.800 26.600 3 18z" fill="#8a3420" stroke="#210e08" stroke-width="2.600" stroke-linejoin="round"/>
    <path d="M3.800 18h32.400C32.600 26 27 30 20 30S7.400 26 3.800 18z" fill="#4a1a10" fill-opacity=".66"/>
    <path d="M3.600 18.200c9.600 3 23.200 3 32.800 0" fill="none" stroke="#e0966c" stroke-opacity=".75" stroke-width="1.500"/>
    <ellipse cx="20" cy="11" rx="5.600" ry="2.900" fill="#190a05"/>
    <path d="M7.600 15.600c2-3.600 4.300-5.700 7-7" fill="none" stroke="#f8dfb8" stroke-width="2.600" stroke-linecap="round"/>
    <circle cx="29.500" cy="14" r="1.700" fill="#fff6e0" fill-opacity=".9"/>` },
};
export const LOBBY_TRACES = [
  { id: "bead", from: "2027-01-09", to: "2027-01-11", land: [412, 450, 23, -10], port: [514, 707, 31, -10] },
];

function mountTraces(map, portrait) {
  const day = todayStr(), W = portrait ? 572 : 1024, H = portrait ? 1024 : 572;
  for (const t of LOBBY_TRACES) {
    if (UI.tracePreview ? UI.tracePreview !== t.id : !(day >= t.from && day < t.to)) continue;
    const [x, y, w, turn] = portrait ? t.port : t.land, a = ART[t.id];
    const el = h("span", { class: "l2-trace", "aria-hidden": "true", dataset: { trace: t.id }, style: { left: x / W * 100 + "%", top: y / H * 100 + "%", width: w / W * 100 + "%", transform: `translate(-50%, -50%) rotate(${turn}deg)` } });
    el.innerHTML = `<svg viewBox="${a.box}">${a.svg}</svg>`;
    map.append(el);
  }
}
ADDONS.lobbyTraces = mountTraces;
