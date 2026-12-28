// 這次改動要量哪些畫面（PR 貼 ui-check 標籤時用；send 用同壹個「有沒有動到畫面」）。
//   node tools/check/changed_screens.cjs            比 HEAD^1 和 HEAD（PR 的合併提交），寫 GITHUB_OUTPUT
// 保守：只有整支檔只屬於某一間房（那間的資料夾、那間的樣式）才縮小；認不出來的一律量全部。
"use strict";
const fs = require("fs"), { spawnSync } = require("../dev/child.cjs");

const SCREEN_FILE = /^(web|shared|content)\/|^vite\.config|(^|\/)package-lock\.json$/;
// 房間的資料夾或樣式檔名開頭 → 畫面名字（冒號前面那段）
const ROOMS = {
  bank: ["bank"], casino: ["casino"], cellar: ["crate", "cellarlock", "bundle"], crate: ["crate", "cellarlock", "bundle"], codex: ["codex"],
  gallery: ["gallery"], workshop: ["workshop", "hats"], hall: ["hall"], lobby: ["lobby"], origin: ["origin"], office: ["office"],
  fusion: ["fusion", "fusion2"], pillow: ["pillow"], commission: ["commission"],
};
const OWN = [/^web\/src\/rooms\/([a-z]+)\//, /^web\/src\/css\/rooms\/([a-z]+)\//, /^web\/src\/css\/rooms\/([a-z]+)(?:_[a-z]+)*\.css$/];

// 回傳 { all: true } 或 { rooms: [...] }（空的＝沒改到畫面）
function pick(changed) {
  const rooms = new Set();
  for (const f of changed.filter(x => SCREEN_FILE.test(x))) {
    const m = OWN.map(re => re.exec(f)).find(Boolean), ids = m && ROOMS[m[1]];
    if (!ids) return { all: true };
    ids.forEach(x => rooms.add(x));
  }
  return { rooms: [...rooms] };
}
// 兩種檢查各要的清單。run＝要不要量；list 空字串＝全部
function lists(changed) {
  const p = pick(changed);
  if (p.all) return { ui: { run: true, list: "" }, reach: { run: true, list: "" } };
  const uniq = a => [...new Set(a)], mine = s => p.rooms.includes(s.id.split(":")[0]);
  const U = require("./ui_check.cjs"), R = require("./ui_reach.cjs");
  const ui = uniq(U.SCREENS.filter(s => !s.needLogin && mine(s)).map(s => s.id));
  if (p.rooms.includes("casino")) ui.push("大標誌"); // 賭場等待的大標誌是另一支
  // 傳畫面名字就好：那個畫面的每一種樣子都會量（樣子的名字有中文標點，傳不過去）
  const reach = uniq(R.SCREENS.filter(s => !s.named && mine(s)).map(s => s.id));
  return { ui: { run: ui.length > 0, list: ui.join(",") }, reach: { run: reach.length > 0, list: reach.join(",") } };
}

function main() {
  const r = spawnSync("git", ["-c", "core.quotepath=false", "diff", "--name-only", "HEAD^1", "HEAD"], { encoding: "utf8" });
  if (r.status !== 0) throw new Error("比不出改了哪些檔：" + r.stderr);
  const changed = r.stdout.split("\n").filter(Boolean), l = lists(changed);
  const out = ["ui", "reach"].map(k => `${k}_run=${l[k].run}\n${k}=${l[k].list}`).join("\n") + "\n";
  console.log(`改了 ${changed.length} 支檔\n${out}`);
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, out);
}
module.exports = { SCREEN_FILE, pick, lists };
if (require.main === module) main();
