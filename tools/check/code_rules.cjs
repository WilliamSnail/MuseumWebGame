// 用字、寫法的檢查：程式的規矩（11-20，翊文：「把約束寫進程式碼，不是文件」）。npm test 會跑，違規就失敗。
// 以前這些規矩只寫在 AGENTS.md，AI 看過也會漏；現在寫成檢查，漏了 CI 就紅。
//   1. shared/ 是純函式：不准 Math.random、new Date()（現在）、Date.now、document、window、localStorage、sessionStorage。
//      亂數走 RNG()、今天走 todayStr()、現在走 nowMs()（shared/core/logic_base.js）。有參數的 new Date(ms)／new Date(Date.UTC(…)) 是日期算術，不擋。
//   2. web/src/css 的 infinite：只准白名單裡的（氣氛動畫，45 秒沒操作 web/src/core/rest.js 會停）。提醒用的閃爍閃 3 下就停，不寫 infinite。
//   3. .replace("字串", "字串")（第二個參數是字串）：`$$`、`$&` 會被當成特殊符號，改用函式 .replace("a", () => "b")、split/join。web/src、shared、tools、functions。
//   4. 畫面文字用「壹」：只看這次新加的行（git diff），出現「一個、一天、一次、一張、一起…」就報；舊的不擋。
//   5. 名字只放一處：改過名的餐車品項、交代人、還款專員的職稱，舊名不准再出現在現役的程式和說明（維護 RENAMES）。
//   6. 錢的漲跌顏色（11-21 翊文：照台股，賺漲＝紅、賠跌＝綠）：css 裡 .up／.down／.k-win／.k-lose 這類選擇器不准寫死色碼，要用 var(--money-up)／var(--money-down)（ui.css）；不是錢的（技能成長、頭條預告…）寫進 MONEY_ALLOW 並說原因。
//   7. 開外部程式不跳視窗（11-21 翊文：「為什麼我的 Windows CMD 視窗會跳出來一下再不見」）：tools/、test/ 不准直接 require("child_process")，
//      一律用 tools/dev/child.cjs（預設 windowsHide: true）。
//   8. 開發用的程式只在 npm run dev 載入（11-21 Yuga：qa_hooks.js 的 window.__qa 不能進 dist/）：web/src/core/ 的 DEV_ONLY 檔，只有 main.js 能 import，而且那一行要有 import.meta.env.DEV 或 debugScreen（它本身就是 DEV 才為真）；dist/ 已經打包過的話，裡面不准有 __qa。
//   9. 小框上面開的視窗要蓋得住（11-22 PR 1041：送佩佩的選擇視窗 z 8800 開在「這裡現在」小框 z 9100 後面，按了沒反應）：.mini-layer.sp-top 有 z-index 的話，
//      web/src/css 裡要有 `.mini-layer.sp-top ~ .nb-layer` 的規則，z-index 比它大。
//  12. 測試不寫真的 functions/shared/（12-01：幾支測試同時清空、重建它，fn_hash 讀到一半檔不見，ship 連兩次失敗）：test/ 裡不准直接跑 copy_shared、
//      不准呼叫沒給資料夾的 fnHash()、不准用 functions/shared 的路徑；要打包結果用 test/tmp_dir.cjs 的 copyShared()。
//  13. 行尾註解不准吞掉程式（12-05：行尾註解寫在中間，後面那條不然被一起註解掉，外匯排隊失敗的提示整段消失，語法照樣過、上線了）。
//  15. 錢包的欄位一個名字只給一個功能用（12-14：地下撿籌碼和收支紀錄都用 w.cf，撿到籌碼就整個交易失敗）：shared/、functions/ 裡兩個檔都寫 `w.欄位 = {…}`／`[…]` 就報；
//      真的是同一份資料的寫進 WALLET_SHARED 並說原因。
//  16. 莊家不用 JSON 複製（12-15：基金護欄用 JSON 複製莊家試算，藏起來的即時匯率 _fx 被丟掉，經理人買賣美股壹律「匯率沒有更新」）：
//      shared/、functions/ 裡 `JSON.parse(JSON.stringify(house…))`、`(h…)` 就報，改用 copyKeepHidden（shared/core/logic_base.js）。
//  22. 合併留下的衝突記號（12-24）：進 git 的文字檔全部查。
//  23. 新加的樣式不多一種差一點點的顏色（12-24）：只看新加的行。全館都沒用過、又跟現成的顏色變數只差一點點就報，會說換成哪個；要保留寫「色碼略過：原因」。
//  25. 新加的樣式，間距、圓角、按鈕高度只用尺度裡的值（12-24）：規則在 tools/check/ui_scale.cjs；要保留寫「尺度略過：原因」。
//  26. height、min-height 用 100vh，後面要再寫一句 100svh（12-25，iPhone 會多捲 40px）。
//  27. 小卡的寬度只給 --card-w，不寫 width: 94vw 這種（12-25，手機上整張偏右）。別的框真的要寫 → 同一行註解「寬度略過：原因」。
//  28. 同一個物件裡，名字不寫兩次（12-25：新加的提示跟原本的「再擲壹次」都叫 again，後面那個蓋掉前面的，不報錯，卡片寫成別的字，照圖才看到）：shared/、web/src/、functions/。
//  29. 等存檔要有時限（12-25，存檔卡住二十幾秒，按鈕一直沒反應）：web/src 不寫 NET.flush()，用 NET.saved(ms) 或 needSaved(NET)（web/src/core/save_wait.js）。
//      沒有人在等的（只是送出去）→ 同一行註解「存檔略過：原因」。
//  30. web/ 不看裝置的「減少動態」（12-27 翊文；11-15 原話：「減少動態我想可以取消了，現在大家不需要這個功能」）：不寫 prefers-reduced-motion，裝置設了的人動畫照演。
// 用法：node tools/check/code_rules.cjs [--base origin/main] [--only 1,2,3,4,5]
//   --base：第 4 項拿哪個版本當基準（CI 用 origin/main）；沒給就自動用 origin/main 和 HEAD 的共同祖先，找不到就跳過第 4 項。
const fs = require("fs"), path = require("path"), { spawnSync } = require("../dev/child.cjs");
const acorn = require("acorn");
const ROOT = path.join(__dirname, "..", "..");

// ---------- 白名單（每一條都要寫原因；新加的要有理由，不是為了讓檢查過） ----------
// 1. shared/ 純函式：「檔案|寫法」→ 原因
const PURE_ALLOW = {
  "shared/core/logic_base.js|Math.random": "RNG 的預設實作（RNG = Math.random）；其他地方一律用 RNG()",
  "shared/core/logic_base.js|Date.now": "nowMs() 的預設時鐘；其他地方一律用 nowMs()",
  "shared/casino/wallet.js|Math.random": "沒傳 rng 時的備援（o.rng ? o.rng() : Math.random()）；測試和伺服器都有傳 rng",
};
// 2. 無限動畫：「css 檔名」→ { names: 動畫名字, why }。全部都被 rest.js 在 45 秒沒操作時停掉。
const INFINITE_ALLOW = {
  "bank_mark.css": { names: ["bank-y-glow", "bank-wait-run"], why: "銀行載入中的標誌和進度線，資料壹到整塊就換掉" },
  "casino.css": { names: ["cas-shake", "slTease", "slRun"], why: "緊張的牌在抖；拉霸機正在轉的時候的燈和線，停了就換成閃幾下的" },
  "fx.css": { names: ["fx-bob"], why: "等你擲骰時骰子輕輕上下浮動" },
  "landscape.css": { names: ["orTurn", "orFade"], why: "「請轉方向」的示意動畫（只在提示畫面）" },
  "mood.css": { names: ["rm-sway", "rm-glowpulse"], why: "大廳的旗幟、房間光暈（被框蓋住時 rest.js 會停）。賭場的不准一直跑（Issue 1893）" },
  "onescreen.css": { names: ["fusion-orb"], why: "融合祭壇的光球" },
  "origin.css": { names: ["idleStir"], why: "續集快出現時蓋著的書會抖，等的時候才有（以前寫在 theme_skin.css）" },
  "theme_skin.css": { names: ["tipsy", "hueSpin", "wiggle", "twinkle", "dkBlink"], why: "收藏品和佩佩的小動作（醉、彩虹、搖、閃星、眼睛眨）" },
  "ui.css": { names: ["wobble", "breathe", "blink", "spin", "shakehand"], why: "低理智的晃動、佩佩呼吸眨眼、轉盤、手抖（bout）" },
  "workshop.css": { names: ["shakehand"], why: "手作坊的選項卡：發作（bout）時手抖，好了就停" },
};
// 5. 改名對照：舊名 → 新名。新名要在 table（CAS_MENU 的品項名／TASK_GIVERS 的名字）裡找得到。改名時加壹行。
const RENAMES = [
  { old: "冰涼麥茶", neu: "冰涼啤酒", table: "CAS_MENU", when: "11-20 餐車三樣飲料改回酒" },
  { old: "珍藏茶", neu: "海軍上將白蘭地", table: "CAS_MENU", when: "11-20 餐車三樣飲料改回酒（舊名：海軍上將珍藏茶）" },
  { old: "葡萄汁", neu: "堂主推薦葡萄酒", table: "CAS_MENU", when: "11-20 餐車三樣飲料改回酒（舊名：堂主推薦葡萄汁）" },
  { old: "財經" + "專員", neu: "還款專員", table: "CAS_ADVISOR", when: "12-07 梁安改叫還款專員，跟理財專員阿利分清楚" },
];

