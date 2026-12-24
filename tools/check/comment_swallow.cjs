// 行尾註解把後面的程式吃掉了（12-04、12-05 連續四次：改檔時把「// 中文說明」插在一行中間，後面的 else、usWhy:、taxDue =、maxLagMin: 全變成註解，測試還可能照過）
// 找法：一行裡不在字串中的 //，說明（中文）結束之後還接著一長段像程式的東西：有 ; 、=>、&&、||，或以 else 開頭，或連著三個以上「名字:」而且停在逗號。
// 只看 shared/、functions/（不含 functions/shared/）、web/src/、tools/、test/。白名單寫在 ALLOW（檔案:行的開頭字），要寫原因。
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..");
const CJK = /[　-鿿＀-￯]/;
const ALLOW = [
  "tools/check/code_rules.cjs|require(\"../tmp_dir.cjs\")", // 說明裡舉例的程式字串，不是被吃掉的程式
  "tools/check/code_rules.cjs|require(\"${CHILD_HELPER}\"", // 同上
];
// 整段註解（給 STMT 用）：被吃掉的程式裡面又有中文字的時候，只看最後一個中文字後面會漏掉（12-22：crate_check 的「走路每秒幾格」就這樣一直沒檢查）
const STMT = /[　-鿿＀-￯] (await [\w$.]+\(|(const|let) [\w$\[{][^=]{0,40} = |return [\w$(]|if \().*[;}]\s*$/;
// 叫函式、第一個參數是字串（12-25：兩條檢查自己被吃掉，一直沒跑），或存進欄位。說明裡也常這樣舉例，所以要停在分號才算
const CALL = /[　-鿿＀-￯] ([\w$.]+\(["'`]|[A-Za-z_$][\w$]*\.[\w$.]+ = ).*;\s*$/;
function tailOf(line, whole = false) {
  let q = null;
  for (let i = 0; i < line.length - 1; i++) {
    const c = line[i];
    if (q) { if (c === "\\") { i++; continue; } if (c === q) q = null; continue; }
    if (c === "\"" || c === "'" || c === "`") { q = c; continue; }
    if (c === "/" && line[i + 1] === "/" && line[i - 1] !== ":") {
      const cm = line.slice(i + 2); if (!CJK.test(cm)) return null; if (whole) return cm;
      let last = -1; for (let j = 0; j < cm.length; j++) if (CJK.test(cm[j])) last = j;
      return cm.slice(last + 1).trim();
    }
  }
  return null;
}
function swallowed(line) {
  const all = tailOf(line, true), hit = all && (STMT.exec(all) || CALL.exec(all)); if (hit) return hit[0].slice(2);
  const t = tailOf(line); if (!t || t.length < 40) return null;
  if (!/^(else\b|[A-Za-z_$][\w$.]*\s*(\(|:\s|=\s|\[))/.test(t)) return null;
  const keys = (t.match(/\b[A-Za-z_$][\w$]*:\s/g) || []).length;
  return /;|=>|&&|\|\|/.test(t) || /^else\b/.test(t) || (keys >= 3 && /,s*$/.test(t)) ? t : null; // 物件欄位被吃掉時，最後通常停在逗號（說明裡的資料形狀以 } 結尾）
}
function scanRepo() {
  const out = [];
  const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name), rel = path.relative(ROOT, p).split(path.sep).join("/");
    if (e.isDirectory()) { if (["node_modules", ".git", "dist"].includes(e.name) || rel === "functions/shared") continue; walk(p); }
    else if (/\.(js|cjs|mjs)$/.test(e.name)) fs.readFileSync(p, "utf8").split("\n").forEach((l, i) => { const t = swallowed(l); if (t && !ALLOW.some(a => { const [f, s] = a.split("|"); return rel === f && t.startsWith(s); })) out.push(`${rel}:${i + 1}：行尾註解後面還有程式「${t.slice(0, 60)}」（註解要放在一行最後，或另起一行）`); }); } };
  for (const d of ["shared", "functions", "web/src", "tools", "test"]) if (fs.existsSync(path.join(ROOT, d))) walk(path.join(ROOT, d));
  return out;
}
module.exports = { swallowed, scanRepo };
if (require.main === module) { const bad = scanRepo(); if (bad.length) { console.log(bad.join("\n")); process.exit(1); } console.log("行尾註解：沒有吃掉程式的"); }
