// 換掉一個畫面以後，舊的那份還留著（開關關掉要能退回去），兩邊會漏接：檢查退役的程式跟活的程式之間的線（翊文 12-22：「這要每次更改才不會一直遺漏」）。npm test 會跑。
//   在舊的程式前後各寫一行註解：
//     // @retired 名字 到期 2027-01-31 原因           ……這段（整支檔就寫在檔頭，不寫 end）
//     // @retired-end
//   名字一樣的算同一批。要放過的，寫在同一支檔裡：// @retired-ok 掛勾名 原因
//   擋兩種：
//     甲、功能只剩退役的在用：活的程式登記了 ADDONS.x／PANELS.x，讀它的全在退役的程式裡（12-22：號碼機、牌子、招領單換成新的地下以後不見了）
//     乙、活的畫面還在叫退役的：讀 ADDONS.x 的是活的，登記它的全在退役的程式裡（12-22：大廳「邀旅客」還開得到舊的一起下去）
//     丙、玩家看得到的字還是舊的（WORDS）：換掉的說法不准再出現在活的程式的字串裡
//     丁、開關已經打開了，說明還寫「玩家看不到」（FLAGS）：掃 docs/、content/、tools/ 的說明和程式註解
//     戊、靠人記的（SYNC）：註解寫「要跟著改」「抄一份」，同一行或上下一行要寫哪支測試會擋（test/…、tools/check/…）；能合成一份就合成一份
//     己、文件裡的舊說法（old_words.json，12-23）：有新的決定時，doc:new 會問「哪些說法不能再出現」，記在那份；操作、規則這類照著做的文件還寫著就擋。
//        那一行有寫新的決定編號，或寫明「不做、停用、以前」就放過。
//   到期了還沒收掉：提醒，不擋。
// 換掉一套玩法、打開一個開關的時候：標退役、加 WORDS、加 FLAGS，三件一起做。
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", ".."), HOOK = /\b(ADDONS|PANELS)\.([A-Za-z_]\w*)/g;

const WORDS = [
  { re: /心情相剋|第壹次打贏|打贏了才|帶\s*[3三]\s*隻佩佩|姿勢是站位/, why: "舊的地下玩法（決定 0207）。新的說明只寫在 shared/cellar/board_text.js 的 CELLAR_HOW，佩佩會什麼讀 crew.js 的 crewPartFx" },
  { re: /差[壹一]畫/, why: "換成佩佩賽跑了（決定 0265）" },
];
// 改掉的旅客名字：遊戲內容和程式裡（連 JSON、註解、公告）都不准再寫。每日排程照著舊的寫會被擋在這裡
const NAMES = [
  { re: /傑哥|阿傑/, why: "他改名叫杰哥、阿杰（翊文 12-26）" },
];
const NAMED = /^(content|web\/src|shared|functions)\/.*\.(json|js|cjs|md)$/;
// 公告那一句「傑哥改名叫杰哥」本身要寫舊名字，放過；畫面假資料裡的假館友 "阿傑" 不是他
function checkNames(files) {
  const bad = [];
  for (const [f, t] of Object.entries(files)) if (NAMED.test(f)) t.split("\n").forEach((l, i) => { if (!l.includes("改名叫杰哥")) for (const n of NAMES) { const m = n.re.exec(f.startsWith("web/src/core/mock/") ? l.replace(/"阿傑"/g, "") : l); if (m) bad.push(`${f}:${i + 1}：「${m[0]}」：${n.why}`); } });
  return bad;
}
const FLAGS = [
  { name: "佩佩賽跑", on: NUM => NUM.casino.race.on, re: /賽跑(還沒上線|還沒開放|尚未開放|沒上線以前)/ },
];
const SYNC = /(要|得|記得)(跟著|[壹一]起)改|抄[壹一]份|兩邊都要改|這裡也要改|那邊也要改/, GUARD = /test\/|tools\/check\/|npm test/;
const DOC_SKIP = /維護日誌|docs\/素材\/README|docs\/決定\/|docs\/規劃\/舊的\/|未來更新\.md|docs\/進度\/|content\/(weeks|notices|story)\/|tools\/check\/retired|test\//; // 歷史、待辦（還沒做的事本來就寫在那）