// ---------- 小工具 ----------
function gitFiles() {
  // 還沒 add 的新檔也要查（不然本機過了、commit 之後 CI 才紅，11-20 就發生過）
  const r = spawnSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 });
  return [...new Set(r.stdout.split("\0").filter(Boolean))];
}
const READ = new Map(), defaultRead = f => { if (!READ.has(f)) READ.set(f, fs.readFileSync(path.join(ROOT, f), "utf8")); return READ.get(f); }; // 壹個檔只讀壹次：每條規矩各讀各的時候讀了 9,798 次（12-23）
function parse(src) {
  for (const sourceType of ["module", "script"]) {
    try { return acorn.parse(src, { ecmaVersion: "latest", sourceType, locations: true, allowHashBang: true, allowReturnOutsideFunction: true }); } catch (e) { /* 換另壹種試 */ }
  }
  return null;
}
function walk(n, f) {
  if (!n || typeof n.type !== "string") return;
  f(n);
  for (const k in n) {
    if (k === "loc") continue;
    const v = n[k];
    if (Array.isArray(v)) { for (const x of v) if (x && typeof x.type === "string") walk(x, f); } else if (v && typeof v.type === "string") walk(v, f);
  }
}
const isJs = f => /\.(js|cjs|mjs)$/.test(f);
const isStr = n => n && ((n.type === "Literal" && typeof n.value === "string") || n.type === "TemplateLiteral");

// ---------- 1. shared/ 純函式 ----------
const BROWSER_NAMES = new Set(["document", "window", "localStorage", "sessionStorage"]);
function pureFindings(src) {
  const ast = parse(src), out = [];
  if (!ast) return out;
  walk(ast, n => {
    if (n.type === "MemberExpression" && !n.computed && n.object.type === "Identifier") {
      const o = n.object.name, p = n.property.name;
      if (o === "Math" && p === "random") out.push({ what: "Math.random", line: n.loc.start.line });
      else if (o === "Date" && p === "now") out.push({ what: "Date.now", line: n.loc.start.line });
      else if (BROWSER_NAMES.has(o)) out.push({ what: o, line: n.loc.start.line });
    } else if (n.type === "NewExpression" && n.callee.type === "Identifier" && n.callee.name === "Date" && n.arguments.length === 0) {
      out.push({ what: "new Date()", line: n.loc.start.line });
    }
  });
  return out;
}
const PURE_HINT = { "Math.random": "亂數用 RNG()", "new Date()": "現在用 nowMs()、今天用 todayStr()", "Date.now": "現在用 nowMs()" };
function checkPure(files, read = defaultRead, allow = PURE_ALLOW) {
  const bad = [], used = new Set();
  for (const f of files) {
    if (!/^shared\/.*\.js$/.test(f) || /^shared\/notices_data\.js$/.test(f)) continue;
    for (const x of pureFindings(read(f))) {
      const key = f + "|" + x.what;
      if (allow[key]) { used.add(key); continue; }
      bad.push(`${f}:${x.line}：shared/ 是純函式，不准用 ${x.what}（${PURE_HINT[x.what] || "畫面的事放 web/src，shared/ 不碰 DOM、不碰存檔"}；真的有理由才加進 tools/check/code_rules.cjs 的 PURE_ALLOW）`);
    }
  }
  for (const k of Object.keys(allow)) if (files.includes(k.split("|")[0]) && !used.has(k)) bad.push(`PURE_ALLOW 的「${k}」已經沒有用到了，從 tools/check/code_rules.cjs 拿掉`);
  return bad;
}

// ---------- 2. 無限動畫 ----------
const CSS_WORDS = /^(ease|ease-in|ease-out|ease-in-out|linear|infinite|alternate|alternate-reverse|reverse|normal|both|forwards|backwards|none|running|paused|step-start|step-end)$/;
function infiniteNames(css) {
  const out = [], t = css.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const m of t.matchAll(/animation(-name|-iteration-count)?\s*:\s*([^;}]*)/g)) {
    if (!/infinite/.test(m[2])) continue;
    if (m[1] === "-iteration-count") { out.push("(animation-iteration-count)"); continue; }
    for (const part of m[2].split(/,(?![^()]*\))/)) {
      if (!/infinite/.test(part)) continue;
      out.push(part.trim().split(/\s+/).find(x => /^[a-zA-Z_][\w-]*$/.test(x) && !CSS_WORDS.test(x)) || "(沒名字)");
    }
  }
  return out;
}
function checkInfinite(files, read = defaultRead, allow = INFINITE_ALLOW) {
  const bad = [];
  for (const f of files) {
    const m = f.match(/^web\/src\/css\/(?:.+\/)?([^/]+\.css)$/); // 12-05 起 css 分子資料夾：白名單照檔名
    if (!m) continue;
    const okNames = (allow[m[1]] || {}).names || [];
    for (const name of new Set(infiniteNames(read(f)))) {
      if (!okNames.includes(name)) bad.push(`${f}：動畫 ${name} 用了 infinite（無限循環的動畫會讓手機壹直畫、發熱）。提醒用的閃爍改成閃 3 下就停；氣氛動畫才可以，要加進 tools/check/code_rules.cjs 的 INFINITE_ALLOW 並寫原因`);
    }
  }
  for (const [file, v] of Object.entries(allow)) {
    const f = files.find(x => /^web\/src\/css\//.test(x) && x.endsWith("/" + file)) || "web/src/css/" + file;
    if (!files.includes(f)) { bad.push(`INFINITE_ALLOW 的 ${file} 已經沒有這個檔了，拿掉`); continue; }
    const have = new Set(infiniteNames(read(f)));
    for (const n of v.names) if (!have.has(n)) bad.push(`INFINITE_ALLOW 的 ${file}／${n} 已經沒有 infinite 了，從白名單拿掉`);
  }
  return bad;
}

// ---------- 3. .replace("字串", "字串") ----------
function replaceFindings(src) {
  const ast = parse(src), out = [];
  if (!ast) return out;
  walk(ast, n => {
    if (n.type !== "CallExpression" || n.callee.type !== "MemberExpression" || n.callee.computed || n.callee.property.name !== "replace" || n.arguments.length !== 2) return;
    const [a, b] = n.arguments;
    if (isStr(a) && isStr(b)) out.push({ line: n.loc.start.line, start: b.start });
  });
  return out;
}
function checkReplace(files, read = defaultRead) {
  const bad = [];
  for (const f of files) {
    if (!isJs(f) || !/^(web\/src|shared|tools|functions)\//.test(f) || /^functions\/(shared|node_modules)\//.test(f)) continue;
    for (const x of replaceFindings(read(f))) bad.push(`${f}:${x.line}：.replace(字串, 字串) 的第二個字串裡 $$、$& 會變成別的意思；改成 .replace("a", () => "b") 或 split/join`);
  }
  return bad;
}
// 修正用：第二個參數前面加 () =>（行為不變，只是不再把 $ 當特殊符號）。回傳新的原始碼和改了幾處
function fixReplace(src) {
  const xs = replaceFindings(src).sort((p, q) => q.start - p.start);
  let s = src;
  for (const x of xs) s = s.slice(0, x.start) + "() => " + s.slice(x.start);
  return { src: s, n: xs.length };
}

// ---------- 4. 畫面文字用「壹」（只看新加的行） ----------
const YI_WORDS = "個|天|次|張|起|些|下|點|種|隻|位|半|句|份|件|條|場|把|套|邊|面|樣|直|定";
const YI_RE = new RegExp(`(?<![十二三四五六七八九〇零百千萬壹貳參])一(?:${YI_WORDS})`, "g");
const YI_SKIP = "壹檢查略過"; // 那壹行裡有這幾個字就不查
// 哪些檔的新加行算「畫面文字」。公告（content/notices）不查：公告壹直是用一般的「一」寫的，查了每次上線都紅；帳本（content/story）是內部筆記。
const YI_JSON = /^content\/(weeks|npc|map)\/.*\.json$/;
const YI_JS = /^(shared\/(?:[^/]*\/)*(?:content|text|[a-z_]*_text)\.js|web\/src\/(?!css\/|assets\/).*\.js)$/;
const yiHits = s => [...new Set([...String(s).matchAll(YI_RE)].map(m => m[0]))];
function checkYi(added, read = defaultRead) { // added：Map 檔名 → 新加的行號 Set
  const bad = [];
  for (const [f, lines] of added) {
    const fmt = (ln, ws) => `${f}:${ln}：畫面文字要用「壹」，不是「一」（${ws.join("、")} → ${ws.map(w => w.split("一").join("壹")).join("、")}）；真的要保留就在那壹行加「${YI_SKIP}」`;
    if (YI_JSON.test(f)) {
      const arr = read(f).split("\n");
      for (const ln of [...lines].sort((a, b) => a - b)) { const t = arr[ln - 1] || ""; if (!t.includes(YI_SKIP) && yiHits(t).length) bad.push(fmt(ln, yiHits(t))); }
    } else if (YI_JS.test(f)) {
      const src = read(f), ast = parse(src), arr = src.split("\n");
      if (!ast) continue;
      const seen = new Set();
      const test = (value, loc) => {
        const ws = yiHits(value);
        if (!ws.length) return;
        for (let ln = loc.start.line; ln <= loc.end.line; ln++) {
          if (!lines.has(ln) || seen.has(ln) || (arr[ln - 1] || "").includes(YI_SKIP)) continue;
          seen.add(ln); bad.push(fmt(ln, ws)); break;
        }
      };
      walk(ast, n => {
        if (n.type === "Literal" && typeof n.value === "string") test(n.value, n.loc);
        else if (n.type === "TemplateElement") test(n.value.cooked || n.value.raw, n.loc);
      });
    }
  }
  return bad;
}
const git = args => spawnSync("git", ["-c", "core.quotepath=off", ...args], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 });
function parseDiff(text) { // git diff -U0 → Map 檔名 → Set(新加的行號)
  const m = new Map();
  let file = null;
  for (const l of text.split("\n")) {
    const f = l.match(/^\+\+\+ b\/(.+)$/);
    if (f) { file = f[1]; continue; }
    if (l.startsWith("+++ ")) { file = null; continue; }
    const h = l.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/);
    if (h && file) { const s = +h[1], n = h[2] === undefined ? 1 : +h[2]; if (!m.has(file)) m.set(file, new Set()); for (let i = 0; i < n; i++) m.get(file).add(s + i); }
  }
  return m;
}
function resolveBase(base) {
  if (base) { const r = git(["rev-parse", "--verify", "-q", base + "^{commit}"]); return r.status === 0 ? r.stdout.trim() : null; }
  const o = git(["rev-parse", "--verify", "-q", "origin/main^{commit}"]);
  if (o.status !== 0) return null;
  const mb = git(["merge-base", "origin/main", "HEAD"]);
  return mb.status === 0 ? mb.stdout.trim() : null;
}
// 搬家的行不算新加的（11-23 把壹大塊字搬進新檔，不是新寫的字）：同壹次 diff 裡被刪掉的壹模壹樣的行（去掉頭尾空白、6 字以上），從新加的行號拿掉
function dropMoved(map, removed, readText) {
  for (const [f, set] of map) {
    let arr; try { arr = readText(f).split("\n"); } catch (e) { continue; }
    for (const ln of [...set]) { const t = (arr[ln - 1] || "").trim(); if (t.length >= 6 && removed.has(t)) set.delete(ln); }
  }
  return map;
}
const ADDED = new Map(), addedLines = base => { if (!ADDED.has(base)) ADDED.set(base, readAdded(base)); return ADDED.get(base); }; // 五條規矩都要問，git 只問一次（12-25）
function readAdded(base) { // 回傳 Map，或 null（找不到基準）。用 -M 認搬家：只搬位置的檔不會整份算新加的行（11-20 shared/ 分資料夾）
  const b = resolveBase(base);
  if (!b) return null;
  const diffText = git(["diff", "-U0", "--no-color", "-M", b]).stdout, map = parseDiff(diffText);
  const removed = new Set(diffText.split("\n").filter(l => l.startsWith("-") && !l.startsWith("--- ")).map(l => l.slice(1).trim()));
  for (const f of git(["ls-files", "-o", "--exclude-standard"]).stdout.split("\n").filter(Boolean)) { // 還沒 add 的新檔：整份都是新的
    try { const n = fs.readFileSync(path.join(ROOT, f), "utf8").split("\n").length; map.set(f, new Set(Array.from({ length: n }, (_, i) => i + 1))); } catch (e) { /* 讀不到就略過 */ }
  }
  return dropMoved(map, removed, f => fs.readFileSync(path.join(ROOT, f), "utf8"));
}

