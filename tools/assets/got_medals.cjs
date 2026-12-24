// 結果卡「這次拿到的」那套小銅章：底用 kit/icon-san.webp 的銅環，中間換成琺瑯和圖形。
//   node tools/assets/got_medals.cjs 輸出.png      畫成一排（每格 288，透明底），上面 288 高切下來、縮到三分之一，存成 web/public/cellar_board/got.webp（每格 96）
//   node tools/assets/got_medals.cjs 輸出.png place   地下入口的四種 → web/public/cellar_board/place.webp（每格 96）
// 要加一種：在 M 加一行（名字、琺瑯的顏色、100×100 的圖形），順序就是圖上的順序，crate_got.js 的 MEDAL 也要加
const fs = require("fs"), path = require("path"), os = require("os");
const { spawnSync, killBrowserProfile } = require("../dev/child.cjs");
const C = 'fill="#fbeecb"', G = 'fill="#ffcf5c"';
const M = [
  ["insp", "#5a3f96", `<path ${G} d="M50 20 56 43 80 50 56 57 50 80 44 57 20 50 44 43Z"/><circle ${C} cx="71" cy="29" r="5"/><circle ${C} cx="29" cy="71" r="4"/>`],
  ["floor", "#2f5f73", `<path ${C} d="M24 34H39V46H53V58H67V70H78V77H24Z"/>`],
  ["unlock", "#3f7046", `<path fill="none" stroke="#2a180c" stroke-width="13" d="M39 50V37a12 12 0 0 1 23-5"/><path fill="none" stroke="#fbeecb" stroke-width="7" d="M39 52V37a12 12 0 0 1 23-5"/><rect ${G} x="30" y="47" width="40" height="29" rx="4"/><path fill="#2a180c" stroke="none" d="M50 55a5 5 0 0 1 3 9l1.500 7h-9l1.500-7a5 5 0 0 1 3-9Z"/>`],
  ["key", "#8a3a34", `<path ${G} fill-rule="evenodd" d="M36 26a14 14 0 0 1 13 20L75 72V80H65V73H58V66L44 53A14 14 0 1 1 36 26ZM36 35a5.500 5.500 0 1 0 0 11 5.500 5.500 0 0 0 0-11Z"/>`],
  ["book", "#7a4a26", `<path ${C} d="M50 34C42 27 31 26 22 28V70C31 68 42 69 50 76 58 69 69 68 78 70V28C69 26 58 27 50 34Z"/><path fill="none" stroke-width="3" d="M50 34V75M29 39l13 3M29 50l13 3M71 39 58 42M71 50 58 53"/>`],
  ["foe", "#4b2f52", `<path ${C} d="M50 21C35 21 28 32 28 46V78L36 71 43 78 50 71 57 78 64 71 72 78V46C72 32 65 21 50 21Z"/><ellipse fill="#2a180c" stroke="none" cx="41" cy="45" rx="5" ry="7"/><ellipse fill="#2a180c" stroke="none" cx="59" cy="45" rx="5" ry="7"/>`],
  ["drop", "#8b2f4a", `<path ${G} d="M27 48H73V77H27Z"/><path ${G} d="M23 37H77V49H23Z"/><path ${C} d="M45 37H55V77H45Z"/><path ${C} d="M50 37C38 38 31 32 35 26 39 20 48 27 50 37 52 27 61 20 65 26 69 32 62 38 50 37Z"/>`],
  ["hurt", "#5b6672", `<g transform="rotate(-38 50 50)"><rect ${C} x="19" y="37" width="62" height="26" rx="13"/><path fill="#e9b48a" d="M38 37H62V63H38Z"/><g fill="#2a180c" stroke="none"><circle cx="45" cy="45" r="2.500"/><circle cx="55" cy="45" r="2.500"/><circle cx="45" cy="55" r="2.500"/><circle cx="55" cy="55" r="2.500"/></g></g>`],
  ["line", "#2c6660", `<path ${C} d="M27 27H73A6 6 0 0 1 79 33V57A6 6 0 0 1 73 63H49L36 77V63H27A6 6 0 0 1 21 57V33A6 6 0 0 1 27 27Z"/><path fill="none" stroke-width="4.500" stroke-linecap="round" d="M32 39H68M32 51H57"/>`], // 看懂的句子
];
// 地下入口「去哪裡」的四種：今天、這週、試煉、直接探索（board_text.js 的 BD_TEXT.when 順序）
const PLACE = [
  ["today", "#a8391f", `<path ${G} d="M46.500 27 50 16 53.500 27Z" transform="rotate(0 50 50)"/><path ${G} d="M46.500 27 50 16 53.500 27Z" transform="rotate(45 50 50)"/><path ${G} d="M46.500 27 50 16 53.500 27Z" transform="rotate(90 50 50)"/><path ${G} d="M46.500 27 50 16 53.500 27Z" transform="rotate(135 50 50)"/><path ${G} d="M46.500 27 50 16 53.500 27Z" transform="rotate(180 50 50)"/><path ${G} d="M46.500 27 50 16 53.500 27Z" transform="rotate(225 50 50)"/><path ${G} d="M46.500 27 50 16 53.500 27Z" transform="rotate(270 50 50)"/><path ${G} d="M46.500 27 50 16 53.500 27Z" transform="rotate(315 50 50)"/><circle ${G} cx="50" cy="50" r="17"/>`],
  ["week", "#2c5a86", `<path ${C} d="M25 30H75V76H25Z"/><path fill="#e06a4c" d="M25 30H75V43H25Z"/><path fill="none" stroke-width="5" stroke-linecap="round" d="M37 24V34M63 24V34"/><g fill="#2a180c" stroke="none"><path d="M33 50h7v7h-7zM46.500 50h7v7h-7zM60 50h7v7h-7zM33 62h7v7h-7zM46.500 62h7v7h-7z"/></g>`],
  ["trial", "#5b3d8c", `<circle ${C} cx="47" cy="53" r="26"/><circle fill="#d2573c" cx="47" cy="53" r="17"/><circle ${C} cx="47" cy="53" r="8"/><path fill="none" stroke-width="5" d="M47 53 70 30"/><path ${G} d="M66 34 68 22 78 14 79 23 87 24 79 34Z"/>`],
  ["base", "#5d5348", `<g transform="translate(37 58) rotate(-12)"><path ${C} d="M-9 -16C-9 -25 9 -25 9 -15C9 -6 6 -3 6 3H-6C-6 -3 -9 -7 -9 -16Z"/><path ${C} d="M-6 8H6V13A6 6 0 0 1 -6 13Z"/></g><g transform="translate(63 42) rotate(12)"><path ${C} d="M-9 -16C-9 -25 9 -25 9 -15C9 -6 6 -3 6 3H-6C-6 -3 -9 -7 -9 -16Z"/><path ${C} d="M-6 8H6V13A6 6 0 0 1 -6 13Z"/></g>`],
];
const ring = "data:image/webp;base64," + fs.readFileSync(path.join(__dirname, "..", "..", "web", "public", "kit", "icon-san.webp")).toString("base64");
const one = ([, c, d], i) => `<svg x="${i * 288}" width="288" height="288" viewBox="0 0 100 100"><defs><radialGradient id="g${i}" cx=".36" cy=".28" r=".85"><stop offset="0" stop-color="#fff" stop-opacity=".42"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></radialGradient></defs><image href="${ring}" width="100" height="100"/><circle cx="50" cy="50" r="38.500" fill="${c}" stroke="#2a180c" stroke-width="2.500"/><circle cx="50" cy="50" r="38.500" fill="url(#g${i})"/><g stroke="#2a180c" stroke-width="4" stroke-linejoin="round" paint-order="stroke">${d}</g></svg>`;
const SET = process.argv[3] === "place" ? PLACE : M;
const out = path.resolve(process.argv[2] || path.join(os.tmpdir(), "got.png")), html = out.replace(/\.png$/, ".html"), exe = ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(p => fs.existsSync(p));
fs.writeFileSync(html, `<style>body{margin:0;background:transparent}</style><svg xmlns="http://www.w3.org/2000/svg" width="${SET.length * 288}" height="288">${SET.map(one).join("")}</svg>`);
const prof = fs.mkdtempSync(path.join(os.tmpdir(), "medal_"));
spawnSync(exe, ["--headless=new", `--user-data-dir=${prof}`, "--mute-audio", "--hide-scrollbars", "--default-background-color=00000000", `--window-size=${SET.length * 288},400`, `--screenshot=${out}`, "file:///" + html.replace(/\\/g, "/")], { stdio: "ignore", timeout: 60000 });
killBrowserProfile(prof); // 收掉瀏覽器、刪暫存
console.log(fs.existsSync(out) ? out : "沒照到", SET.map(m => m[0]).join(" "));
