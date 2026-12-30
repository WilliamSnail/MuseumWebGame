// ================================================================
//  賽馬的鳥瞰小圖（翊文 12-26）：上面看下去的整條賽道，起點、終點、方向、上下坡、橋，加五隻現在在哪。畫面上只有這壹張，立體跑道只給五隻在第幾格。
//  形狀用規則那支 casTrackMake 做（同一個種子、同一版就是同一條），這裡只畫，不算誰快。
// ================================================================
import { casTrackMake } from "../../../../shared/casino/race_track.js";
import { h } from "../../core/ui_dom.js";
import { turnTrack } from "./race_turn.js"; // 跟立體跑道轉同壹個方向

const PEPE = ["#E8604C", "#F2C230", "#6CC24A", "#2B2B33", "#BFE8E0"];
const cache = new Map();
export function trackOf(c) {
  if (!c || c.track === undefined) return null; // 舊伺服器沒有賽道：不畫
  const id = `${c.track}|${c.ver}|${c.L}`;
  if (!cache.has(id)) { if (cache.size > 6) cache.clear(); cache.set(id, turnTrack(casTrackMake(c.track, { ver: c.ver, L: c.L }))); }
  return cache.get(id);
}
// 幾個彎、幾段上坡、幾段下坡
export const trackFacts = t => ({ turns: t.turns, up: t.slopes.filter(x => x.dir > 0).length, down: t.slopes.filter(x => x.dir < 0).length });

const num = n => Math.round(n * 100) / 100;
function svgOf(t) {
  const steps = [];
  for (let d = 0; d < t.L; d++) {
    const pts = [0, 0.34, 0.67, 1].map(k => t.at(d + k));
    steps.push({ kind: t.cells[d], h: (pts[0].h + pts[3].h) / 2, pts });
  }
  const all = steps.flatMap(s => s.pts), xs = all.map(p => p.x), ys = all.map(p => p.y);
  const w = Math.max(...xs) - Math.min(...xs), ht = Math.max(...ys) - Math.min(...ys), unit = Math.max(w, ht) / 100;
  const pad = 8 * unit, box = [Math.min(...xs) - pad, Math.min(...ys) - pad, w + 2 * pad, ht + 2 * pad];
  const path = pts => pts.map((p, i) => `${i ? "L" : "M"}${num(p.x)} ${num(p.y)}`).join("");
  const line = (d, color, wide) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${num(wide * unit)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const color = { up: "#FF9A3C", down: "#7FC4F2" };
  // 低的先畫、高的後畫：橋就蓋在下面那條上面（先畫壹圈深色邊）
  // 同色、同高低的連續幾格併成壹筆（壹格壹筆會看成壹串珠子）
  const runs = [];
  for (const s of steps) {
    const fill = color[s.kind] || "#F3EBD8", high = s.h > 0.4, last = runs[runs.length - 1];
    if (last && last.fill === fill && last.high === high) last.pts.push(...s.pts.slice(1));
    else runs.push({ fill, high, pts: s.pts.slice() });
  }
  const layer = high => { const own = runs.filter(r => r.high === high); return own.map(r => line(path(r.pts), "#0B1F15", 7.4)).join("") + own.map(r => line(path(r.pts), r.fill, 4.6)).join(""); };
  const road = layer(false) + layer(true);
  const arrow = d => { const p = t.at(d), deg = num(p.方向角 * 180 / Math.PI); return `<path d="M-2.2 -3L3 0L-2.2 3Z" fill="#0B1F15" transform="translate(${num(p.x)} ${num(p.y)}) rotate(${deg}) scale(${num(unit)})"/>`; };
  const flag = (d, fill, checker) => {
    const p = t.at(d), deg = num(p.方向角 * 180 / Math.PI);
    const bits = checker ? [0, 1, 2, 3].map(i => `<rect x="${i % 2 ? 0 : -3}" y="${-8 + i * 4}" width="3" height="4" fill="#0B1F15"/>`).join("") : "";
    return `<g transform="translate(${num(p.x)} ${num(p.y)}) rotate(${deg}) scale(${num(unit)})"><rect x="-3" y="-8" width="6" height="16" fill="${fill}" stroke="#0B1F15" stroke-width="1"/>${bits}</g>`;
  };
  const dots = PEPE.map((c, p) => `<circle class="race-dot" data-p="${p}" r="${num(4.2 * unit)}" fill="${c}" stroke="#fff" stroke-width="${num(1.4 * unit)}"/>`).join("");
  const s = t.at(0), start = `<g class="race-start" transform="translate(${num(s.x)} ${num(s.y)})"><circle r="${num(5 * unit)}" fill="#2F9E5B" stroke="#fff" stroke-width="${num(1.6 * unit)}"/><text y="${num(-8 * unit)}" text-anchor="middle" font-size="${num(9 * unit)}" stroke-width="${num(2.4 * unit)}">${t.closed ? "起終點" : "起點"}</text></g>`;
  return { unit, html: `<svg viewBox="${box.map(num).join(" ")}" aria-hidden="true">${road}${[0.2, 0.5, 0.8].map(k => arrow(t.L * k)).join("")}${start}${flag(t.L, "#fff", true)}<g class="race-dots">${dots}</g></svg>` };
}
export function trackSvg(t) {
  const s = svgOf(t), el = h("span", { class: "race-mapart", html: s.html });
  el.unit = s.unit;
  return el;
}
// at：五隻各在第幾格。五個點左右錯開一點，疊在一起也數得出來。
// 沒叫過這支的圖（還沒開跑）只有壹個起點記號，不畫五個疊在一起的點
export function moveDots(el, t, at) {
  if (!Array.isArray(at)) return; // 小圖沒有位置就不動，不能把整頁重畫擋掉
  const u = el.unit;
  el.classList.add("live");
  el.querySelectorAll(".race-dot").forEach((dot, p) => {
    const q = t.at(Math.min(t.L, at[p])), off = (p - 2) * 3 * u;
    dot.style.transform = `translate(${num(q.x - Math.sin(q.方向角) * off)}px, ${num(q.y + Math.cos(q.方向角) * off)}px)`;
  });
}
