// 雲端函式這包的指紋（11-16，翊文：Cloud Functions 壹個月 81 美元 →「函式沒變就不部署函式」）。
// 每次部署都把 40 多個函式整批重建（Cloud Build、Artifact Registry 要錢），可是大部分上線只改網頁、公告、音樂。
// 這支先照部署前壹樣把 shared/ 複製進 functions/shared/（tools/release/copy_shared.cjs），再把 functions/ 底下會上傳的檔案照路徑排好算 sha256。
// deploy.yml 拿這個指紋跟「上一次部署的」比：一樣 → 這次只部署網頁和規則，不碰函式。
// 只能跟上一次比，不能問「這個指紋部署過嗎」（12-23）：好的 A → 壞的 B → 退回 A，A 是部署過的，伺服器就會留在壞的 B。
// 不算進去的：node_modules、.env（金鑰，部署時才寫）、shared/game/notices_data.js（館方公告的資料：每包上線都會加壹則，
//   函式裡只有 Discord 機器人的「公告」指令讀它；晚壹點更新沒關係，下次真的動到函式或每天的內容排程時就會跟著上去）。
//   node tools/release/fn_hash.cjs          印出指紋
//   node tools/release/fn_hash.cjs --list   列出算進去的檔案（除錯用）
//   node tools/release/fn_hash.cjs --need .fn-last/hash --event push --github-output
//     決定這次要不要部署函式，把 hash、need、why 寫進 $GITHUB_OUTPUT。.fn-last/hash 是上一次的紀錄：指紋，或 busy（正在換，還沒成功）
//   --dir 資料夾   測試用：算別的資料夾，不碰真的 functions/
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const ROOT = path.join(__dirname, "..", ".."), FN = path.join(ROOT, "functions");
const SKIP_DIR = new Set(["node_modules", ".git"]);
const SKIP_FILE = new Set([".env", ".env.local", "shared/game/notices_data.js"]);

function files(dir, rel = "") {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const r = rel ? rel + "/" + e.name : e.name;
    if (e.isDirectory()) { if (!SKIP_DIR.has(e.name)) out.push(...files(path.join(dir, e.name), r)); }
    else if (e.isFile() && !SKIP_FILE.has(r) && !e.name.endsWith(".log")) out.push(r);
  }
  return out;
}
// firebase.json 裡函式的設定（ignore、predeploy…）也算：只改設定、或把設定退回去，函式也要重新部署（12-23）
const cfg = () => JSON.stringify(JSON.parse(fs.readFileSync(path.join(ROOT, "firebase.json"), "utf8")).functions);
// dir、conf（測試用）：算別的資料夾，裡面的 shared/ 要自己先放好，不會去動真的 functions/
function fnHash(dir, conf = cfg()) {
  if (!dir) require("./copy_shared.cjs");
  const base = dir || FN, list = files(base).sort(), h = crypto.createHash("sha256").update(conf + "\0");
  for (const r of list) { h.update(r + "\0"); h.update(fs.readFileSync(path.join(base, r))); h.update("\0"); }
  return { hash: h.digest("hex").slice(0, 32), list };
}
// last：上一次的紀錄（沒有就空字串）。只有「自動部署、而且線上確定就是這一份」才不部署函式，其他都照常部署
function fnNeed(last, hash, event) {
  const l = String(last || "").trim();
  if (event !== "push") return { need: true, why: "手動部署，一律連函式一起" };
  if (!hash) return { need: true, why: "算不出指紋" };
  if (!l) return { need: true, why: "沒有上一次的紀錄" };
  if (l === "busy") return { need: true, why: "上一次換到一半沒有成功" };
  return l === hash ? { need: false, why: "跟線上的一樣" } : { need: true, why: "跟上一次部署的不一樣" };
}
module.exports = { fnHash, fnNeed, files };
if (require.main === module) {
  const a = process.argv, arg = k => (a.includes(k) ? a[a.indexOf(k) + 1] || "" : ""), { hash, list } = fnHash(arg("--dir"));
  if (a.includes("--need")) {
    const f = arg("--need"), r = fnNeed(fs.existsSync(f) ? fs.readFileSync(f, "utf8") : "", hash, arg("--event"));
    if (a.includes("--github-output") && process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `hash=${hash}\nneed=${r.need}\nwhy=${r.why}\n`);
    console.log(`${r.need ? "連函式一起部署" : "這次不部署函式"}：${r.why}`);
  }
  if (process.argv.includes("--list")) console.log(list.join("\n"));
  console.log(hash);
}
