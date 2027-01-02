// shared/ 的檔改了，不照「哪支檔」往上找，照「改到哪幾個函式、資料」找（01-02：只改 21 點一個函式，因為大家都用那支檔的別的函式，量了全部畫面、48 分鐘）。
// changed_screens.cjs 用。不用套件：挑畫面那台機器沒有裝 node_modules。看不懂的地方一律回報「整支檔」，讓它照舊往上找，不能漏。
"use strict";
const path = require("path");

// 註解換成空白（行數不變）；字串照留
function blank(src) {
  let out = "", q = "";
  for (let i = 0; i < src.length; i++) {
    const c = src[i], two = c + src[i + 1];
    if (q) { out += c; if (c === "\\") out += src[++i] || ""; else if (c === q || (c === "\n" && q !== "`")) q = ""; continue; }
    if (two === "//" || two === "/*") { const end = two === "//" ? src.indexOf("\n", i) : src.indexOf("*/", i + 2), j = end < 0 ? src.length : end + (two === "//" ? 0 : 2); out += src.slice(i, j).replace(/[^\n]/g, " "); i = j - 1; continue; }
    if (c === '"' || c === "'" || c === "`") q = c;
    out += c;
  }
  return out;
}
// 最外層的一段一段：行首有字的開新的一段。names＝這一段宣告的名字；null＝不是宣告（直接執行的那種）
function blocks(src) {
  const L = blank(src).split("\n"), out = [];
  L.forEach((line, i) => {
    if (/^[^\s})\]{.?:+|&,*\/=`'"<>-]/.test(line)) out.push({ from: i + 1, to: i + 1, text: line });
    else if (out.length) { const b = out[out.length - 1]; b.text += "\n" + line; if (line.trim()) b.to = i + 1; }
  });
  for (const b of out) {
    const fn = /^(export\s+)?(default\s+)?(async\s+)?(function\s*\*?|class)\s+([\w$]+)/.exec(b.text), v = /^(export\s+)?(const|let|var)\s+/.exec(b.text);
    b.exported = /^export\s/.test(b.text); b.names = null;
    if (fn) b.names = [fn[5]];
    else if (v) {
      const rest = b.text.slice(v[0].length), d = /^[{[]([^}\]]*)[}\]]/.exec(rest);
      b.names = [...(d ? d[1] : rest.split(/[\s=;,]/)[0]).matchAll(/[\w$]+/g)].map(m => m[0]).concat([...rest.matchAll(/,\s*([\w$]+)\s*=(?![=>])/g)].map(m => m[1]));
    }
    b.skip = /^import[\s{"'*]/.test(b.text) || /^export\s*[{*]/.test(b.text); // import、轉出清單：不算「用到」
  }
  return out;
}
// 資料大表（export const X = { …）裡改到的是哪幾個鍵。認不出來回 null（整張表算）
const TABLE = /^(export\s+)?const\s+[\w$]+\s*=\s*\{\s*(\n|$)/;
const keysIn = line => [...line.matchAll(/(?:^  |[,{]\s*)([\w$]+)\s*:/g)].map(m => m[1]);
function keysAt(L, b, n) {
  for (let i = n; i > b.from; i--) if (/^  \S/.test(L[i - 1])) return /^  [\w$]+\s*:/.test(L[i - 1]) ? keysIn(L[i - 1]).slice(0, /^  [\w$]+\s*:\s*[{[]/.test(L[i - 1]) ? 1 : undefined) : null; // 裡面還有一層的只算外面那個鍵
  return null;
}
// 這張表現在還有哪些鍵
function keysOf(src, name) {
  const b = blocks(src).find(x => x.names && x.names[0] === name);
  return new Set(b ? blank(b.text).split("\n").filter(l => /^  [\w$]+\s*:/.test(l)).flatMap(keysIn) : []);
}
// 改到的行落在哪些名字（資料大表寫成「表名.鍵」）。回 null＝有改到不是宣告的地方（整支檔都算）；只改註解、空行＝[]
function namesAt(src, lines) {
  const B = blocks(src), code = blank(src).split("\n"), names = new Set();
  for (const n of lines) {
    if (!(code[n - 1] || "").trim()) continue;
    const b = B.find(x => n >= x.from && n <= x.to);
    if (b && /^import[\s{"'*]/.test(b.text)) continue; // 換 import：用它的那幾行自己也會改到
    if (!b || !b.names) return null;
    const keys = b.names.length === 1 && TABLE.test(b.text) && n > b.from && !/^\};?\s*$/.test(code[n - 1]) ? keysAt(code, b, n) : null;
    (keys ? keys.map(k => `${b.names[0]}.${k}`) : b.names).forEach(x => names.add(x));
  }
  return [...names];
}

const word = n => new RegExp(`(?<![\\w$]|(?<!\\.\\.)\\.)${n.replace(/\$/g, "\\$")}(?![\\w$])`);
const SPEC = /\b(import|export)\s*([\w*{}\s,$]*?)\s*from\s*["'](\.[^"']+)["']/g;
// 從 file 的 names 往上追誰用到。回 { rooms: 用到的房間, whole: 要整支檔往上找的 }
function trace(file, names, { read, usedBy, roomOf, skip, files }) {
  const rooms = new Set(), whole = new Set(), seen = new Set(), queue = [], cache = new Map();
  const of = f => cache.get(f) || cache.set(f, (src => ({ code: blank(src), B: blocks(src) }))(read(f))).get(f);
  // past＝這一路已經經過某一間房：之後走到認不出來的檔是「別的檔借房間的函式」，不算（跟整支檔往上找一樣）
  const push = (f, n, past = false) => { const k = f + "\n" + n + (past ? "\n房" : ""); if (!seen.has(k)) { seen.add(k); queue.push([f, n, past]); } };
  // 「表名.鍵」：表很大、很多檔在拿，可是各用各的句子。只看提到這個鍵的地方；改到的鍵全部沒人提到（鍵是拼出來的）＝整張表算。有的有、有的沒有：靠那一區固定的房間和每天那次
  const hit = new Set();
  for (const n of names) {
    const [table, key] = n.split(".");
    let found = false;
    if (key) for (const g of files) {
      if (g === file || skip(g) || g.endsWith(".json")) continue;
      const re = new RegExp(`(?<![\\w$])${key}(?![\\w$])`);
      for (const b of of(g).B) if (!b.skip && re.test(b.text)) { found = true; if (!b.names) whole.add(g); else b.names.forEach(x => push(g, x)); if (roomOf(g)) rooms.add(roomOf(g)); }
    }
    if (!key) push(file, table); else if (found) hit.add(table);
  }
  for (const n of names) { const [table, key] = n.split("."); if (key && !hit.has(table)) push(file, table); }
  // f 裡面用到 local 這個名字的地方
  const uses = (f, local, past) => {
    const inRoom = past || !!roomOf(f), all = g => { if (!past) whole.add(g); };
    const re = word(local);
    for (const b of of(f).B) {
      if (b.skip || !re.test(b.text)) continue;
      if (!b.names) all(f); else b.names.filter(x => x !== local).forEach(x => push(f, x, inRoom));
    }
  };
  while (queue.length) {
    const [f, n, past] = queue.shift(), mine = of(f), inRoom = past || !!roomOf(f);
    if (roomOf(f)) rooms.add(roomOf(f));
    uses(f, n, past);
    // 轉出清單（export { a as b }）和宣告上的 export
    const outs = new Set(mine.B.some(b => b.exported && b.names && b.names.includes(n)) ? [n] : []);
    for (const m of mine.code.matchAll(/\bexport\s*\{([^}]*)\}(?!\s*from)/g)) for (const p of m[1].split(",")) { const [a, as] = p.trim().split(/\s+as\s+/); if (a === n) outs.add(as || a); }
    if (!outs.size) continue;
    for (const g of usedBy.get(f) || []) {
      if (skip(g)) continue;
      const code = of(g).code, here = s => path.posix.normalize(`${path.posix.dirname(g)}/${s}`) === f;
      let found = false;
      for (const m of code.matchAll(SPEC)) {
        if (!here(m[3])) continue;
        found = true;
        const [, kind, spec] = m, list = /\{([^}]*)\}/.exec(spec), star = /\*\s*as\s+([\w$]+)/.exec(spec);
        if (kind === "export") { // 轉手
          if (star) { if (!inRoom) whole.add(g); } else if (!list) outs.forEach(o => push(g, o, inRoom));
          else for (const p of list[1].split(",")) { const [a, as] = p.trim().split(/\s+as\s+/); if (outs.has(a)) { push(g, as || a, inRoom); of(g).B.push({ text: "", names: [as || a], exported: true, skip: true }); } }
          continue;
        }
        if (star) { if (outs.size && word(star[1]).test(code)) uses(g, star[1], inRoom); }
        if (list) for (const p of list[1].split(",")) { const [a, as] = p.trim().split(/\s+as\s+/); if (outs.has(a)) uses(g, as || a, inRoom); }
        const def = spec.replace(/\{[^}]*\}|\*\s*as\s+[\w$]+/g, "").replace(/,/g, "").trim();
        if (def && outs.has("default") && !inRoom) whole.add(g);
      }
      // 動態 import、別的寫法認不出來的：有提到名字就整支算
      const dyn = [...code.matchAll(/\bimport\s*\(\s*["'](\.[^"']+)["']/g)].some(m => here(m[1]));
      if (!inRoom && (dyn || !found) && [...outs].some(o => word(o).test(code) || new RegExp(`\\.${o}(?![\\w$])`).test(code))) whole.add(g);
    }
  }
  return { rooms: [...rooms], whole: [...whole] };
}
module.exports = { blank, blocks, namesAt, keysOf, trace };
