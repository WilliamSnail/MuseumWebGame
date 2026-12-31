// 讀「還沒做完的事」只有這一份（決定 0302）：docs/未來更新.md，加上每組一份的 docs/進度/<組>.md（組名看檔名）。
//   沒有 docs/進度/ 的時候，讀到的字跟直接讀 docs/未來更新.md 一模一樣
// 誰在用：road_due、road_match、team、new_worktree、log_proof、doc_shape、plan_index、merge_main 和幾支只要認得檔名的
// 用法：node tools/dev/road_read.cjs              印每一項在哪裡、誰的
//       node tools/dev/road_read.cjs --move 組    把那一組的行搬進 docs/進度/<組>.md（逐行對過，少一行多一行就不寫）
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync } = require("./child.cjs");
const ROOT = path.join(__dirname, "..", ".."), ROAD = "docs/未來更新.md", DIR = "docs/進度";
const PARTS = ["現況", "要做的", "等翊文決定", "上線後要看的"];
const isGroupFile = f => /^docs\/進度\/(?!README\.md$)[^/]+\.md$/.test(f);
const isRoad = f => f === ROAD || isGroupFile(f);
const fileOf = group => `${DIR}/${group}.md`, groupOf = f => (isGroupFile(f) ? path.posix.basename(f, ".md") : "");

// → [{ file, group, text }]：路線圖在前。ref 有給就讀那個版本（git show），root 給別的工作副本就讀那一份
function read(root = ROOT, ref = "") {
  const git = a => String(execFileSync("git", ["-c", "core.quotepath=false", ...a], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "pipe"] }));
  let list = [];
  if (ref) list = git(["ls-tree", "--name-only", ref, "--", DIR + "/"]).split("\n");
  else if (fs.existsSync(path.join(root, DIR))) list = fs.readdirSync(path.join(root, DIR)).map(n => `${DIR}/${n}`);
  return [ROAD, ...list.filter(isGroupFile).sort()].map(file => ({ file, group: groupOf(file), text: ref ? git(["show", `${ref}:${file}`]) : fs.readFileSync(path.join(root, file), "utf8") }));
}
const join = files => files.map(f => f.text).join("\n");
const text = (root, ref) => join(read(root, ref));
// 併起來那份的第 n 行，原本是哪個檔第幾行
function locate(files, n) {
  for (const f of files) { const len = f.text.split("\n").length; if (n <= len) return `${f.file}:${n}`; n -= len; }
  return `${ROAD}:${n}`;
}
// 「翊文・程式設計2（自己做：…）、美術統籌」→ ["程式設計2", "美術統籌"]
const owners = who => String(who || "").replace(/（[^（）]*）/g, "").split(/[、，]|或/).map(s => s.split("・").pop().trim().replace(/^主 ?session$/, "總 session")).filter(Boolean);
const field = (line, name) => ((new RegExp(`｜\\s*${name}\\s*([^｜\\r]*)`).exec(line) || [])[1] || "").trim();

