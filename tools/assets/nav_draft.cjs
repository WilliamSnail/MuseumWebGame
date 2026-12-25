// 上面那排房間圖示的樣圖（12-25，翊文想全部自己畫）：兩套，選好以前不換進遊戲。
//   node tools/assets/nav_draft.cjs --out 資料夾    寫出 甲/乙 各 17 個 svg、預覽用的 inject_甲.js／inject_乙.js
// 甲＝跟銀行同一套的圓徽章；乙＝保留現在認得的東西，同一種畫法（同一個光的方向、同一種外框）。銀行的標誌用 bank_y.js 那組線，不改。
// inject_*.js 貼進開著的大廳頁面，就把現在的 /lobby/nav-*.webp 換成樣圖看整體。
const fs = require("fs"), path = require("path"), { yLines, Y_R } = require("../../web/src/rooms/bank/bank_y.js");

const svg = inner => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">${inner}</svg>`;
const bankMark = (ink, s) => { const { w, arm, vee } = yLines(true); return `<g transform="translate(48,${s[1]}) scale(${s[0]})"><clipPath id="r"><circle r="${Y_R}"/></clipPath><g clip-path="url(#r)" fill="none" stroke="${ink}" stroke-width="${w}">${arm.concat(vee).map(l => `<path d="${l.d}"/>`).join("")}</g></g>`; };

