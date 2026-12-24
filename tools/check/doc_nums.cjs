// 文件和註解寫的數字，要跟程式一樣（12-24，翊文：「審查完也要看流程有什麼需要補的，雙向連結等等，避免以後再出錯」）
// 那次審查找到 83 個對不上的，最多的一種是「文件抄了一個數字，後來程式改了」。查三件事：
//   一、文件、註解寫了 `NUM.某個數值`，程式裡真的要有（改名、刪掉了，寫到它的地方要跟著改）
//   二、數字緊接著寫的，要跟現在的數值一樣：「`NUM.a.b`（50）」「50 分鐘（`NUM.a.b`）」。最好不要抄數字，只寫 NUM 的名字
//   三、教學裡 npm run wt 的例子，照抄要收得下（那次有兩份教學的例子會被自己的檢查擋掉）
// 不查：維護日誌（歷史）；已經上線、停掉的規劃；講以前、舉例、寫「A → B」的那一行；決定只查第二件，狀態那行寫了那個 NUM 名字的就放過
// 用法：node tools/check/doc_nums.cjs（有問題 exit 1；npm test 會跑）
const fs = require("fs"), path = require("path"), { execFileSync } = require("../dev/child.cjs"), ROOT = path.join(__dirname, "..", "..");
const { OLD_DOC, DONE, headOf } = require("./doc_paths.cjs"), DECISION = /^docs\/決定\/\d{4}-/;
const PAST = /以前|原本|當時|改名|舊的|拿掉|刪掉|例如|假設|範例|…/, NAME = /(?<![\w.])NUM(?!(?:\.[a-z])+(?![\w.]))((?:\.[A-Za-z_]\w*)+)/g; // `NUM.a.b` 是舉例
const UNIT = { 萬: 1e4, 億: 1e8 };
const getOf = (NUM, p) => p.split(".").filter(Boolean).reduce((o, k) => (o == null ? undefined : o[k]), NUM);
// 「5.8 萬」可能是 58000；程式存比例、秒、毫秒的也算對
function same(text, unit, v) { const n = parseFloat(text.replace(/,/g, "")), k = n * (UNIT[unit] || 1); return [n, k, n / 100, n * 60, n * 1000, n * 60000, n * 3600].some(x => Math.abs(x - v) < 1e-9 * Math.max(1, Math.abs(v))); }
// 這一行緊接著 NUM 名字寫的數字：{ text, unit } 或 null。日期、鐘點、「A → B」、範圍不算
function near(line, at, end) {
  const a = /^`?\s*[（(＝]\s*(\d[\d,]*(?:\.\d+)?)\s*(萬|億|%)?(?![\d\-/:：～~a-zA-Z]|\s*(?:→|年|月))/.exec(line.slice(end)); if (a) return { text: a[1], unit: a[2] };
  if (!/^`?\s*[）)]/.test(line.slice(end))) return null; // 括號裡不只這一個名字
  const b = /(?<![\d:：～~\-/.→÷×]\s?)(\d[\d,]*(?:\.\d+)?)\s*(萬|億|%)?\s*(?:分鐘|秒|天|倍|次|人|份|個|點|篇|位|級|場|幅|張)?\s*[（(]`?$/.exec(line.slice(0, at)); return b ? { text: b[1], unit: b[2] } : null;
}
// files：{ 檔: 內容 }
function check(files, NUM) {
  const bad = [];
  for (const [f, text] of Object.entries(files)) {
    const md = /\.md$/.test(f), decision = DECISION.test(f), head = headOf(text);
    if (md && !decision && (OLD_DOC.test(f) || (/^docs\/規劃\//.test(f) && DONE.test(head)))) continue;
    text.split(/\r?\n/).forEach((l, i) => {
      const line = md ? l : (/(?:^|\s)\/\/.*$/.exec(l) || [""])[0]; if (!line.includes("NUM.") || PAST.test(line)) return;
      for (const m of line.matchAll(NAME)) {
        const p = "NUM" + m[1], v = getOf(NUM, m[1]), up = getOf(NUM, m[1].replace(/\.\w+$/, ""));
        if (v === undefined) { if (!decision && m[1].length > 2 && !Array.isArray(up) && typeof up !== "string") bad.push(`${f}:${i + 1}：程式裡沒有 ${p}（改名或拿掉了，這裡跟著改）`); continue; }
        if (typeof v !== "number" || (decision && head.includes(p))) continue;
        const n = near(line, m.index, m.index + m[0].length); if (n && !same(n.text, n.unit, v)) bad.push(`${f}:${i + 1}：寫 ${n.text}${n.unit || ""}，${p} 現在是 ${v}。${decision ? `那篇的狀態補一句「${p} 後來改過，現在看程式」` : "數字拿掉、只留 NUM 的名字最好"}`);
      }
    });
  }
  return bad;
}
// 文件裡 npm run wt 的例子
const words = s => [...s.matchAll(/"([^"]*)"|(\S+)/g)].map(m => (m[1] !== undefined ? m[1] : m[2]));
function wtExamples(files, parse) {
  const bad = [];
  for (const [f, text] of Object.entries(files)) if (/\.md$/.test(f) && !OLD_DOC.test(f)) text.split(/\r?\n/).forEach((l, i) => { for (const m of l.matchAll(/npm run (?:-s )?wt -- ([^`\n]*)/g)) { const a = m[1].split(/\s+#/)[0].trim(); if (/…|\.\.\.|<|名字|主題/.test(a.replace(/"[^"]*"/g, "")) && !/--road/.test(a)) continue; if (!/--name|--dir/.test(a) || /…/.test(a)) continue; try { parse(words(a)); } catch (e) { bad.push(`${f}:${i + 1}：照抄這個指令會失敗：${String(e.message).slice(0, 60)}`); } } });
  return bad;
}
function real() { return Object.fromEntries(execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 }).split("\0").filter(f => /\.(md|js|cjs)$/.test(f) && !/^docs\/維護日誌\/|^test\/|^content\/(weeks|notices)\/|檔案表\.md$|^functions\/shared\//.test(f) && fs.existsSync(path.join(ROOT, f))).map(f => [f, fs.readFileSync(path.join(ROOT, f), "utf8")])); }
function all() { const files = real(), { NUM } = require("../../test/load_shared.cjs").load(); return check(files, NUM).concat(wtExamples(files, require("../dev/new_worktree.cjs").parseArgs)); }
module.exports = { check, near, same, wtExamples, all };
if (require.main === module) { const bad = all(); bad.forEach(b => console.log("✗ " + b)); console.log(bad.length ? `文件的數字：${bad.length} 處跟程式不一樣` : "文件的數字：跟程式一樣"); process.exit(bad.length ? 1 : 0); }
