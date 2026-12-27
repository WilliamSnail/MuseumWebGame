// 館內 NPC 的內容檢查：node tools/check/npc_check.cjs（npm test 會跑；tools/content/day/week_check.cjs 也會呼叫）
// 檢查 content/npc/*.json：每位 NPC 一個檔，檔名＝id。格式見 content/README.md 第八節，規劃在 docs/規劃/NPC/館內NPC規劃.md。
// 規則（數字都在 shared/core/config.js 的 NUM.npc）：必填欄位、id 和名字不重複、地點和喜好只能用允許的、預算在那一級的範圍內而且每位不一樣、
// 沒有真人／品牌／政黨（跟週劇情壹樣的禁用字）、不破梗（帳本 mysteries 的謎底字句）、劇情角色（trace）不露臉、不帶錢。
// 別的檔可以 require 這支：checkNpc({ npcs, ledger })（test/npc/npc_check.test.cjs 用壞資料測）。
const fs = require("fs"), path = require("path");
const { load } = require("../../test/load_shared.cjs");
const G = load();
const ROOT = path.join(__dirname, "..", "..");
const DIR = path.join(ROOT, "content", "npc");
const NP = G.NUM.npc;
const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);
const len = s => [...String(s).replace(/\n/g, "")].length;
const asList = v => Array.isArray(v) ? v : v ? [v] : [];

