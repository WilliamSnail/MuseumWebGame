// 六項能力的六角圖（翊文 12-26）。上面是速度，順時針耐力、衝刺、腳步、爬坡、轉彎；中心 0、最外圈 5。
import { h } from "../../core/ui_dom.js";
import { raceIcon } from "./race_icons.js";

const CORNERS = [["速度", "speed"], ["耐力", "stamina"], ["衝刺", "dash"], ["腳步", "feet"], ["爬坡", "climb"], ["轉彎", "turn"]];
const PAINT = [["#E8604C", "#7A1E10"], ["#F2C230", "#5E4300"], ["#6CC24A", "#1F5410"], ["#6B6B78", "#101016"], ["url(#hexRainbow)", "#3F2C72"]];
const R = 30, at = (i, r) => { const a = (i * 60 - 90) * Math.PI / 180; return `${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`; };
const ring = r => CORNERS.map((c, i) => at(i, r)).join(" ");

export function hexStats(p, a, classOf, words) {
  const [fill, edge] = PAINT[p];
  const grad = p === 4 ? `<defs><linearGradient id="hexRainbow" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FF9BB0"/><stop offset=".35" stop-color="#FFE27A"/><stop offset=".65" stop-color="#8FE3B8"/><stop offset="1" stop-color="#9BB8FF"/></linearGradient></defs>` : "";
  const svg = `<svg viewBox="-28 -32 56 64" aria-hidden="true">${grad}<polygon points="${ring(R)}" fill="#fff8e6"/>${[1, 2, 3, 4, 5].map(n => `<polygon points="${ring(R * n / 5)}" fill="none" stroke="#9C7A40" stroke-opacity="${n === 5 ? .9 : .3}" stroke-width="${n === 5 ? 1 : .6}"/>`).join("")}<polygon points="${CORNERS.map((c, i) => at(i, R * (a[c[1]] || 0) / 5)).join(" ")}" fill="${fill}" fill-opacity=".78" stroke="${edge}" stroke-width="2.4" stroke-linejoin="round"/></svg>`;
  return h("span", { class: "race-hex" + (words ? " words" : "") }, h("span", { class: "race-hex-art", html: svg }),
    CORNERS.map(([name, k], i) => h("span", { class: `race-hex-at c${i} ${classOf(k) || ""}`, title: name }, raceIcon(k), words ? h("em", null, name) : null, h("b", null, String(a[k] || 0)))));
}
