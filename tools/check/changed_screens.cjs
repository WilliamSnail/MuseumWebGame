// PR 量畫面要量哪些：改到的畫面、四種大小（決定 0304）。貼 ui-check 標籤、npm run cloud -- ui／reach 沒寫畫面時用。
//   node tools/check/changed_screens.cjs            比 HEAD^1 和 HEAD（PR 的合併提交），寫 GITHUB_OUTPUT
// 哪幾間房：順著 import 往上找是誰在用它。認不出來的一律量全部，不能漏。
// shared/ 的程式照改到的函式、資料找（changed_names.cjs），再加它那一區的房間（資料經過伺服器、假資料送到畫面的，import 追不到）。
// 大小平常四種；樣式改到平板、窄視窗、大螢幕的 @media 才加。立體動畫只跑改到的那幾種。16 種大小、全部動畫留給每天那次。
"use strict";
const fs = require("fs"), path = require("path"), { spawnSync } = require("../dev/child.cjs");
const ROOT = path.join(__dirname, "..", "..");

const SCREEN_FILE = /^(web|shared|content)\/|^vite\.config|(^|\/)package-lock\.json$/;
// 不會打包進網頁的
const NOT_BUILT = /^content\/.*\.md$|^content\/schedule\/|^content\/story\/帳本\.json$/;
// 房間的資料夾或樣式檔名開頭 → 畫面名字（冒號前面那段）
const ROOMS = {
  bank: ["bank"], casino: ["casino"], cellar: ["crate", "cellarlock", "bundle"], crate: ["crate", "cellarlock", "bundle"], codex: ["codex"],
  gallery: ["gallery"], workshop: ["workshop", "hats"], hall: ["hall"], lobby: ["lobby"], origin: ["origin"], office: ["office"],
  fusion: ["fusion", "fusion2"], pass: ["pass"], pillow: ["pillow"], commission: ["commission"],
};
const OWN_CSS = [/^web\/src\/css\/rooms\/([a-z]+)\//, /^web\/src\/css\/rooms\/([a-z]+)(?:_[a-z]+)*\.css$/];
// 房間的程式：資料夾，加上放在外層、只屬於一間（或自己就是一個畫面）的幾支
const OWN_JS = [[/^web\/src\/rooms\/([a-z]+)\//], [/^web\/src\/rooms\/ui_lobby\.js$/, "lobby"], [/^web\/src\/rooms\/ui_map\.js$/, "origin"], [/^web\/src\/rooms\/ui_hallnow\.js$/, "hall"], [/^web\/src\/rooms\/ui_codex_[a-z]+\.js$/, "codex"], [/^web\/src\/panels\/ui_pass(_hats)?\.js$/, "pass"]];
const roomOf = f => { for (const [re, name] of OWN_JS) { const m = re.exec(f); if (m) return name || m[1]; } return null; };
// 往上找的時候不算的：假資料、開發用的開頭、Discord（不是畫面）
const FAKE = /^web\/src\/core\/(mock_net|debug_boot|scene_edit)\.js$|^web\/src\/core\/mock\/|^shared\/discord\//;
const ENTRY = "web/src/core/main.js";
// shared/ 這幾區改了，這幾間一定量
const AREA = { casino: ["casino"], bank: ["bank"], stock: ["bank"], cellar: ["cellar"] };
// 假資料改了，照檔名是哪一間在用。沒寫到的＝全部
const MOCK = [[/\/(table|play|holdem|race|race_track|race3d)_mock\.js$/, "casino"], [/\/(fx|fxm|stock_hist)_mock\.js$/, "bank"]];
const N = require("./changed_names.cjs");

// { 檔: [import 它的檔] } 和從入口走得到的檔
function graph(root = ROOT) {
  const files = new Set(), walk = d => { for (const e of fs.readdirSync(path.join(root, d), { withFileTypes: true })) { const p = `${d}/${e.name}`; if (e.isDirectory()) walk(p); else if (/\.(js|mjs|json)$/.test(e.name)) files.add(p); } };
  for (const d of ["web/src", "shared"]) walk(d);
  const uses = new Map(), usedBy = new Map();
  for (const f of files) {
    if (f.endsWith(".json")) continue;
    for (const m of fs.readFileSync(path.join(root, f), "utf8").matchAll(/(?:^|[^.\w])(?:import|export)\s*(?:[\w*{}\s,$]+?\s*from\s*)?\(?\s*["'](\.[^"']+)["']/g)) {
      const to = path.posix.normalize(`${path.posix.dirname(f)}/${m[1]}`);
      if (!files.has(to)) continue;
      (uses.get(f) || uses.set(f, []).get(f)).push(to); (usedBy.get(to) || usedBy.set(to, []).get(to)).push(f);
    }
  }
  const live = new Set([ENTRY]);
  for (const f of live) for (const x of uses.get(f) || []) live.add(x);
  return { files, usedBy, live, root };
}
// 一支程式用在哪幾間房。回 null＝認不出來；[]＝畫面用不到
function roomsOf(file, g) {
  if (!g.files.has(file)) return null; // 刪掉的、改名的
  if (!g.live.has(file)) return file.startsWith("shared/") ? [] : null; // shared 沒進網頁＝只有伺服器在用
  const upOf = x => (g.usedBy.get(x) || []).filter(y => y !== ENTRY && !FAKE.test(y) && g.live.has(y));
  // 沒經過任何一間房就走到頭＝認不出來。經過房間以後走到頭的不算：那是別的檔借房間的函式
  const bare = [file];
  for (const x of bare) { if (roomOf(x)) continue; const up = upOf(x); if (!up.length) return null; for (const y of up) if (!bare.includes(y)) bare.push(y); }
  const all = new Set([file]), rooms = new Set();
  for (const x of all) { if (roomOf(x)) rooms.add(roomOf(x)); upOf(x).forEach(y => all.add(y)); }
  return [...rooms];
}
// shared/ 的一支檔只有 names 這幾個名字改了。回 null＝認不出來
function roomsOfNames(file, names, g) {
  if (!g.files.has(file)) return null;
  if (!g.live.has(file)) return [];
  const skip = f => f === ENTRY || FAKE.test(f) || !g.live.has(f);
  const t = N.trace(file, names, { read: f => fs.readFileSync(path.join(g.root, f), "utf8"), usedBy: g.usedBy, roomOf, skip, files: g.live });
  const rooms = new Set(t.rooms), floor = AREA[file.split("/")[1]];
  for (const f of t.whole) { const r = roomsOf(f, g); if (!r) return null; r.forEach(x => rooms.add(x)); }
  (floor || []).forEach(x => rooms.add(x));
  return !rooms.size && !floor && names.length ? null : [...rooms]; // 哪裡都追不到、又沒有固定的房間：認不出來
}
// 回傳 { all: true } 或 { rooms: [...] }（空的＝沒改到畫面）
function pick(changed, g, names = {}) {
  const rooms = new Set();
  for (const f of changed.filter(x => SCREEN_FILE.test(x) && !NOT_BUILT.test(x))) {
    const css = OWN_CSS.map(re => re.exec(f)).find(Boolean);
    const mock = /^web\/src\/core\/mock\//.test(f) && MOCK.find(([re]) => re.test(f));
    // 館方公告幾乎每支大改都加一則：畫在大廳（紅點、公佈欄、今天要看的）
    const found = css ? [css[1]] : mock ? [mock[1]] : /^content\/notices\/.*\.json$/.test(f) ? ["lobby"] : /^(web\/src|shared)\/.*\.(js|mjs)$/.test(f) ? (names[f] && roomsOfNames(f, names[f], g || (g = graph())) || roomsOf(f, g || (g = graph()))) : null;
    if (!found) return { all: true };
    for (const r of found) { if (!ROOMS[r]) return { all: true }; ROOMS[r].forEach(x => rooms.add(x)); }
  }
  return { rooms: [...rooms] };
}

// ---------- 大小 ----------
const BASE = ["p375", "p360", "d1707", "d1366"];
// 斷點落在哪一段，就多量哪幾種
const MORE = [[700, 760, []], [761, 1300, ["t820", "t1024", "t1180", "d820", "d1091"]], [1301, 9999, ["d1440", "d1920"]]];
// 改到的行外面包著的 @media 寬度。lines＝改到的行號（從 1 起）
function mediaWidths(css, lines) {
  const stack = [], out = new Set(), want = new Set(lines);
  let head = "";
  css.replace(/\/\*[\s\S]*?\*\//g, c => c.replace(/[^\n]/g, " ")).split("\n").forEach((line, i) => {
    const inside = new Set(stack.flat());
    for (const ch of line) {
      if (ch === "{") { const w = /@(media|container)/.test(head) ? [...head.matchAll(/width\s*(?::|[<>]=?)\s*(\d+)px/g)].map(m => +m[1]) : []; stack.push(w); w.forEach(x => inside.add(x)); head = ""; }
      else if (ch === "}") { stack.pop(); head = ""; } else if (ch === ";") head = ""; else head += ch;
    }
    head += " ";
    if (want.has(i + 1)) inside.forEach(x => out.add(x));
  });
  return [...out];
}
const sizesFor = widths => [...new Set(BASE.concat(...widths.map(w => (MORE.find(([a, b]) => w >= a && w <= b) || [0, 0, []])[2])))];

// ---------- 看動畫的那幾支（決定 0310）----------
// [名字, 改到哪些檔才跑, 改到的那幾行有這些字也跑]。那支檢查自己改了也跑。沒寫到的 PR 不跑，每天那次全部跑
const PLAY_WHEN = [
  ["大標誌", /casino_mark|css\/rooms\/casino\/casino\.css$|rooms\/casino\/ui_casino\.js$/, /cas-wait/, "casino_wait_check"],
  ["畫面交換", /ui_swap|swap\.css$|rooms\/gallery\/|rooms\/ui_art\.js$|css\/rooms\/gallery|web\/src\/core\/(ui_core|main|boot)\.js$|web\/src\/css\/core\//, /view-transition|startViewTransition/, "swap_check"],
  ["減少動態", /race|bundle|parcel|web\/src\/fx\/|web\/src\/css\/fx\//, /prefers-reduced-motion|reducedMotion/, "motion_walk"],
  ["檔案沒載到", /^web\/index\.html$|web\/src\/core\/(main|boot|ui_update)\.js$|^vite\.config|package-lock\.json$/, /\bimport\s*\(/, "load_fail_check"],
  ["放著不動", /web\/src\/css\/fx\/|web\/src\/fx\//, /animation|@keyframes|infinite|requestAnimationFrame|setInterval/, "idle_anim"],
  ["拚經濟電腦", /ui_casino_econ|econ\.css$|casino\/econ|rooms\/casino\/ui_casino\.js$|css\/rooms\/casino\/casino\.css$/, null, "econ_play_check"],
  ["拚經濟手機", /ui_casino_econ|econ\.css$|casino\/econ|rooms\/casino\/ui_casino\.js$|css\/rooms\/casino\/casino\.css$/, null, "econ_play_check"],
  ["換頁卡不卡", /lights_3d|pepe3d|pepe_body|ui_swap/, null, "fx_shot"],
];
const playsFor = (changed, text = "") => PLAY_WHEN.filter(([, files, words, tool]) => changed.some(f => (SCREEN_FILE.test(f) && files.test(f)) || f === `tools/check/${tool}.cjs`) || (words && words.test(text))).map(x => x[0]);

// ---------- 立體動畫 ----------
const IS_3D = /^web\/src\/fx\/|_3d\.js$|\/sign_seal\.js$/;
// 檔名 → 哪幾種。沒寫到的立體檔＝全部
const FX = [
  [/_sfx\.js$|fx_sound\.js$|ui_lyrics\.js$/, /^$/], // 聲音、歌詞：照不出來
  [/rooms\/(cellar|workshop|fusion)\//, /^$/], // 這幾間沒有動畫照片
  [/race|pepe_body/, /^(賽馬|立體佩佩)/],
  [/holdem/, /^(德州|全下信封|看手錶|轉款式戒指|收音機|兩樣|翻牌|元宇宙|打牌拿到|精品部)/],
  [/diner/, /^(餐車|精品部)/],
  [/blackjack|casino_chip|casino_cards/, /^(下注籌碼|全下籌碼|德州下注)/],
  [/hatswap/, /帽子$/], [/page_3d/, /^圖書館/], [/seal/, /蓋章$/], [/picture_odd|sanfx/, /^怪畫/], [/lights_3d/, /^展廳亮燈/],
];
function fxCases(changed, names) {
  const out = new Set();
  for (const f of changed.filter(x => IS_3D.test(x))) {
    const rule = FX.find(([re]) => re.test(f));
    names.filter(n => !rule || rule[1].test(n)).forEach(n => out.add(n));
  }
  return [...out];
}

// 兩種檢查各要的清單。run＝要不要量；list 空字串＝全部；sizes 空字串＝那一支自己的全部
function lists(changed, widths = [], g, names, text) {
  const p = pick(changed, g, names), uniq = a => [...new Set(a)];
  const U = require("./ui_check.cjs"), R = require("./ui_reach.cjs"), C = require("./cloud_check.cjs");
  const mine = s => p.all || p.rooms.includes(s.id.split(":")[0]);
  const ui = uniq(U.SCREENS.filter(s => !s.needLogin && mine(s)).map(s => s.id));
  ui.push(...playsFor(changed, text));
  const cases = Object.keys(require("./fx_shot.cjs").CASES), fx = fxCases(changed, cases);
  ui.push(...fx.map(k => "立體動畫:" + k));
  // 傳畫面名字就好：那個畫面的每一種樣子都會量（樣子的名字有中文標點，傳不過去）
  const reach = p.all ? [] : uniq(R.SCREENS.filter(s => !s.named && mine(s)).map(s => s.id));
  return {
    ui: { run: ui.length > 0, list: ui.join(","), sizes: "" }, // 版面檢查本來就只有四種大小
    reach: { run: !!p.all || reach.length > 0, list: reach.join(","), sizes: sizesFor(widths).join(",") },
  };
}

// base 和 tip 之間改了哪些檔、改到的樣式包在哪些 @media 裡
function diff(base = "HEAD^1", tip = "HEAD", root = ROOT) {
  const git = (...a) => { const r = spawnSync("git", ["-c", "core.quotepath=false", ...a], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 }); if (r.status !== 0) throw new Error("比不出改了哪些檔：" + r.stderr); return r.stdout; };
  const changed = git("diff", "--name-only", "--no-renames", base, tip).split("\n").filter(Boolean), widths = new Set(), names = {};
  // 改到的行號：舊版和新版各一份
  const sides = f => {
    const hunks = [...git("diff", "-U0", "--no-renames", base, tip, "--", f).matchAll(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm)];
    return [[base, 1], [tip, 3]].map(([side, at]) => [side, hunks.flatMap(h => Array.from({ length: h[at + 1] === undefined ? 1 : +h[at + 1] }, (_, i) => +h[at] + i))]);
  };
  for (const f of changed.filter(x => /^web\/src\/.*\.css$/.test(x))) for (const [side, lines] of sides(f)) if (lines.length) mediaWidths(git("show", `${side}:${f}`), lines).forEach(w => widths.add(w));
  // 新加、刪掉的檔不算名字（照整支檔）
  for (const f of git("diff", "--name-only", "--no-renames", "--diff-filter=M", base, tip).split("\n").filter(x => /^shared\/.*\.(js|mjs)$/.test(x))) {
    const l = sides(f).map(([side, lines]) => (lines.length ? N.namesAt(git("show", `${side}:${f}`), lines) : [])), now = git("show", `${tip}:${f}`);
    const gone = n => n.includes(".") && !N.keysOf(now, n.split(".")[0]).has(n.split(".")[1]); // 刪掉的句子：用它的程式一起改了，照那邊算
    if (l.every(Boolean)) names[f] = [...new Set([...l[0].filter(n => !gone(n)), ...l[1]])];
  }
  // 改到的那幾行的字（看動畫的那幾支用）
  const text = git("diff", "-U0", "--no-renames", base, tip, "--", "web", "shared").split("\n").filter(l => /^[+-](?![+-])/.test(l)).join("\n");
  return { changed, widths: [...widths], names, text };
}

function main() {
  const d = diff(), l = lists(d.changed, d.widths, undefined, d.names, d.text);
  const out = ["ui", "reach"].map(k => `${k}_run=${l[k].run}\n${k}=${l[k].list}\n${k}_sizes=${l[k].sizes}`).join("\n") + "\n";
  console.log(`改了 ${d.changed.length} 支檔\n${out}`);
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, out);
}
module.exports = { SCREEN_FILE, BASE, pick, lists, diff, graph, roomsOf, roomsOfNames, playsFor, PLAY_WHEN, mediaWidths, sizesFor, fxCases, FX };
if (require.main === module) main();