// ---------- 甲：徽章 ----------
const CREAM = "#F6EFDC";
const L = (d, w = 6) => `<path d="${d}" fill="none" stroke="${CREAM}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const F = d => `<path d="${d}" fill="${CREAM}"/>`;
const badge = (color, sym) => svg(`<ellipse cx="48" cy="91" rx="28" ry="3.5" fill="#000" opacity=".32"/><linearGradient id="v" x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="#F7E6B4"/><stop offset=".45" stop-color="#C79C4E"/><stop offset="1" stop-color="#7E5A26"/></linearGradient><circle cx="48" cy="46" r="43" fill="url(#v)" stroke="#3B2A14" stroke-width="1.6"/><circle cx="48" cy="46" r="36" fill="${color}" stroke="#4A3516" stroke-width="1.6"/><path d="M16 40A32 32 0 0 1 50 14" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".22"/>${sym}`);
const A = {
  lobby: ["#2F5A4A", L("M32 68V42a16 16 0 0 1 32 0v26M25 68h46") + F("M44 68V52a4 4 0 0 1 8 0v16Z")],
  today: ["#8A3034", L("M29 30h38v38H29zM29 42h38M38 24v11M58 24v11", 5) + L("M38 55l7 7 13-13", 6)],
  pass: ["#8A6A22", L("M48 40C34 34 32 18 48 18s14 16 0 22", 4) + F("M42 37h12v8H42z") + L("M23 46h50v27H23z", 5) + `<circle cx="36" cy="55" r="5" fill="${CREAM}"/>` + F("M28 69a8 7 0 0 1 16 0Z") + L("M52 55h13M52 64h13", 4)],
  shop: ["#A4571E", F("M27 30h42l5 13a6 6 0 0 1-12 1 7 7 0 0 1-14 0 7 7 0 0 1-14 0 6 6 0 0 1-12-1Z") + L("M31 50v18h34V50M31 60h34", 5)],
  board: ["#6B4A2E", L("M25 27h46v40H25z", 5) + F("M33 37h13v18H33zM52 40h12v13H52z") + `<circle cx="39.5" cy="36" r="3.4" fill="#E0463F"/><circle cx="58" cy="39" r="3.4" fill="#E0463F"/>`],
  gallery: ["#5B3A66", L("M27 27h42v40H27z", 6) + L("M36 58l9-13 6 8 4-5 7 10z", 4) + `<circle cx="56" cy="38" r="4" fill="${CREAM}"/>`],
  origin: ["#7A2E3A", F("M27 27h11v42H27zM42 33h11v36H42zM56 35l10-3 11 36-10 3Z") + `<path d="M27 36h11M27 60h11M42 41h11M42 60h11M60 42l9-3" fill="none" stroke="#7A2E3A" stroke-width="3"/>` + L("M23 72h52", 4)],
  workshop: ["#46505E", F("M24 43h30v-6h18c-2 10-9 13-16 14l1 8h7v9H32v-9h7l1-9c-9 0-14-3-16-7Z") + L("M46 34L60 20M55 16l10 10", 5)],
  fusion: ["#3E3A7A", `<g fill="none" stroke="${CREAM}" stroke-width="4.5"><circle cx="48" cy="36" r="14"/><circle cx="38" cy="54" r="14"/><circle cx="58" cy="54" r="14"/></g><circle cx="48" cy="48" r="5" fill="${CREAM}"/>`],
  pillow: ["#8C3B63", F("M27 28c12 6 30 6 42 0-6 12-6 24 0 36-12-6-30-6-42 0 6-12 6-24 0-36Z") + L("M27 28l-5-5M69 28l5-5M69 64l5 5M27 64l-5 5", 4) + `<circle cx="48" cy="46" r="5" fill="#8C3B63"/>`],
  hall: ["#2C5F66", L("M33 58V38a15 17 0 0 1 30 0v20", 5) + L("M48 21v-3", 5) + F("M27 59h42v7H27zM38 66h20v5H38z") + F("M48 37l8 11-8 8-8-8Z")],
  codex: ["#4F6136", L("M48 33c-6-6-15-7-23-4v34c8-3 17-2 23 4 6-6 15-7 23-4V29c-8-3-17-2-23 4v34", 5) + `<circle cx="60" cy="48" r="9" fill="#4F6136" stroke="${CREAM}" stroke-width="4"/>` + L("M67 55l8 8", 5)],
  cellar: ["#3A3230", F("M21 45h13v10h12v10h12v11H21Z") + L("M65 36v27M55 54l10 11 10-11", 6)],
  casino: ["#1F6B45", `<circle cx="48" cy="46" r="23" fill="none" stroke="${CREAM}" stroke-width="7" stroke-dasharray="10 8.1"/>` + F("M48 33c8 8 13 12 13 17a7 7 0 0 1-11 5l3 7H43l3-7a7 7 0 0 1-11-5c0-5 5-9 13-17Z")],
  office: ["#5A3A22", F("M68 21C50 24 40 37 38 54l5 2c2-6 5-8 11-9l-4-3c6 0 9-1 11-4l-4-2c6-2 9-8 11-17Z") + L("M40 53l-6 12", 4) + F("M24 62h22l-3 9H27Z")],
  bank: ["#2F4358", bankMark(CREAM, [.29, 46])],
  menu: ["#3D3428", L("M32 34h32M32 46h32M32 58h32", 7)],
};

// ---------- 乙：小物件（外框一樣粗、光從左上） ----------
const O = "#24140A";
const s = (d, fill, more = "") => `<path d="${d}" fill="${fill}" stroke="${O}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"${more}/>`;
const lit = d => `<path d="${d}" fill="none" stroke="#FFF6D8" stroke-width="2.4" stroke-linecap="round" opacity=".55"/>`;
const dk = d => `<path d="${d}" fill="#000" opacity=".24"/>`;
const rod = (d, color, w = 4) => `<path d="${d}" fill="none" stroke="${O}" stroke-width="${w + 4}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const big = (k, cy, inner) => `<g transform="translate(48 ${cy}) scale(${k}) translate(-48 ${-cy})">${inner}</g>`; // 太小的放大一點
const obj = inner => svg(`<ellipse cx="48" cy="88" rx="32" ry="4.5" fill="#000" opacity=".35"/>${inner}`);
const B = {
  lobby: s("M18 84V40a30 30 0 0 1 60 0v44Z", "#D9CDB2") + dk("M62 22a30 30 0 0 1 16 18v44H62Z") + s("M31 84V43a17 17 0 0 1 34 0v41Z", "#3E6B55") + s("M48 27v57", "none") + `<circle cx="43" cy="60" r="3" fill="#F3C85A"/><circle cx="53" cy="60" r="3" fill="#F3C85A"/>` + lit("M25 40a23 23 0 0 1 17-22"),
  today: s("M16 20h64v64H16Z", "#F4EBD2") + s("M16 20h64v17H16Z", "#B8393C") + dk("M66 37h14v47H66Z") + rod("M32 13v14M64 13v14", "#D7B35E") + rod("M32 60l11 11 21-22", "#2F7A4A", 7) + lit("M21 25h30"),
  pass: rod("M48 36C28 30 26 8 48 8s20 22 0 28", "#B8393C", 4) + s("M42 32h12v12H42Z", "#B7C0CC") + s("M10 42h76v42H10Z", "#D9AF4E") + dk("M72 42h14v42H72Z") + s("M17 50h24v26H17Z", "#F4EBD2") + `<circle cx="29" cy="59" r="5.500" fill="#8A6A3A"/><path d="M20 74a9 8 0 0 1 18 0Z" fill="#8A6A3A"/>` + rod("M49 56h28M49 70h28", "#5A3A14", 3.5) + lit("M15 47h26"),
  shop: s("M20 44h56v40H20Z", "#9A6434") + dk("M62 44h14v40H62Z") + s("M29 52h38v16H29Z", "#2A180C") + s("M14 68h68v8H14Z", "#C8935A") + s("M18 14h60l8 22H10Z", "#F4EBD2") + `<path d="M31 15l-3 20h13l1-20ZM55 15l1 20h13l-3-20Z" fill="#C0393C"/>` + s("M10 36a9.500 9.500 0 0 0 19 0 9.500 9.500 0 0 0 19 0 9.500 9.500 0 0 0 19 0 9.500 9.500 0 0 0 19 0Z", "#D8565A") + lit("M20 19h24"),
  board: s("M10 16h76v64H10Z", "#8A5A30") + s("M18 24h60v48H18Z", "#C99A62") + s("M24 32l22-3 3 29-22 3Z", "#F4EBD2") + s("M54 34h19v24H54Z", "#F0D98A") + rod("M31 40l11-1M32 48l11-1M59 44h9M59 51h9", "#8A6A4A", 1.5) + `<circle cx="35" cy="31" r="4.500" fill="#D83F3F" stroke="${O}" stroke-width="2.4"/><circle cx="63" cy="36" r="4.500" fill="#3F6FB0" stroke="${O}" stroke-width="2.4"/>` + lit("M15 21h30"),
  gallery: s("M12 14h72v68H12Z", "#D9AF4E") + dk("M84 14v68H12l12-12h48V26Z") + s("M24 26h48v44H24Z", "#9CC4D8") + `<path d="M25 69l17-23 11 14 7-8 11 17Z" fill="#4E7F52"/><circle cx="60" cy="38" r="6" fill="#FFE39A"/>` + s("M24 26h48v44H24Z", "none") + lit("M17 19h34M17 19v30"),
  origin: s("M16 66h62v18H16Z", "#3F6B4A") + s("M22 48h62v18H22Z", "#2F5280") + s("M14 28h58v20H14Z", "#9A3040") + rod("M26 30v16M70 51v12M28 69v12", "#E5C16A", 2.5) + `<path d="M72 31h-6v14h6ZM83 51h-6v12h6ZM77 69h-6v12h6Z" fill="#F4EBD2"/>` + lit("M20 33h30M28 53h30M21 71h30"),
  workshop: s("M8 40h50v-8h30c-3 16-14 22-27 23l2 14h11v14H24V69h11l2-15C23 53 13 49 8 40Z", "#8D97A6") + dk("M60 55l2 14h11v14H52l-2-30Z") + rod("M50 30L72 8", "#A06A36", 6) + s("M62 2l18 18-9 7-17-18Z", "#B7C0CC") + lit("M15 44h34"),
  fusion: s("M48 8a24 24 0 1 0 .1 0Z", "#C0524A", ' fill-opacity=".92"') + s("M30 38a24 24 0 1 0 .1 0Z", "#3F78B8", ' fill-opacity=".85"') + s("M66 38a24 24 0 1 0 .1 0Z", "#D9AF4E", ' fill-opacity=".85"') + s("M48 36l5 11 12 2-9 8 3 12-11-7-11 7 3-12-9-8 12-2Z", "#FFF3C4") + lit("M31 28a19 19 0 0 1 13-13"),
  pillow: s("M14 26c20 9 48 9 68 0-10 17-10 33 0 52-20-9-48-9-68 0 10-19 10-35 0-52Z", "#A93A52") + dk("M82 26c-10 17-10 33 0 52-8-4-17-6-26-6 14-8 22-24 26-46Z") + rod("M14 26l-6-7M82 26l6-7M14 78l-6 7M82 78l6 7", "#E5C16A", 3.500) + `<path d="M48 40l11 12-11 12-11-12Z" fill="none" stroke="#E5C16A" stroke-width="3"/>` + lit("M22 34c10 4 18 5 24 5"),
  hall: s("M24 70V36a24 28 0 0 1 48 0v34Z", "#BFE0E0", ' fill-opacity=".45"') + s("M48 28l13 19-13 15-13-15Z", "#E5B84E") + s("M18 70h60v9H18Z", "#8A5A30") + s("M28 79h40v8H28Z", "#6B4222") + rod("M48 8v-2", "#E5C16A", 5) + lit("M31 62V36a17 20 0 0 1 12-19"),
  codex: s("M8 22c14-6 30-4 40 5 10-9 26-11 40-5v54c-14-5-30-3-40 6-10-9-26-11-40-6Z", "#7A4A2A") + s("M14 24c12-4 25-2 34 6v46c-9-8-22-10-34-7Z", "#F4EBD2") + s("M82 24c-12-4-25-2-34 6v46c9-8 22-10 34-7Z", "#E4D7B4") + rod("M22 38l17 3M22 49l17 3M22 60l12 2", "#8A6A4A", 1.5) + s("M63 36a15 15 0 1 0 .1 0Z", "#BFE0F0") + rod("M73 63l12 16", "#A06A36", 6) + lit("M55 47a9 9 0 0 1 8-7"),
  cellar: s("M8 34h22v16h18v16h18v18H8Z", "#8D8478") + s("M30 34v16h-8ZM48 50v16h-8ZM66 66v18h-8Z", "#000", ' fill-opacity=".25"') + rod("M70 14v8", "#D7B35E", 3) + s("M58 24h24l-3 8H61Z", "#B98A34") + s("M61 32h18v22H61Z", "#FFD46A") + s("M58 54h24v7H58Z", "#B98A34") + lit("M12 39h14M34 55h10M52 71h10"),
  casino: big(1.18, 58, s("M8 56a40 22 0 0 0 80 0v10a40 22 0 0 1-80 0Z", "#6B3A20") + s("M48 34a40 22 0 1 0 .1 0Z", "#1F7A4C") + s("M22 40l20-8 10 24-20 8Z", "#F4EBD2") + `<path d="M37 41c3 5 7 7 6 11a3.500 3.500 0 0 1-5 1l1 4-7 3 1-5a3.500 3.500 0 0 1-5-3c0-4 5-6 9-11Z" fill="#2A1A14"/>` + s("M54 46h24v9a12 6 0 0 1-24 0Z", "#B8393C") + s("M66 40a12 6 0 1 0 .1 0Z", "#E9676A") + s("M54 36h24v9a12 6 0 0 1-24 0Z", "#33508A") + s("M66 30a12 6 0 1 0 .1 0Z", "#5B7FC4")),
  office: big(1.12, 52, s("M8 46h80v12H8Z", "#A4703C") + s("M14 58h24v26H14Z", "#8A5A30") + s("M70 58h12v26H70Z", "#8A5A30") + dk("M26 58h12v26H26Z") + rod("M21 68h10", "#E5C16A", 3) + s("M48 34h18l-3 12H51Z", "#2F4358") + s("M80 6C62 10 55 22 55 38c8-2 8-6 14-8l-5-2c8-1 11-4 12-8l-5-1c6-3 8-7 9-13Z", "#F4EBD2") + lit("M12 50h34")),
  bank: s("M20 74h56v12H20Z", "#8A5A30") + s("M48 6a35 35 0 1 0 .1 0Z", "#D9AF4E") + s("M48 13a28 28 0 1 0 .1 0Z", "#33506B") + bankMark("#F6EFDC", [.22, 41]) + lit("M19 36a30 30 0 0 1 23-25"),
  menu: s("M14 18h68v14H14Z", "#D9AF4E") + s("M14 42h68v14H14Z", "#D9AF4E") + s("M14 66h68v14H14Z", "#D9AF4E") + lit("M19 23h40M19 47h40M19 71h40"),
};