// ---------- 5. 名字只放一處 ----------
function tableNames(readText, table) {
  if (table === "CAS_MENU") {
    const m = readText("shared/casino/text.js").match(/export const CAS_MENU = \[([\s\S]*?)\n\];/);
    return m ? [...m[1].matchAll(/name: "([^"]+)"/g)].map(x => x[1]) : [];
  }
  if (table === "CAS_ADVISOR") { // 梁安的職稱（shared/bank/advisor.js 的 CAS_ADVISOR.title）
    const m = readText("shared/bank/advisor.js").match(/export const CAS_ADVISOR = \{[\s\S]*?\n\s*title: "([^"]+)"/);
    return m ? [m[1]] : [];
  }
  if (table === "TASK_GIVERS") {
    const m = readText("shared/story/core.js").match(/export const TASK_GIVERS = \{([^}]*)\}/);
    return m ? [...m[1].matchAll(/:\s*"([^"]+)"/g)].map(x => x[1]) : [];
  }
  return [];
}
const NAME_SCOPE = f => /^(shared|web\/src|functions|tools|test)\/.*\.(js|cjs|mjs)$/.test(f) && !/^functions\/(shared|node_modules)\//.test(f) && !/^(tools\/check\/code_rules\.cjs|test\/tools\/code_rules\.test\.cjs)$/.test(f)
  || /^(AGENTS|README)\.md$/.test(f) || /^docs\/(?!決定\/|維護日誌\/).*\.md$/.test(f)
  || /^content\/[^/]*\.(md|json)$/.test(f) || /^content\/(npc|map|world|stocks)\//.test(f);
