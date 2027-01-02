// ================================================================
//  圖書館的圖（12-22）：六類書的封面、「地圖」頁籤的摺紙地圖、攤開的兩頁紙（01-02）。只有畫法，不碰畫面。
//  封面和頁籤先畫成圖檔放 web/public/ui_skin/：改了這支要重跑 node tools/assets/origin_art.cjs
//  紋章（EMBLEM）也給書櫃的類別書籤用，書和書籤才認得出是同壹類。
// ================================================================
export const EMBLEM = { // 每類壹個小紋章，燙金，畫在 24x24
  main: '<path d="M4 7h16v10H4zM9 4.500h6 M8 12h8"/><circle cx="12" cy="4.500" r="1.200"/>',
  week: '<path d="M16.500 15.500A7 7 0 1 1 10 4.500a5.600 5.600 0 0 0 6.500 11z"/><circle cx="18" cy="6" r="1"/>',
  seas: '<path d="M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9M12 6l-2-2M12 6l2-2M12 18l-2 2M12 18l2 2"/>',
  coll: '<path d="M4 9l8-5 8 5z M6 9v8M10 9v8M14 9v8M18 9v8M4 19.500h16"/>',
  forb: '<rect x="6" y="11" width="12" height="9" rx="1.500"/><path d="M8.500 11V8a3.500 3.500 0 0 1 7 0v3M12 14.500v2.500"/>',
  cura: '<rect x="4" y="5" width="16" height="14"/><path d="M7 8h10v8H7z M7 14l3-3 2.500 2.500 1.500-1.500 3 3"/>',
  all: '<path d="M4 5h4v14H4z M8 7h4v12H8z M13.500 6.500l3.800-1 3.400 13-3.800 1z M3 21h18"/>' };