const SETS = { 甲: Object.fromEntries(Object.entries(A).map(([k, v]) => [k, badge(v[0], v[1])])), 乙: Object.fromEntries(Object.entries(B).map(([k, v]) => [k, obj(v)])) };
const injectJs = set => `(() => { const M = ${JSON.stringify(Object.fromEntries(Object.entries(set).map(([k, v]) => [k, "data:image/svg+xml;charset=utf-8," + encodeURIComponent(v)])))}, re = /\\/lobby\\/nav-([a-z]+)\\.webp/; let n = 0;
for (const e of document.querySelectorAll("*")) { for (const pseudo of [null]) { const m = re.exec(getComputedStyle(e, pseudo).backgroundImage); if (m && M[m[1]]) { e.style.backgroundImage = 'url("' + M[m[1]] + '")'; n++; } } if (e.tagName === "IMG") { const m = re.exec(e.getAttribute("src") || ""); if (m && M[m[1]]) { e.src = M[m[1]]; n++; } } } return n; })()`;

module.exports = { SETS };
if (require.main === module) {
  const i = process.argv.indexOf("--out"); if (i < 0) throw new Error("要給 --out 資料夾");
  const out = path.resolve(process.argv[i + 1]);
  for (const [name, set] of Object.entries(SETS)) {
    fs.mkdirSync(path.join(out, name), { recursive: true });
    for (const [k, v] of Object.entries(set)) fs.writeFileSync(path.join(out, name, "nav-" + k + ".svg"), v);
    fs.writeFileSync(path.join(out, `inject_${name}.js`), injectJs(set));
  }
  console.log("寫好", out);
}
