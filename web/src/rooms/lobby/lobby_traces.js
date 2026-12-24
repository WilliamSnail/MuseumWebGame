// ================================================================
//  大廳導覽圖上的小東西：有幾天地上、桌上會多壹樣，過幾天就收掉。只是畫，不能按、不發光、不寫說明。
//  位置用底圖的座標：land 是 land.webp（1024×572）、port 是 port.webp（572×1024）；[中心 x, 中心 y, 寬, 轉幾度]。
//  手機的圖縮得小，寬要給大壹點才看得到。早上 05:00 換日出現、收掉（from 那天有，to 那天沒有）。
//  本機看：#lobbytrace:名字，或 #lobbytrace:all 四樣壹起（debug_boot.js）
// ================================================================
import { UI, h } from "../../core/ui_dom.js";
import { ADDONS } from "../../core/ui_core.js";
import { todayStr } from "../../../../shared/core/logic_base.js";

// 線條和底圖壹樣：深褐的墨線、偏暗的顏色、光從左上來
const ART = {
  bead: { box: "0 0 60 58", svg: `
    <path d="M29 34c5-5 17-6 23.500-1.500 6.500 4.800 6.500 14 0 19-6.500 4.600-18 4.400-24-.6-5.600-5-5.500-11.600.5-16.900z" fill="#3a1c0a" fill-opacity=".3"/>
    <path d="M29 34c5-5 17-6 23.500-1.500 6.500 4.800 6.500 14 0 19-6.500 4.600-18 4.400-24-.6-5.600-5-5.500-11.600.5-16.900z" fill="none" stroke="#2c1407" stroke-opacity=".66" stroke-width="2.200" stroke-dasharray="52 3 30 5"/>
    <path d="M44 33.500c5 .3 9.500 3.200 10.400 7M31 49.600c5 3.600 13.500 3.800 18.500 1.200" fill="none" stroke="#fff0cf" stroke-opacity=".6" stroke-width="1.500" stroke-linecap="round"/>
    <ellipse cx="22" cy="34" rx="16" ry="5.500" fill="#1a0c05" fill-opacity=".5"/>
    <path d="M12 8.500 1.800 20.500 12 33c5 2.600 13 2.600 18 0l10.200-12.500L30 8.500C25 5.700 17 5.700 12 8.500z" fill="#8f3a20" stroke="#210e08" stroke-width="2.400" stroke-linejoin="round"/>
    <path d="M2.600 20.800 12.400 32.500c5 2.300 12.200 2.300 17.200 0l9.800-11.700C29 24.600 13 24.600 2.600 20.800z" fill="#4d1a0e" fill-opacity=".8"/>
    <path d="M2.600 20.600c10.400 4 26.400 4 36.800 0" fill="none" stroke="#1f0c06" stroke-opacity=".75" stroke-width="1.500"/>
    <ellipse cx="21" cy="9.300" rx="9.200" ry="3.200" fill="#b9603c" stroke="#210e08" stroke-width="1.300"/>
    <ellipse cx="21" cy="9.500" rx="4.200" ry="1.600" fill="#190a05"/>
    <path d="M12.200 12.600 7 18.700M16.500 14.400l-2.200 5.400" fill="none" stroke="#fbe6c2" stroke-opacity=".9" stroke-width="2.200" stroke-linecap="round"/>` },
  shells: { box: "0 0 108 26", svg: `
    <g transform="translate(7 8) rotate(38) scale(1)"><path d="M-6 0C-3.400-4.400 2.200-4.200 6.800.2 2.600 4-3 4.200-6 0z" fill="#d3ab70" stroke="#2a160a" stroke-width="1.300" stroke-linejoin="round"/><path d="M-3.600.2C-1-1.200 2.400-.9 5 .2" fill="none" stroke="#7d5429" stroke-width="1" stroke-linecap="round"/></g>
    <g transform="translate(22 13.8) rotate(-20) scale(0.95)"><path d="M-6 0C-3.400-4.400 2.200-4.200 6.800.2 2.600 4-3 4.200-6 0z" fill="#ad8049" stroke="#2a160a" stroke-width="1.300" stroke-linejoin="round"/><path d="M-3.600.2C-1-1.200 2.400-.9 5 .2" fill="none" stroke="#5a3517" stroke-width="1" stroke-linecap="round"/></g>
    <g transform="translate(36 14.6) rotate(62) scale(1.08)"><path d="M-6 0C-3.400-4.400 2.200-4.200 6.800.2 2.600 4-3 4.200-6 0z" fill="#d3ab70" stroke="#2a160a" stroke-width="1.300" stroke-linejoin="round"/><path d="M-3.600.2C-1-1.200 2.400-.9 5 .2" fill="none" stroke="#7d5429" stroke-width="1" stroke-linecap="round"/></g>
    <g transform="translate(51 18.6) rotate(6) scale(1)"><path d="M-6 0C-3.400-4.400 2.200-4.200 6.800.2 2.600 4-3 4.200-6 0z" fill="#d3ab70" stroke="#2a160a" stroke-width="1.300" stroke-linejoin="round"/><path d="M-3.600.2C-1-1.200 2.400-.9 5 .2" fill="none" stroke="#7d5429" stroke-width="1" stroke-linecap="round"/></g>
    <g transform="translate(66 16) rotate(-58) scale(1.04)"><path d="M-6 0C-3.400-4.400 2.200-4.200 6.800.2 2.600 4-3 4.200-6 0z" fill="#ad8049" stroke="#2a160a" stroke-width="1.300" stroke-linejoin="round"/><path d="M-3.600.2C-1-1.200 2.400-.9 5 .2" fill="none" stroke="#5a3517" stroke-width="1" stroke-linecap="round"/></g>
    <g transform="translate(80 15.4) rotate(24) scale(0.95)"><path d="M-6 0C-3.400-4.400 2.200-4.200 6.800.2 2.600 4-3 4.200-6 0z" fill="#d3ab70" stroke="#2a160a" stroke-width="1.300" stroke-linejoin="round"/><path d="M-3.600.2C-1-1.200 2.400-.9 5 .2" fill="none" stroke="#7d5429" stroke-width="1" stroke-linecap="round"/></g>
    <g transform="translate(95 8) rotate(-36) scale(1.02)"><path d="M-6 0C-3.400-4.400 2.200-4.200 6.800.2 2.600 4-3 4.200-6 0z" fill="#d3ab70" stroke="#2a160a" stroke-width="1.300" stroke-linejoin="round"/><path d="M-3.600.2C-1-1.200 2.400-.9 5 .2" fill="none" stroke="#7d5429" stroke-width="1" stroke-linecap="round"/></g>` },
  corner: { box: "0 0 54 30", svg: `
    <path d="M3 27.200c10-.9 36-.9 48 0" fill="none" stroke="#080302" stroke-opacity=".7" stroke-width="2.600" stroke-linecap="round"/>
    <path d="M9 27 17.500 12 49 27z" fill="#070302" fill-opacity=".5"/>
    <path d="M7 26.500 15 9.500 47 26.500z" fill="#cdb88a" stroke="#22110a" stroke-width="1.700" stroke-linejoin="round"/>
    <path d="M15.200 10.500 23 26.300" fill="none" stroke="#6e5130" stroke-width="1.300"/>
    <path d="M17 10.700 23.300 24.500l3.500 1.800h17.500z" fill="#e2d0a4" fill-opacity=".75"/>
    <path d="M18.500 13.400 40.500 25" fill="none" stroke="#8b6c42" stroke-opacity=".6" stroke-width="1"/>
    <path d="M5 27.300h44" stroke="#140905" stroke-width="1.500" stroke-linecap="round"/>` },
  stain: { box: "0 0 64 46", svg: `
    <path d="M12 12C20 3.500 41 2.500 52 9.500c10 6.500 10 20.500.5 27.500-10.500 7.500-31 7.500-41 0C2.500 30.500 4 20 12 12z" fill="#e4ddca" fill-opacity=".12"/>
    <path fill-rule="evenodd" d="M11 11.500C19 3 41 1.500 52.500 8.500 63.500 15 63 31 53 37.700c-11 7.300-32 7.300-42 .2C1.500 31 2 20.500 11 11.500zM14 14.500C6.500 21 5.500 29.500 13 35.200c9.500 6 29 6.300 38.600.4C60 29 60.500 17 51 11 41 5.500 21.500 6.500 14 14.500z" fill="#e9e3d2" fill-opacity=".5"/>
    <path d="M18 17C25 10.500 40 9.500 47.500 14.500c6 4.500 6.500 13 .5 17.300" fill="none" stroke="#e9e3d2" stroke-opacity=".3" stroke-width="1.500" stroke-linecap="round"/>
    <path d="M12.500 30.500c1.500 3 4.500 5 8 6.200M49 10.500c4 2.200 7 5.500 7.800 9.500" fill="none" stroke="#f2ecdc" stroke-opacity=".34" stroke-width="2.600" stroke-linecap="round"/>
    <g fill="#efe9da" fill-opacity=".55"><circle cx="7" cy="38" r="1.300"/><circle cx="59" cy="9" r="1.200"/><circle cx="33" cy="26" r="1.100"/><circle cx="24" cy="22" r="1"/><circle cx="41" cy="30" r="1.200"/></g>` },
};
export const LOBBY_TRACES = [
  { id: "bead", from: "2027-01-09", to: "2027-01-11", land: [411, 449, 33, -8], port: [515, 706, 30, -8] }, // 算盤珠
  { id: "shells", from: "2027-01-22", to: "2027-01-25", land: [512, 390, 50, 0], port: [286, 482, 62, 0] }, // 瓜子殼
  { id: "corner", from: "2027-02-04", to: "2027-02-05", land: [232, 265, 25, 0], port: [172, 224, 38, 0] }, // 信封角
  { id: "stain", from: "2027-02-25", to: "2027-02-28", land: [939, 279, 28, -6], port: [520, 532, 32, -6] }, // 水漬
];

// day（YYYY-MM-DD）那天要擺哪幾樣
export const tracesOn = day => LOBBY_TRACES.filter(t => day >= t.from && day < t.to);

function mountTraces(map, portrait) {
  const W = portrait ? 572 : 1024, H = portrait ? 1024 : 572;
  for (const t of UI.tracePreview ? LOBBY_TRACES.filter(x => UI.tracePreview === "all" || UI.tracePreview === x.id) : tracesOn(todayStr())) {
    const [x, y, w, turn] = portrait ? t.port : t.land, a = ART[t.id];
    const el = h("span", { class: "l2-trace", "aria-hidden": "true", dataset: { trace: t.id }, style: { left: x / W * 100 + "%", top: y / H * 100 + "%", width: w / W * 100 + "%", transform: `translate(-50%, -50%) rotate(${turn}deg)` } });
    el.innerHTML = `<svg viewBox="${a.box}">${a.svg}</svg>`;
    map.append(el);
  }
}
ADDONS.lobbyTraces = mountTraces;