// ---------- 6. 錢的漲跌顏色 ----------
// 「css 檔名|選擇器」→ 原因。不是錢的漲跌（技能、劇情、預告）才准寫死色碼
const MONEY_ALLOW = {
  "npccard.css|.npk-stk .up": "旅客卡的「賺了」小牌：只有字、沒有數字，美術統籌定不用紅綠",
  "npccard.css|.npk-stk .down": "同上（賠了）",
  "theme_skin.css|.cand-sk.up i": "技能成長（融合候選），不是錢",
  "theme_skin.css|.cand-sk.down i": "技能成長（融合候選），不是錢",
  "lobby.css|.hl-i.up": "頭條「即將發生」的斜體，不是漲跌",
  "bank.css|.bank-book .bank-chg.tag.up": "漲跌標籤是貼圖，字是深咖啡色壓在圖上，不是紅綠字",
  "bank.css|.bank-book .bank-chg.tag.down": "同上",
  "casino.css|.cas-econ-stage.k-win p.last": "拚經濟小遊戲的結語（金色），不是籌碼輸贏",
};
const MONEY_SEL = /\.(up|down|k-win|k-lose|k-blackjack|k-charlie|m-up|m-down)\b/;
function moneyFindings(css) {
  const out = [], t = css.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const m of t.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sels = m[1].split(",").map(s => s.trim().replace(/\s+/g, " ")).filter(s => MONEY_SEL.test(s));
    if (!sels.length) continue;
    if (/(^|;)\s*(color|border-color|fill|stroke|text-shadow|box-shadow)\s*:[^;]*(#[0-9a-fA-F]{3,8}\b|rgba?\()/.test(m[2])) sels.forEach(s => out.push(s));
  }
  return out;
}
function checkMoney(files, read = defaultRead, allow = MONEY_ALLOW) {
  const bad = [];
  for (const f of files) {
    const m = f.match(/^web\/src\/css\/(?:.+\/)?([^/]+\.css)$/); // 12-05 起 css 分子資料夾：白名單照檔名
    if (!m) continue;
    for (const s of new Set(moneyFindings(read(f)))) if (!allow[m[1] + "|" + s]) bad.push(`${f}：「${s}」寫死了顏色。錢的漲跌要用 var(--money-up)（賺、漲＝紅）／var(--money-down)（賠、跌＝綠），見 docs/規則/介面配色.md；不是錢的才加進 tools/check/code_rules.cjs 的 MONEY_ALLOW 並寫原因`);
  }
  for (const k of Object.keys(allow)) {
    const [file, sel] = k.split("|"), f = files.find(x => /^web\/src\/css\//.test(x) && x.endsWith("/" + file)) || "web/src/css/" + file;
    if (!files.includes(f)) { bad.push(`MONEY_ALLOW 的 ${file} 已經沒有這個檔了，拿掉`); continue; }
    if (!moneyFindings(read(f)).includes(sel)) bad.push(`MONEY_ALLOW 的 ${k} 已經沒有寫死色碼了，從白名單拿掉`);
  }
  return bad;
}
function checkNames(files, read = defaultRead, renames = RENAMES) {
  const bad = [];
  for (const r of renames) {
    const cur = tableNames(read, r.table);
    if (!cur.length) bad.push(`改名對照的表「${r.table}」讀不到（${r.old} → ${r.neu}）`);
    else if (!cur.some(n => n.includes(r.neu))) bad.push(`改名對照的新名「${r.neu}」不在 ${r.table} 裡了（又改名了？更新 tools/check/code_rules.cjs 的 RENAMES）`);
    if (cur.some(n => n.includes(r.old))) bad.push(`改名對照的舊名「${r.old}」又出現在 ${r.table} 裡了，從 RENAMES 拿掉`);
  }
  for (const f of files) {
    if (!NAME_SCOPE(f)) continue;
    const lines = read(f).split("\n");
    lines.forEach((l, i) => { for (const r of renames) if (l.includes(r.old)) bad.push(`${f}:${i + 1}：「${r.old}」已經改名叫「${r.neu}」（${r.when}）；名字只從 ${r.table} 來，不要在別處寫死舊名`); });
  }
  return bad;
}

// 7. 開外部程式要從 tools/dev/child.cjs（windowsHide 預設 true），不然背景跑時 Windows 每叫壹次 git、npm 就閃壹個視窗
const CHILD_HELPER = "tools/dev/child.cjs";
const CHILD_OK = new Set(["tools/dev/box_remote.cjs"]); // box_remote：整支傳到 Homelab-testbed 上跑，那裡沒有 child.cjs 可以 require；自己寫了 windowsHide
const CHILD_RE = /(require\(\s*|from\s*|import\(\s*)["'](node:)?child_process["']/;
function checkChild(files, read = defaultRead) {
  const bad = [];
  for (const f of files) {
    if (f === CHILD_HELPER || CHILD_OK.has(f) || !/^(tools|test)\/.+\.(c|m)?js$/.test(f)) continue;
    read(f).split("\n").forEach((l, i) => { if (!/^\s*\/\//.test(l) &&CHILD_RE.test(l)) bad.push(`${f}:${i + 1}：不要直接用 child_process，改成 require("${CHILD_HELPER}" 的相對路徑)（預設 windowsHide: true，背景跑時不會閃 CMD 視窗）`); });
  }
  return bad;
}

// 12. 測試不碰真的 functions/shared/
const SHARED_HELPER = "test/tmp_dir.cjs", SHARED_SKIP = new Set([SHARED_HELPER, "test/tools/code_rules.test.cjs"]); // 後者的假檔名裡有這些字
const SHARED_BAD = [
  [/(execFileSync|execSync|spawnSync|spawn)\(.*copy_shared\.cjs|require\(\s*["'][^"']*copy_shared\.cjs["']/, "不要直接跑 copy_shared.cjs"],
  [/\bfnHash\(\s*\)/, "fnHash() 沒給資料夾會重建真的 functions/shared/"],
  [/["']functions["']\s*,\s*["']shared["']|["'`][\w.\/-]*functions\/shared\/[\w.\/-]*["'`]/, "不要讀寫真的 functions/shared/"], // 只認整個字串是路徑的；說明文字裡提到不算
];
function checkTestShared(files, read = defaultRead) {
  const bad = [];
  for (const f of files) {
    if (SHARED_SKIP.has(f) || !/^test\/.+\.(c|m)?js$/.test(f)) continue;
    read(f).split("\n").forEach((l, i) => { if (/^\s*\/\//.test(l)) return; const hit = SHARED_BAD.find(([re]) => re.test(l)); if (hit) bad.push(`${f}:${i + 1}：${hit[1]}（平行跑的測試會互相弄壞）；用 require("../tmp_dir.cjs").copyShared()`); });
  }
  return bad;
}

// 8. 開發用的程式不能進 dist/
const DEV_ONLY = ["qa_hooks.js", "debug_boot.js", "mock_net.js", "scene_edit.js", "mock/fixtures.json", "mock/copy_mock.js", "mock/fx_mock.js", "mock/play_mock.js"];
// 誰可以載入它們：qa_hooks、debug_boot 只有 main.js；假伺服器（mock_net.js）只有 debug_boot.js（debug_boot 本身就只有 DEV 才載入）、假資料只有 mock_net.js
const DEV_IMPORTER = { "mock_net.js": "web/src/core/debug_boot.js", "scene_edit.js": "web/src/core/debug_boot.js", "mock/fixtures.json": "web/src/core/mock_net.js", "mock/copy_mock.js": "web/src/core/mock_net.js", "mock/fx_mock.js": "web/src/core/mock_net.js", "mock/play_mock.js": "web/src/core/mock_net.js" };
function checkDevOnly(files, read = defaultRead, dist = []) {
  const bad = [];
  for (const f of files) {
    if (!/^web\/src\/.+\.js$/.test(f)) continue;
    read(f).split("\n").forEach((l, i) => {
      if (/^\s*\/\//.test(l)) return;
      for (const d of DEV_ONLY) {
        if (!l.includes(d) || !/\b(from|import)\b/.test(l)) continue; // 這一行有 import／from，而且提到這個檔
        const who = DEV_IMPORTER[d] || "web/src/core/main.js";
        if (f !== who) bad.push(f + ":" + (i + 1) + "：" + d + " 是開發用的，只有 " + who.split("/").pop() + " 能載入它");
        else if (who !== "web/src/core/main.js") continue; // 假伺服器、假資料：載入它的檔本身就是 DEV 才有
        else if (!/import\.meta\.env\.DEV|debugScreen/.test(l)) bad.push(f + ":" + (i + 1) + "：載入 " + d + " 那一行要有 import.meta.env.DEV（或 debugScreen），不然會進 dist/");
      }
    });
  }
  for (const [name, text] of dist) if (/window\.__qa\b|window\.__mock\b|\bmock-me\b|__sceneedit/.test(text)) bad.push(name + "：打包出來的檔裡有 window.__qa／window.__mock／mock-me／__sceneedit，開發用的程式（qa_hooks、假伺服器、畫地圖的頁）進了 dist/");
  return bad;
}
function distFiles() { // 已經 npm run build 過才有；沒有就不查這段
  const fs = require("fs"), p = require("path"), dir = p.join(__dirname, "..", "..", "dist", "assets");
  try { return fs.readdirSync(dir).filter(n => /\.js$/.test(n)).map(n => ["dist/assets/" + n, fs.readFileSync(p.join(dir, n), "utf8")]); } catch (e) { return []; }
}

// 9. 小框上面開的視窗層級（.mini-layer.sp-top 的 z-index，和 .mini-layer.sp-top ~ .nb-layer 的 z-index）
const zAfter = (css, sel) => { const i = css.indexOf(sel + " {"); if (i < 0) return null; const m = /z-index:\s*(\d+)/.exec(css.slice(i, css.indexOf("}", i))); return m ? +m[1] : null; };
function checkLayers(files, read = defaultRead) {
  const css = files.filter(f => /^web\/src\/css\/.+\.css$/.test(f)).map(read).join("\n");
  const top = zAfter(css, ".mini-layer.sp-top");
  if (top == null) return [];
  const over = zAfter(css, ".mini-layer.sp-top ~ .nb-layer");
  return over != null && over > top ? [] : [`web/src/css：.mini-layer.sp-top 的 z-index 是 ${top}，要有 .mini-layer.sp-top ~ .nb-layer 的規則（z-index 要比 ${top} 大），不然從小框裡開的視窗會被蓋在後面`];
}

// 10. 程式和文字檔不能有看不見的控制字元（11-28：AI 改檔時反斜線加 b 被吃成退格字元，&sound 和遮 email 的 regex 壞了好幾天都沒人發現）
const CTRL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
// 零寬字元、檔中間的 BOM 也看不見（11-29：AI 改檔時把 \uFEFF 寫成了真的 BOM）；測試裡故意放的不管
const ZW_RE = /[\uFEFF\u200B-\u200D\u2060]/;
function checkCtrl(files, read = defaultRead) {
  const bad = [];
  for (const f of files) {
    if (!/\.(c|m)?js$|\.json$|\.css$|\.md$|\.html$/.test(f) || /^(node_modules|dist)\//.test(f)) continue;
    read(f).split("\n").forEach((l, i) => { const m = CTRL_RE.exec(l) || (/^test\//.test(f) ? null : ZW_RE.exec(i ? l : l.replace(/^\uFEFF/, ""))); if (m) bad.push(`${f}:${i + 1}：有看不見的控制字元（字碼 ${m[0].charCodeAt(0)}）。AI 用指令改檔時反斜線可能被吃掉：改用 String.fromCharCode(92) 拼反斜線`); });
  }
  return bad;
}
// ---------- 11. 文件用一般的「一」（只看新加的行，11-29） ----------
// AGENTS.md：文件、日誌、註解用一般的「一」，引用遊戲畫面上的字才寫「壹」。AI 寫文件常把「壹」帶進來（11-29 排程說明幾乎各半）。
// 引號「」『』和反引號裡的是在引用遊戲的字，不算；那一行有「壹檢查略過」也不查。
const DOC_MD = /^(docs\/.*|README|AGENTS|[^/]+\/README|docs\/.*\/README)\.md$/;
const DOC_SKIP = /^docs\/規劃\/劇情\/舊內容原文索引\/|^docs\/決定\/README\.md$|^docs\/維護日誌\/最近上線\.md$|^docs\/規則\/檔案表\.md$/; // 後兩份是自動產生、照抄日誌標題和檔頭註解 // 原文索引是照抄原文；決定索引照抄決定的標題（產生的）
const FACT_ROW = /^\|\s*F\d+\s*\|/; // 世界擴展準則的定案事實列：原句要跟遊戲原文一字不差
const inFence = arr => { let open = false; return arr.map(l => { if (l.trim().startsWith("```")) { open = !open; return true; } return open; }); };
const stripQuoted = s => String(s).replace(/「[^」]*」|『[^』]*』|`[^`]*`/g, "");
function checkDocYi(added, read = defaultRead) {
  const bad = [];
  for (const [f, lines] of added) {
    if (!DOC_MD.test(f) || DOC_SKIP.test(f)) continue;
    let arr; try { arr = read(f).split("\n"); } catch (e) { continue; }
    const fence = inFence(arr); // 程式區塊裡的是範例指令，常有遊戲的字
    for (const ln of [...lines].sort((a, b) => a - b)) {
      const raw = arr[ln - 1] || "";
      if (fence[ln - 1] || raw.includes(YI_SKIP) || FACT_ROW.test(raw) || !stripQuoted(raw).includes("壹")) continue;
      bad.push(`${f}:${ln}：文件用一般的「一」；「壹」只用在引號裡引用遊戲畫面的字（自動改：node tools/dev/doc_yi_fix.cjs --changed；真的要保留就在那一行加「${YI_SKIP}」）`);
    }
  }
  return bad;
}
// ---------- 13. 行尾註解不准吞掉程式 ----------
const SWALLOW_RE = /\belse\s*(\{|(return|throw)\b.*;|[\w$.]+\(.*\)\s*;)/;
function checkSwallow(files, read = defaultRead) {
  const bad = [];
  for (const f of files) {
    if (!/^(shared|web\/src|functions|tools|test)\/.+\.(c|m)?js$/.test(f) || /^functions\/(shared|node_modules)\//.test(f)) continue;
    const src = read(f), notes = [];
    for (const sourceType of ["module", "script"]) {
      try { notes.length = 0; acorn.parse(src, { ecmaVersion: "latest", sourceType, locations: true, allowHashBang: true, allowReturnOutsideFunction: true, onComment: notes }); break; } catch (e) { notes.length = 0; }
    }
    for (const c of notes) if (c.type === "Line" && SWALLOW_RE.test(c.value)) bad.push(`${f}:${c.loc.start.line}：// 註解後面有像程式的 else，是不是被註解吃掉了？把註解移到那一行最後或上一行`);
  }
  return bad;
}
// ---------- 14. 新加的樣式行不寫死字級（只看新加的行，12-07） ----------
// 介面設計原則第十節：字級用 --type-* 四級。舊的一千多處不擋；新加的 font-size 寫數字（rem、px、em、%）就報。
// 真的要大標題或圖示字，在那一行加「字級略過」。
const FONT_SKIP = "字級略過", FONT_RE = /font-size\s*:\s*[\d.]+\s*(rem|px|em|%)/;
function checkFont(added, read = defaultRead) {
  const bad = [];
  for (const [f, lines] of added) {
    if (!/^web\/src\/css\/.+\.css$/.test(f)) continue;
    let arr; try { arr = read(f).split("\n"); } catch (e) { continue; }
    for (const ln of [...lines].sort((a, b) => a - b)) {
      const raw = arr[ln - 1] || "";
      if (raw.includes(FONT_SKIP) || !FONT_RE.test(raw)) continue;
      bad.push(`${f}:${ln}：新加的 font-size 要用 var(--type-tiny／small／body／head)，不寫死數字（介面設計原則第十節；真的要大標題就在那一行加「${FONT_SKIP}」）`);
    }
  }
  return bad;
}
// ---------- 17. 點得到、不捲歪（只看新加的行，12-23；docs/規則/介面開發問題筆記.md） ----------
// 樣式：會上下捲的框要帶 overscroll-behavior，捲到底才不會連外面那層一起捲。程式：背景時間到、資料回來的重畫用 refreshQuiet()，
// 直接 rerender() 會在玩家按著的時候把按鈕換掉，那一下就不算。真的要的，在那一行加「捲動略過」「重畫略過」。
const SCROLL_RE = /overflow(-y)?\s*:\s*(auto|scroll)/, REDRAW_RE = /\.(then|finally|catch)\(.*\brerender\(\)|\bset(Timeout|Interval)\(.*\brerender\(\)/;
function checkReach(added, read = defaultRead) {
  const bad = [];
  for (const [f, lines] of added) {
    const css = /^web\/src\/css\/.+\.css$/.test(f), js = /^web\/src\/.+\.js$/.test(f);
    if (!css && !js) continue;
    let arr; try { arr = read(f).split("\n"); } catch (e) { continue; }
    for (const ln of [...lines].sort((a, b) => a - b)) {
      const raw = arr[ln - 1] || "";
      if (css && SCROLL_RE.test(raw) && !/overscroll-behavior/.test(raw) && !raw.includes("捲動略過")) bad.push(`${f}:${ln}：會捲的框要加 overscroll-behavior: contain，不然捲到底會換外面那層捲（介面開發問題筆記第三節；不用的在那一行加「捲動略過」）`);
      if (js && REDRAW_RE.test(raw) && !raw.includes("重畫略過")) bad.push(`${f}:${ln}：背景的重畫用 refreshQuiet()，直接 rerender() 會吃掉玩家正在按的那一下（介面開發問題筆記第一節；玩家自己按出來的，在那一行加「重畫略過」）`);
    }
  }
  return bad;
}
// ---------- 18. 畫面的元素不能只建一次、大家共用 ----------
// 檔案最外層寫 const X = [h("b", …)]：同一個元素放到新的地方，就會從舊的地方消失（瀏覽器規定一個元素只能在一個位置）。
// 12-23 銀行「按股數」的字因此不見。要用就包成函式，每次新做：const x = () => [h("b", …)]。真的只放一個地方的列進 ONE_PLACE 並寫原因。
// 沒擋到的寫法（看到要自己改）：let cache; cache || (cache = h(…))、const X = document.createElement(…)、const X = 別的函式(…)。
const MAKERS = new Set(["h", "btn", "icon", "cicon"]), ONE_PLACE = {};
function checkShared(files, read = defaultRead, allow = ONE_PLACE) {
  const bad = [];
  for (const f of files) {
    if (!/^web\/src\/.+\.js$/.test(f)) continue;
    const src = read(f); if (!/\b(h|btn|icon|cicon)\(/.test(src)) continue;
    const look = (n, name) => {
      if (!n || typeof n !== "object") return;
      if (Array.isArray(n)) { n.forEach(k => look(k, name)); return; }
      if (/^(Arrow)?Function(Expression|Declaration)?$|^ArrowFunctionExpression$|^Class/.test(n.type || "")) return; // 函式裡面的是叫的時候才做
      if (n.type === "CallExpression" && n.callee.type === "MemberExpression" && /^(map|flatMap|forEach|reduce)$/.test(n.callee.property.name || "")) n.arguments.forEach(a => look(a.body, name)); // LIST.map(x => h(…)) 載入時就做了，一樣只有一份
      if (n.type === "CallExpression" && n.callee.type === "Identifier" && MAKERS.has(n.callee.name) && !allow[f + "#" + name]) { bad.push(`${f}:${n.loc.start.line}：${name} 裡的元素只建一次，放到新的地方就會從舊的地方消失；包成函式 ${name} = () => …（只放一個地方的加進 tools/check/code_rules.cjs 的 ONE_PLACE 並寫原因）`); return; }
      for (const k of Object.keys(n)) if (k !== "loc") look(n[k], name);
    };
    for (const s of parse(src).body) { const d = s.type === "ExportNamedDeclaration" ? s.declaration : s; if (d && d.type === "VariableDeclaration") d.declarations.forEach(v => look(v.init, v.id.name || "這裡")); }
  }
  return [...new Set(bad)];
}
// ---------- 19. 開無頭瀏覽器只用同一份 ----------
// 自己寫一份的不會排隊、記憶體不夠也照開、關不乾淨（12-23 早上三組撞在一起，只剩 3.6 GB）。用 tools/check/ui_check.cjs 的 openBrowser(露出捲軸, [參數])。
// 以前就有的四份列在這裡；要改它們的時候，順便換成 openBrowser，再從這裡刪掉。
const OWN_BROWSER = { "tools/check/ui_check.cjs": "就是大家用的那一份" };
// 連線埠一律給 0（瀏覽器自己挑沒人用的），用 child.cjs 的 cdpPort(prof) 讀；白名單裡的也要。自己抽亂數會兩個抽到同一個，搶同一個分頁，量錯還算「過」（12-23）
function checkPort(files, read = defaultRead) { return files.filter(f => /^(tools|test)\/.+\.(c|m)?js$/.test(f) && !/^tools\/check\/code_rules\.cjs$|^test\/tools\/code_rules/.test(f) && /remote-debugging-port=(?!0\b)/.test(read(f))).map(f => `${f}：--remote-debugging-port 要給 0，再用 tools/dev/child.cjs 的 cdpPort(prof) 讀瀏覽器挑到的埠；自己抽的會跟別人撞`); }
// 連到自己開的那一頁，用 child.cjs 的 cdpPage(prof)：自己讀 /json/list 拿第一個 page，會連到瀏覽器自己跳出來的視窗（12-24）
function checkMine(files, read = defaultRead) { return files.filter(f => /^(tools|test)\/.+\.(c|m)?js$/.test(f) && !/^tools\/(check\/code_rules|dev\/child)\.cjs$|^test\/tools\/code_rules/.test(f) && /\/json\/list/.test(read(f))).map(f => `${f}：不要自己讀 /json/list 挑分頁，用 tools/dev/child.cjs 的 cdpPage(prof)；第一個 page 可能是瀏覽器自己跳出來的視窗`); }
function checkBrowser(files, read = defaultRead, allow = OWN_BROWSER) {
  return files.filter(f => /^(tools|test)\/.+\.(c|m)?js$/.test(f) && !allow[f] && !/^tools\/check\/code_rules\.cjs$|^test\/tools\/code_rules/.test(f) && /remote-debugging-port/.test(read(f))).map(f => `${f}：不要自己開無頭瀏覽器，用 tools/check/ui_check.cjs 的 openBrowser()（會排隊、會關乾淨）；要照圖用 npm run shot。真的不行才加進 tools/check/code_rules.cjs 的 OWN_BROWSER 並寫原因`);
}
// ---------- 15. 錢包的欄位不撞名 ----------
// 看 shared/、functions/ 裡 `w.欄位 = { … }`、`= [ … ]`、`= w.欄位 || { … }`、`||= { … }`（補欄位都是這樣寫；w、ctx.w 是錢包）。同一個欄位在兩個以上的檔補＝可能是兩個功能撞名。
// 真的是同一份資料：列出所有檔和原因；多一個檔出現還是會報。
const WALLET_SHARED = {
  ach: { files: ["shared/casino/week.js", "shared/social/npcrel.js"], why: "同一份稱號清單：每週收藏和 NPC 交情都往裡面加" },
  loan: { files: ["shared/casino/copy.js", "shared/stock/lev.js"], why: "同一份借券清單，兩邊補的形狀一樣" },
  st: { files: ["shared/casino/find.js", "shared/casino/job.js"], why: "同一份統計，各加各的欄位" },
  stk: { files: ["shared/stock/in.js", "shared/stock/out.js"], why: "同一份持股，館內和館外補的形狀一樣" },
};
const newBox = r => /^(Object|Array)Expression$/.test(r.type) || (r.type === "LogicalExpression" && newBox(r.right)) || (r.type === "ConditionalExpression" && (newBox(r.consequent) || newBox(r.alternate)));
const isWallet = o => (o.type === "Identifier" && o.name === "w") || (o.type === "MemberExpression" && !o.computed && o.property.name === "w");
function checkWallet(files, read = defaultRead, allow = WALLET_SHARED) {
  const bad = [], at = new Map(); // 欄位 → Map(檔 → 行)
  for (const f of files) {
    if (!/^(shared|functions)\/.+\.js$/.test(f) || /^functions\/(shared|node_modules)\//.test(f)) continue;
    walk(parse(read(f)), n => {
      if (n.type !== "AssignmentExpression" || !["=", "||=", "??="].includes(n.operator) || !newBox(n.right)) return;
      const l = n.left;
      if (l.type !== "MemberExpression" || l.computed || !isWallet(l.object)) return;
      const m = at.get(l.property.name) || new Map();
      if (!m.has(f)) m.set(f, n.loc.start.line);
      at.set(l.property.name, m);
    });
  }
  for (const [k, m] of at) {
    if (m.size < 2) continue;
    const ok = allow[k] ? allow[k].files : [], extra = [...m].filter(([f]) => !ok.includes(f));
    if (extra.length) bad.push(`錢包的欄位 w.${k} 在 ${m.size} 個檔裡各自建立（${[...m].map(([f, ln]) => f + ":" + ln).join("、")}）：兩個功能撞名會互相洗掉資料，換一個名字；真的是同一份資料才加進 tools/check/code_rules.cjs 的 WALLET_SHARED 並寫原因`);
  }
  for (const [k, v] of Object.entries(allow)) for (const f of v.files) if (!at.has(k) || !at.get(k).has(f)) bad.push(`WALLET_SHARED 的 ${k} 裡，${f} 已經沒有建立這個欄位了，從白名單拿掉`);
  return bad;
}
// ---------- 16. 莊家不用 JSON 複製 ----------
// 莊家的變數名照慣例是 house、h、h2；後面直接接 ) 或 || 才算（h.npcLive 這種複製壹小塊的不算）
const HOUSE_COPY_RE = /JSON\.parse\(\s*JSON\.stringify\(\s*(house|h\d?)\s*(\)|\|\|)/;
function checkHouseCopy(files, read = defaultRead) {
  const bad = [];
  for (const f of files) {
    if (!/^(shared|functions)\/.+\.js$/.test(f) || /^functions\/(shared|node_modules)\//.test(f)) continue;
    read(f).split("\n").forEach((l, i) => { if (HOUSE_COPY_RE.test(l)) bad.push(`${f}:${i + 1}：莊家不要用 JSON.parse(JSON.stringify(…)) 複製，藏起來的 _fx（即時匯率）、_usOld 會不見；改用 copyKeepHidden（shared/core/logic_base.js）`); });
  }
  return bad;
}
// ---------- 20. 有兩種寫法的樣式，-webkit- 的要寫在前面 ----------
// backdrop-filter: none; -webkit-backdrop-filter: none; 這個順序，打包時會只剩 -webkit- 那句，標準的那句不見：開發版好好的，正式版壞掉。
// 12-23 手機的數字條因此掉到底下，蓋住五顆分頁鈕。只寫標準的那句就好，打包會自己補 -webkit-。
const PREFIX_RE = /(?<![\w-])([a-z][a-z-]*)\s*:[^;{}]*;(?:[^{}]*;)?\s*-webkit-\1\s*:/;
function checkPrefix(files, read = defaultRead) {
  const bad = [];
  for (const f of files) {
    if (!/^web\/src\/css\/.+\.css$/.test(f)) continue;
    const css = read(f).replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, " "));
    for (const m of css.matchAll(/\{([^{}]*)\}/g)) {
      const hit = PREFIX_RE.exec(m[1]);
      if (hit) bad.push(`${f}:${css.slice(0, m.index + 1 + hit.index).split("\n").length}：${hit[1]} 後面不要再寫 -webkit-${hit[1]}，打包會把標準的那句丟掉；只留標準的那句（介面開發問題筆記第三節）`);
    }
  }
  return bad;
}
// ---------- 26. 「一個畫面高」要連 svh 一起寫 ----------
// 12-25 iPhone 模擬器：100vh 是 Safari 工具列收起來的高，比看得到的多 40px，剛好放滿的畫面也能捲一小截。
// height、min-height 用 100vh，同一組裡後面要再寫一句 100svh（舊的瀏覽器看不懂 svh，所以兩句都留）。max-height 不管：那是上限。
function checkVh(files, read = defaultRead) {
  const bad = [];
  for (const f of files) {
    if (!/^web\/src\/css\/.+\.css$/.test(f)) continue;
    const css = read(f).replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, " "));
    for (const m of css.matchAll(/\{([^{}]*)\}/g)) for (const k of ["height", "min-height"]) {
      const use = u => new RegExp(`(?:^|[;\\s])${k}:[^;]*\\b100${u}\\b`).exec(m[1]), v = use("vh"), s = use("svh");
      if (v && !(s && s.index > v.index)) bad.push(`${f}:${css.slice(0, m.index + 2 + v.index).split("\n").length}：${k} 用了 100vh，後面再寫一句一樣的、換成 100svh。只寫 100vh，iPhone 上會多捲 40px`);
    }
  }
  return bad;
}
// ---------- 27. 小卡的寬度只寫在共用的 .mini-card ----------
// 外面那層左右各留 20，360 寬只剩 320 可以用；94vw 是 338，放不下就往右凸，左邊空 20、右邊空 2（12-25 量到 11 種）。
function checkCardW(files, read = defaultRead) {
  const bad = [];
  for (const f of files) {
    if (!/^web\/src\/css\/.+\.css$/.test(f)) continue;
    const src = read(f), css = src.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, " ")), lines = src.split("\n");
    for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const w = /(?:^|[;\s])width:[^;]*?(?:\b9\dvw\b|calc\(100vw)/.exec(m[2]);
      if (!w || (/calc\(100vw/.test(w[0]) && !/\.mini-card/.test(m[1]))) continue;
      const n = css.slice(0, m.index + m[1].length + 1 + w.index + w[0].length).split("\n").length;
      if (!/寬度略過：\S/.test(lines[n - 1])) bad.push(`${f}:${n}：寬度寫了 vw，手機上會偏右。小卡（.mini-card）改成只給 --card-w: 460px；別的框寫 min(460px, 100%)，真的要留就在同一行註解「寬度略過：原因」`);
    }
  }
  return bad;
}
// ---------- 29. 等存檔要有時限 ----------
function checkFlush(files, read = defaultRead) {
  const bad = [];
  for (const f of files) {
    if (!/^web\/src\/.+\.js$/.test(f)) continue;
    read(f).split("\n").forEach((l, i) => {
      const code = l.replace(/\/\/.*$/, "").replace(/\/\*.*?\*\//g, "");
      if (/\bNET\??\.flush\b(?!\s*=[^=])|\{[^}]*\bflush\b[^}]*\}\s*=\s*NET\b/.test(code) && !/存檔略過：\S/.test(l)) bad.push(`${f}:${i + 1}：NET.flush() 沒有時限，存檔卡住就一直等。伺服器要看存檔的用 await needSaved(NET)，不看的就不用等（寫法在 web/src/core/save_wait.js）；沒有人在等的，同一行註解「存檔略過：原因」`);
    });
  }
  return bad;
}
// ---------- 21. 狀態的樣式名字不跟別處撞 ----------
// 12-24 館外地圖的外框多加一個 " ask"，投票框的 .ask { position: fixed; … } 也套上來，整張地圖跑到旁邊。
// 加上去的狀態（" xxx"、classList 加的）如果剛好是別處單獨會定位的名字，就換一個有前綴的（例：map-asking）。
const CLASH_OK = new Set(["npk-sr"]); // 只給報讀軟體看的字，本來就要整個套上去
function checkClash(files, read = defaultRead) {
  const own = new Map(), bad = [];
  for (const f of files.filter(x => /^web\/src\/css\/.+\.css$/.test(x))) for (const m of read(f).replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (/position:\s*(fixed|absolute)/.test(m[2])) m[1].split(",").forEach(s => { const x = /^\s*\.([a-z][\w-]*)\s*$/i.exec(s); if (x && !own.has(x[1])) own.set(x[1], f); });
  }
  for (const f of files.filter(x => /^web\/src\/.+\.js$/.test(x))) {
    const src = read(f), hit = (name, at) => { if (own.has(name) && !CLASH_OK.has(name)) bad.push(`${f}:${src.slice(0, at).split("\n").length}：樣式名字「${name}」跟 ${own.get(name)} 的 .${name} 撞名（那邊會改位置），換一個有前綴的`); };
    for (const m of src.matchAll(/"((?: [a-z][\w-]*)+)"/g)) m[1].trim().split(/\s+/).forEach(n => hit(n, m.index));
    for (const m of src.matchAll(/[(,] ?"([a-z][\w-]*(?: [a-z][\w-]*)+)"/g)) m[1].split(" ").slice(1).forEach(n => hit(n, m.index)); // 當參數傳進去的：seat(tag, "wait ask")（12-24 地下的位子）
    for (const m of src.matchAll(/classList\.(?:add|toggle)\("([\w-]+)"/g)) hit(m[1], m.index);
  }
  return bad;
}
// ---------- 22. 沒有合併留下的衝突記號 ----------
// 12-24 併 main 有衝突，腳本沒停，記號跟著路線圖提交上去；其他檢查都說過。進 git 的文字檔全部查，要合併用 tools/release/merge_main.cjs。
const CONFLICT = "^(<<<<<<<|>>>>>>>) ";
function conflictFiles(cwd = ROOT) { // 讓 git 先挑出有記號的檔：不用把每個檔都讀進來，圖和聲音也會跳過
  const r = spawnSync("git", ["grep", "-zlIE", "--untracked", "-e", CONFLICT], { cwd, encoding: "utf8", maxBuffer: 1 << 26 });
  if (r.status !== 0 && r.status !== 1) throw new Error("找衝突記號的 git grep 沒跑成：" + (r.stderr || r.error)); // 1 是沒找到
  return r.stdout.split("\0").filter(Boolean);
}
function checkConflict(files, read = defaultRead) {
  const re = new RegExp(CONFLICT);
  return files.flatMap(f => read(f).split("\n").flatMap((l, i) => re.test(l) ? [`${f}:${i + 1}：合併留下的衝突記號「${l.trim().slice(0, 30)}」，兩邊選好再刪掉`] : []));
}
// ---------- 24. 進了 git 的檔換行要是 LF（12-24） ----------
// 一支檔整份變成 CRLF，改幾行看起來像整支重寫，別人併的時候整片衝突。只看 git 裡存的那份（i/），Windows 簽出來是 CRLF 沒關係。
function checkTwice(files, read = defaultRead) {
  const bad = [];
  for (const f of files.filter(x => isJs(x) && /^(shared|web\/src|functions)\//.test(x) && !/node_modules/.test(x))) {
    const ast = parse(read(f)); if (!ast) continue;
    walk(ast, n => {
      if (n.type !== "ObjectExpression") return; const seen = new Map();
      n.properties.forEach(p => { if (p.type !== "Property" || p.computed || p.kind !== "init") return; const k = String(p.key.type === "Identifier" ? p.key.name : p.key.value); if (seen.has(k)) bad.push(`${f}:${p.loc.start.line} 同一個物件裡有兩個「${k}」（前一個在第 ${seen.get(k)} 行）：後面的會蓋掉前面的，換一個名字，或刪掉不要的那個`); seen.set(k, p.loc.start.line); });
    });
  }
  return bad;
}
function eolFiles(cwd = ROOT) {
  const r = spawnSync("git", ["ls-files", "-z", "--eol"], { cwd, encoding: "utf8", maxBuffer: 1 << 26 });
  if (r.status !== 0) throw new Error("看換行的 git ls-files 沒跑成：" + (r.stderr || r.error));
  return r.stdout.split("\0").flatMap(l => { const m = /^i\/(crlf|mixed)\s[^\t]*\t(.+)$/.exec(l); return m ? [{ file: m[2], eol: m[1] }] : []; });
}
const checkEol = list => list.map(x => `${x.file}：git 裡存的換行是 ${x.eol}，要是 LF。改法：node -e "const f=process.argv[1],s=require('fs');s.writeFileSync(f,s.readFileSync(f,'utf8').split('\\r\\n').join('\\n'))" ${x.file} 然後 git add ${x.file}`);
// ---------- 23. 新加的樣式不多一種差一點點的顏色（只看新加的行，12-24） ----------
// 樣式裡寫死的六碼色碼有九百多種，很多跟現成的變數只差一點。這條只擋「全館樣式都沒用過，而且旁邊就有很接近的變數」的，訊息會說換成哪個。
// 漸層、陰影、SVG 圖、var() 的備用色、自己定義變數、帶透明度的八碼不查。真的要用自己的顏色，在那一行加「色碼略過：原因」。
// 12-24 拿三天內合併的 PR 倒著試過（數字在那天的日誌）。沒有接近變數的顏色也擋的話，大家只能一直寫略過。
const HEX_SKIP = "色碼略過", HEX_NEAR = 4, HEX_RE = /#[0-9a-fA-F]{6}(?![\w-])/g; // HEX_NEAR：CIE76 色差，4 以內要並排才看得出差別。放到 8 會擋掉四分之一改樣式的 PR，而且有些看得出不同
const HEX_VARS = ["web/src/css/core/ui.css", "web/src/css/core/theme.css", "web/src/css/core/onescreen.css"], HEX_NOT = /^--(money|r)-|^--(good|bad|wallNow)$/; // 錢、稀有度、好壞有自己的意思，牆的顏色會跟著理智變，不拿來建議
const ROOM_VAR = "web/src/css/core/onescreen.css"; // 這支的變數只有套了骨架的廳（.onescreen-room）拿得到
function lab(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)), t = v => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
  const x = t((r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047), y = t(r * 0.2126 + g * 0.7152 + b * 0.0722), z = t((r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const blank = m => m.replace(/[^\n]/g, " "); // 挖掉但留著換行，行號才對
function hexUses(css) { // 要查的色碼：{ line, hex }
  const t = css.replace(/\/\*[\s\S]*?\*\//g, blank).replace(/url\((?:"[^"]*"|'[^']*'|[^)]*)\)/g, blank).replace(/var\([^()]*\)/g, blank), out = [];
  for (const m of t.matchAll(/([\w-]+)\s*:([^;{}]*)(?=[;}])/g)) {
    if (/^--|shadow|filter/.test(m[1]) || /gradient\(/.test(m[2])) continue;
    for (const x of m[2].matchAll(HEX_RE)) out.push({ line: t.slice(0, m.index + m[0].length - m[2].length + x.index).split("\n").length, hex: x[0].toLowerCase() });
  }
  return out;
}
function colorVars(read) { // 變數名 → { hex, room }；後面的檔蓋掉前面的
  const out = new Map();
  for (const f of HEX_VARS) for (const b of read(f).replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/(?:^|[}\s])(?::root|\.onescreen-room)\s*\{([^{}]*)\}/g))
    for (const m of b[1].matchAll(/(--[\w-]+)\s*:\s*(#[0-9a-fA-F]{6})(?![\w-])/g)) if (!HEX_NOT.test(m[1])) out.set(m[1], { hex: m[2].toLowerCase(), room: f === ROOM_VAR, both: f === ROOM_VAR && out.has(m[1]) }); // both：骨架外也有同名的，但是別的顏色
  return out;
}
function usedHex(base) { // 改之前全館的樣式用過哪些色碼
  const b = resolveBase(base); if (!b) return new Set();
  return new Set((git(["grep", "-hoiE", "#[0-9a-f]{6}", b, "--", "web/src/css"]).stdout || "").split("\n").filter(Boolean).map(x => x.toLowerCase()));
}
function checkHex(added, used, read = defaultRead, near = HEX_NEAR) {
  const bad = [], css = [...added].filter(([f]) => /^web\/src\/css\/.+\.css$/.test(f)); if (!css.length) return bad;
  const vars = [...colorVars(read)].map(([name, v]) => ({ name, ...v, lab: lab(v.hex) }));
  for (const [f, lines] of css) {
    let src; try { src = read(f); } catch (e) { continue; }
    const arr = src.split("\n"), seen = new Set();
    for (const u of hexUses(src)) {
      if (!lines.has(u.line) || used.has(u.hex) || seen.has(u.line + u.hex)) continue;
      seen.add(u.line + u.hex);
      const c = lab(u.hex), best = vars.map(v => ({ v, d: Math.hypot(...v.lab.map((n, i) => n - c[i])) })).sort((p, q) => p.d - q.d)[0];
      if (!best || best.d > near) continue;
      const raw = arr[u.line - 1] || "", why = new RegExp(HEX_SKIP + "[：:]\\s*[^\\s*]{2,}").test(raw); if (why) continue;
      bad.push(`${f}:${u.line}：新的顏色 ${u.hex} 跟 ${best.v.name}（${best.v.hex}）只差一點點，改用 var(${best.v.name})${best.v.both ? "（只有 .onescreen-room 裡是這個顏色）" : best.v.room ? `（只有 .onescreen-room 裡有；別的地方寫 var(${best.v.name}, ${best.v.hex})）` : ""}。真的要自己的顏色，在那一行加 /* ${HEX_SKIP}：原因 */${raw.includes(HEX_SKIP) ? "（現在沒有寫原因）" : ""}`);
    }
  }
  return bad;
}
// ---------- 25. 間距、圓角、按鈕高度只用尺度裡的值（只看新加的，12-24） ----------
const { checkScale } = require("./ui_scale.cjs");
function oldStyles(base) { // 這次動到的樣式檔，改之前的內容全部接在一起（數量比多少，不用分檔；搬檔也對得起來）
  const b = resolveBase(base), was = b ? git(["diff", "--name-only", "--no-renames", "--diff-filter=MD", "-z", b, "--", "web/src/css"]).stdout.split("\0").filter(Boolean) : [];
  return was.length ? git(["show", ...was.map(f => b + ":" + f)]).stdout : "";
}
// ---------- 30. 不看裝置的「減少動態」 ----------
function checkMotion(files, read = defaultRead) {
  const bad = [];
  for (const f of files) if (/^web\/.*\.(js|css|html)$/.test(f)) read(f).split("\n").forEach((l, i) => { if (l.includes("prefers-reduced-motion")) bad.push(`${f}:${i + 1}：不看裝置的「減少動態」，拿掉 prefers-reduced-motion（翊文 11-15：「減少動態我想可以取消了，現在大家不需要這個功能」）`); });
  return bad;
}
// ---------- 主程式 ----------
const CHECKS = {
  1: { name: "shared/ 是純函式", run: (files, o) => checkPure(files, o.read) },
  2: { name: "無限動畫要在白名單", run: (files, o) => checkInfinite(files, o.read) },
  3: { name: ".replace(字串, 字串)", run: (files, o) => checkReplace(files, o.read) },
  4: { name: "新加的畫面文字用「壹」", run: (files, o) => { const a = addedLines(o.base); if (!a) { console.log("  （找不到 origin/main，第 4 項跳過；CI 會跑）"); return []; } return checkYi(a, o.read); } },
  5: { name: "名字只放一處（改名對照）", run: (files, o) => checkNames(files, o.read) },
  6: { name: "錢的漲跌顏色（賺漲紅、賠跌綠）用共用變數", run: (files, o) => checkMoney(files, o.read) },
  7: { name: "開外部程式用 tools/dev/child.cjs（不跳視窗）", run: (files, o) => checkChild(files, o.read) },
  9: { name: "小框上面開的視窗要蓋得住（nb-layer 比 sp-top 高）", run: (files, o) => checkLayers(files, o.read) },
  10: { name: "沒有看不見的控制字元（退格之類）", run: (files, o) => checkCtrl(files, o.read) },
  11: { name: "新加的文件行用一般的「一」", run: (files, o) => { const a = addedLines(o.base); if (!a) { console.log("  （找不到 origin/main，第 11 項跳過；CI 會跑）"); return []; } return checkDocYi(a, o.read); } },
  12: { name: "測試不寫真的 functions/shared/", run: (files, o) => checkTestShared(files, o.read) },
  13: { name: "行尾註解沒有吞掉程式", run: (files, o) => checkSwallow(files, o.read) },
  14: { name: "新加的樣式不寫死字級（用 --type-*）", run: (files, o) => { const a = addedLines(o.base); if (!a) { console.log("  （找不到 origin/main，第 14 項跳過；CI 會跑）"); return []; } return checkFont(a, o.read); } },
  15: { name: "錢包的欄位不撞名", run: (files, o) => checkWallet(files, o.read) },
  16: { name: "莊家不用 JSON 複製（藏起來的匯率會不見）", run: (files, o) => checkHouseCopy(files, o.read) },
  17: { name: "會捲的框不牽動外層、背景重畫不吃點擊", run: (files, o) => { const a = addedLines(o.base); return a ? checkReach(a, o.read) : []; } },
  18: { name: "畫面的元素不共用同一份", run: (files, o) => checkShared(files, o.read) },
  19: { name: "開無頭瀏覽器只用同一份", run: (files, o) => [...checkBrowser(files, o.read), ...checkPort(files, o.read), ...checkMine(files, o.read)] },
  20: { name: "-webkit- 的樣式不寫在標準的後面", run: (files, o) => checkPrefix(files, o.read) },
  26: { name: "一個畫面高要連 svh 一起寫", run: (files, o) => checkVh(files, o.read) },
  27: { name: "小卡的寬度只給 --card-w", run: (files, o) => checkCardW(files, o.read) },
  21: { name: "狀態的樣式名字不跟別處撞", run: (files, o) => checkClash(files, o.read) },
  22: { name: "沒有合併留下的衝突記號", run: (files, o) => checkConflict(o.read === defaultRead ? conflictFiles() : files, o.read) },
  23: { name: "新加的樣式不多一種差一點點的顏色（用變數）", run: (files, o) => { const a = addedLines(o.base); if (!a) { console.log("  （找不到 origin/main，第 23 項跳過；CI 會跑）"); return []; } return checkHex(a, usedHex(o.base), o.read); } },
  24: { name: "進了 git 的檔換行是 LF", run: (files, o) => checkEol(o.read === defaultRead ? eolFiles() : []) },
  25: { name: "新加的間距、圓角、按鈕高度用尺度裡的值", run: (files, o) => { const a = addedLines(o.base); if (!a) { console.log("  （找不到 origin/main，第 25 項跳過；CI 會跑）"); return []; } return checkScale(a, oldStyles(o.base), o.read); } },
  28: { name: "同一個物件裡名字不寫兩次（後面的會蓋掉前面的）", run: (files, o) => checkTwice(files, o.read) },
  29: { name: "等存檔要有時限", run: (files, o) => checkFlush(files, o.read) },
  30: { name: "web/ 不看裝置的「減少動態」", run: (files, o) => checkMotion(files, o.read) },
  8: { name: "開發用的程式（qa_hooks、debug_boot、假伺服器）不進 dist/", run: (files, o) => checkDevOnly(files, o.read, o.read === defaultRead ? distFiles() : []) },
};
function runAll(opts = {}) {
  const files = opts.files || gitFiles(), only = opts.only || Object.keys(CHECKS).map(Number), bad = [];
  for (const k of only) {
    const r = CHECKS[k].run(files, { read: opts.read || defaultRead, base: opts.base });
    console.log(`${r.length ? "✗" : "✓"} ${k}. ${CHECKS[k].name}${r.length ? `：${r.length} 個問題` : ""}`);
    bad.push(...r);
  }
  return bad;
}
if (require.main === module) {
  const a = process.argv.slice(2), val = k => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : null; };
  const nums = k => (val(k) ? val(k).split(",").map(Number) : null), not = nums("--not"), only = nums("--only") || (not && Object.keys(CHECKS).map(Number).filter(k => !not.includes(k))); // --only 1,3 只跑這幾條；--not 1,3 跑這幾條以外的（快檢查拆成兩份同時跑）
  const bad = runAll({ base: val("--base"), only });
  if (bad.length) { bad.forEach(b => console.log("✗ " + b)); console.log(`${bad.length} 個問題`); process.exit(1); }
  console.log("程式的規矩：都對");
}
module.exports = { checkMotion, checkTwice, checkVh, checkCardW, checkFlush, checkEol, eolFiles, checkHex, hexUses, colorVars, checkConflict, conflictFiles, checkClash, checkPrefix, checkHouseCopy, checkWallet, checkSwallow, checkTestShared, checkDocYi, checkFont, checkReach, checkBrowser, checkPort, checkMine, checkShared, stripQuoted, checkCtrl, checkLayers, checkDevOnly, checkChild, checkPure, checkInfinite, checkReplace, fixReplace, checkYi, checkNames, checkMoney, moneyFindings, MONEY_ALLOW, parseDiff, dropMoved, infiniteNames, yiHits, runAll, PURE_ALLOW, INFINITE_ALLOW, RENAMES, YI_RE };
