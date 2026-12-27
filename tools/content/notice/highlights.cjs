// 每週主打（決定 0286）：content/highlights/<週一日期>.json，一週一個檔。notices_build.cjs 讀進來、順便檢查；那一週沒有檔就不跳圖卡。
//   { "week": "週一日期",
//     "cards": [ 1～3 張 { "title": ≤12 字, "what": 可以做什麼 ≤40 字（約 30）, "flavor": 可沒有 ≤24 字,
//                          "go": { "label": ≤8 字, "room": 房間, "params": 可沒有 } 或 { "label", "panel": 視窗, "params" },
//                          "img": web/public 底下任何一張圖的路徑，例如 "/casino/名字.webp"（圖卡打開以後一定要有）, "from": [來源公告 id] } ],
//     專門為圖卡畫的圖放 web/public/week/：去背 webp、960×720、不超過 120 KB；重點在正中間 640×640、四邊留 24px、不寫字不畫底色（美術統籌定的，後兩項和留邊沒有程式檢查）
//     params 只能寫 tab（哪一頁）和賭場的 game（哪一桌），例如賽馬：{ "panel": "casino", "params": { "game": "race" } }
//     "moved": [ 0～3 行 { "text": 搬家小字 ≤30 字, "go": 可沒有 } ] }
// 字數含標點。怎麼挑、怎麼請沒看過程式的 AI 讀卡：content/schedule/highlights.md。
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..", "..");
const DIR = path.join(ROOT, "content", "highlights");
const MAX = { cards: 3, moved: 3, title: 12, what: 40, flavor: 24, label: 8, text: 30 };

