// 把 functions/casino/core.js 的 playCore 裡「讀到莊家以後到寫回去以前」的結算步驟原文抽出來，做成不用模擬器就能跑的 step()。
// 抽原文而不是抄壹份：core.js 加了新的結算步驟，比對自動跟著跑到。抽不到（改了記號那兩行）就直接失敗。
const fs = require("fs"), path = require("path"), { pathToFileURL } = require("url");
const R = path.join(__dirname, "..", "..", "..");
const read = f => fs.readFileSync(path.join(R, f), "utf8").replace(/\r/g, "");

module.exports = function gen(outFile) {
  const dir = require("../../tmp_dir.cjs").copyShared(), sh = f => pathToFileURL(path.join(dir, f)).href; // 複製到暫存資料夾：不寫真的 shared 副本
  const core = read("functions/casino/core.js"), arc = read("functions/stock/archive.js");
  const imports = [];
  for (const m of core.matchAll(/^import \{([^}]*)\} from "\.\.\/shared\/([^"]+)";/gm)) imports.push(`import {${m[1]}} from "${sh(m[2])}";`);
  imports.push(`import { casFxWithOld, casFxaNeedDays } from "${sh("stock/fxa_keep.js")}";`);
  imports.push(`import { gsDailyAdd } from "${sh("stock/daily.js")}";`);
  const a = core.indexOf("const { house, reopen } = casHouseFix(parse(hs), day);"), b = core.indexOf("const S = ss ? parse(ss) : null;");
  if (a < 0 || b < 0) throw new Error("core.js 裡找不到結算步驟的起點或終點");
  let body = core.slice(a, b);
  if (!body.includes("casStkUnpack(house);") || !body.includes("await oldDays(tx, db(), w, day, fxDoc, us)")) throw new Error("core.js 的結算步驟跟比對程式對不上");
  body = body.replace("casStkUnpack(house);", "if (hydrate) hydrate(house);").replace("await oldDays(tx, db(), w, day, fxDoc, us)", "await oldDays(tx, db, w, day, fxDoc, us)").replace("await gsOhlcPrep(tx, db(), house)", "await gsOhlcPrep(tx, db, house)");
  if (!body.includes("await gsOhlcPrep(tx, db, house)")) throw new Error("core.js 的 gsOhlcPrep 那行跟比對程式對不上");
  const oldDays = arc.slice(arc.indexOf("export async function oldDays"), arc.indexOf("// 每天的開高低收")).replace("export ", "");
  const gsPrep = arc.slice(arc.indexOf("export async function gsOhlcPrep"), arc.indexOf("// 讀（銀行走勢圖的")).replace("export ", "");
  let names = "";
  for (const [f, list] of [["tw", ["TW_SYMBOLS", "TW_NAMES"]], ["us", ["US_SYMBOLS", "US_NAMES"]]]) {
    const s = read(`functions/stock/${f}.js`);
    for (const n of list) names += s.split("\n").find(l => l.startsWith(`export const ${n} `)).replace("export ", "") + "\n";
  }
  fs.writeFileSync(outFile, `${imports.join("\n")}
${names}const parse = x => (x ? JSON.parse(x) : null);
const db = { doc: () => ({}) };
${oldDays}
${gsPrep}
export async function step({ w, hs, day, t, tw, us, fxDoc, divDoc, sec, hydrate, me }) {
  let wrote = false; // 跟真的交易一樣：寫了以後不能再讀
  const tx = { get: async () => { if (wrote) throw new Error("交易裡寫了以後又讀"); return { exists: false }; }, set: () => { wrote = true; } };
  casCfStart(w, day, t);
  ${body}
  gsDaily(); // core.js 存莊家以前叫
  if (house.gs && house.gs.dq) throw new Error("集團股的昨天紀錄沒有搬走");
  return { house, w };
}
`);
  return pathToFileURL(dir).href + "/";
};
