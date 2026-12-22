// 大廳地圖「地下收藏庫」那一格的圖：底圖（lobby/land.webp、port.webp）裡這間只有 212×118，放大就糊，所以另外畫一張三倍大的蓋上去。
//   node tools/assets/lobby_cellar.cjs 輸出.png land|port     再轉成 web/public/lobby/cellar-<land|port>.webp
const fs = require("fs"), path = require("path"), os = require("os");
const { spawnSync, killBrowserProfile } = require("../dev/child.cjs");
const out = path.resolve(process.argv[2]), port = process.argv[3] === "port", W = port ? 570 : 636, H = port ? 471 : 354;
const pub = p => "data:image/webp;base64," + fs.readFileSync(path.join(__dirname, "..", "..", "web", "public", p)).toString("base64");
let sd = 7; const R = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
const CX = W * (port ? 0.56 : 0.57), CY = H * (port ? 0.4 : 0.42), R0 = port ? 146 : 122, N = 15, Q = Math.pow(0.6, 1 / N), SQ = 0.8, TOTAL = 46; // 一圈 15 階，每圈縮成 0.6 倍
const pt = (r, a, dy = 0) => [CX + r * Math.cos(a), CY + r * Math.sin(a) * SQ + dy], P = l => l.map((p, i) => (i ? "L" : "M") + p.map(v => v.toFixed(1)).join(" ")).join("") + "Z";
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t)), rgb = c => `rgb(${c.join(",")})`;
let steps = "";
for (let k = TOTAL; k >= 0; k--) { // 從最深的開始畫，上面的蓋在上面
  const a0 = -2.5 + k * 2 * Math.PI / N, a1 = a0 + 2 * Math.PI / N + 0.02, ro = R0 * Math.pow(Q, k), ri = R0 * Math.pow(Q, k + N) * 0.98, d = k / TOTAL, sink = d * 16;
  const lit = Math.max(0, Math.cos(a0 - 0.9)), deep = Math.pow(d, 0.8), base = mix([124, 112, 100], [92, 44, 20], Math.min(1, deep * 1.25)), warm = mix(base, [255, 158, 58], Math.min(0.8, 0.12 + lit * (0.12 + 1.1 * Math.pow(d, 0.6)))), c = mix(warm, [12, 9, 14], (1 - lit) * (0.3 + 0.3 * d));
  const seg = (r, dy) => Array.from({ length: 5 }, (_, i) => pt(r, a0 + (a1 - a0) * i / 4, dy)), th = 9 * Math.pow(Q, k * 0.8);
  steps += `<path d="${P([...seg(ro, sink), ...seg(ri, sink).reverse()])}" fill="${rgb(c)}" stroke="#120c10" stroke-width="${(2.6 * Math.pow(Q, k * 0.6)).toFixed(2)}" stroke-linejoin="round"/>`;
  const e = [pt(ri, a1, sink), pt(ro, a1, sink), pt(ro, a1, sink + th), pt(ri, a1, sink + th)]; steps += `<path d="${P(e)}" fill="#0c080b" opacity=".62"/>`; // 每一階的落差
  steps += `<path d="M${pt(ri, a0 + 0.03, sink + 1).map(v => v.toFixed(1)).join(" ")}L${pt(ro * 0.98, a0 + 0.03, sink + 1).map(v => v.toFixed(1)).join(" ")}" stroke="${rgb(mix(c, [255, 214, 150], 0.3 + 0.3 * lit))}" stroke-width="${(2 * Math.pow(Q, k * 0.6)).toFixed(2)}" opacity=".7"/>`;
}
const foot = (x, y, r, s = 1) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})"><ellipse cx="0" cy="-5" rx="4.600" ry="7"/><ellipse cx="0" cy="6.500" rx="3.400" ry="3.800"/></g>`;
let feet = ""; const f0 = port ? [40, H * 0.66] : [34, H * 0.62], f1 = [CX - R0 * 0.98, CY + 8], n = port ? 7 : 8; // 小小的腳印，走到樓梯口
for (let i = 0; i < n; i++) { const t = i / (n - 1), x = f0[0] + (f1[0] - f0[0]) * t, y = f0[1] + (f1[1] - f0[1]) * t + Math.sin(t * 3) * 6, side = i % 2 ? 7 : -7, ang = Math.atan2(f1[1] - f0[1], f1[0] - f0[0]) * 57.3 + 90; feet += foot(x, y + side, ang, 0.92); }
const dust = Array.from({ length: 34 }, () => `<circle cx="${(CX + (R() - 0.5) * R0 * 1.9).toFixed(0)}" cy="${(CY - R() * H * 0.42 + 30).toFixed(0)}" r="${(0.6 + R() * 1.5).toFixed(1)}" fill="#ffd79a" opacity="${(0.25 + R() * 0.5).toFixed(2)}"/>`).join("");
const WALL = Math.round(H * (port ? 0.15 : 0.17)), lamp = port ? [CX - R0 - 20, CY - 96, 62] : [CX - R0 - 28, CY - 92, 58];
const rim = (k, w, col, op = 1) => `<ellipse cx="${CX}" cy="${CY}" rx="${R0 * k}" ry="${R0 * k * SQ}" fill="none" stroke="${col}" stroke-width="${w}" opacity="${op}"/>`;
const blocks = Array.from({ length: 22 }, (_, i) => { const a = i / 22 * 2 * Math.PI; return `M${pt(R0 * 1.01, a).map(v => v.toFixed(1)).join(" ")}L${pt(R0 * 1.15, a).map(v => v.toFixed(1)).join(" ")}`; }).join("");
let shaft = ""; // 井的內牆：一圈一圈的磚，越下面越被火光照亮
for (let j = 0; j < 7; j++) { const r0 = R0 * (1 - j * 0.062), r1 = R0 * (1 - (j + 1) * 0.062), m = 26; for (let i = 0; i < m; i++) { const a = (i + (j % 2) / 2) / m * 2 * Math.PI, b = a + 2 * Math.PI / m, q = 0.1 + j * 0.085 + R() * 0.07, c = mix([26, 20, 26], [255, 146, 62], q * (0.55 + 0.45 * Math.max(0, Math.cos(a - 0.5)))); shaft += `<path d="${P([pt(r0, a, j * 2.4), pt(r0, b, j * 2.4), pt(r1, b, j * 2.4 + 2.4), pt(r1, a, j * 2.4 + 2.4)])}" fill="${rgb(c)}" stroke="#0e090d" stroke-width="1.6"/>`; } }
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>
<pattern id="st" width="300" height="300" patternUnits="userSpaceOnUse"><image href="${pub("cellar_fight/map-b2.webp")}" width="300" height="300"/></pattern>
<pattern id="wl" width="${W}" height="${WALL * 1.3}" patternUnits="userSpaceOnUse"><image href="${pub("cellar/kit/stone.webp")}" width="${W}" height="${W}" preserveAspectRatio="xMidYMid slice"/></pattern>
<radialGradient id="glow" gradientUnits="userSpaceOnUse" cx="${CX}" cy="${CY}" r="${R0 * 2.1}"><stop offset="0" stop-color="#ff9a3c" stop-opacity=".85"/><stop offset=".4" stop-color="#ff8a2c" stop-opacity=".42"/><stop offset="1" stop-color="#ff7a1c" stop-opacity="0"/></radialGradient>
<radialGradient id="fire"><stop offset="0" stop-color="#ff8a2c" stop-opacity="0"/><stop offset=".28" stop-color="#ff8a2c" stop-opacity=".1"/><stop offset=".48" stop-color="#ff8a2c" stop-opacity=".5"/><stop offset="1" stop-color="#ff7a1c" stop-opacity="0"/></radialGradient>
<radialGradient id="lampg" gradientUnits="userSpaceOnUse" cx="${lamp[0] + lamp[2] / 2}" cy="${lamp[1] + lamp[2] * 1.05}" r="150"><stop offset="0" stop-color="#ffd27a" stop-opacity=".75"/><stop offset="1" stop-color="#ffab3c" stop-opacity="0"/></radialGradient>
<radialGradient id="vig" cx="${CX / W}" cy="${CY / H}" r=".72"><stop offset=".35" stop-color="#05040a" stop-opacity="0"/><stop offset="1" stop-color="#05040a" stop-opacity=".86"/></radialGradient>
<radialGradient id="pit" gradientUnits="userSpaceOnUse" cx="${CX - 4}" cy="${CY + 14}" r="${R0 * 0.24}"><stop offset="0" stop-color="#050308"/><stop offset=".5" stop-color="#050308" stop-opacity=".9"/><stop offset="1" stop-color="#050308" stop-opacity="0"/></radialGradient>
<filter id="b3"><feGaussianBlur stdDeviation="3"/></filter><filter id="b9"><feGaussianBlur stdDeviation="9"/></filter><filter id="b16"><feGaussianBlur stdDeviation="16"/></filter>
<filter id="fog" x="-20%" y="-40%" width="140%" height="180%"><feTurbulence type="fractalNoise" baseFrequency=".011 .03" numOctaves="3" seed="5"/><feColorMatrix values="0 0 0 0 .74  0 0 0 0 .66  0 0 0 0 .6  1.7 0 0 0 -.72"/><feComposite in2="SourceGraphic" operator="in"/><feGaussianBlur stdDeviation="2.500"/></filter></defs>
<rect width="${W}" height="${H}" fill="url(#st)"/><rect width="${W}" height="${H}" fill="#1c1418" opacity=".5"/>
<g fill="#0c0b14" opacity=".62">${feet}</g>
<rect width="${W}" height="${WALL}" fill="url(#wl)"/><rect width="${W}" height="${WALL}" fill="#1c1210" opacity=".5"/><rect y="${WALL - 3}" width="${W}" height="4" fill="#08070c"/><rect y="${WALL + 1}" width="${W}" height="18" fill="#000" opacity=".5" filter="url(#b3)"/>
<rect width="${W}" height="${H}" fill="url(#glow)" style="mix-blend-mode:screen"/>
<ellipse cx="${CX + 5}" cy="${CY + 13}" rx="${R0 * 1.2}" ry="${R0 * 1.2 * SQ}" fill="#000" opacity=".6" filter="url(#b9)"/>
${rim(1.08, R0 * 0.16, "#5d5a62")}${rim(1.08, R0 * 0.16, "#ffb35a", 0.22)}<path d="${blocks}" stroke="#17121a" stroke-width="3"/>${rim(1.16, 3, "#17121a")}${rim(1.135, 2, "#c9b48c", 0.45)}
<ellipse cx="${CX}" cy="${CY}" rx="${R0 * 1.005}" ry="${R0 * 1.005 * SQ}" fill="#08060a"/>${shaft}${steps}
<ellipse cx="${CX - 4}" cy="${CY + 14}" rx="${R0 * 0.24}" ry="${R0 * 0.2}" fill="url(#pit)"/><ellipse cx="${CX}" cy="${CY + 6}" rx="${R0 * 0.8}" ry="${R0 * 0.64}" fill="url(#fire)" style="mix-blend-mode:screen"/>${rim(1, 4, "#120c10")}
<g style="mix-blend-mode:screen"><path d="M${CX - R0 * 0.5} ${CY}L${CX - R0 * 0.95} ${-20}H${CX + R0 * 1.05}L${CX + R0 * 0.55} ${CY}Z" fill="#ff9c40" opacity=".2" filter="url(#b16)"/></g>
<rect width="${W}" height="${H}" fill="url(#lampg)" style="mix-blend-mode:screen"/><ellipse cx="${lamp[0] + lamp[2] / 2}" cy="${lamp[1] + lamp[2] * 1.66}" rx="22" ry="7" fill="#000" opacity=".6" filter="url(#b3)"/><image href="${pub("cellar/lantern.webp")}" x="${lamp[0]}" y="${lamp[1] - 10}" width="${lamp[2]}" height="${lamp[2] * 1.8}"/>
<rect width="${W}" height="${H}" fill="url(#vig)"/><rect y="${H * 0.42}" width="${W}" height="${H * 0.58}" fill="#fff" filter="url(#fog)" opacity=".34"/>${dust}</svg>`;
const html = out.replace(/\.png$/, ".html"), exe = ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(p => fs.existsSync(p));
fs.writeFileSync(html, `<style>body{margin:0;background:#000}</style>${svg}`); const prof = fs.mkdtempSync(path.join(os.tmpdir(), "lcellar_"));
spawnSync(exe, ["--headless=new", `--user-data-dir=${prof}`, "--mute-audio", "--hide-scrollbars", `--window-size=${W},${H + 120}`, `--screenshot=${out}`, "file:///" + html.replace(/\\/g, "/")], { stdio: "ignore", timeout: 60000 }); killBrowserProfile(prof);
console.log(fs.existsSync(out) ? out : "沒照到", W, H);
