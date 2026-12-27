// 把 content/notices/<月份>/<id>.json（一則公告一個檔，照發布月份分資料夾）合成 shared/game/notices_data.js（網頁、伺服器、測試共用）。
//   node tools/content/notice/notices_build.cjs          產生 shared/game/notices_data.js（沒變就不寫，很快，可以重複跑）
//   node tools/content/notice/notices_build.cjs --check  只檢查：每個檔格式對、沒有人又往 shared/game/notices.js 插舊的陣列
// shared/game/notices_data.js 不進 git（.gitignore）：npm test／dev／build／部署／CI 都會先跑這支（見 docs/規則/架構.md「公告」）。
// 為什麼一則一個檔：以前 NOTICES 是一個大陣列、新公告都插在同一行，同時上線的 PR 一直撞。現在每個 PR 加自己的檔，不會撞。
//
// 順序（跟以前「新的插在最上面」一樣）：
//   1. 沒有 order 的（npm run notice 新加的）排最前面：at（寫入時間）新的在前；
//   2. 有 order 的（遷移時照舊陣列的順序編的）照 order 由小到大。
//   畫面最後還是照發布日期新到舊排，這個順序只決定「同一天、同重要度」誰先。
// 舊陣列偵測：shared/game/notices.js 如果又出現 `export const NOTICES = [`（某個 PR 在公告拆檔之前開的、合併時帶回舊寫法），
//   這裡直接報錯並提示「請改用 npm run notice，或跑 node tools/content/notice/notices_migrate.cjs 把它們拆出去」；不會默默吞掉。
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..", "..");
const DIR = path.join(ROOT, "content", "notices");
const OUT = path.join(ROOT, "shared", "game", "notices_data.js");
const SRC = path.join(ROOT, "shared", "game", "notices.js");
const OLD_ARRAY = /^export const NOTICES = \[/m;
const HEAD = "// tools/content/notice/notices_build.cjs 產生的，不要改，也不進 git（改 content/notices/<id>.json，或用 npm run notice 加新的）。\n// 館方公告的資料；規則和函式在 shared/game/notices.js。\n";

function sortKey(a, b) {
  const ha = typeof a.order === "number", hb = typeof b.order === "number";
  if (ha !== hb) return ha ? 1 : -1;
  if (ha) return a.order - b.order || (a.id < b.id ? -1 : 1);
  return String(b.at || "").localeCompare(String(a.at || "")) || (a.id < b.id ? -1 : 1);
}
// 12-05 起公告照發布月份放子資料夾：content/notices/2026-11/<id>.json（一個資料夾 400 多個檔太難找）
const monthOf = n => (/^\d{4}-\d{2}/.exec(String((n && n.publish) || "")) || ["undated"])[0];
const fileOf = (dir, n) => path.join(dir, monthOf(n), n.id + ".json");
// 資料夾裡所有公告檔（相對路徑，用 /）：月份資料夾裡的，加上舊的平放的（strict 時平放的會報錯）
function files(dir = DIR) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).flatMap(e => e.isDirectory()
    ? fs.readdirSync(path.join(dir, e.name)).filter(f => f.endsWith(".json")).sort().map(f => e.name + "/" + f)
    : e.name.endsWith(".json") ? [e.name] : []);
}
const ids = (dir = DIR) => files(dir).map(f => path.posix.basename(f, ".json"));
// 名字用數字結尾的舊公告 id（12-05 以前就有、玩家已讀記的是 id，不改名）；新的不准（翊文 12-05：「舊的不改，只擋新的」）
const OLD_NUM_IDS = ["casino1", "event-notice1", "events1", "fix-commission1", "landscape1", "library-gb2", "lobby2", "net1", "open4", "stock-hold-cost-0025", "story-nudge1", "titles-everywhere1", "update-1109"];
const okNumId = id => !/\d$/.test(id) || /-\d{4}-\d{2}(-\d{2})?$/.test(id) || /^upd-\d{4}-\d{2}-\d{2}-[0-9a-f]+$/.test(id) || OLD_NUM_IDS.includes(id);
// 讀資料夾：回傳 { list（排好、拿掉 order／at）, errors }。strict（真的 content/notices 預設開）：要放在對的月份資料夾、id 不用數字結尾
function load(dir = DIR, strict = dir === DIR) {
  const errors = [], rows = [];
  for (const rel of files(dir)) {
    const f = rel;
    let o;
    try { o = JSON.parse(fs.readFileSync(path.join(dir, rel), "utf8")); } catch (e) { errors.push(`${f}：讀不出來（${e.message}）`); continue; }
    const id = path.posix.basename(rel, ".json");
    if (strict && o && rel !== monthOf(o) + "/" + id + ".json") errors.push(`${f}：要放在發布月份的資料夾 ${monthOf(o)}/`);
    if (strict && !okNumId(id)) errors.push(`${f}：id 不要用數字結尾（看不出是什麼），取個看得出內容的名字；日期結尾（-2026-12）可以`);
    if (!o || typeof o !== "object" || Array.isArray(o)) { errors.push(`${f}：要是一個物件`); continue; }
    if (o.id !== id) errors.push(`${f}：id（${o.id}）要跟檔名一樣`);
    if (!o.title || typeof o.title !== "string") errors.push(`${f}：沒有 title`);
    if (o.sections !== undefined && !Array.isArray(o.sections)) errors.push(`${f}：sections 要是陣列`);
    rows.push(o);
  }
  rows.sort(sortKey);
  const list = rows.map(o => { const { order, at, ...rest } = o; return rest; });
  return { list, errors };
}
const rowsText = (name, l) => "export const " + name + " = [\n" + l.map(n => "  " + JSON.stringify(n)).join(",\n") + (l.length ? ",\n" : "") + "];\n";
function source(list, weeks = []) { return HEAD + rowsText("NOTICES_DATA", list) + rowsText("HIGHLIGHTS_DATA", weeks); }
// 舊寫法偵測：回傳錯誤訊息或 ""
function legacyProblem(srcFile = SRC) {
  if (!fs.existsSync(srcFile)) return "";
  return OLD_ARRAY.test(fs.readFileSync(srcFile, "utf8"))
    ? "shared/game/notices.js 裡又出現舊的 NOTICES 陣列（公告已經拆成 content/notices/<id>.json）。新公告請改用：npm run notice -- --area … --title … \"句子\"；已經插進 shared/game/notices.js 的，跑 node tools/content/notice/notices_migrate.cjs 拆出去。"
    : "";
}
function write(dir = DIR, out = OUT, srcFile = SRC) {
  const bad = legacyProblem(srcFile); if (bad) throw new Error(bad);
  const { list, errors } = load(dir);
  if (errors.length) throw new Error("公告檔有問題：\n" + errors.join("\n"));
  const H = require("./highlights.cjs"), weeks = H.load(dir === DIR ? H.DIR : path.join(dir, "highlights"), { noticeIds: ids(dir) });
  if (weeks.errors.length) throw new Error("每週主打的檔有問題：\n" + weeks.errors.join("\n"));
  const s = source(list, weeks.list);
  if (!fs.existsSync(out) || fs.readFileSync(out, "utf8") !== s) fs.writeFileSync(out, s);
  return list.length;
}
module.exports = { DIR, OUT, load, source, write, legacyProblem, sortKey, monthOf, fileOf, files, ids, okNumId, OLD_NUM_IDS };
if (require.main === module) {
  try {
    if (process.argv.includes("--check")) {
      const bad = legacyProblem(), { list, errors } = load();
      if (bad) errors.push(bad);
      const H = require("./highlights.cjs"); errors.push(...H.load(H.DIR, { noticeIds: ids() }).errors);
      if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
      console.log(`公告 ${list.length} 則，格式都對`);
    } else {
      const n = write();
      if (process.argv.includes("--verbose")) console.log(`寫好 shared/game/notices_data.js（${n} 則）`);
    }
  } catch (e) { console.error("✗ " + e.message); process.exit(1); }
}