function items(root, ref, files = read(root, ref)) {
  const out = [];
  for (const { file, group, text: t } of files) {
    let sec = "", parent = "";
    t.split(/\r?\n/).forEach((line, i) => {
      if (/^#/.test(line)) { sec = line; parent = ""; return; }
      const m = /^(\s*)- (⬜|🔶|⏳|✅)\s*(.*)$/u.exec(line); if (!m) return;
      const own = field(line, "誰"); if (!m[1]) parent = own;
      const who = own || parent || group, bold = /\*\*(.+?)\*\*/.exec(m[3]), issue = /(?:Issue\s*#?|issues\/)\s*(\d+)/i.exec(line);
      out.push({ file, n: i + 1, sec, mark: m[2], title: (bold ? bold[1] : m[3].split("｜")[0]).split("`").join(""), who, group: group || (owners(who).length === 1 ? owners(who)[0] : ""),
        wait: field(line, "等"), date: field(line, "日期") || field(line, "到期"), help: field(line, "幫忙"), branch: (/分支 `([^`]+)`/.exec(line) || [])[1] || "", issue: issue ? +issue[1] : 0, line });
    });
  }
  return out;
}

// 一項只能在一份（決定 0302）：兩個檔的同一類段落有一樣的題目、或同一個分支就擋（「正在做」和「上線後要看」題目一樣是兩件事）。路線圖那邊的多半是舊分支併 main 帶回來的
const bare = t => String(t).replace(/[^\p{L}\p{N}]/gu, "");
function dupes(files) {
  const seen = new Map(), out = [];
  for (const x of items(null, "", files).filter(x => x.mark !== "✅")) {
    const keys = [bare(x.title).length >= 6 ? `題目 ${sectionFor(x.sec)} ${bare(x.title)}` : "", x.branch ? "分支 " + x.branch : ""].filter(Boolean);
    const was = keys.map(k => seen.get(k)).find(y => y && y.file !== x.file);
    if (was) {
      const [a, b] = was.file === ROAD ? [was, x] : x.file === ROAD ? [x, was] : [null, null];
      out.push(a ? `${a.file}:${a.n}：這一項已經在 ${b.file}:${b.n}（搬走了）。刪掉路線圖這行；要改就改進度檔那行：${a.title.slice(0, 30)}` : `${x.file}:${x.n}：跟 ${was.file}:${was.n} 是同一項，只留一份：${x.title.slice(0, 30)}`);
    }
    for (const k of keys) if (!seen.has(k)) seen.set(k, x);
  }
  return out;
}

// npm run team 的總表：有 docs/進度/ 才印。due：(這一份) → 到期的幾項
function summary(files, due) {
  const groups = files.filter(f => f.group); if (!groups.length) return "";
  const all = items(null, "", files);
  const rows = groups.map(f => {
    const mine = all.filter(x => x.file === f.file), now = (f.text.split(/^## [^\n]*現況[^\n]*$/m)[1] || "").split(/^## /m)[0].split("\n").map(l => l.replace(/^\s*- /, "").trim()).find(Boolean) || "（沒寫）";
    return `  ${f.group}｜在做 ${mine.filter(x => x.mark === "🔶").length}・等人 ${mine.filter(x => x.mark === "⏳").length}・過期 ${due(f)}｜${[...now].slice(0, 50).join("")}`;
  });
  const ask = all.filter(x => /等翊文決定/.test(x.sec));
  return ["各組進度：", ...rows, ...(ask.length ? ["等翊文決定：", ...ask.map(x => `  ・${[...x.title].slice(0, 40).join("")}`)] : [])].join("\n");
}

const sectionFor = heading => (/等翊文/.test(heading) ? "等翊文決定" : /上線後|確認/.test(heading) ? "上線後要看的" : "要做的");
const template = group => [`# ${group}`, "", ...PARTS.flatMap(p => [`## ${p}`, ""])].join("\n");
// 加到那一段的最後面（沒有那一段就在檔尾開一段）
function addTo(text, part, block) {
  const L = text.replace(/\n*$/, "").split("\n");
  let i = L.findIndex(l => l.trim() === `## ${part}`); if (i < 0) { L.push("", `## ${part}`); i = L.length - 1; }
  let end = i + 1; while (end < L.length && !/^## /.test(L[end])) end++;
  while (end > i + 1 && !L[end - 1].trim()) end--;
  L.splice(end, 0, ...(end === i + 1 ? [""] : []), ...block, ...(end < L.length && L[end].trim() ? [""] : []));
  return L.join("\n") + "\n";
}
const body = t => t.split(/\r?\n/).filter(l => l.trim() && !/^#/.test(l));
// 搬之前和搬之後，內容行一行不多、一行不少
function sameLines(before, after) {
  const bag = l => l.flatMap(body).sort().join("\n");
  return bag(before) === bag(after);
}
// 純函式 → { road, file, moved, unsure: [沒搬、要人指定的行] }。一項連底下的小項一起搬；寫兩組以上、沒寫誰的、小項寫別組的不猜
function move(road, group, groupText = "") {
  const eol = road.includes("\r\n") ? "\r\n" : "\n", L = road.split(eol), keep = [], unsure = [];
  let file = (groupText || template(group)).split("\r\n").join("\n"), head = "", moved = 0;
  for (let i = 0; i < L.length; i++) {
    const l = L[i]; if (/^## /.test(l)) head = l;
    if (!/^- (⬜|🔶|⏳)/u.test(l)) { keep.push(l); continue; }
    let j = i + 1; while (j < L.length && /^\s+\S/.test(L[j])) j++;
    const block = L.slice(i, j), own = owners(field(l, "誰")), kids = block.slice(1).map(x => owners(field(x, "誰"))).filter(x => x.length);
    const others = kids.some(k => k.length !== 1 || k[0] !== group);
    if (own.length === 1 && own[0] === group && !others) { file = addTo(file, sectionFor(head), block); moved++; }
    else { keep.push(...block); if (own.length !== 1 || own[0] === group || kids.some(k => k.includes(group))) unsure.push(l.trim()); }
    i = j - 1;
  }
  return { road: keep.join(eol), file: file.split("\n").join(eol), moved, unsure };
}

module.exports = { ROAD, DIR, PARTS, isRoad, isGroupFile, fileOf, groupOf, read, join, text, locate, owners, field, items, dupes, summary, move, sameLines, addTo };

if (require.main === module) {
  const i = process.argv.indexOf("--move");
  if (i < 0) { for (const x of items(ROOT)) console.log(`${x.file}:${x.n}　${x.mark}　${x.group || x.who || "沒寫誰"}　${x.title.slice(0, 40)}`); process.exit(0); }
  const group = process.argv[i + 1];
  if (!group || /^--|[\\/.]/.test(group)) { console.log("寫法：node tools/dev/road_read.cjs --move 組名"); process.exit(2); }
  const at = f => path.join(ROOT, f), old = f => (fs.existsSync(at(f)) ? fs.readFileSync(at(f), "utf8") : "");
  const road = old(ROAD), had = old(fileOf(group)), r = move(road, group, had);
  if (!sameLines([road, had], [r.road, r.file])) { console.log("✗ 搬完對不起來（多了或少了行），沒有寫檔"); process.exit(1); }
  if (r.moved) { fs.mkdirSync(at(DIR), { recursive: true }); fs.writeFileSync(at(fileOf(group)), r.file); fs.writeFileSync(at(ROAD), r.road); }
  console.log(`搬了 ${r.moved} 項到 ${fileOf(group)}`);
  if (r.unsure.length) console.log("這些沒搬，要指定（寫兩組以上、沒寫組，或小項是別組的）：\n" + r.unsure.map(l => "  " + l.slice(0, 80)).join("\n"));
}
