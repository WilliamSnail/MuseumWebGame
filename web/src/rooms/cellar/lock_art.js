// ================================================================
//  星盤鎖和銅門的圖（SVG 字串；畫面在 lock_ui.js，樣式 css/rooms/cellar_lock.css）
//  - 12-18 重做：照翊文給的兩個範例，主角是「看起來是真的東西」：深色底座裡的黃銅星盤、銅板拱門。
//  - 只回字串，不碰 DOM。會動的部分有 class（rl-g0～2、rd-leaf…），lock_ui.js 用 Web Animations 轉。
//  - 光從左上來；顏色：深木 #2A1D15、舊銅 #B8862E、酒紅 #5B0512、羊皮紙 #F3E6C4。
//  - 環上是黃銅圓章，章上蹲著壹隻佩佩（外圈綠、中圈藍、內圈粉），尖角和眼珠都朝著牠看的方向。12-24 從「外、中、內」三個字換成臉：線索說「那隻」，試玩的三位都找不到牠。
//    臉用粗線的小圖畫，不縮整隻佩佩的圖（手機上圓章只有 20 幾 px，會糊）。轉鈕的卡片用同壹張（faceSvg），看顏色就對得起來。
// ================================================================

import { ART } from "../../core/art.js";

// 三環的大小（viewBox 400×400，中心 200,200）：外緣、內緣、圓章離中心多遠
export const RING_GEO = [
  { out: 170, inn: 124, tok: 147, fill: "url(#rlRing0)" },
  { out: 120, inn: 76, tok: 98, fill: "url(#rlRing1)" },
  { out: 72, inn: 0, tok: 48, fill: "url(#rlRing2)" },
];
const C = 200;

// 刻痕：每環四個方向各壹條
function ticks(g) {
  return [0, 90, 180, 270].map(a => `<line x1="${C}" y1="${C - g.out + 3}" x2="${C}" y2="${C - g.out + 11}" transform="rotate(${a} ${C} ${C})" class="rl-tick"/>`).join("");
}
// 佩佩的臉（中心 0,0，大約 40×36）。look：0～3＝往上、右、下、左看；glad：打開了，笑開
const FUR = ["綠", "藍", "粉"], LOOK = [[0, -2.2], [2.2, 0], [0, 2.2], [-2.2, 0]];
function face(r, look, glad) {
  const [skin, dark] = ART.COLORS[FUR[r]], [dx, dy] = LOOK[look], both = f => f(-8.6) + f(8.6);
  return `<g stroke="${dark}" stroke-width="1.8">` + both(x => `<circle cx="${x}" cy="-7" r="8" fill="${skin}"/>`) + `<ellipse cy="5" rx="18.5" ry="13" fill="${skin}"/></g>` +
    both(x => `<circle cx="${x}" cy="-7" r="6.9" fill="${skin}"/><circle cx="${x}" cy="-6.6" r="5.4" fill="#FFFDF6"/><circle cx="${x + dx}" cy="${-6.6 + dy}" r="3" fill="#1D1D1B"/>`) +
    (glad ? `<path d="M-8 6Q0 17 8 6Z" fill="#7A2630" stroke="${dark}" stroke-width="1.6" stroke-linejoin="round"/>` : `<path d="M-7 8Q0 13 7 8" fill="none" stroke="${dark}" stroke-width="2" stroke-linecap="round"/>`);
}
export const faceSvg = (r, look, glad) => `<svg viewBox="-20 -17 40 37" aria-hidden="true" focusable="false">${face(r, look, glad)}</svg>`;
// 圓章：章上的臉永遠是正的（.rl-up 反著轉），尖角跟著環轉
function token(r, deg, glad) {
  const y = C - RING_GEO[r].tok;
  return `<g class="rl-tok"><path d="M${C - 10} ${y - 18} L${C} ${y - 32} L${C + 10} ${y - 18} Z" class="rl-face"/>` +
    `<g transform="translate(${C} ${y})"><g class="rl-up rl-up${r}" style="transform: rotate(${-deg}deg)">` +
    `<circle r="22" class="rl-coin"/><circle r="19.5" class="rl-coin-line"/>${face(r, ((Math.round(deg / 90) % 4) + 4) % 4, glad)}</g></g></g>`;
}
// 中心的鎖頭：解開時鎖環打開
function hub(open) {
  return `<g class="rl-hub${open ? " open" : ""}"><circle cx="${C}" cy="${C}" r="23" class="rl-hub-c"/>` +
    `<rect x="${C - 8}" y="${C - 3}" width="16" height="12" rx="2" class="rl-hub-body"/>` +
    `<path d="${open ? `M${C - 5} ${C - 3} v-5 a5 5 0 0 1 9.6 -2` : `M${C - 5} ${C - 3} v-5 a5 5 0 0 1 10 0 v5`}" class="rl-hub-arc"/></g>`;
}
const DEFS = `<defs>
  <radialGradient id="rlBase" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#4A3424"/><stop offset=".7" stop-color="#24180F"/><stop offset="1" stop-color="#140D08"/></radialGradient>
  <radialGradient id="rlRing0" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#3D2B1E"/><stop offset="1" stop-color="#1E140D"/></radialGradient>
  <radialGradient id="rlRing1" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#57402E"/><stop offset="1" stop-color="#2E2017"/></radialGradient>
  <radialGradient id="rlRing2" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#8A1E28"/><stop offset="1" stop-color="#4A0610"/></radialGradient>
  <radialGradient id="rlBrass" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#FBE6A6"/><stop offset=".55" stop-color="#D2A64B"/><stop offset="1" stop-color="#8A6422"/></radialGradient>
</defs>`;

