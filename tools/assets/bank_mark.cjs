// Yuga Bot 銀行的標誌和「昱佩藍卡」（12-25，翊文挑的 A「鈔票紋」）：畫成圖，放 web/public/bank/。顏色、線條要改，改這支再跑。圖案和字都是自己用線條拼的，不用字型檔。
//   node tools/assets/bank_mark.cjs                 寫進 web/public/bank/
//   node tools/assets/bank_mark.cjs --out 資料夾     先寫到別處看
// icon.svg 藍底的小標誌（標題旁、小銀行）、word.svg 行名、card-y.svg 卡面上的大 Y、chip.svg 晶片、brush.webp 金屬的拉絲（要開無頭瀏覽器；--no-brush 不畫）；
// lobby/nav-bank.webp 導覽列的圖示、lobby/room-bank.webp 大廳導覽圖的圓牌（只換中間，外圈用原本的）。
// 誰在用：web/src/rooms/bank/bank_mark.js、css/rooms/bank/bank_mark.css。標誌的線條座標在 web/src/rooms/bank/bank_y.js
const fs = require("fs"), path = require("path"), { svgToWebp } = require("./origin_art.cjs"), { yLines, Y_R } = require("../../web/src/rooms/bank/bank_y.js");
const BG = "#2F4358", INK = "#EEF2F5", ROOT = path.join(__dirname, "../../web/public");
const svg = (box, inner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${inner}</svg>`;
// 標誌本身：切成圓的壹組線
const mark = (ink, small) => { const { w, arm, vee } = yLines(small); return `<clipPath id="r"><circle r="${Y_R}"/></clipPath><g clip-path="url(#r)" fill="none" stroke="${ink}" stroke-width="${w}">${arm.concat(vee).map(l => `<path d="${l.d}"/>`).join("")}</g>`; };
const icon = svg("-120 -120 240 240", `<rect x="-120" y="-120" width="240" height="240" fill="${BG}"/><g transform="scale(.86)">${mark(INK, true)}</g>`);
// 卡面上的大 Y：很淡的亮色，上緣壹點暗，像壓進去的
const cardY = svg("-106 -106 212 212", `<g opacity=".3" transform="translate(0,-.35)">${mark("#0E1A26").replace(/#r|"r"/g, s => (s[0] === "#" ? "#q" : '"q"'))}</g><g opacity=".25">${mark("#DCE8F3")}</g>`);
const chip = svg("0 0 100 78", `<linearGradient id="c" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#E9D7A4"/><stop offset=".55" stop-color="#CDAE69"/><stop offset="1" stop-color="#B08E4C"/></linearGradient><rect y="2" width="100" height="76" rx="13" fill="#0E1A26" opacity=".35"/><rect width="100" height="76" rx="13" fill="url(#c)"/><g fill="none" stroke="#6B5324" stroke-width="2.4" opacity=".75"><rect x="34" y="21" width="32" height="34" rx="7"/><path d="M0,26 H34 M0,50 H34 M66,26 H100 M66,50 H100 M50,0 V21 M50,55 V76"/></g>`);
// 行名：每個字是壹樣粗的線。[線條, 走到下壹個字的距離]；底線在 0，字身高 100
const RING = "M0,-50 a40.5,40.5 0 1 0 81,0 a40.5,40.5 0 1 0 -81,0", HOOK = "V4 A40.5,40.5 0 0 1 40.5,44.5 H18.23", CUP = "M0,-100 V-50 A40.5,40.5 0 0 0 81,-50";
const GLYPH = { y: [CUP + "M81,-100 " + HOOK, 116], u: [CUP + "M81,-100 V0", 116], g: [RING + "M81,-100 " + HOOK, 116], a: [RING + "M81,-100 V0", 116], b: ["M0,-146 V0" + RING, 111], o: [RING, 120], t: ["M0,-132 V-34.61 a25.11,25.11 0 0 0 25.11,25.11 H38.11 M-19.5,-90.5 H38.11", 66], n: ["M0,-100 V0M0,-50 A40.5,40.5 0 0 1 81,-50 V0", 116], k: ["M0,-146 V0M71,-100 L4,-42M27,-62 L76,0", 80] };
function word(text) { let x = 9.5, o = ""; for (const c of text) { if (c === " ") { x += 52; continue; } const [d, w] = GLYPH[c]; o += `<path transform="translate(${x},0)" d="${d}"/>`; x += w; } return svg(`0 -148 ${x + 4} 204`, `<g fill="none" stroke="${INK}" stroke-width="19" stroke-linejoin="round">${o}</g>`); }
// 大廳的兩張：導覽列的是鑲金邊的藍色硬幣；導覽圖的圓牌中間蓋掉原本的神殿，換成標誌
const nav = svg("0 0 96 96", `<linearGradient id="s" x1="0" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="#5B7894"/><stop offset=".5" stop-color="#3A5167"/><stop offset="1" stop-color="#26384A"/></linearGradient><linearGradient id="v" x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="#F7E6B4"/><stop offset=".45" stop-color="#C79C4E"/><stop offset="1" stop-color="#7E5A26"/></linearGradient><ellipse cx="48" cy="91" rx="28" ry="3.5" fill="#000" opacity=".32"/><circle cx="48" cy="46" r="43" fill="url(#v)" stroke="#3B2A14" stroke-width="1.6"/><circle cx="48" cy="46" r="36" fill="url(#s)" stroke="#4A3516" stroke-width="1.6"/><g transform="translate(48,46) scale(.29)"><g transform="translate(0,5)" opacity=".55">${mark("#0E1A26", true).replace(/#r|"r"/g, s => (s[0] === "#" ? "#q" : '"q"'))}</g>${mark("#F6EFDC", true)}</g>`);
const disc = b64 => svg("0 0 96 96", `<radialGradient id="p"><stop offset="0" stop-color="#EFE2C2"/><stop offset="1" stop-color="#DCCAA0"/></radialGradient><image href="data:image/webp;base64,${b64}" width="96" height="96"/><circle cx="48" cy="48" r="35.5" fill="url(#p)"/><g transform="translate(48,48) scale(.29)">${mark("#3B2A18", true)}</g>`);
// 拉絲：橫的細紋，透明底的白色，疊在漸層上（background-blend-mode: soft-light）
const brush = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="120"><filter id="b" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".004 .62" numOctaves="3" seed="8" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  .36 0 0 0 -.09"/></filter><rect width="320" height="120" filter="url(#b)"/></svg>`;

const i = process.argv.indexOf("--out"), out = i > 0 ? path.resolve(process.argv[i + 1]) : null, bank = out || path.join(ROOT, "bank"), lobby = out || path.join(ROOT, "lobby");
fs.mkdirSync(bank, { recursive: true });
Object.entries({ icon, word: word("yuga bot bank"), "card-y": cardY, chip }).forEach(([k, s]) => { fs.writeFileSync(path.join(bank, k + ".svg"), s + "\n"); console.log(k + ".svg", s.length); });
const old = fs.readFileSync(path.join(ROOT, "lobby/room-bank.webp")).toString("base64");
svgToWebp([{ name: "nav-bank", svg: nav, w: 96, h: 96 }, { name: "room-bank", svg: disc(old), w: 96, h: 96 }], lobby, .92).forEach(f => console.log(path.basename(f), fs.statSync(f).size));
if (!process.argv.includes("--no-brush")) svgToWebp([{ name: "brush", svg: brush, w: 320, h: 120 }], bank, .8).forEach(f => console.log(path.basename(f), fs.statSync(f).size));
