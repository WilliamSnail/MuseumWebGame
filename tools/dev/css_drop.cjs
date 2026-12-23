// ================================================================
//  畫面重做以後，把舊樣式裡提到某些 class 的規則拿掉（12-23 展廳重排時寫的：舊樣式散在 13 支檔，手刪會漏、也容易刪到別間共用的）。
//    node tools/dev/css_drop.cjs --class hall-onescreen,ped-slot,tg-* --keep hall-plate --dry
//  --class 要拿掉的 class，逗號分開，結尾 * 是「這個開頭的都算」；--keep 例外；--dry 只看不改；--sure 看過了，程式裡那個字不是 class，照刪；後面可以接檔名，沒接就是 web/src/css 全部。
//  一條規則有好幾個選擇器：只拿掉提到的那幾個，別的留著（:is(…) 裡面也一樣）；拿光了整條刪，@media 空了也刪。註解不動。
//  先跑 --dry 看清單，再確認 class 真的沒有程式在用（它會自己找 web/src 的 .js，還在用的先列出來、不刪）。
// ================================================================
const fs = require("fs"), path = require("path"), postcss = require("postcss");
const ROOT = path.join(__dirname, "..", "..");
const walk = (d, ext) => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name), ext) : e.name.endsWith(ext) ? [path.join(d, e.name)] : []);
const matcher = list => { const L = list.map(x => x.endsWith("*") ? x.slice(0, -1) : x + "$"); return n => L.some(x => x.endsWith("$") ? n === x.slice(0, -1) : n.startsWith(x)); };
const classesOf = s => [...s.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map(m => m[1]);

// 逗號分開，括號裡的不算
function split(s) { const out = []; let d = 0, cur = ""; for (const c of s) { if (c === "(" || c === "[") d++; if (c === ")" || c === "]") d--; if (c === "," && !d) { out.push(cur); cur = ""; } else cur += c; } out.push(cur); return out.map(x => x.trim()).filter(Boolean); }
// 一個選擇器：:is(a, b) 裡面死掉的先拿掉；整個都死了回傳 null。:not(.死的) 永遠成立，拿掉那一段就好
function clean(sel, dead) {
  let s = "", i = 0;
  while (i < sel.length) {
    const m = /^:(is|where|not|has)\(/.exec(sel.slice(i));
    if (!m) { s += sel[i++]; continue; }
    let d = 1, j = i + m[0].length; while (d && j < sel.length) { if (sel[j] === "(") d++; if (sel[j] === ")") d--; j++; }
    const kept = split(sel.slice(i + m[0].length, j - 1)).map(x => clean(x, dead)).filter(Boolean);
    if (kept.length) s += `:${m[1]}(${kept.join(", ")})`; else if (m[1] !== "not") return null;
    i = j;
  }
  return classesOf(s.replace(/:not\([^)]*\)/g, "")).some(dead) ? null : s.trim() || null;
}
function drop(css, dead) {
  const root = postcss.parse(css), gone = [];
  root.walkRules(r => {
    if (r.parent.type === "atrule" && /keyframes$/.test(r.parent.name)) return;
    const all = split(r.selector), kept = all.map(x => clean(x, dead)).filter(Boolean);
    if (kept.length === all.length && kept.every((x, i) => x === all[i])) return;
    gone.push(kept.length ? `改 ${r.selector.replace(/\s+/g, " ").slice(0, 90)}` : `刪 ${r.selector.replace(/\s+/g, " ").slice(0, 90)}`);
    if (!kept.length) r.remove(); else r.selector = kept.join(", ");
  });
  for (let again = true; again;) { again = false; root.walkAtRules(/^(media|supports|container)$/, a => { if (a.nodes && !a.nodes.length) { a.remove(); again = true; } }); }
  return { css: root.toString(), gone };
}
module.exports = { drop, matcher };

if (require.main === module) {
  const A = process.argv.slice(2), opt = n => { const i = A.indexOf(n); return i < 0 ? [] : A[i + 1].split(",").filter(Boolean); };
  const want = matcher(opt("--class")), sure = matcher(opt("--sure")), keep = matcher(opt("--keep")), dry = A.includes("--dry");
  if (!opt("--class").length) { console.error("要給 --class，看檔頭的用法"); process.exit(1); }
  const files = A.filter(a => a.endsWith(".css")).map(f => path.resolve(f));
  const list = files.length ? files : walk(path.join(ROOT, "web/src/css"), ".css");
  const js = walk(path.join(ROOT, "web/src"), ".js").map(f => [path.relative(ROOT, f), fs.readFileSync(f, "utf8").split("\n").map(l => l.replace(/^\s*\/\/.*$/, "")).join("\n")]);
  const names = new Set(list.flatMap(f => classesOf(postcss.parse(fs.readFileSync(f, "utf8")).nodes.length ? fs.readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/url\([^)]*\)/g, "") : "")).filter(n => want(n) && !keep(n)));
  const used = [...names].map(n => [n, js.find(([, s]) => new RegExp(`["'\`\\s]\\.?${n}(?![\\w-])`).test(s))]).filter(x => x[1] && !sure(x[0]));
  used.forEach(([n, [f]]) => console.log(`還在用，不刪：.${n}（${f}）`));
  const alive = new Set(used.map(x => x[0])), dead = n => want(n) && !keep(n) && !alive.has(n);
  let total = 0;
  for (const f of list) {
    const r = drop(fs.readFileSync(f, "utf8"), dead);
    if (!r.gone.length) continue;
    total += r.gone.length;
    console.log(`${path.relative(ROOT, f).split("\\").join("/")}：${r.gone.length} 條`);
    if (dry) r.gone.forEach(g => console.log("  " + g)); else fs.writeFileSync(f, r.css);
  }
  console.log(`${dry ? "會動" : "動了"} ${total} 條`);
}