// 星盤。ang：三環累積的角度（度）；solved 解開了
export function dialSvg(ang, { solved = false, mini = false } = {}) {
  if (mini) return miniDial(ang[0], solved);
  const fixed = [["上", C, 21], ["右", 384, C + 6], ["下", C, 392], ["左", 16, C + 6]].map(([t, x, y]) => `<text x="${x}" y="${y}" text-anchor="middle" class="rl-dir">${t}</text>`).join("") +
    `<path d="M${C - 7} 26 L${C + 7} 26 L${C} 36 Z" class="rl-north"/>`;
  const rings = [0, 1, 2].map(r => {
    const g = RING_GEO[r];
    return `<g class="rl-g rl-g${r}" style="transform: rotate(${ang[r]}deg)">` +
      `<circle cx="${C}" cy="${C}" r="${g.out}" fill="${g.fill}" class="rl-band"/>` +
      (g.inn ? `<circle cx="${C}" cy="${C}" r="${g.inn}" class="rl-inner-edge"/>` : "") +
      `<circle cx="${C}" cy="${C}" r="${g.out + 5}" class="rl-pullmark"/>` +
      ticks(g) + token(r, ang[r], solved) + "</g>";
  }).join("");
  return `<svg viewBox="0 0 400 400" class="rl-svg${solved ? " won" : ""}" aria-hidden="true" focusable="false">${DEFS}` +
    `<circle cx="${C}" cy="${C}" r="198" fill="url(#rlBase)" class="rl-bezel"/><circle cx="${C}" cy="${C}" r="178" class="rl-bezel-in"/>` +
    fixed + rings + hub(solved) + `<circle cx="${C}" cy="${C}" r="30" class="rl-burst"/></svg>`;
}

// 側欄 50px 的小星盤：三環在這個大小看不清（美術統籌 12-18），只畫外環和一根粗指針，指著外環現在朝的方向
function miniDial(deg, solved) {
  return `<svg viewBox="0 0 400 400" class="rl-svg rl-svg-mini${solved ? " won" : ""}" aria-hidden="true" focusable="false">${DEFS}` +
    `<circle cx="${C}" cy="${C}" r="196" fill="url(#rlBase)" class="rl-mini-bezel"/>` +
    `<circle cx="${C}" cy="${C}" r="140" class="rl-mini-ring"/>` +
    `<g transform="rotate(${deg} ${C} ${C})"><path d="M${C} 30 L${C + 38} ${C} L${C} ${C + 30} L${C - 38} ${C} Z" class="rl-mini-needle"/></g>` +
    `<circle cx="${C}" cy="${C}" r="26" class="rl-mini-hub"/></svg>`;
}