export const LEATHER = { main: ["#7c2a2c", "#4b1518"], week: ["#2f4a72", "#182943"], seas: ["#96612a", "#573310"], coll: ["#2f5c48", "#163226"], forb: ["#573a6b", "#2c1a3c"], cura: ["#4d4a48", "#272423"] };
export function coverSvg(k) {
  const [a, b] = LEATHER[k], c = (x, y, sx, sy) => `<g transform="translate(${x} ${y}) scale(${sx} ${sy})"><path d="M0 22V0H22M5 17C5 9 9 5 17 5M5 5l7 7"/><circle cx="13.500" cy="13.500" r="1.800" fill="#e2bd6c"/></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 148 240" width="148" height="240" preserveAspectRatio="none"><defs>
    <linearGradient id="l" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>
    <linearGradient id="s" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".5"/><stop offset=".45" stop-color="#fff" stop-opacity=".16"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></linearGradient>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6dc97"/><stop offset=".5" stop-color="#b98a3c"/><stop offset="1" stop-color="#ecca7d"/></linearGradient>
    <radialGradient id="v" cx=".5" cy=".42" r=".75"><stop offset=".4" stop-color="#fff" stop-opacity=".07"/><stop offset="1" stop-color="#000" stop-opacity=".42"/></radialGradient>
    <filter id="t" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".09 .11" numOctaves="4" seed="8"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.600 1.050"/><feComposite in2="SourceGraphic" operator="in"/></filter></defs>
    <path d="M8 6H143q4 0 4 4V230q0 6-6 7H10z" fill="#cdb98c"/><path d="M12 233H144M145 10V230M147 12V228" stroke="#8d7444" stroke-width="1" fill="none"/>
    <path d="M7 1H137q5 0 5 5V226q0 5-5 5H7q-6 0-6-6V7q0-6 6-6z" fill="url(#l)" stroke="#120a08" stroke-width="2"/>
    <path d="M7 1H137q5 0 5 5V226q0 5-5 5H7q-6 0-6-6V7q0-6 6-6z" filter="url(#t)" opacity=".55"/>
    <path d="M7 1H137q5 0 5 5V226q0 5-5 5H7q-6 0-6-6V7q0-6 6-6z" fill="url(#v)"/>
    <path d="M2 2H20V230H2z" fill="url(#s)"/><path d="M22.500 3V229" stroke="#000" stroke-opacity=".55" stroke-width="3"/><path d="M25 3V229" stroke="#fff" stroke-opacity=".14"/>
    <g fill="none" stroke="url(#g)" stroke-width="2.200"><path d="M3 24H20M3 30H20M3 202H20M3 208H20"/><path d="M32 11H133V221H32z"/><path d="M37 16H128V216H37z" stroke-width="1"/><g stroke-width="1.500">${c(37, 16, .62, .62)}${c(128, 16, -.62, .62)}${c(37, 216, .9, -.9)}${c(128, 216, -.9, -.9)}</g>
    <g transform="translate(66 180) scale(1.350)" stroke-width="1.500" stroke-linejoin="round" stroke-linecap="round">${EMBLEM[k]}</g></g></svg>`;
}
// 地圖頁籤：壹張摺過的紙地圖，照實際寬度畫，摺數跟著寬度走
export function mapTabSvg(w, h, on) {
  const n = w > 120 ? 6 : 4, p = w / n, z = 5, T = i => i % 2 ? 1 + z : 1, B = i => h - 1 - (i % 2 ? 0 : z), xs = [...Array(n + 1).keys()], P = i => `M${i * p} ${T(i)}L${(i + 1) * p} ${T(i + 1)}V${B(i + 1)}L${i * p} ${B(i)}z`;
  const edge = "M" + xs.map(i => `${i * p} ${T(i)}`).join("L") + "L" + xs.slice().reverse().map(i => `${i * p} ${B(i)}`).join("L") + "z", land = on ? "#c9d29a" : "#b7b886", sea = on ? "#ffeec0" : "#e6cd96";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><defs><clipPath id="c"><path d="${edge}"/></clipPath><filter id="t"><feTurbulence type="fractalNoise" baseFrequency=".05" numOctaves="3" seed="4"/><feColorMatrix values="0 0 0 0 .42  0 0 0 0 .25  0 0 0 0 .08  0 0 0 1.200 -.420"/></filter></defs>
    <g clip-path="url(#c)"><path d="M0 0H${w}V${h}H0z" fill="${sea}"/>
    <path d="M-2 ${h * .62}C${w * .1} ${h * .5} ${w * .16} ${h * .78} ${w * .27} ${h * .74}S${w * .36} ${h * 1.02} ${w * .3} ${h + 3}H-2z M${w * .7} -2C${w * .68} ${h * .2} ${w * .8} ${h * .18} ${w * .84} ${h * .34}S${w * .96} ${h * .36} ${w + 2} ${h * .5}V-2z" fill="${land}" stroke="#7a5a30" stroke-width="1"/>
    <path d="M0 0H${w}V${h}H0z" filter="url(#t)" opacity=".5"/>
    ${xs.slice(0, n).map(i => `<path d="${P(i)}" fill="${i % 2 ? "#5a3410" : "#fff"}" opacity="${i % 2 ? .2 : .16}"/>`).join("")}
    ${xs.slice(1, n).map(i => `<path d="M${i * p} 0V${h}" stroke="${i % 2 ? "#6b4520" : "#fff6d8"}" stroke-opacity=".6"/>`).join("")}</g>
    <path d="M${w * .1} ${h * .8}C${w * .24} ${h * .93} ${w * .5} ${h * .9} ${w * .66} ${h * .86}S${w * .84} ${h * .74} ${w * .86} ${h * .68}" fill="none" stroke="#a3271c" stroke-width="1.800" stroke-dasharray="4 3"/>
    <path d="M${w * .87 - 4} ${h * .5 - 1}l8 8m0-8l-8 8" stroke="#b3231a" stroke-width="2.600" stroke-linecap="round"/>
    <g transform="translate(${w * .115} ${h * .33})" stroke="#4a2c12"><circle r="6.500" fill="${sea}" stroke-width="1"/><path d="M0-9L2 0L0 9L-2 0z" fill="#4a2c12" stroke="none"/><path d="M0-9L2 0H-2z" fill="#b3231a" stroke="none"/></g>
    <path d="${edge}" fill="none" stroke="${on ? "#ffd86b" : "#4a2f16"}" stroke-width="${on ? 2.400 : 1.400}" stroke-linejoin="round"/></svg>`;
}
// 封面裡（01-02）：攤開的書左邊那壹面，半透明，蓋在書的顏色上。皮折進來壹圈，中間貼壹張紙，右邊靠書背
export function insideSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 600" width="480" height="600"><defs><linearGradient id="s"><stop offset=".72" stop-opacity="0"/><stop offset=".9" stop-opacity=".16"/><stop offset="1" stop-opacity=".6"/></linearGradient><linearGradient id="d" x2="0" y2="1"><stop offset="0" stop-opacity=".16"/><stop offset="1" stop-opacity=".42"/></linearGradient></defs>
    <path d="M0 0H480V600H0z" fill="url(#d)"/><path d="M22 22H480V578H22z" fill="#e9d3a0" fill-opacity=".07" stroke="#000" stroke-opacity=".4" stroke-width="2"/><path d="M34 34H480M34 34V566M34 566H480" fill="none" stroke="#e2bd6c" stroke-opacity=".7" stroke-width="1.500"/>
    <path d="M0 0H480V600H0z" fill="url(#s)"/></svg>`;
}
// 攤開的兩頁紙（01-02）：左半張、右半張，網頁的底和翻起來的那張紙（fx/page_3d.js）用同壹張，翻的時候才不會跳。note：羊皮紙的圖（data: 網址）
export function spreadSvg(note) {
  const W = 480, H = 600, k = 5.500, stops = a => a.map(([o, c, v]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${v}"/>`).join("");
  const half = (x, id) => `<g transform="translate(${x} 0)" clip-path="url(#c${id})"><path d="M0 0H${W}V${H}H0z" fill="#dec990"/><image href="${note}" x="${-W * .55}" y="${-H * .15}" width="${W * 2.1}" height="${H * 1.3}" preserveAspectRatio="none"${id === "r" ? ` transform="rotate(180 ${W / 2} ${H / 2})"` : ""}/><path d="M0 0H${W}V${H}H0z" filter="url(#n)"/><path d="M0 0H${W}V${H}H0z" fill="url(#e${id})"/><path d="M0 0H${W}V${H}H0z" fill="url(#s${id})"/></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W * 2} ${H}" width="${W * 2}" height="${H}"><defs>
    <clipPath id="cl"><path d="M${k} 0H${W}V${H}H${k}q-${k} 0-${k}-${k}V${k}q0-${k} ${k}-${k}z"/></clipPath><clipPath id="cr"><path d="M0 0H${W - k}q${k} 0 ${k} ${k}V${H - k}q0 ${k}-${k} ${k}H0z"/></clipPath>
    <filter id="n" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".03 .035" numOctaves="6" seed="5"/><feColorMatrix values="0 0 0 0 .43  0 0 0 0 .3  0 0 0 0 .12  0 0 0 -.55 .31"/></filter>
    <linearGradient id="el">${stops([[0, "#966e37", .25], [.08, "#966e37", 0]])}</linearGradient><linearGradient id="er" x1="1" x2="0">${stops([[0, "#966e37", .25], [.08, "#966e37", 0]])}</linearGradient>
    <linearGradient id="sl">${stops([[.7, "#6e4b1e", 0], [.86, "#6e4b1e", .1], [.97, "#503212", .34], [1, "#321c08", .62]])}</linearGradient>
    <linearGradient id="sr" x1="1" x2="0">${stops([[.66, "#fff4d2", 0], [.84, "#fff4d2", .22], [.92, "#6e4b1e", .14], [1, "#462a0e", .48]])}</linearGradient></defs>${half(0, "l")}${half(W, "r")}</svg>`;
}
