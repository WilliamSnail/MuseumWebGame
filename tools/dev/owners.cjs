// 這塊是誰負責的：開工、寫路線圖時問一次（翊文 12-24：「分工這件事情看看流程有沒有要改，你一直沒有做」）。
// 為什麼：誰負責什麼寫在 docs/操作/session分工.md 的表裡，可是沒有工具會問。12-24 早上總 session 一次寫了六件事，全寫成自己做。
//   npm run wt 用 --where 和 --road 查（new_worktree.cjs）；合併前查路線圖新加的行（tools/check/log_proof.cjs）。
// 字寧可少：漏抓沒關係，亂擋會讓大家不理它。改這張表要跟 session分工.md 的表一起改。
"use strict";

// name：要交給誰；team：同一組（自己人，不擋）；words：內容有這些字就是這一組的
const GROUPS = [
  { name: "測試", team: ["測試"], words: /實測(?!工具|過)|回歸|走一遍(?!的檢查)|走一輪|複測|撥時鐘|時間撥到|玩到一半/g },
  { name: "美術統籌", team: ["美術統籌", "美術重審", "美術重審&輔助", "美術輔助2", "立體動畫", "美術"], words: /畫面(?!那次量)|版面(?!檢查)|介面|配色|動畫|(?<!帽子[^。；，：]{0,8})素材(?![^。；，：]{0,8}帽子)|字太小|跑版|太擠|擠扁|跑出去|按鈕太高/g },
  { name: "數值平衡", team: ["數值平衡"], words: /GDP|機率|勝率|利率|模擬(?!器)|經濟|平衡/gi },
  { name: "延伸劇情世界", team: ["延伸劇情世界", "劇情審查"], words: /劇本|帳本|劇情|旅客的故事|週檔/g },
  // 兩個寫程式的（翊文 12-24）。放最後：跟畫面、數字、劇情一樣多的時候，先給專門的。只說「拍賣」「手作坊」「帽子」不算，那常常是畫面或實測
  { name: "程式設計1", team: ["程式設計1"], words: /公開喊價|拍賣的?規則|伺服器的?規則/g },
  { name: "程式設計2", team: ["程式設計2"], words: /帽子[^。；，：]{0,8}素材|素材[^。；，：]{0,8}帽子|手作坊的?規則|存檔欄位/g },
];
const SESSIONS = [...GROUPS.flatMap(g => g.team), "總 session", "主 session"];
// 名字本身不是內容（「數值平衡還沒看過」不算這行在講平衡）
const NAMES = new RegExp(["延伸劇情世界", "劇情審查", "劇情統籌", "數值平衡", "美術統籌", "美術重審&輔助", "美術重審", "美術輔助2", "立體動畫", "程式設計1", "程式設計2"].join("|"), "g");

// 只留「要做什麼」：欄位（｜誰…、→ 檔案）、括號裡的說明、程式字、引用的話都拿掉；粗體標題裡的引號字留著
function clean(text) {
  const bold = [];
  let s = String(text || "").split("｜")[0].replace(/\*\*(.+?)\*\*/g, (m, t) => { bold.push(t); return " "; });
  s = s.replace(/`[^`]*`/g, " ").replace(/「[^」]*」/g, " ");
  s = [bold.join(" "), s].join(" ");
  for (let before = ""; before !== s;) { before = s; s = s.replace(/（[^（）]*）|\([^()]*\)/g, " "); }
  return s.replace(NAMES, " ");
}

// 回傳該負責的 session 名字；是我自己或同一組、或看不出來，回空字串。比哪一組對到的詞多（同一個詞只算一次）；一樣多，我那一組優先，不然照表的順序
function ownerOf(text, meSession) {
  const s = clean(text), hits = GROUPS.map(g => ({ g, n: new Set(s.match(g.words)).size })).filter(x => x.n);
  if (!hits.length) return "";
  const top = Math.max(...hits.map(x => x.n)), best = hits.filter(x => x.n === top);
  return best.some(x => x.g.team.includes(meSession)) ? "" : best[0].g.name;
}

// 「誰」欄裡寫了哪些 session（人名、不認得的不算）
function whoOf(line) {
  const m = /｜\s*誰\s*([^｜]*)/.exec(line);
  if (!m) return null;
  return m[1].replace(/（[^）]*）/g, "").split(/[、・，,／/＋+]/).map(x => x.trim().replace(/(做|決定)$/, "").replace(/^(測試|數值平衡|美術統籌) session$/, "$1")).filter(x => SESSIONS.includes(x));
}

// 路線圖的行 → 該交給別人、卻寫成別的 session 做的。fresh(line)：是不是這次新加的。沒寫「誰」的小行，跟著上面那一行
function roadOwners(roadmap, fresh = () => true) {
  const out = [], up = [];
  String(roadmap).split("\n").forEach((line, i) => {
    const m = /^(\s*)- (.*)$/u.exec(line.replace(/\r$/, ""));
    if (!m) return;
    while (up.length && up[up.length - 1].depth >= m[1].length) up.pop();
    const parent = up[up.length - 1], who = whoOf(line), mine = line.includes("自己做：");
    const here = who ? { depth: m[1].length, who, mine } : { depth: m[1].length, who: parent ? parent.who : [], mine: mine || !!(parent && parent.mine) };
    up.push(here);
    const body = /^(⬜|🔶)\s*(.*)$/u.exec(m[2]);
    if (!body || !here.who.length || here.mine || !fresh(line)) return;
    const owners = here.who.map(w => ownerOf(body[2], w));
    if (owners.every(Boolean)) out.push({ n: i + 1, line: line.trim(), who: here.who.join("、"), owner: owners[0] });
  });
  return out;
}
// 認同一行用的：拿掉狀態和欄位，留標題（沒標題就留開頭）。改狀態、改後面的字不算新的一行
const keyOf = line => { const s = line.trim().replace(/^- (⬜|🔶|⏳|✅)?\s*/u, "").split("｜")[0], t = /\*\*(.+?)\*\*/.exec(s); return t ? t[1] : s.slice(0, 20); };
const freshSince = base => { const old = new Set(String(base).split("\n").filter(l => /^\s*- /.test(l)).map(keyOf)); return line => !old.has(keyOf(line)); };

const blockText = owner => `這塊平常是 ${owner} 負責。交給它：路線圖那行寫「誰 ${owner}」→ 交代寫成 .claude/交接/ 的檔 → 傳訊息。要自己做就加 --mine "原因"`;

module.exports = { GROUPS, ownerOf, whoOf, roadOwners, keyOf, freshSince, blockText, clean };