// ---------- 銅門 ----------
// viewBox 240×300：拱形門框，銅板門，兩條橫箍有鉚釘，上面三個貼紙片的位置，中間銅牌三個數字窗，右邊門把（我們這壹邊才有）
const ARCH = (x0, x1, top, bottom) => { const r = (x1 - x0) / 2; return `M${x0} ${bottom} V${top + r} A${r} ${r} 0 0 1 ${x1} ${top + r} V${bottom} Z`; };
const rivets = y => [44, 72, 100, 140, 168, 196].map(x => `<circle cx="${x}" cy="${y}" r="2.6" class="rd-rivet"/>`).join("");
// notes：三張紙片有沒有（true／false）；digits：三個數字；state：dark｜locked｜open
export function doorSvg({ notes = [false, false, false], digits = [0, 0, 0], state = "locked", mini = false } = {}) {
  const slips = mini ? "" : notes.map((has, i) => {
    const x = 46 + i * 54, rot = [-5, 3, -2][i];
    return has ? `<g class="rd-pin rd-pin${i}" style="--i:${i}"><g transform="rotate(${rot} ${x + 20} 70)"><rect x="${x}" y="52" width="40" height="36" class="rd-paper"/>` +
      `<path d="M${x + 7} 66 h24 M${x + 7} 73 h18 M${x + 7} 80 h21" class="rd-pencil"/><circle cx="${x + 20}" cy="56" r="3" class="rd-tack"/></g></g>`
      : `<rect x="${x}" y="52" width="40" height="36" rx="2" class="rd-slot"/>`;
  }).join("");
  const wins = mini ? "" : digits.map((d, i) => `<rect x="${68 + i * 36}" y="140" width="30" height="38" rx="3" class="rd-win"/>` +
    `<text x="${83 + i * 36}" y="168" text-anchor="middle" class="rd-wtext rd-w${i}">${state === "dark" ? "" : d}</text>`).join("");
  return `<svg viewBox="0 0 240 300" class="rd-svg ${state}" aria-hidden="true" focusable="false"><defs>
    <linearGradient id="rdCopper" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#D08A4E"/><stop offset=".45" stop-color="#A9622F"/><stop offset="1" stop-color="#6E3A18"/></linearGradient>
    <linearGradient id="rdBand" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7A4420"/><stop offset="1" stop-color="#4E2810"/></linearGradient>
    <radialGradient id="rdLight" cx="50%" cy="60%" r="70%"><stop offset="0" stop-color="#FFF1C2"/><stop offset=".5" stop-color="#E8B45A"/><stop offset="1" stop-color="#5A3414"/></radialGradient>
    <linearGradient id="rdPlate" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F0D58A"/><stop offset="1" stop-color="#A57B2E"/></linearGradient></defs>
    <path d="${ARCH(6, 234, 6, 298)}" class="rd-frame"/>
    <path d="${ARCH(24, 216, 24, 290)}" fill="url(#rdLight)" class="rd-hole"/>
    <g class="rd-bolts"><rect x="210" y="126" width="18" height="10" rx="2" class="rd-bolt"/><rect x="210" y="226" width="18" height="10" rx="2" class="rd-bolt"/></g>
    <g class="rd-leaf"><path d="${ARCH(24, 216, 24, 290)}" fill="url(#rdCopper)" class="rd-door"/>
      <path d="${ARCH(34, 206, 34, 282)}" class="rd-door-in"/>
      <rect x="24" y="104" width="192" height="12" fill="url(#rdBand)"/>${rivets(110)}
      <rect x="24" y="236" width="192" height="12" fill="url(#rdBand)"/>${rivets(242)}
      ${slips}
      <rect x="58" y="130" width="124" height="58" rx="5" fill="url(#rdPlate)" class="rd-plate"/>${wins}
      <g class="rd-handle"><circle cx="196" cy="205" r="9" class="rd-knob"/><rect x="192" y="203" width="24" height="5" rx="2.5" transform="rotate(180 196 205)" class="rd-lever"/></g>
    </g></svg>`;
}
