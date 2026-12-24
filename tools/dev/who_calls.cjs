// 哪些函式、常數已經沒有人用：從網頁（web/src/core/main.js）和伺服器（functions/index.js）的入口一路走，走不到的列出來（12-24，收舊的地下收藏庫的規則時寫的）。
// 只列出來，不刪。刪之前再搜一次名字：寫在字串裡、存檔裡的名字這支看不出來。
//   node tools/dev/who_calls.cjs shared/coop          那個資料夾（或檔案）：每支檔走不到的、還在用的
//   node tools/dev/who_calls.cjs shared/coop --why     還在用的再印一條路：從哪個入口怎麼走到的
//   node tools/dev/who_calls.cjs startCellar --why     只看一個名字
// 走不到的分兩種：「沒有人叫」「只剩測試、模擬、工具在叫」（後面寫是哪幾支）。
// 怎麼算：看名字，不看型別。同一支檔裡有同名的區域變數，會多算成有人用（寧可少列）。shared/ 的檔載入時沒有副作用，常數要真的有人讀才算；網頁和伺服器的檔，一載入就會跑的那幾行算有人用。
const fs = require("fs"), path = require("path"), acorn = require("acorn");
const ROOT = path.join(__dirname, "..", ".."), ENTRY = ["web/src/core/main.js", "functions/index.js"], OUTSIDE = ["test", "tools"];
const walk = (d, re) => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap(e => (e.name === "node_modules" ? [] : e.isDirectory() ? walk(d + "/" + e.name, re) : re.test(e.name) ? [d + "/" + e.name] : []));
const slash = p => p.split(path.sep).join("/");
// functions/shared/ 是部署前從 shared/ 複製過去的，看原本那份
const target = (from, s) => (/^\.{1,2}\//.test(s) ? slash(path.posix.normalize(path.posix.dirname(from) + "/" + s)).replace(/^functions\/shared\//, "shared/").replace(/\?.*$/, "") : null);

// 一段程式用到哪些名字；「物件.名字」記成兩個，給 import * as 用
function names(node, out = new Set()) {
  const go = (n, key, up) => {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) { n.forEach(x => go(x, key, up)); return; }
    if (typeof n.type !== "string") return;
    if (n.type === "Identifier") { const plain = (up.type === "MemberExpression" && key === "property" && !up.computed) || ((up.type === "Property" || up.type === "PropertyDefinition" || up.type === "MethodDefinition") && key === "key" && !up.computed && !up.shorthand); if (!plain) out.add(n.name); return; }
    if (n.type === "MemberExpression" && !n.computed && n.object.type === "Identifier") out.add(n.object.name + "." + n.property.name);
    if (n.type === "ImportExpression" && n.source.type === "Literal") out.add("import:" + n.source.value);
    for (const k of Object.keys(n)) if (k !== "type" && k !== "start" && k !== "end") go(n[k], k, n);
  };
  go(node, "", {}); return out;
}
const bound = p => (!p ? [] : p.type === "Identifier" ? [p.name] : p.type === "ObjectPattern" ? p.properties.flatMap(x => bound(x.value || x.argument)) : p.type === "ArrayPattern" ? p.elements.flatMap(bound) : p.type === "AssignmentPattern" ? bound(p.left) : p.type === "RestElement" ? bound(p.argument) : []);
// 一支檔 → { decl: 名字 → 用到誰, imp: 名字 → [檔, 原名], exp: 匯出名 → 名字或 [檔, 原名], run: 載入就跑的, load: 會載入哪些檔 }
function read(file, src) {
  const m = { file, decl: {}, imp: {}, exp: {}, star: [], run: new Set(), load: new Set(), line: {} }, lazy = file.startsWith("shared/");
  for (const n of acorn.parse(src, { ecmaVersion: "latest", sourceType: "module", locations: true }).body) {
    if (n.type === "ImportDeclaration") { const t = target(file, n.source.value); if (!t) continue; m.load.add(t); for (const s of n.specifiers) m.imp[s.local.name] = [t, s.type === "ImportNamespaceSpecifier" ? "*" : s.type === "ImportDefaultSpecifier" ? "default" : s.imported.name]; continue; }
    if (n.type === "ExportAllDeclaration") { const t = target(file, n.source.value); if (t) { m.load.add(t); m.star.push(t); } continue; }
    if (n.type === "ExportNamedDeclaration" && !n.declaration) { const t = n.source && target(file, n.source.value); if (t) m.load.add(t); for (const s of n.specifiers) m.exp[s.exported.name] = n.source ? (t ? [t, s.local.name] : null) : s.local.name; continue; }
    const d = /^Export/.test(n.type) ? n.declaration : n;
    if (d.type === "FunctionDeclaration" || d.type === "ClassDeclaration") { const k = d.id ? d.id.name : "default"; m.decl[k] = names(d); m.line[k] = n.loc.start.line; if (n !== d) m.exp[n.type === "ExportDefaultDeclaration" ? "default" : k] = k; continue; }
    if (d.type === "VariableDeclaration") { for (const v of d.declarations) { const u = names(v.init); names(v.id, u); for (const k of bound(v.id)) { m.decl[k] = u; m.line[k] = v.loc.start.line; if (n !== d) m.exp[k] = k; } if (!lazy && v.init && !/^(Literal|ArrowFunctionExpression|FunctionExpression|TemplateLiteral)$/.test(v.init.type)) u.forEach(x => m.run.add(x)); } continue; }
    if (n.type === "ExportDefaultDeclaration") { m.decl.default = names(d); m.exp.default = "default"; continue; }
    names(n).forEach(x => m.run.add(x));
  }
  return m;
}
// files：{ 檔: 內容 }；entry：入口檔（匯出的全部算有人用）。回傳 { live: Map「檔#名字」→ 從誰走到的, mods }
function reach(files, entry) {
  const mods = {}, live = new Map(), seen = new Set(), todo = []; for (const [f, s] of Object.entries(files)) mods[f] = read(f, s);
  const find = (f, name, hop = 0) => { const m = mods[f]; if (!m || hop > 9) return null; const e = m.exp[name]; if (Array.isArray(e)) return find(e[0], e[1], hop + 1); if (typeof e === "string") return m.decl[e] ? [f, e] : m.imp[e] ? find(m.imp[e][0], m.imp[e][1], hop + 1) : null; for (const s of m.star) { const r = find(s, name, hop + 1); if (r) return r; } return null; };
  const hit = (at, from) => { if (at && !live.has(at[0] + "#" + at[1])) { live.set(at[0] + "#" + at[1], from); todo.push(at); } };
  const all = (f, from) => { const m = mods[f]; if (!m) return; load(f, from); Object.keys(m.exp).forEach(k => hit(find(f, k), from)); m.star.forEach(s => all(s, from)); };
  const use = (m, set, from) => set.forEach(x => {
    if (x.startsWith("import:")) { const t = target(m.file, x.slice(7)); if (t) all(t, from); return; }
    const [a, b] = x.split("."), i = m.imp[a]; if (b) { if (i && i[1] === "*") hit(find(i[0], b), from); return; }
    if (m.decl[a]) hit([m.file, a], from); else if (i) { if (i[1] === "*") { if (![...set].some(y => y.startsWith(a + "."))) all(i[0], from); } else hit(find(i[0], i[1]), from); }
  });
  function load(f, from) { const m = mods[f]; if (!m || seen.has(f)) return; seen.add(f); m.load.forEach(t => load(t, f)); use(m, m.run, f + "（載入就跑）"); }
  for (const e of entry) all(e, "入口");
  while (todo.length) { const [f, k] = todo.pop(); load(f, k); use(mods[f], mods[f].decl[k], f + "#" + k); }
  return { live, mods, seen };
}
const code = () => Object.fromEntries([...walk("shared", /\.js$/), ...walk("web/src", /\.js$/), ...walk("functions", /\.js$/).filter(f => !f.startsWith("functions/shared/"))].map(f => [f, fs.readFileSync(path.join(ROOT, f), "utf8")]));
function main(a) {
  const want = a.find(x => !x.startsWith("--")), why = a.includes("--why"); if (!want) { console.log("要給資料夾、檔案或名字，例如 shared/coop"); return 1; }
  const files = code(), { live, mods, seen } = reach(files, ENTRY), out = OUTSIDE.flatMap(d => walk(d, /\.(cjs|js|mjs)$/)).map(f => [f, fs.readFileSync(path.join(ROOT, f), "utf8")]);
  const isPath = want.includes("/"), pick = Object.values(mods).filter(m => !isPath || m.file === want || m.file.startsWith(want.replace(/\/$/, "") + "/")); let n = 0;
  const road = k => { const l = [k]; for (let x = live.get(k); x && l.length < 12; x = live.get(x)) l.push(x); return l.join(" ← "); };
  for (const m of pick) {
    const keys = Object.keys(m.decl).filter(k => isPath || k === want); if (!keys.length) continue; const dead = keys.filter(k => !live.has(m.file + "#" + k)), ok = keys.filter(k => live.has(m.file + "#" + k)); n++;
    console.log(`\n${m.file}${seen.has(m.file) ? "" : "（整支沒有人載入）"}：走不到 ${dead.length}、還在用 ${ok.length}`);
    for (const k of dead) { const who = out.filter(([, s]) => new RegExp("\\b" + k.replace(/\$/g, "\\$") + "\\b").test(s)).map(([f]) => f); console.log(`  ✗ ${k}（第 ${m.line[k]} 行）${who.length ? "只剩：" + who.join("、") : "沒有人叫"}`); }
    if (ok.length) console.log(why ? ok.map(k => "  ✓ " + road(m.file + "#" + k)).join("\n") : "  ✓ 還在用：" + ok.join("、"));
  }
  if (!n) console.log("找不到：" + want); return n ? 0 : 1;
}
module.exports = { read, reach, code, ENTRY };
if (require.main === module) process.exit(main(process.argv.slice(2)));
