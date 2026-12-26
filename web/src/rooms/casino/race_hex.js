// 六項能力的六角圖（翊文 12-26）。上面是速度，順時針耐力、衝刺、腳步、爬坡、轉彎；中心 0、最外圈 5。
// 兩個樣子給翊文挑：a＝木框金邊、深綠底；b＝米色紙、咖啡線、蓋上去的色塊。
import { h } from "../../core/ui_dom.js";
import { raceIcon } from "./race_icons.js";

const CORNERS = [["速度", "speed"], ["耐力", "stamina"], ["衝刺", "dash"], ["腳步", "feet"], ["爬坡", "climb"], ["轉彎", "turn"]];
const RAINBOW = ["#FF9BB0", "#FFE27A", "#8FE3B8", "#9BB8FF"];
// [填色, 邊]：紅黃綠黑虹彩
const PAINT = {
  a: [["#E8604C", "#FFC9BD"], ["#F2C230", "#FFF2B0"], ["#6CC24A", "#D4FFBC"], ["#555566", "#F1EEFB"], [null, "#FFFFFF"]],
  b: [["#DE5844", "#7A1E10"], ["#EDB92A", "#6B4C00"], ["#5FB140", "#1F5410"], ["#3C3C47", "#0C0C10"], [null, "#4A3680"]],
};
const R = 30, at = (i, r) => { const a = (i * 60 - 90) * Math.PI / 180; return `${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`; };
const ring = r => CORNERS.map((c, i) => at(i, r)).join(" ");
let uid = 0; // 每張圖自己的漸層編號（藏起來的那張漸層會失效，不能共用）

const grid = color => [1, 2, 3, 4].map(n => `<polygon points="${ring(R * n / 5)}" fill="none" stroke="${color}" stroke-width=".5"/>`).join("")
  + CORNERS.map((c, i) => `<line x1="0" y1="0" x2="${at(i, R).replace(",", '" y2="')}" stroke="${color}" stroke-width=".5"/>`).join("");

export function hexStats(p, a, classOf, { words = false, grow = false, look = "a" } = {}) {
  const id = ++uid, [color, edge] = PAINT[look][p], fill = color || `url(#hexR${id})`;
  const vals = CORNERS.map(c => a[c[1]] || 0), top = Math.max(...vals), pts = vals.map((v, i) => at(i, R * v / 5)).join(" ");
  const rainbow = color ? "" : `<linearGradient id="hexR${id}" x1="0" y1="0" x2="1" y2="1">${RAINBOW.map((c, i) => `<stop offset="${i / 3}" stop-color="${c}"/>`).join("")}</linearGradient>`;
  const dots = (ringColor) => vals.map((v, i) => (v === top ? `<circle cx="${at(i, R * v / 5).replace(",", '" cy="')}" r="2.6" fill="#FFFDF2" stroke="${ringColor}" stroke-width="1"/>` : "")).join("");
  const body = look === "a"
    ? `<defs><radialGradient id="hexB${id}"><stop offset="0" stop-color="#245A3E"/><stop offset="1" stop-color="#0F2A1E"/></radialGradient>${rainbow}</defs>
<polygon points="${ring(R + 1)}" fill="url(#hexB${id})" stroke="#C99A3E" stroke-width="2.2" stroke-linejoin="round"/><polygon points="${ring(R - .4)}" fill="none" stroke="#FFE9A8" stroke-width=".6"/>${grid("rgba(240,222,160,.26)")}
<g class="hex-shape${grow ? " grow" : ""}"><polygon points="${pts}" fill="${fill}" fill-opacity=".86" stroke="${edge}" stroke-width="1.5" stroke-linejoin="round"/>${dots("#E7B84A")}</g>`
    : `<defs>${rainbow}</defs>
<polygon points="${ring(R + 1)}" fill="#FCF5E3" stroke="#7A5230" stroke-width="1.1" stroke-linejoin="round"/>${grid("rgba(122,82,48,.3)")}
<g class="hex-shape${grow ? " grow" : ""}"><polygon points="${pts}" transform="translate(1.4 1.4)" fill="${edge}" fill-opacity=".28"/><polygon points="${pts}" fill="${fill}" fill-opacity=".92" stroke="${edge}" stroke-width="1.3" stroke-linejoin="round"/>${dots(edge)}</g>`;
  return h("span", { class: `race-hex ${look}${words ? " words" : ""}` }, h("span", { class: "race-hex-art", html: `<svg viewBox="-32 -32 64 64" aria-hidden="true">${body}</svg>` }),
    CORNERS.map(([name, k], i) => h("span", { class: `race-hex-at c${i} ${classOf(k) || ""}`, title: name }, raceIcon(k), words || classOf(k) === "lit" ? h("em", null, name) : null, h("b", null, String(a[k] || 0)))));
}
