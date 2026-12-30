// 尺度：間距、圓角、按鈕高度只用一套固定的值（介面設計原則第十節，12-24）。code_rules.cjs 第 25 條用。
// 只擋新加的：拿這次改到的樣式檔，改之前和改之後各數一遍「屬性:值」，尺度以外的變多了才報。
// 為什麼不照行數擋：很多樣式一行寫好幾條，改其中一個字，同一行的舊值也會被算進來。
// 不查：負的外距、超過上限的（留位置、拱形）、em 和 %、var()／calc()／min() 裡面的。真的要別的值，在那一行加「尺度略過：原因」。
const SKIP = "尺度略過", WHY = new RegExp(SKIP + "[：:]\\s*[^\\s*]{2,}");
const KINDS = [
  { name: "間距", list: [0, 1, 2, 4, 6, 8, 12, 16, 24], max: 24, prop: /^((row-|column-)?gap|(padding|margin)(-(top|right|bottom|left|inline|block)(-(start|end))?)?)$/ },
  { name: "圓角", list: [0, 1, 2, 4, 6, 10], max: 16, prop: /^border(-(top|bottom)-(left|right))?-radius$/ },
  { name: "按鈕高度", list: [36, 40, 44, 52], min: 24, max: 60, prop: /^(min-)?height$/, sel: s => s.split(",").some(isBtn) },
];
const isBtn = s => { const last = s.trim().split(/[\s>+~]+/).pop() || ""; return /^button(?![\w-])/.test(last) || /\.([\w-]*btn|main-act)(?![\w-])/.test(last); }; // 最後那一段是按鈕才算（.btn .icon 不算）
const blank = m => m.replace(/[^\n]/g, " "); // 挖掉但留著換行，行號才對
const PAREN = /\([^()]*(?:\([^()]*(?:\([^()]*\)[^()]*)*\)[^()]*)*\)/g;
// 尺度以外的用法：{ kind, prop, n, line, key }
function offScale(css) {
  const raw = css.split("\n"), t = css.replace(/\/\*[\s\S]*?\*\//g, blank), out = [];
  const starts = [0]; for (let i = 0; i < t.length; i++) if (t[i] === "\n") starts.push(i + 1);
  const lineAt = p => { let a = 0, b = starts.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (starts[m] <= p) a = m; else b = m - 1; } return a + 1; };
  for (const b of t.matchAll(/([^{};]*)\{([^{}]*)\}/g)) for (const m of b[2].matchAll(/([\w-]+)\s*:([^;]*)/g)) {
    const kind = KINDS.find(k => k.prop.test(m[1]) && (!k.sel || k.sel(b[1])));
    if (!kind || (kind.name === "圓角" && m[2].includes("/"))) continue; // 有斜線的圓角是在畫形狀
    const line = lineAt(b.index + b[1].length + 1 + m.index);
    if (WHY.test(raw[line - 1])) continue;
    for (const x of m[2].replace(PAREN, blank).matchAll(/(?<![\w.#-])(\d*\.?\d+)(px|rem)(?![\w-])/g)) {
      const n = +(x[1] * (x[2] === "rem" ? 16 : 1)).toFixed(2);
      if (!kind.list.includes(n) && n <= kind.max && n >= (kind.min || 0)) out.push({ kind, prop: m[1], n, line, key: m[1] + ":" + n });
    }
  }
  return out;
}
const near = (list, n) => [list.filter(x => x < n).pop(), list.find(x => x > n)].filter(x => x !== undefined).join(" 或 ");
// added：檔 → 新加的行號；oldCss：那些檔改之前的樣式接在一起；read：讀現在的檔
function checkScale(added, oldCss, read) {
  const files = [...added.keys()].filter(f => /^web\/src\/css\/.+\.css$/.test(f)); if (!files.length) return [];
  const left = new Map(), now = new Map();
  for (const u of offScale(oldCss)) left.set(u.key, (left.get(u.key) || 0) + 1);
  for (const f of files) { let css; try { css = read(f); } catch (e) { continue; } for (const u of offScale(css)) { if (!now.has(u.key)) now.set(u.key, []); now.get(u.key).push({ ...u, f, raw: css.split("\n")[u.line - 1] }); } }
  const bad = [];
  for (const [key, list] of now) {
    const more = list.length - (left.get(key) || 0); if (more <= 0) continue;
    const hit = list.filter(u => added.get(u.f).has(u.line)), show = hit.length ? hit : list, { kind, prop, n } = list[0];
    const at = [...new Set(show.map(u => `${u.f}:${u.line}`))];
    bad.push(`${at.slice(0, 5).join("、")}${at.length > 5 ? "…" : ""}：${prop} 的 ${n}px 不在尺度裡，這次多了 ${more} 處，改用 ${near(kind.list, n)}（${kind.name}只用 ${kind.list.filter(x => x > 1).join("、")}；真的要，在那一行加 /* ${SKIP}：原因 */）${show.some(u => u.raw.includes(SKIP)) ? "（現在有寫略過，但沒有寫原因）" : ""}`);
  }
  return bad;
}
module.exports = { checkScale, offScale, KINDS };