// files：{ 檔: 內容 } → { bad: [], warn: [], zones: 幾段 }
function check(files, today, o = {}) {
  const bad = [], warn = [], set = {}, get = {}, ok = {}, due = {}; let zones = 0;
  for (const [f, src] of Object.entries(files)) {
    let zone = null;
    src.split("\n").forEach((line, i) => {
      const at = `${f}:${i + 1}`, m = /\/\/ @retired (\S+) 到期 (\d{4}-\d\d-\d\d) (\S.*)$/.exec(line), k = /\/\/ @retired-ok (\w+) (\S.*)$/.exec(line);
      if (m) { if (zone) bad.push(`${at}：上一段退役「${zone}」還沒寫 // @retired-end`); zone = m[1]; zones++; if (!due[zone] || m[2] > due[zone]) due[zone] = m[2]; return; }
      if (/\/\/ @retired-end/.test(line)) { if (!zone) bad.push(`${at}：多了一個 // @retired-end`); zone = null; return; }
      if (k) { ok[k[1]] = { at, used: false }; return; }
      if (/\/\/ @retired(?!-)/.test(line)) { bad.push(`${at}：寫法是「// @retired 名字 到期 年-月-日 原因」`); return; }
      if (o.sync !== false && !zone && SYNC.test(line) && /\/\//.test(line) && !/notices/.test(f) && ![i - 1, i, i + 1].some(n => GUARD.test((src.split("\n")[n] || "")))) bad.push(`${at}：靠人記的同步（${SYNC.exec(line)[0]}）：合成一份，或加一支測試，把測試的路徑寫在這行`);
      const text = line.replace(/^\s*(\/\/|\*).*$/, "").replace(/\s\/\/ .*$/, ""); if (!zone && !/notices_data/.test(f)) for (const w of o.words || WORDS) if (w.re.test(text)) bad.push(`${at}：「${w.re.exec(text)[0]}」是${w.why}`);
      const code = line.replace(/^\s*(\/\/|\*).*$/, "").replace(/\s\/\/ .*$/, ""); let h; HOOK.lastIndex = 0;
      while ((h = HOOK.exec(code))) { const name = h[2], rest = code.slice(HOOK.lastIndex), w = /^\s*=(?!=)/.test(rest); (w ? set : get)[name] = ((w ? set : get)[name] || []).concat({ at, zone }); }
    });
  }
  for (const name of new Set(Object.keys(set).concat(Object.keys(get)))) {
    const s = set[name] || [], g = get[name] || [], live = l => l.filter(x => !x.zone), miss = t => { if (ok[name]) ok[name].used = true; else bad.push(t); };
    if (live(s).length && g.length && !live(g).length) miss(`${name}：登記在 ${live(s)[0].at}，但只剩退役的「${g[0].zone}」在用（${g[0].at}）→ 接到新的畫面，或跟著退役`);
    if (live(g).length && s.length && !live(s).length) miss(`${name}：${live(g)[0].at} 還在叫，但它只登記在退役的「${s[0].zone}」（${s[0].at}）→ 新的畫面登記一個，或拿掉這個入口`);
  }
  for (const [name, x] of Object.entries(ok)) if (!x.used) bad.push(`${x.at}：@retired-ok ${name} 已經不用放過了，刪掉這行`);
  for (const [z, d] of Object.entries(due)) if (today && d < today) warn.push(`退役「${z}」${d} 到期了：確認不用退回去，就把那幾段刪掉`);
  for (const [f, src] of Object.entries(o.docs || {})) if (!DOC_SKIP.test(f)) src.split("\n").forEach((line, i) => { if (/@retired|星盤鎖|銅門|ui\.crate/.test(line)) return; for (const g of o.flags || []) { const m = g.re.exec(line); if (m) bad.push(`${f}:${i + 1}：「${m[0].slice(0, 40)}」：${g.name} 已經打開了，改成現在的樣子`); } });
  return { bad, warn, zones };
}
// 照著做的文件：這些寫錯了，下一個人就做錯。規劃、日誌、決定是歷史，不查
const GUIDE = /^(AGENTS|README)\.md$|^docs\/(操作|規則)\/|^docs\/README\.md$|^content\/(README|schedule\/)|^tools\/.*\.md$/, GUIDE_SKIP = /改名對照|檔案表|檢查紀錄|資料統整|\.json$/, SAID = /不做|不用|不再|停用|拿掉|以前|舊的|原本/;
function checkWords(docs, list) {
  const bad = [], words = list.map(w => ({ ...w, re: new RegExp(w.word) }));
  for (const [f, t] of Object.entries(docs)) if (GUIDE.test(f) && !GUIDE_SKIP.test(f)) t.split("\n").forEach((l, i) => { for (const w of words) { const m = w.re.exec(l); if (m && !SAID.test(l) && !l.includes(w.decision)) bad.push(`${f}:${i + 1}：還寫著「${m[0]}」：${w.why}（決定 ${w.decision}）`); } });
  return bad;
}
const oldWords = () => JSON.parse(fs.readFileSync(path.join(__dirname, "old_words.json"), "utf8"));
// 說明和註解：{ 檔: 內容 }
function readDocs(list) { return Object.fromEntries(list.filter(f => /\.(md|js|cjs)$/.test(f) && /^(docs|content|tools|web\/src|shared|functions|README|AGENTS)/.test(f) && !DOC_SKIP.test(f)).map(f => [f, fs.readFileSync(path.join(ROOT, f), "utf8")])); }
function readAll(dir, out) {
  if (!dir) { const o = {}; ["web/src", "shared"].forEach(d => readAll(path.join(ROOT, d), o)); return o; }
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) readAll(p, out); else if (e.name.endsWith(".js")) out[path.relative(ROOT, p).split(path.sep).join("/")] = fs.readFileSync(p, "utf8"); }
  return out;
}
module.exports = { check, checkNames, NAMED, readAll, readDocs, checkWords, oldWords, GUIDE, GUIDE_SKIP, WORDS, FLAGS };
if (require.main === module) {
  const { spawnSync } = require("../dev/child.cjs"), { load } = require("../../test/load_shared.cjs"), NUM = load().NUM;
  const list = spawnSync("git", ["-c", "core.quotepath=off", "ls-files", "-z", "--cached", "--others", "--exclude-standard"], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 }).stdout.split("\0").filter(f => f && fs.existsSync(path.join(ROOT, f)));
  const r = check(readAll(), new Date().toISOString().slice(0, 10), { docs: readDocs(list), flags: FLAGS.filter(g => g.on(NUM)) }); r.bad.push(...checkWords(readDocs(list), oldWords()), ...checkNames(Object.fromEntries(list.filter(f => NAMED.test(f)).map(f => [f, fs.readFileSync(path.join(ROOT, f), "utf8")])))); r.warn.forEach(x => console.log("提醒：" + x)); r.bad.forEach(x => console.log("✗ " + x));
  console.log(r.bad.length ? `退役的程式：${r.bad.length} 條線沒接好` : `退役的程式：${r.zones} 段，跟活的程式都對得上`); process.exit(r.bad.length ? 1 : 0);
}
