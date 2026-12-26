// 六項能力的六角圖（翊文 12-26）。上面是速度，順時針耐力、衝刺、腳步、爬坡、轉彎；中心 0、最外圈 5。
// 兩個樣子給翊文挑：a＝賭場（深綠絨布、木框、金邊、銅釘）；b＝紙卡（米色紙、深棕細線、紙紋）。
import { h } from "../../core/ui_dom.js";
import { raceIcon } from "./race_icons.js";

const CORNERS = [["速度", "speed"], ["耐力", "stamina"], ["衝刺", "dash"], ["腳步", "feet"], ["爬坡", "climb"], ["轉彎", "turn"]];
const RAINBOW = ["#FFB3C2", "#FFE88F", "#A5EBC6", "#B0C6FF"];
// [中間淡, 邊上深, 亮線]：紅黃綠黑虹彩
const PAINT = {
  a: [["#FF9C86", "#C83A24", "#FFD3C9"], ["#FFE88A", "#D99A00", "#FFF6C8"], ["#B4EC94", "#3C9A22", "#E2FFD2"], ["#B9B9CF", "#5E5E78", "#FFFFFF"], [null, null, "#FFFFFF"]],
  b: [["#F79A87", "#C43F2A", "#7A1E10"], ["#FBDD7A", "#D99A00", "#6B4C00"], ["#9FD886", "#3F9226", "#1F5410"], ["#7A7A88", "#25252E", "#0C0C10"], [null, null, "#4A3680"]],
};
const R = 30, xy = (i, r) => { const a = (i * 60 - 90) * Math.PI / 180; return [(Math.cos(a) * r).toFixed(2), (Math.sin(a) * r).toFixed(2)]; };
const ring = r => CORNERS.map((c, i) => xy(i, r).join(",")).join(" ");
const line = (color, px) => `fill="none" stroke="${color}" stroke-width="${px}" stroke-linejoin="round" vector-effect="non-scaling-stroke"`; // 線寬照畫面的像素算，放大縮小都不糊
const grid = color => [1, 2, 3, 4].map(n => `<polygon points="${ring(R * n / 5)}" ${line(color, 1)}/>`).join("")
  + CORNERS.map((c, i) => `<line x1="0" y1="0" x2="${xy(i, R)[0]}" y2="${xy(i, R)[1]}" ${line(color, 1)}/>`).join("");
let uid = 0; // 每張圖自己的漸層編號（藏起來的那張漸層會失效，不能共用）

function art(p, vals, lit, look, grow) {
  const id = ++uid, [light, deep, edge] = PAINT[look][p], top = Math.max(...vals);
  const pts = vals.map((v, i) => xy(i, R * v / 5).join(",")).join(" ");
  const fill = light ? `<radialGradient id="hexF${id}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="${R}"><stop offset="0" stop-color="${light}"/><stop offset="1" stop-color="${deep}"/></radialGradient>`
    : `<linearGradient id="hexF${id}" x1="0" y1="0" x2="1" y2="1">${RAINBOW.map((c, i) => `<stop offset="${i / 3}" stop-color="${c}"/>`).join("")}</linearGradient>`;
  const dots = vals.map((v, i) => { const [x, y] = xy(i, R * v / 5), on = lit[i];
    return (v === top ? `<circle cx="${x}" cy="${y}" r="4.6" fill="#FFF6C4" fill-opacity=".55"/>` : "") + `<circle cx="${x}" cy="${y}" r="${on ? 2.7 : 1.6}" fill="${on ? "#FFD34D" : "#FFFDF2"}" ${line(on ? "#6B4A10" : edge, 1)} style="fill:${on ? "#FFD34D" : "#FFFDF2"}"/>`; }).join("");
  const shape = `<g class="hex-shape${grow ? " grow" : ""}"><polygon points="${pts}" fill="url(#hexF${id})" fill-opacity="${look === "a" ? ".92" : ".94"}" stroke="${edge}" stroke-width="1.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>${dots}</g>`;
  if (look === "a") return `<defs><radialGradient id="hexB${id}"><stop offset="0" stop-color="#2A6446"/><stop offset="1" stop-color="#0E2618"/></radialGradient>${fill}</defs>
<polygon points="${ring(R + 5)}" fill="#5A3418" stroke="#24140A" stroke-width="1.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/><polygon points="${ring(R + 3.4)}" ${line("#8A5A30", 1)}/><polygon points="${ring(R + .6)}" fill="url(#hexB${id})"/>
<polygon points="${ring(R + .6)}" ${line("#E9C56A", 2)}/>${grid("rgba(196,160,82,.38)")}
<g class="hex-deco">${CORNERS.map((c, i) => { const [x, y] = xy(i, R + 2.9); return `<circle cx="${x}" cy="${y}" r="1.6" fill="#D9A940" stroke="#3A210E" stroke-width=".4"/><circle cx="${x - .5}" cy="${y - .5}" r=".5" fill="#FFF0BE"/>`; }).join("")}</g>${shape}`;
  return `<defs><pattern id="hexP${id}" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="2" r=".35" fill="#8A6A40" fill-opacity=".35"/><circle cx="5" cy="5.5" r=".3" fill="#8A6A40" fill-opacity=".25"/></pattern>${fill}</defs>
<polygon points="${ring(R + 2)}" fill="#FBF2DC"/><g class="hex-deco"><polygon points="${ring(R + 2)}" fill="url(#hexP${id})"/></g>
<polygon points="${ring(R + 2)}" ${line("#5C3A1E", 2)}/><g class="hex-deco"><polygon points="${ring(R + .4)}" ${line("#A8825A", 1)}/></g>${grid("rgba(92,58,30,.28)")}${shape}`;
}

// 六個角：同樣大的圓牌，離中心壹樣遠；數字壹律在圓牌右下角。用得到的（lit）圓牌換色、寫出名字；words：六個都寫
export function hexStats(p, a, classOf, { words = false, grow = false, look = "a" } = {}) {
  const vals = CORNERS.map(c => a[c[1]] || 0), lit = CORNERS.map(c => classOf(c[1]) === "lit");
  return h("span", { class: `race-hex ${look}${words ? " words" : ""}` }, h("span", { class: "race-hex-art", html: `<svg viewBox="-35 -35 70 70" aria-hidden="true">${art(p, vals, lit, look, grow)}</svg>` }),
    CORNERS.map(([name, k], i) => h("span", { class: `race-hex-at c${i} ${classOf(k) || ""}`, title: `${name} ${vals[i]}` },
      h("span", { class: "race-hex-badge" }, raceIcon(k), h("b", null, String(vals[i]))), words || lit[i] ? h("em", null, name) : null)));
}