// 房間裡能直接開到哪一頁。賭場、銀行的讀程式裡那一份；其他房間列在這裡（測試會看程式裡還有沒有這個字）
const PAGES = { gallery: ["auction", "show", "book"], hall: ["weekly"], workshop: ["帽子"], codex: ["badges", "failed", "recipes"], office: ["upgrades", "history"], pass: ["deco"] };
function pages() {
  const read = f => fs.readFileSync(path.join(ROOT, "web", "src", "rooms", f), "utf8");
  const firsts = (src, name) => [...((new RegExp("const " + name + " = (\\[\\[[\\s\\S]*?\\]\\]);").exec(src) || [])[1] || "").matchAll(/\["(\w+)",/g)].map(m => m[1]);
  const casino = read("casino/ui_casino.js"), games = fs.readdirSync(path.join(ROOT, "web", "src", "rooms", "casino")).flatMap(f => [...read("casino/" + f).matchAll(/ADDONS\.casinoGame\(\{ id: "(\w+)"/g)].map(m => m[1]));
  const out = Object.fromEntries(Object.entries(PAGES).map(([k, v]) => [k, { tab: v }]));
  out.casino = { tab: firsts(casino, "TABS"), game: ["bj", ...games] };
  out.bank = { tab: firsts(read("bank/ui_bank.js"), "TABS") };
  return out;
}

// 去得了哪裡：房間讀導覽列那一份、視窗讀登記 PANELS 的地方（改名、拿掉就會擋）
function places() {
  const web = path.join(ROOT, "web", "src"), core = fs.readFileSync(path.join(web, "core", "ui_core.js"), "utf8");
  const nav = /export const NAV_ROOMS = (\[\[.*\]\]);/.exec(core);
  const panels = fs.readdirSync(web, { recursive: true }).map(String).filter(f => f.endsWith(".js")).flatMap(f => [...fs.readFileSync(path.join(web, f), "utf8").matchAll(/\bPANELS\.(\w+)\s*=[^=]/g)].map(m => m[1]));
  return { rooms: nav ? JSON.parse(nav[1]).map(r => r[0]) : [], panels: [...new Set(panels)], pages: pages() };
}
// 專門畫的圖卡圖：讀 webp 檔頭拿寬高和有沒有透明。回傳哪裡不對（"" ＝沒問題）
const ART = { dir: "/week/", w: 960, h: 720, kb: 120 };
function webpInfo(b) {
  if (b.length < 30 || b.toString("latin1", 0, 4) !== "RIFF" || b.toString("latin1", 8, 12) !== "WEBP") return null;
  const kind = b.toString("latin1", 12, 16);
  if (kind === "VP8X") return { alpha: !!(b[20] & 0x10), w: b.readUIntLE(24, 3) + 1, h: b.readUIntLE(27, 3) + 1 };
  if (kind === "VP8L") { const v = b.readUInt32LE(21); return { alpha: !!((v >>> 28) & 1), w: (v & 0x3fff) + 1, h: ((v >>> 14) & 0x3fff) + 1 }; }
  if (kind === "VP8 ") return { alpha: false, w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
  return null;
}
function artProblem(buf) {
  const i = webpInfo(buf);
  if (!i) return "要是 webp";
  const bad = [];
  if (i.w !== ART.w || i.h !== ART.h) bad.push(`要 ${ART.w}×${ART.h}，現在 ${i.w}×${i.h}`);
  if (!i.alpha) bad.push("要去背（有透明）");
  if (buf.length > ART.kb * 1024) bad.push(`不超過 ${ART.kb} KB，現在 ${Math.ceil(buf.length / 1024)} KB`);
  return bad.join("、");
}
const readImg = p => fs.readFileSync(path.join(ROOT, "web", "public", p));
function check(h, name, { rooms, panels, pages: known, noticeIds, hasImg, needImg, readImg: read = readImg }) {
  const bad = [], say = m => bad.push(name + "：" + m);
  const text = (v, what, max, must = true) => {
    if (v === undefined && !must) return;
    if (typeof v !== "string" || !v.trim()) return say(what + " 要有字");
    const n = [...v].length; if (n > max) say(what + " 最多 " + max + " 字，現在 " + n + " 字：" + v);
  };
  const go = (g, what) => {
    if (!g || typeof g !== "object") return say(what + " 要有 go（去哪裡）");
    text(g.label, what + " 的 go.label", MAX.label);
    const at = g.panel || g.room;
    if (g.panel ? !panels.includes(g.panel) : !rooms.includes(g.room)) return say(what + " 的去處沒有這個地方：" + at + "（房間：" + rooms.join("、") + "；視窗：" + panels.join("、") + "）");
    for (const [k, v] of Object.entries(g.params || {})) if (!((known[at] || {})[k] || []).includes(v)) say(what + " 的去處沒有這一頁：" + at + " 的 " + k + "=" + v + "（有：" + (((known[at] || {})[k] || []).join("、") || "沒有分頁可以指定") + "）");
  };
  if (!h || typeof h !== "object") return [name + "：要是一個物件"];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(h.week || "") || new Date(h.week + "T00:00:00Z").getUTCDay() !== 1) say("week 要是星期一的日期");
  if (h.week + ".json" !== name) say("檔名要是 week 那一天");
  if (!Array.isArray(h.cards) || !h.cards.length || h.cards.length > MAX.cards) return bad.concat(name + "：cards 要 1～" + MAX.cards + " 張（沒有夠大的就不要建這週的檔）");
  h.cards.forEach((c, i) => {
    const at = "第 " + (i + 1) + " 張";
    text(c.title, at + " title", MAX.title); text(c.what, at + " what", MAX.what); text(c.flavor, at + " flavor", MAX.flavor, false);
    go(c.go, at);
    if (c.img === undefined) { if (needImg) say(at + " 要有圖（圖卡已經打開）"); }
    else if (!(typeof c.img === "string" && c.img.startsWith("/") && !c.img.includes("..") && hasImg(c.img))) say(at + " 的圖不在 web/public：" + c.img);
    else if (c.img.startsWith(ART.dir)) { const p = artProblem(read(c.img)); if (p) say(at + " 的圖卡圖" + p + "：" + c.img); }
    if (!Array.isArray(c.from) || !c.from.length) say(at + " 要有 from（來源公告的 id）");
    else c.from.filter(id => !noticeIds.includes(id)).forEach(id => say(at + " 的 from 沒有這則公告：" + id));
  });
  const moved = h.moved === undefined ? [] : h.moved;
  if (!Array.isArray(moved) || moved.length > MAX.moved) say("moved 最多 " + MAX.moved + " 行");
  else moved.forEach((m, i) => { text(m.text, "搬家第 " + (i + 1) + " 行", MAX.text); if (m.go) go(m.go, "搬家第 " + (i + 1) + " 行"); });
  return bad;
}
function load(dir = DIR, opts = {}) {
  const errors = [], list = [];
  if (!fs.existsSync(dir)) return { list, errors };
  const files = fs.readdirSync(dir).filter(f => f.endsWith(".json")).sort();
  const needImg = /export const WEEK_CARDS_ON = true/.test(fs.readFileSync(path.join(ROOT, "shared", "game", "notices.js"), "utf8"));
  const hasImg = p => /\.(webp|png|jpe?g|svg)$/i.test(p) && fs.existsSync(path.join(ROOT, "web", "public", p));
  const env = Object.assign({ noticeIds: [], hasImg, needImg }, files.length ? places() : {}, opts);
  for (const f of files) {
    let h;
    try { h = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")); } catch (e) { errors.push(f + "：讀不出來（" + e.message + "）"); continue; }
    const bad = check(h, f, env); errors.push(...bad); if (!bad.length) list.push({ week: h.week, cards: h.cards, moved: h.moved || [] });
  }
  return { list, errors };
}
module.exports = { DIR, MAX, PAGES, ART, webpInfo, artProblem, places, check, load };