// 破梗：帳本 mysteries 的謎底（truth、understood）這些說法不能出現在 NPC 的字裡。固定的字句 ＋ 跟謎底「連續 6 個字壹樣」就擋
const SPOILERS = ["下一位館長", "下壹位館長", "下任館長", "交接", "算進去", "數的人", "水閘", "水下", "別的館", "總帳", "被載去", "推回去", "拒絕被寫", "也是多出來的", "他就是", "牠就是", "還沒算完", "在B4"];
// 劇情角色（trace）不露臉：不寫長相和出場
const FACE = ["長相", "臉", "樣子", "模樣", "眼睛", "眼神", "顏色", "露面", "現身", "親自", "走進來", "走出來", "開口說"];
const MARKS = /[\s，。、；：！？「」『』（）()\[\]【】《》…—,.;:!?"'·]/g;

function readNpc(dir = DIR) {
  const npcs = [], bad = [];
  if (!fs.existsSync(dir)) return { npcs, bad };
  for (const f of fs.readdirSync(dir).sort()) {
    if (!f.endsWith(".json")) continue;
    try { const o = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")); o.__file = f; npcs.push(o); } catch (e) { bad.push(`content/npc/${f}：JSON 讀不出來（${e.message}）`); }
  }
  return { npcs, bad };
}

// npcs：readNpc 的結果；ledger：帳本（可以是 null，就不比對謎底和角色）；banned：禁用字（不給就用 week_check 的）
function checkNpc({ npcs = [], bad = [], ledger = null, banned = null, clients = null } = {}) {
  const errors = bad.slice(), warnings = [];
  const E = (w, m) => errors.push(`${w}：${m}`), W = (w, m) => warnings.push(`${w}：${m}`);
  const BAN = banned || require("../content/day/week_check.cjs").BANNED;
  const L = NP.limits;
  const mysteries = ledger && ledger.mysteries && Array.isArray(ledger.mysteries.list) ? ledger.mysteries.list : [];
  const tieIds = new Set([...mysteries.map(m => m.id), ...asList(ledger && ledger.sideArcs && ledger.sideArcs.list).map(a => a.id)].filter(Boolean));
  const truths = mysteries.flatMap(m => [m.truth, m.understood]).filter(s => typeof s === "string").map(s => s.replace(MARKS, ""));
  const grams = new Set(); truths.forEach(t => { for (let i = 0; i + 6 <= t.length; i++) grams.add(t.slice(i, i + 6)); });
  const ledgerChars = asList(ledger && ledger.characters).map(c => c && c.name);
  // 季節的節奏（11-14，翊文：「可以留，要跟每日排程整合」）：故事段 ties 到第 N 季的謎（N ≥ 2）時，日期（from）不該早於第 N−1 季的謎都收線之後（closeBy 那週的週日）。
  //   只警告、不擋：帳本說第 1 季季末就知道「多出來的在排隊」，所以第 2 季的謎早一點碰到可以，但要排程自己看過、PR 裡說一聲。
  const isoSunday = w => { const m = /^(\d{4})-W(\d{2})$/.exec(String(w || "")); if (!m) return null; const jan4 = Date.UTC(+m[1], 0, 4), dow = (new Date(jan4).getUTCDay() + 6) % 7, mon = jan4 - dow * 86400000 + (+m[2] - 1) * 7 * 86400000; return new Date(mon + 6 * 86400000).toISOString().slice(0, 10); };
  const seasonOf = {}, seasonEnd = {};
  mysteries.forEach(m => { const n = +m.season; if (!(n >= 1)) return; seasonOf[m.id] = n; const d = isoSunday(m.closeBy); if (d && (!seasonEnd[n] || d > seasonEnd[n])) seasonEnd[n] = d; });
  // 謎收線超過兩週、支線收掉（stop）以後的旅客段不要再綁著它：排程看 ties 寫東西，會去寫已經有答案的事。2026-12-28 起才看，以前的已經播了
  const tieOver = {};
  mysteries.forEach(m => { const d = isoSunday(m.closeBy); if (d) tieOver[m.id] = G.addDays(d, 14); });
  asList(ledger && ledger.sideArcs && ledger.sideArcs.list).forEach(a => { if (a.stop) tieOver[a.id] = "2026-12-27"; });

  // 畫面上的字：壹不用一、不能有真人品牌政黨、不能有英文字母（名字例外：劇情角色的名字是帳本的）、不破梗
  const text = (w, s, max, o = {}) => {
    if (typeof s !== "string" || !s.trim()) { if (!o.optional) E(w, "要有字"); return; }
    if (max && len(s) > max) E(w, `太長了（${len(s)} 字，最多 ${max}）`);
    if (!o.legacy && s.includes("一")) E(w, "畫面上的字用「壹」，不要用「一」（決定 0001）");
    const hit = BAN.find(x => s.includes(x)); if (hit) E(w, `有禁用字「${hit}」（真人、品牌、政黨、災難…，docs/規則/界線.md）`);
    if (!o.latin && /[A-Za-z]/.test(s.replace(/B\d/g, ""))) E(w, "不要有英文字母（品牌、別人的作品名；樓層寫 B1 可以）");
    const sp = !o.legacy && SPOILERS.find(x => s.includes(x)); if (sp) E(w, `破梗：不能寫「${sp}」（帳本 mysteries 的謎底；NPC 只能遇到痕跡、聽說）`);
    const t = o.legacy ? "" : s.replace(MARKS, ""); for (let i = 0; i + 6 <= t.length; i++) if (grams.has(t.slice(i, i + 6))) { E(w, `破梗：「${t.slice(i, i + 6)}」跟帳本的謎底字句壹樣，改成只寫看到的痕跡`); break; }
    if (o.trace) { const f = FACE.find(x => s.includes(x)); if (f) E(w, `劇情角色不露臉、不寫長相和出場：不能寫「${f}」（帳本 characters.how）`); }
  };
  const route = (w, r, o = {}) => {
    if (!isObj(r)) { E(w, "route 要是 { 地點: 權重 }"); return; }
    Object.entries(r).forEach(([k, v]) => { if (!NP.places.includes(k)) E(w, `地點「${k}」不認得（只能 ${NP.places.join("、")}）`); else if (!Number.isInteger(v) || v < 0 || v > NP.routeMax) E(w, `${k} 的權重要是 0～${NP.routeMax} 的整數`); });
    if (o.need && !Object.values(r).some(v => v > 0)) E(w, "至少要有壹個地方權重大於 0");
  };
  const likes = (w, a, o = {}) => {
    if (!Array.isArray(a) || a.length > NP.likesMax || (o.need && !a.length)) { E(w, `likes 要是 ${o.need ? 1 : 0}～${NP.likesMax} 個的陣列`); return; }
    const ok = [...NP.places, ...NP.likeThemes, ...NP.likeRarity];
    a.forEach(x => { if (!ok.includes(x)) E(w, `喜好「${x}」不認得（地點 ${NP.places.join("、")}；展廳主題 ${NP.likeThemes.join("、")}；畫的稀有度 ${NP.likeRarity.join("、")}）`); });
    if (new Set(a).size !== a.length) E(w, "喜好有重複");
  };

  const ids = new Set(), names = new Set(), perDays = new Map(), saves = new Map(), PFX = { visitor: "v-", client: "c-", trace: "t-" };
  npcs.forEach((n, i) => {
    const id = isObj(n) && typeof n.id === "string" ? n.id : "", w = `content/npc/${isObj(n) && n.__file || "第 " + (i + 1) + " 筆"}`;
    if (!isObj(n)) { E(w, "要是物件"); return; }
    const allowed = ["id", "name", "kind", "note", "ledger", "story", "likes", "route", "budget", "job", "arc", "branch", "casino", "cellar", "bond", "stay", "talk", "chat", "chatPairs", "errands", "food", "auction", "__file"]; // job：隸屬哪個單位（內容由 tools/check/world_check.cjs 檢查，決定 0086）
    if (n.bond != null) { // 旅客好感度的文字（11-22）：稱號、送禮喜好和反應；格式照交代人（content/givers）
      const b = n.bond, bw = w + ".bond", BAD = /[A-Za-z0-9]|贏|輸|賺|賠|籌碼|掏錢/, CATS = ["稀有度", "心情", "顏色", "帽子", "姿勢"], RAR = ["普通", "稀有", "超稀有", "傳說級稀有", "不可名狀"];
      if (!isObj(b)) E(bw, "要是物件");
      else {
        const t = b.title;
        if (t != null) { if (!isObj(t) || !/^[a-z]+$/.test(t.id || "") || typeof t.name !== "string" || [...t.name].length < 1 || [...t.name].length > 12 || typeof t.desc !== "string" || !t.desc.trim()) E(bw + ".title", "要是 { id（小寫英文）, name（1～12 字）, desc }"); else if (BAD.test(t.name + t.desc)) E(bw + ".title", "稱號不能有英文、數字、輸贏賺賠"); }
        const g = b.gift;
        if (g != null) {
          if (!isObj(g)) E(bw + ".gift", "要是物件");
          else {
            ["likes", "dislikes"].forEach(k => { if (g[k] == null) return; if (!isObj(g[k])) { E(bw + ".gift." + k, "要是物件"); return; } Object.entries(g[k]).forEach(([c, a]) => { if (!CATS.includes(c)) E(bw + ".gift." + k, "欄位只能是 " + CATS.join("、")); else (Array.isArray(a) ? a : []).forEach(v => { const ok = v === "失敗作" ? c === "稀有度" : c === "稀有度" ? RAR.includes(v) : G.optOf(c, v); if (!ok) E(bw + ".gift." + k + "." + c, "「" + v + "」不是圖鑑裡的選項"); }); }); });
            ["love", "ok", "off", "first"].forEach(k => { if (!Array.isArray(g[k]) || !g[k].length) E(bw + ".gift." + k, "要有至少壹句"); else g[k].forEach(x => { if (typeof x !== "string" || !x.trim() || [...x].length > 30) E(bw + ".gift." + k, "每句 1～30 字"); else if (BAD.test(x)) E(bw + ".gift." + k, "「" + x + "」不能有英文、數字、輸贏賺賠、掏錢"); }); });
          }
        }
      }
    }
    Object.keys(n).forEach(k => { if (!allowed.includes(k)) E(w, `不認得欄位「${k}」（只能 ${allowed.filter(x => x !== "__file").join("、")}）`); });
    if (!/^[a-z][a-z0-9-]{2,23}$/.test(id)) { E(w, "id 要是英文小寫、數字、-（3～24 字，開頭是字母）"); return; }
    if (n.__file && n.__file !== id + ".json") E(w, `檔名要跟 id 壹樣（${id}.json）`);
    if (ids.has(id)) E(w, `id「${id}」重複了`); ids.add(id);
    if (!NP.kinds.includes(n.kind)) { E(w, `kind 要是 ${NP.kinds.join("、")} 其中壹個`); return; }
    if (!id.startsWith(PFX[n.kind])) E(w, `${n.kind} 的 id 要用「${PFX[n.kind]}」開頭`);
    const trace = n.kind === "trace";
    text(w + ".name", n.name, L.name, { legacy: true, latin: trace });
    if (typeof n.name === "string") { if (names.has(n.name)) E(w, `名字「${n.name}」重複了（每個 NPC 都要有自己的名字）`); names.add(n.name); }
    text(w + ".story", n.story, L.story, { trace });
    if (n.kind === "client") text(w + ".note", n.note, L.note, { legacy: true, latin: true }); // 委託人的 note 是 shared/core/content.js CLIENTS 的原文，不改
    else if (n.note !== undefined) E(w, "note 只有委託人（client）有（原文來自 shared/core/content.js 的 CLIENTS）");
    if (trace) {
      if (typeof n.ledger !== "string" || (ledger && !ledgerChars.includes(n.ledger))) E(w, "劇情角色要有 ledger：帳本 characters 裡那位的名字");
    } else if (n.ledger !== undefined) E(w, "ledger 只有劇情角色（trace）有");
    likes(w + ".likes", n.likes, { need: !trace }); route(w + ".route", n.route, { need: !trace });
    if (trace && (asList(n.likes).length || Object.keys(isObj(n.route) ? n.route : {}).length)) E(w, "劇情角色不去哪裡、不喜歡什麼：likes 要空的、route 要空的（只留痕跡，不計人數）");

    // 預算：tier 的範圍；max ≤ perDay；取壹千的倍數；每位 perDay 不壹樣
    const b = n.budget, bw = w + ".budget";
    if (!isObj(b) || !NP.tiers[b.tier]) E(bw, `要寫成 { tier, perDay, max }，tier 是 ${Object.keys(NP.tiers).join("、")} 其中壹個`);
    else {
      const T = NP.tiers[b.tier];
      if (trace !== (b.tier === "none")) E(bw, trace ? "劇情角色只能是 none（不帶錢）" : "none 只給劇情角色");
      [["perDay", "壹天最多花"], ["max", "單筆最多"]].forEach(([k, label]) => {
        if (!Number.isInteger(b[k]) || b[k] < T[k][0] || b[k] > T[k][1]) E(bw, `${k}（${label}）要是 ${T[k][0]}～${T[k][1]} 的整數（${b.tier}「${T.label}」那壹級的範圍）`);
        else if (b[k] % 1000) E(bw, `${k} 要取壹千的倍數`);
      });
      if (Number.isInteger(b.perDay) && Number.isInteger(b.max) && b.max > b.perDay) E(bw, "max（單筆）不能比 perDay（壹天）多");
      if (!trace && Number.isInteger(b.perDay)) { if (perDays.has(b.perDay)) E(bw, `perDay ${b.perDay} 跟「${perDays.get(b.perDay)}」壹樣（每個 NPC 能拿的數目要不壹樣）`); else perDays.set(b.perDay, n.name); }
      // 週薪和存款（決定 0240）：來館的人都要寫；存款每個人不壹樣（沒有存款的寫 0）
      if (!trace) [["week", "每週收入", 200000], ["save", "存款", 300000000]].forEach(([k, label, hi]) => { if (!Number.isInteger(b[k]) || b[k] < 0 || b[k] > hi) E(bw, `${k}（${label}）要是 0～${hi} 的整數`); });
      if (!trace && b.save > 0) { if (saves.has(b.save)) E(bw, `save ${b.save} 跟「${saves.get(b.save)}」壹樣（每個人的存款要不壹樣）`); else saves.set(b.save, n.name); }
      if (b.topup !== undefined && !(Number.isInteger(b.topup) && b.topup > 0 && b.topup <= b.save)) E(bw, "topup（存款調高了多少）要是 1～save 的整數");
      // 架上買畫自己的規矩（決定 0269，可以不寫）：tier 只買到第幾級（0 起算，拍賣那幾級不行）、gapDays 兩次至少隔幾天
      if (b.shelf !== undefined && !(isObj(b.shelf) && Object.keys(b.shelf).every(k => k === "tier" || k === "gapDays") && Number.isInteger(b.shelf.tier) && b.shelf.tier >= 0 && b.shelf.tier < G.NUM.auction.minTier && Number.isInteger(b.shelf.gapDays) && b.shelf.gapDays > 0)) E(bw, `shelf 要是 { tier: 0～${G.NUM.auction.minTier - 1}, gapDays: 正整數 }`);
      Object.keys(b).forEach(k => { if (!["tier", "perDay", "max"].concat(trace ? [] : ["week", "save", "topup", "refill", "shelf"]).includes(k)) E(bw, `不認得「${k}」`); });
    }

    // 待得久的常客（可以不寫）：daily 每天一定來（route 寫了的地方都去）、mul 每站待的時間乘幾倍
    if (n.stay !== undefined) {
      const sw = w + ".stay", s = n.stay;
      if (trace) E(sw, "劇情角色不來館裡，不要寫 stay");
      else if (!isObj(s)) E(sw, "要寫成 { daily, mul }");
      else {
        const extra = s.perWeek !== undefined || s.night !== undefined; // 照次數來的、晚上去賭場的：daily、mul 可以不寫
        if ((!extra || s.daily !== undefined) && typeof s.daily !== "boolean") E(sw, "daily 要是 true 或 false");
        if ((!extra || s.mul !== undefined) && !(Number.isFinite(s.mul) && s.mul >= 1 && s.mul <= 3)) E(sw, "mul 要是 1～3 的數字");
        if (s.perWeek !== undefined && !(Number.isFinite(s.perWeek) && s.perWeek > 0 && s.perWeek <= 7)) E(sw, "perWeek 要是 0～7（一週大約來幾次）");
        if (s.night !== undefined && typeof s.night !== "boolean") E(sw, "night 要是 true 或 false");
        if (s.night === true && n.casino && n.casino.table === false) E(sw, "不上牌桌的人不能排晚上的賭場");
        const hours = f => Array.isArray(f) && f.length === 2 && f.every(h => Number.isInteger(h * 2)) && f[0] >= 5 && f[1] <= 29 && f[0] <= f[1]; // 鐘點，可以寫半點（19.5）；凌晨寫 24～29
        if (s.from !== undefined && !hours(s.from)) E(sw, "from 要是 [幾點, 幾點]（5～29）");
        if (s.early !== undefined && !(isObj(s.early) && Number.isInteger(s.early.oneIn) && s.early.oneIn >= 2 && hours(s.early.from))) E(sw, "early 要是 { oneIn: 2 以上, from: [幾點, 幾點] }");
        if (s.until !== undefined && !(s.daily === true && typeof s.until === "string" && /^(0[5-9]|1\d|2[0-8]):[0-5]\d$/.test(s.until))) E(sw, "until 是最早幾點離開，寫 \"23:50\" 這樣（05:00～28:59），只有 daily 的常客可以寫");
        Object.keys(s).forEach(k => { if (!["daily", "mul", "from", "early", "until", "perWeek", "night"].includes(k)) E(sw, `不認得「${k}」`); });
      }
    }

    // 展廳留言（可以不寫）：每天輪壹句，代替故事線的字。天天來的人壹定要寫，不然每天留同壹句
    if (n.chat !== undefined) { // 聊聊（決定 0262）：七種話；table 是牌桌版，「｜」分兩個泡泡，每段 14 字以內
      const MIN = { normal: 6, arrive: 1, leave: 1, annoyed: 1, lowSan: 1, close: 1, table: 3 };
      if (trace || !isObj(n.chat)) E(w + ".chat", "要是物件，劇情角色不寫");
      else {
        Object.keys(n.chat).forEach(k => { if (!MIN[k]) E(w + ".chat", `不認得「${k}」`); });
        Object.entries(MIN).forEach(([k, min]) => { const a = n.chat[k]; if (!Array.isArray(a) || a.length < min) E(`${w}.chat.${k}`, `要至少 ${min} 句`); else a.forEach((s, i) => { if (k === "table") String(s).split("｜").forEach(x => text(`${w}.chat.${k}[${i}]`, x, 14)); else text(`${w}.chat.${k}[${i}]`, s, 30); }); });
      }
    }
    if (n.chatPairs !== undefined) { // 兩個人接話：{ 另一位的 id: [[他說, 對方說]] }
      if (!n.chat || !isObj(n.chatPairs)) E(w + ".chatPairs", "要是物件，而且自己要有 chat");
      else Object.entries(n.chatPairs).forEach(([o, talks]) => {
        const p = npcs.find(x => isObj(x) && x.id === o);
        if (o === n.id || !p || !p.chat) E(`${w}.chatPairs.${o}`, "對方要是另壹位有 chat 的旅客");
        if (!Array.isArray(talks) || !talks.length || talks.some(t => !Array.isArray(t) || t.length !== 2)) E(`${w}.chatPairs.${o}`, "每段是兩句");
        else talks.forEach((t, i) => t.forEach(s => text(`${w}.chatPairs.${o}[${i}]`, s, 30)));
      });
    }
    if (n.errands !== undefined) { // 專屬的拜託（決定 0263）：種類同交代人的，多壹種 board（看公佈欄）；花錢的可以附 alt
      const KINDS = ["visit", "eat", "cellar", "read", "tell", "board"]; // 不收 spot：找不同那天不一定跳得出來
      const one = (ew, e, alt) => {
        if (!isObj(e) || !KINDS.includes(e.kind)) return E(ew, `kind 只能是 ${KINDS.join("、")}`);
        text(ew + ".ask", e.ask, 30); text(ew + ".done", e.done, 30);
        if (e.kind === "tell") { const p = npcs.find(x => isObj(x) && x.id === e.to); if (e.to === n.id || !p || !p.chat) E(ew, "tell 要有 to，是另壹位可以聊聊的旅客"); } else if (e.to !== undefined) E(ew, "只有 tell 可以有 to");
        if (e.alt !== undefined) { if (alt || e.kind !== "eat") E(ew, "只有要花籌碼的（eat）附 alt"); else one(ew + ".alt", e.alt, true); }
        else if (e.kind === "eat" && !alt) E(ew, "eat 要附 alt（籌碼不夠時換不花錢的）");
      };
      if (trace || !Array.isArray(n.errands) || n.errands.length < 3 || n.errands.length > 9) E(w + ".errands", "要是 3～9 件的陣列，劇情角色不寫");
      else n.errands.forEach((e, i) => one(`${w}.errands[${i}]`, e));
    }
    if (n.talk !== undefined) {
      if (trace) E(w + ".talk", "劇情角色不留言，不要寫 talk");
      else if (!Array.isArray(n.talk) || n.talk.length < 6 || n.talk.length > (n.id === "v-jie" ? 30 : n.id === "v-wei" ? 16 : 14) || new Set(n.talk).size !== n.talk.length) E(w + ".talk", "要是 6～14 句的陣列，不能重複");
      else n.talk.forEach((s, i) => text(`${w}.talk[${i}]`, s, 30));
    } else if (n.stay && n.stay.daily === true) E(w, "天天來的常客要寫 talk（展廳留言 6 句以上，每天輪壹句）");

    // 賭場打法和台詞（旅客、委託人才有；劇情角色不放）
    if (n.casino !== undefined) {
      const cw = w + ".casino", c = n.casino, CATS = ["accept", "refuse", "sit", "win", "lose", "bust", "bj", "push", "cheer", "leave"];
      const MORE = G.HD_SAY_KINDS.filter(k => !CATS.includes(k)).concat(G.NPC_CAS_KINDS.filter(k => !CATS.includes(k)), ["broke", "again"], G.NPC_LIVE_KINDS); // NPC_LIVE_KINDS：打牌當中、注意到你（決定 0255），1 句就可以 // 德州打牌時說的（12-25，shared/casino/holdem_say.js）、走過來問「可以坐嗎？」和被說先不要（決定 0241）：可以不寫，沒寫用通用台詞
      const said = (w, s) => (typeof s === "string" ? s.split("｜") : [s]).forEach(p => text(w, typeof p === "string" ? p.split("{牌}").join("同花順") : p, G.HD_SAY_LEN)); // 泡泡放得下的長度；「｜」分兩個泡泡
      if (trace) E(cw, "劇情角色不去賭場，不要寫 casino");
      else if (!isObj(c)) E(cw, "要寫成 { style, lines }");
      else if (c.table !== undefined) { if (c.table !== false || Object.keys(c).length > 1) E(cw, "不上牌桌的旅客（小孩）只寫 { table: false }，不用打法和台詞"); }
      else {
        Object.keys(c).forEach(k => { if (!["play", "style", "holdem", "lines", "about", "reply", "ownLine", "quirk", "race"].includes(k)) E(cw, `不認得「${k}」（只能 play、quirk、style、holdem、lines、about、reply、ownLine、race）`); });
        if (c.race !== undefined) { if (!isObj(c.race)) E(cw + ".race", "要是 { sit、look…: [句子] }"); else for (const [k, v] of Object.entries(c.race)) { const [kind, tag, more] = k.split("@"); if (!G.RACE_SAY_KINDS.concat(G.RACE_SAY_LIVE, Object.keys(G.RACE_SAY_TWO)).includes(kind) || more !== undefined || (tag !== undefined && !G.RACE_SAY_TAG.test(tag)) || !Array.isArray(v) || v.length < (tag === undefined && !G.RACE_SAY_TWO[kind] ? 2 : 1)) E(cw + ".race." + k, `只能 ${G.RACE_SAY_KINDS.concat(G.RACE_SAY_LIVE, Object.keys(G.RACE_SAY_TWO)).join("、")}（可加 @條件，見 race_say.js），不帶條件的每格至少 2 句`); else v.forEach((x, i) => text(`${cw}.race.${k}[${i}]`, x, G.HD_SAY_LEN)); } }
        if (c.quirk !== undefined) { if (!isObj(c.quirk)) E(cw + ".quirk", "要是 { hit17、stand、river、tilt、back、follow: [句子] }"); else for (const [k, v] of Object.entries(c.quirk)) { if (!["hit17", "stand", "river", "tilt", "back", "follow"].includes(k) || !Array.isArray(v) || !v.length) E(cw + ".quirk." + k, "只能 hit17、stand、river、tilt、back、follow，每格至少壹句"); else v.forEach((x, i) => text(`${cw}.quirk.${k}[${i}]`, x, G.HD_SAY_LEN)); } }
        if (c.play !== undefined && !G.NUM.casino.npcCas.play[c.play]) E(cw, "play 要是 NUM.casino.npcCas.play 有的名字（自己的打法，決定 0259）");
        if (!["careful", "basic", "bold", "wild"].includes(c.style)) E(cw + ".style", "要是 careful、basic、bold、wild 其中壹個");
        if (c.holdem !== undefined && !["careful", "basic", "bold", "wild"].includes(c.holdem)) E(cw + ".holdem", "德州打法要是 careful、basic、bold、wild 其中壹個");
        if (!isObj(c.lines)) E(cw + ".lines", "要是物件");
        else {
          Object.keys(c.lines).forEach(k => { if (!CATS.includes(k) && !MORE.includes(k)) E(cw + ".lines", `不認得「${k}」（只能 ${CATS.concat(MORE).join("、")}）`); });
          CATS.concat(MORE.filter(k => c.lines[k] !== undefined)).forEach(k => {
            const a = c.lines[k];
            // 三位常客最常說的贏、輸、喝采寫到六句（翊文 12-25：「對話沒有很多」）
            const most = ["v-jie", "v-wei", "v-bin"].includes(n.id) && ["win", "lose", "cheer"].includes(k) ? 6 : n.id === "v-jie" ? 6 : 4; // 杰哥的口頭禪多（翊文 12-25）
            if (!Array.isArray(a) || a.length < (G.NPC_LIVE_KINDS.includes(k) ? 1 : 2) || a.length > most) { E(`${cw}.lines.${k}`, `要是 2～${most} 句的陣列`); return; }
            a.forEach((s, i) => { if (typeof s !== "string" || !s.trim() || [...s].length > 30) E(`${cw}.lines.${k}[${i}]`, "每句要是 1～30 字的文字"); else if (MORE.includes(k)) { said(`${cw}.lines.${k}[${i}]`, s); if (k === "call" && /跟|過牌/.test(s)) E(`${cw}.lines.call[${i}]`, "跟牌、過牌都會說這句，不能寫「跟」「過牌」"); if (/^ask/.test(k) && [...s].length > 10) E(`${cw}.lines.${k}[${i}]`, "最多 10 個字：手機的小卡壹行只放得下這麼多，多壹行會蓋到公共牌"); } });
          });
        }
        // 聽到某某那句裡有這幾個字，我回壹句：[{ who 旅客 id, hear, say: [1～4 句] }]
        if (c.reply !== undefined) {
          if (!Array.isArray(c.reply) || !c.reply.length) E(cw + ".reply", "要是 [{ who, hear, say }] 的陣列，沒有就不要寫");
          else c.reply.forEach((x, i) => {
            const aw = `${cw}.reply[${i}]`;
            if (!isObj(x)) { E(aw, "要寫成 { who, hear, say }"); return; }
            Object.keys(x).forEach(k => { if (!["who", "hear", "say"].includes(k)) E(aw, `不認得「${k}」（只能 who、hear、say）`); });
            const from = npcs.find(y => y && y.id === x.who && y.kind !== "trace"), fc = from && isObj(from.casino) ? from.casino : {};
            if (x.who === id || !from) E(aw + ".who", `「${x.who}」要是另外壹位旅客或委託人的 id`);
            const heard = Object.values(isObj(fc.race) ? fc.race : {}).concat(Object.values(isObj(fc.lines) ? fc.lines : {})).concat((Array.isArray(fc.about) ? fc.about : []).map(y => y && y.say)).flat().concat((Array.isArray(fc.reply) ? fc.reply : []).map(y => y && y.say).flat()).filter(s => typeof s === "string"); // 接話的接話：他回別人的那句也聽得到
            if (typeof x.hear !== "string" || !x.hear.trim()) E(aw + ".hear", "要寫他那句裡的幾個字");
            else if (from && !heard.some(s => s.includes(x.hear))) E(aw + ".hear", `「${x.hear}」在 ${x.who} 的台詞（lines、about）裡找不到，永遠接不到`);
            if (c.reply.findIndex(y => isObj(y) && y.who === x.who && y.hear === x.hear) !== i) E(aw, "同壹個人、同幾個字寫了兩次，合成壹條");
            if (!Array.isArray(x.say) || !x.say.length || x.say.length > 4) E(aw + ".say", "要是 1～4 句的陣列"); else x.say.forEach((s, k) => said(`${aw}.say[${k}]`, s));
          });
        }
        // 某某在同壹張德州桌、做了某件事時我說的話：[{ who 旅客 id, when, say: [1～4 句] }]
        if (c.about !== undefined) {
          if (!Array.isArray(c.about) || !c.about.length) E(cw + ".about", "要是 [{ who, when, say }] 的陣列，沒有就不要寫");
          else c.about.forEach((x, i) => {
            const aw = `${cw}.about[${i}]`;
            if (!isObj(x)) { E(aw, "要寫成 { who, when, say }"); return; }
            Object.keys(x).forEach(k => { if (!["who", "when", "say"].includes(k)) E(aw, `不認得「${k}」（只能 who、when、say）`); });
            if (x.who === id || !npcs.some(y => y && y.id === x.who && y.kind !== "trace")) E(aw + ".who", `「${x.who}」要是另外壹位旅客或委託人的 id`);
            if (!G.HD_SAY_WHEN.includes(x.when)) E(aw + ".when", `只能是 ${G.HD_SAY_WHEN.join("、")}`);
            if (c.about.findIndex(y => isObj(y) && y.who === x.who && y.when === x.when) !== i) E(aw, "同壹個人、同壹件事寫了兩次，合成壹條");
            if (!Array.isArray(x.say) || !x.say.length || x.say.length > 4) E(aw + ".say", "要是 1～4 句的陣列"); else x.say.forEach((s, k) => said(`${aw}.say[${k}]`, s));
          });
        }
      }
    }
    // 餐車、拍賣自己的話（決定 0254 第 3 項）：沒寫的照舊
    for (const [k, keys] of [["food", ["hi", "buy"]], ["auction", ["counter"]]]) {
      if (n[k] === undefined) continue;
      const L = isObj(n[k]) && isObj(n[k].lines) ? n[k].lines : null;
      if (trace || !L || Object.keys(n[k]).length > 1 || Object.keys(L).some(x => !keys.includes(x) && !(k === "food" && x === "rich"))) { E(`${w}.${k}`, `要是 { lines: { ${keys.join("、")} } }，劇情角色不寫`); continue; }
      keys.concat(k === "food" && L.rich !== undefined ? ["rich"] : []).forEach(x => { const a = L[x]; if (!Array.isArray(a) || !a.length || a.length > (n.id === "v-jie" ? 8 : 4)) E(`${w}.${k}.lines.${x}`, "要是 1～4 句的陣列"); else a.forEach((s, i) => text(`${w}.${k}.lines.${x}[${i}]`, s, 30)); });
    }
    if (!trace && n.casino === undefined) E(w, "旅客、委託人要有 casino（賭場打法和台詞）");

    // 一起下地下收藏庫（決定 0149）：有 cellar 欄位的才邀得動。劇情角色絕對不能有；role 是專長；from 是這位開放的日期；lines 是自己的台詞（沒寫用預設）
    if (n.cellar !== undefined) {
      const lw = w + ".cellar", c = n.cellar, CHAT = ["hit", "miss", "hurt", "mate", "got", "push", "box", "art", "mach", "held", "hat", "clear"], CATS = ["accept", "refuse", "enter", "win", "lose", "scared", "leave", "thanks", "rest"].concat(CHAT);
      if (trace || String(n.id).startsWith("t-")) E(lw, "劇情角色不陪人下地下，不要寫 cellar");
      else if (!isObj(c)) E(lw, "要寫成 { role, from, lines }");
      else {
        Object.keys(c).forEach(k => { if (!["role", "from", "lines", "reply", "hear"].includes(k)) E(lw, `不認得「${k}」（只能 role、from、lines、reply、hear）`); });
        if (c.role !== undefined && !["carry", "lead", "calm"].includes(c.role)) E(lw + ".role", "要是 carry（搬運）、lead（帶路）、calm（壯膽）其中壹個，或不寫");
        if (c.from !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(String(c.from))) E(lw + ".from", "要是 YYYY-MM-DD");
        // 旅客回你短句的話（決定 0254）：鍵跟 BD_TEXT.hear 一樣
        if (c.hear !== undefined) Object.entries(isObj(c.hear) ? c.hear : { x: 0 }).forEach(([k, a]) => { if (!["guard", "push", "nopush", "hold", "pick", "help", "up", "wait", "stuck", "end", "go", "here", "walk", "see", "odd", "lost", "praise", "laugh", "fear"].includes(k) || !Array.isArray(a) || !a.length || a.length > 4 || a.some(s => typeof s !== "string" || !s.trim() || [...s].length > 30)) E(`${lw}.hear.${k}`, "要是認得的鍵，1～4 句、每句 30 字內"); });
        // 地下的接話（決定 0247）：聽到 who 的某句裡有 hear，就可能接 say 裡的一句
        if (c.reply !== undefined) (Array.isArray(c.reply) ? c.reply : [null]).forEach((x, j) => { if (isObj(x) && c.reply.findIndex(y => isObj(y) && y.who === x.who && y.hear === x.hear) !== j) E(`${lw}.reply[${j}]`, "同壹個人、同幾個字寫了兩次，合成壹條"); if (!isObj(x) || typeof x.who !== "string" || typeof x.hear !== "string" || !x.hear || !Array.isArray(x.say) || !x.say.length || x.say.some(s => typeof s !== "string" || !s.trim() || [...s].length > 30)) E(`${lw}.reply[${j}]`, "要是 { who, hear, say: [1～30 字] }"); });
        if (c.lines !== undefined) {
          if (!isObj(c.lines)) E(lw + ".lines", "要是物件");
          else Object.keys(c.lines).forEach(k => {
            if (!CATS.includes(k)) { E(lw + ".lines", `不認得「${k}」（只能 ${CATS.join("、")}）`); return; }
            const a = c.lines[k];
            const lo = CHAT.includes(k) ? 1 : 2, hi = CHAT.includes(k) || n.id === "v-jie" ? 6 : 4; if (!Array.isArray(a) || a.length < lo || a.length > hi) { E(`${lw}.lines.${k}`, `要是 ${lo}～${hi} 句的陣列`); return; }
            a.forEach((s, i) => { if (typeof s !== "string" || !s.trim() || [...s].length > 30) E(`${lw}.lines.${k}[${i}]`, "每句要是 1～30 字的文字"); else if (/[A-Za-z0-9]/.test(s)) E(`${lw}.lines.${k}[${i}]`, "遊戲裡不放英文字母和阿拉伯數字（數字用壹貳參）"); });
          });
        }
      }
    }

    // 故事線
    const arc = n.arc;
    if (!Array.isArray(arc) || arc.length > NP.arcMax || (!trace && !arc.length)) { E(w + ".arc", `要是 ${trace ? 0 : 1}～${NP.arcMax} 段的陣列（排程慢慢補到 3～6 段）`); return; }
    let prev = "";
    arc.forEach((s, j) => {
      const sw = `${w}.arc[${j}]`;
      if (!isObj(s)) { E(sw, "要是物件"); return; }
      Object.keys(s).forEach(k => { if (!["step", "from", "need", "text", "news", "ties", "route", "likes", "early", "beat", "variants"].includes(k)) E(sw, `不認得「${k}」（只能 step、from、need、text、news、ties、route、likes、early、beat、variants）`); });
      if (s.step !== j + 1) E(sw, `step 要照順序（這壹段是 ${j + 1}）`);
      if (typeof s.from !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s.from) || G.addDays(s.from, 0) !== s.from) E(sw, "from 要是日期（YYYY-MM-DD）：這壹天起才解鎖");
      else { if (prev && s.from <= prev) E(sw, "from 要比上壹段晚"); prev = s.from; }
      if (s.need !== undefined) {
        if (j === 0) E(sw, "第 1 段只看日期，不寫 need");
        else if (!isObj(s.need) || !NP.arcNeed[s.need.metric] || !Number.isInteger(s.need.n) || s.need.n < 1 || s.need.n > NP.arcNeed[s.need.metric]) E(sw + ".need", `要寫成 { metric, n }：metric 是 ${Object.keys(NP.arcNeed).map(k => `${k}（n 最多 ${NP.arcNeed[k]}）`).join("、")}；是全館的累計，不看個別玩家`);
        else if (s.need.metric === "commissions" && n.kind !== "client") E(sw + ".need", "commissions 只有委託人（client）能用");
        Object.keys(isObj(s.need) ? s.need : {}).forEach(k => { if (!["metric", "n"].includes(k)) E(sw + ".need", `不認得「${k}」`); });
      }
      text(sw + ".text", s.text, L.arcText, { trace });
      text(sw + ".news", s.news, L.arcNews, { optional: true, trace });
      if (s.ties !== undefined) {
        if (!Array.isArray(s.ties) || !s.ties.length) E(sw + ".ties", "要是陣列");
        else s.ties.forEach(t => { if (ledger && !tieIds.has(t)) E(sw + ".ties", `「${t}」不在帳本的 mysteries／sideArcs 裡`); });
        if (Array.isArray(s.ties) && s.from >= "2026-12-28") s.ties.forEach(t => { if (tieOver[t] && s.from > tieOver[t]) W(sw + ".ties", `「${t}」已經收線，這段 ${s.from} 才播：換成還在走的線，或拿掉 ties（字也看壹下有沒有在重問已經有答案的事）`); });
        if (s.early !== undefined && (typeof s.early !== "string" || !s.early.trim() || [...s.early].length > 60)) E(sw + ".early", "early 要是壹句理由（60 字以內）：說明為什麼要比那季早碰到（排程看過、翊文同意才寫）");
        if (Array.isArray(s.ties) && typeof s.from === "string" && !s.early) s.ties.forEach(t => { const N = seasonOf[t], gate = N >= 2 ? seasonEnd[N - 1] : null; if (gate && s.from <= gate) W(sw + ".ties", `「${t}」是第 ${N} 季的謎，這段從 ${s.from} 就解鎖，比第 ${N - 1} 季收線（${gate}）還早：確定要這麼早碰到嗎？（只寫痕跡、不收；PR 裡說一聲）`); });
      }
      if (s.route !== undefined) route(sw + ".route", s.route, { need: true });
      if (s.likes !== undefined) likes(sw + ".likes", s.likes, { need: true });
      if (trace && (s.route !== undefined || s.likes !== undefined)) E(sw, "劇情角色的故事不改 route、likes");
      // 理智分岔（翊文 11-16，排程說明 一之十一之二）：steady／tired／uneasy／edge 四級對這壹步怎麼變。beat＝這壹步掛了主線揭露，只能換句子（steady、tired）
      if (s.beat !== undefined) {
        if (typeof s.beat !== "string" || !/^b\d+$/.test(s.beat)) E(sw + ".beat", "要是揭露的 id（b01 這種）");
        else if (ledger && !asList(ledger.revealBeats && ledger.revealBeats.list).some(b => b && b.id === s.beat)) E(sw + ".beat", `「${s.beat}」不在帳本 revealBeats 裡`);
      }
      if (s.variants !== undefined) {
        const vw = sw + ".variants", V = s.variants;
        if (trace) E(vw, "劇情角色沒有理智，不寫 variants");
        else if (!isObj(V)) E(vw, "要是 { steady, tired, uneasy, edge } 的物件");
        else Object.entries(V).forEach(([lv, v]) => {
          const lw = vw + "." + lv;
          if (!["steady", "tired", "uneasy", "edge"].includes(lv)) { E(vw, `不認得「${lv}」（只能 steady、tired、uneasy、edge，跟 shared/world/stat_view.js 的 npcSan 壹樣）`); return; }
          if (!isObj(v)) { E(lw, "要是物件"); return; }
          if (s.beat !== undefined && (lv === "uneasy" || lv === "edge")) E(lw, "這壹步掛了主線揭露（beat），只能換句子：不能寫 uneasy、edge（不暫停、不跳步、不分岔）");
          const keys = { steady: ["text", "news"], tired: ["text", "news", "delay"], uneasy: ["action", "text", "news"], edge: ["action", "news"] }[lv];
          Object.keys(v).forEach(k => { if (!keys.includes(k)) E(lw, `不認得「${k}」（${lv} 只能 ${keys.join("、")}）`); });
          if (lv === "steady" || lv === "tired") text(lw + ".text", v.text, L.arcText); else if (v.text !== undefined) text(lw + ".text", v.text, L.arcText);
          if (v.news !== undefined) text(lw + ".news", v.news, L.arcNews);
          if (lv === "tired" && v.delay !== undefined && (!Number.isInteger(v.delay) || v.delay < 1 || v.delay > 2)) E(lw + ".delay", "要是 1 或 2（延後幾週放，壹步最多延後壹段）");
          if (lv === "uneasy") { if (!["hold", "skip", "alt"].includes(v.action)) E(lw + ".action", "要是 hold（停在這步）、skip（略過）、alt（換成另壹句）"); else if (v.action === "alt" && v.text === undefined) E(lw, "alt 要寫 text"); }
          if (lv === "edge" && v.action !== "branch") E(lw + ".action", "edge 只能是 branch（走另壹條結局，結局由排程在觸發那天寫進檔案的 branch）");
        });
      }
    });
    // 另壹條結局（branch）：任何旅客、委託人走到 edge 都可以有，由排程在觸發那天才寫（不預先寫）。1～3 段，最後壹段 ending
    if (n.branch !== undefined) {
      const bw = w + ".branch", B = n.branch;
      if (trace) E(bw, "劇情角色沒有理智，不寫 branch");
      else if (!isObj(B)) E(bw, "要是 { id, since, steps }");
      else {
        Object.keys(B).forEach(k => { if (!["id", "since", "steps"].includes(k)) E(bw, `不認得「${k}」（只能 id、since、steps）`); });
        if (typeof B.id !== "string" || !/^[a-z][a-z0-9-]{2,23}$/.test(B.id)) E(bw + ".id", "要是英文小寫、數字、-（3～24 字）");
        if (typeof B.since !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(B.since) || G.addDays(B.since, 0) !== B.since) E(bw + ".since", "要是觸發那天的日期（YYYY-MM-DD）");
        if (!Array.isArray(B.steps) || !B.steps.length || B.steps.length > 3) E(bw + ".steps", "要是 1～3 段");
        else {
          let bp = typeof B.since === "string" ? B.since : "";
          B.steps.forEach((t, k) => {
            const tw = `${bw}.steps[${k}]`;
            if (!isObj(t)) { E(tw, "要是物件"); return; }
            Object.keys(t).forEach(x => { if (!["step", "from", "text", "news", "ties", "ending"].includes(x)) E(tw, `不認得「${x}」`); });
            if (t.step !== k + 1) E(tw, `step 要照順序（這壹段是 ${k + 1}）`);
            if (typeof t.from !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(t.from) || G.addDays(t.from, 0) !== t.from) E(tw, "from 要是日期");
            else { if (bp && t.from <= bp) E(tw, "from 要比 since（和上壹段）晚"); bp = t.from; }
            text(tw + ".text", t.text, L.arcText); text(tw + ".news", t.news, L.arcNews, { optional: true });
            if (t.ties !== undefined) { if (!Array.isArray(t.ties) || !t.ties.length) E(tw + ".ties", "要是陣列"); else t.ties.forEach(x => { if (ledger && !tieIds.has(x)) E(tw + ".ties", `「${x}」不在帳本的 mysteries／sideArcs 裡`); }); }
            if (t.ending !== undefined && t.ending !== true) E(tw + ".ending", "只能是 true");
            if ((k === B.steps.length - 1) !== (t.ending === true)) E(tw, k === B.steps.length - 1 ? "最後壹段要有 ending: true" : "只有最後壹段能有 ending");
          });
        }
      }
    }
  });

  // 委託人 20 位要整批搬進來，名字和 note 不改（Yuga 寫的文字以 Yuga 的為準）
  const CL = clients || (G.CLIENTS || []);
  CL.forEach(c => { const n = npcs.find(x => x && x.kind === "client" && x.name === c.name); if (!n) E("content/npc", `委託人「${c.name}」（shared/core/content.js CLIENTS）還沒搬進來`); else if (n.note !== c.note) E(`content/npc/${n.__file || n.id}`, `note 要跟 CLIENTS 原文壹樣：「${c.note}」`); });
  npcs.filter(n => n && n.kind === "client" && !CL.some(c => c.name === n.name)).forEach(n => W(`content/npc/${n.__file || n.id}`, "這位委託人不在 shared/core/content.js 的 CLIENTS 裡（新的委託人要程式端也接上，否則委託不會用到他）"));
  // 帳本的劇情角色都要有對應的 trace
  if (ledger) asList(ledger.characters).filter(c => c && c.npc).forEach(c => { if (!npcs.some(n => n && n.id === c.npc && n.kind !== "trace")) E("帳本 characters", `「${c.name}」的 npc「${c.npc}」在 content/npc/ 找不到（要是旅客或委託人）`); });
  if (ledger) asList(ledger.characters).filter(c => c && c.name && !c.npc).map(c => c.name).forEach(c => { if (!npcs.some(n => n && n.kind === "trace" && n.ledger === c)) W("content/npc", `帳本的角色「${c}」還沒有劇情角色（trace）的 NPC 檔`); });
  return { errors, warnings };
}

function main() {
  const { npcs, bad } = readNpc();
  let ledger = null; try { ledger = JSON.parse(fs.readFileSync(path.join(ROOT, "content", "story", "帳本.json"), "utf8")); } catch (e) { bad.push(`帳本.json 讀不出來（${e.message}）`); }
  const r = checkNpc({ npcs, bad, ledger });
  r.warnings.forEach(w => console.log("警告 " + w));
  if (r.errors.length) { console.error(r.errors.join("\n")); console.error(`${r.errors.length} 個問題`); process.exit(1); }
  const k = x => npcs.filter(n => n.kind === x).length;
  console.log(`館內 NPC：${npcs.length} 位（旅客 ${k("visitor")}、委託人 ${k("client")}、劇情角色 ${k("trace")}），都過了${r.warnings.length ? `（${r.warnings.length} 個警告）` : ""}`);
}
if (require.main === module) main();
module.exports = { checkNpc, readNpc, SPOILERS, FACE, DIR };
