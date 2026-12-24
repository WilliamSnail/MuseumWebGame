// ================================================================
//  地下重造（決定 0207）：收藏裡的佩佩變成小地圖上的隊員。長相的每壹樣都有用，力氣壓成 1～4。純函式，不改 P。
//  心情＝主要的本事；帽子＝壹趟用幾次的招；姿勢＝壹直有的小特點；顏色＝不怕什麼；稀有度＝力氣。
//  帽子在地下做什麼只看 CREW_HAT 這壹張表（12-23 重新分工，規劃 docs/規劃/玩法/地下帽子和道具.md）。LIMITED_FX 是館內、劇情房間、試煉用的，跟這裡無關。
// ================================================================
import { COLOR_POWER, NUM } from "../core/config.js";

export const CREW_POWER = { 失敗作: 1, 普通: 1, 稀有: 2, 超稀有: 3, 傳說級稀有: 4, 不可名狀: 4 };
export const CREW_MOOD = { 生氣: "heavy", 傷心: "calm", 虔誠: "calm", 開心: "cheer", 微醺: "sway", "俄國8+9": "steady" };
export const CREW_POSE = { 坐著: "sit", 躺平: "rest", 比讚: "thumb", 斯拉夫蹲: "squat", 倒立: "climb" };
export const CREW_COLOR = { 紅: "warm", 綠: "swim", 黃: "glow", 黑: "dark" };
// 每頂帽子做壹件不壹樣的事。要按的招（數字＝壹場幾次）：cap 擋壹下、rally 鼓勁（rallyN 幾點；colors 隊裡幾種顏色就幾點；glad 自己開心再多幾點）、tentacle 大力推（tentacleSan 扣理智）、lamp 腳邊放燈、encore 隊友再做壹件事、seeds 丟瓜子
//   壹直有的：reroll 檢定重擲幾次、skill 檢定 +、look 看懂多遠幾格、sanCut 理智少掉、stareCut 盯著看少扣、rest 過場後回理智、restAll 壹起下去的每個人都回、squat 撐住、minPower 力氣至少、light 發亮、swim 走水不慢、pinkN 粉紅的推多、soft 說話沒過不扣理智、knock 擋下以後牠彈退
//   代價：burn 牠動起來的時候扣理智、slow 前兩回合（SLOW_ROUNDS）每回合少走幾格
//   九頂鴨舌帽（決定 0223；壹隊幾隻戴同壹頂只算壹次）：blurt 沒看懂也能說話（成功率扣這麼多）、sorry 說話沒過牠不生氣，下次說話 +、ask 問牠「真的嗎」牠把下壹招重想（壹場幾次）、auto 回合結束自己推旁邊的牠、bulk 第二樣道具起不花動作
//     nap 走完休息兩樣都做，壹天多休息幾次（chest.js）、hp 體力多幾點、early 第 ready 回合以前推少幾點（推得到 0）、later 第 ready 回合起推多幾點、peak 牠站著，壹起下去的每個人理智少掉幾點（跟 sanCut 取大的，不加起來）、quake 牠蹲下的時候每個人扣幾點（壹場壹次，不會熄燈）
//   treat 廚師帽：每場自己帶壹杯熱可可，不佔位置、帶不回去；戴幾頂都是壹杯
export const CREW_HAT = {
  棒球帽: { cap: 1 }, 皇冠: { reroll: 1 }, 觸手帽: { tentacle: 1, tentacleSan: true }, 巫師帽: { rally: 1, rallyN: 2 }, 毛帽: { rest: 2 }, 紳士帽: { skill: 10 },
  館員帽: { skill: 5, look: 2 }, 燈籠帽: { lamp: 1 }, 黃雨帽: { sanCut: 1, swim: 1 }, 毛耳罩: { rest: 1, stareCut: 1 }, 礦工帽: { light: 1 }, 花環: { pinkN: 1 }, 蝴蝶結: { encore: 1 }, 鐵鍋帽: { cap: 1, knock: 1 }, 摺紙帽: { minPower: 2 },
  傳說的金冠: { rally: 1, rallyN: 2, reroll: 2 }, 火氣頭帶: { tentacle: 2, burn: 2 }, 淚滴耳環: { restAll: 2 }, 瓜子項鍊: { seeds: 1, skill: 5 }, 彩虹圍巾: { rally: 1, colors: 1 }, 三層帽: { cap: 3 }, 枕頭睡帽: { rest: 3 }, 歡笑花環: { rally: 1, rallyN: 2, glad: 1 },
  躺平眼罩: { rest: 2, sanCut: 1, stareCut: 1, slow: 1 }, 縫過的領結: { skill: 8, squat: 1, minPower: 3 }, 黑絨領結: { skill: 12, soft: 1 }, 小枕頭髮夾: { rest: 2, squat: 1 }, 金瓜子項鍊: { rally: 1, rallyN: 3 },
  不只是帽: { blurt: 15 }, 快去睡覺帽: { nap: 1 }, 深刻反省帽: { sorry: 35 }, 這是真的嗎帽: { ask: 1 }, 大肥魚帽: { hp: 2, slow: 1 }, 關不掉帽: { auto: 1 }, 買越多省越多帽: { bulk: 1 }, 明年壹定帽: { early: 1, later: 2, ready: 5 }, 神山帽: { peak: 1, quake: 2 }, 廚師帽: { treat: 1 },
};
const HAT_NONE = { cap: 0, knock: 0, rally: 0, rallyN: 0, colors: 0, glad: 0, tentacle: 0, tentacleSan: false, lamp: 0, encore: 0, seeds: 0, reroll: 0, skill: 0, look: 0, sanCut: 0, stareCut: 0, rest: 0, restAll: 0, squat: 0, minPower: 0, light: 0, swim: 0, pinkN: 0, soft: 0, burn: 0, slow: 0, blurt: 0, nap: 0, sorry: 0, ask: 0, hp: 0, auto: 0, bulk: 0, early: 0, later: 0, ready: 0, peak: 0, quake: 0, treat: 0 };
export const SLOW_ROUNDS = 2; // 躺平眼罩：整場都慢，過關率少 7 個百分點，沒人會戴（12-23 試走）
export const HAT_TRICKS = ["rally", "cap", "tentacle", "lamp", "encore", "seeds", "ask", "reroll"]; // 壹場用幾次的；會偷招的怪偷得走
// 帽子給的、要按的招（翊文 12-24：「哪些是帽子提供的能力應該要按鈕特別標記」）：場上的動作 → [CREW_HAT 的欄位, 名字]。場上排鈕（board.js 的 bdSlots）、鈕上的記號、選隊員的篩選都讀這壹份
export const HAT_ACTS = { big: ["tentacle", "大力推"], rally: ["rally", "全隊鼓勁"], cap: ["cap", "擋壹下"], lamp: ["lamp", "放燈"], encore: ["encore", "再動壹次"], seeds: ["seeds", "丟瓜子"], ask: ["ask", "真的嗎"] };
// 在地下會磨帽子的招是哪壹級（決定 0231；磨幾 %、機會在 NUM.hats.wear、wearOdds）。不在這裡、也不是代價和招的大小的，就是壹直有的本事：走完就算用過（always）
export const HAT_WEAR = { cap: "big", tentacle: "big", rally: "small", lamp: "small", encore: "small", seeds: "small", ask: "small", reroll: "small", squat: "small" };
const HAT_NOT_WEAR = ["rallyN", "colors", "glad", "tentacleSan", "knock", "ready", "burn", "slow", "quake"]; // 招的大小、代價
export const hatAlways = hat => Object.keys(CREW_HAT[hat] || {}).some(k => !HAT_WEAR[k] && !HAT_NOT_WEAR.includes(k));
// 用了帽子的招：記在牠身上，留最重的那級（u.wore）。戴著帽盒借的（u.own）不算自己那頂的。被偷走的招不要叫這支
export function crewWore(u, k) { if (!u.own && HAT_WEAR[k] && u.wore !== "big") u.wore = HAT_WEAR[k]; }
export const crewHat = hat => Object.assign({}, HAT_NONE, CREW_HAT[hat] || {});
const crewColor = c => CREW_COLOR[c] || (COLOR_POWER[c] || c === "虹彩" || c === "夜市金" ? "sturdy" : null);
// 壹隻佩佩 → 隊員的資料（還沒放上地圖）。it ＝ { key, pick, perfect, out 帽子壞了（0%，social/hatcraft.js 的 hatsOut）：還戴著，好處、代價都沒有 }
export function crewUnit(it) {
  const p = it.pick || {}, B = NUM.cellarBoard, hat = crewHat(it.out ? "" : p.帽子), color = crewColor(p.顏色);
  const pw = Math.min(B.powerMax, Math.max(hat.minPower, CREW_POWER[p.稀有度] || 1));
  const hp = B.hp + (it.perfect ? B.fx.perfect : 0) + (color === "sturdy" ? B.fx.sturdy : 0) + hat.hp;
  return { key: it.key, kind: "pepe", look: p, pw, hp, hpMax: hp, mv: B.walk + (CREW_MOOD[p.心情] === "sway" ? B.fx.sway : 0), mood: p.心情, gift: CREW_MOOD[p.心情] || null, pose: CREW_POSE[p.姿勢] || null, color, pink: p.顏色 === "粉",
    unseen: p.稀有度 === "失敗作", light: (color === "glow" ? 1 : 0) + hat.light, hat, left: Object.assign(Object.fromEntries(HAT_TRICKS.map(k => [k, hat[k]])), { squat: hat.squat + (p.姿勢 === "斯拉夫蹲" ? 1 : 0) }), ...(it.out ? { out: true } : {}) };
}
// 帽盒：這隻先戴別頂，原本那頂整個不算（好處、代價壹起停）；力氣、體力、招的次數重算。hat 給空的＝換回原本那頂。直接改 u；原本的樣子記在 u.own，換幾次都從那裡算
//   參觀者加的力氣（crewBoost）、完美的體力留著。長相只改 look 的帽子，key 不動：受傷、圖鑑認的還是牠本來的樣子
export function crewWear(u, hat) {
  const o = u.own || { hat: u.look.帽子, pw: u.pw, hpMax: u.hpMax, light: u.light, left: Object.assign({}, u.left) }, hurt = u.hpMax - u.hp, put = (h, x, own) => { u.look = Object.assign({}, u.look, { 帽子: h }); u.hat = crewHat(u.out && own ? "" : h); u.pw = x.pw; u.hpMax = x.hpMax; u.hp = Math.max(1, x.hpMax - hurt); u.light = x.light; u.left = Object.assign({}, x.left); };
  if (!hat) { if (u.own) { put(o.hat, o, true); delete u.own; } return u; }
  const as = (h, out) => crewUnit({ key: u.key, pick: Object.assign({}, u.look, { 帽子: h }), out }), a = as(o.hat, u.out), b = as(hat); u.own = o;
  put(hat, { pw: Math.max(1, Math.min(NUM.cellarBoard.powerMax, b.pw + o.pw - a.pw)), hpMax: o.hpMax - a.hpMax + b.hpMax, light: b.light, left: b.left }); return u;
}
// 參觀者自己的本事（力氣大、沒力氣、搬運手套）：加在帶的隊員裡力氣最大的那隻；最少 1、最多 powerMax（已經滿的就換下壹隻）
export function crewBoost(crew, n) {
  const max = NUM.cellarBoard.powerMax, can = crew.filter(u => (n > 0 ? u.pw < max : u.pw > 1)); if (!n || !can.length) return crew;
  const top = can.reduce((a, u) => (u.pw > a.pw ? u : a)); top.pw = Math.max(1, Math.min(max, top.pw + n)); return crew;
}
// 角色：選隊員的時候先看這個（心情決定）。icon 是動作圖示的名字
export const CREW_ROLE = { heavy: { name: "推手", icon: "push" }, calm: { name: "安撫", icon: "calm" }, cheer: { name: "鼓舞", icon: "cheer" }, sway: { name: "腳快", icon: "walk" }, steady: { name: "站穩", icon: "cap" }, none: { name: "幫手", icon: "push" } };
// 叫牠什麼：選隊員和場上用同壹個叫法（「生氣的紅佩佩」→「紅」；自己取過名字的用名字）
export const crewCall = (title, nm) => nm || String(title || "").split("佩佩").join("").split("的").pop();
export const crewRole = u => CREW_ROLE[u.gift] || CREW_ROLE.none;
// 每個選項在地下會什麼：說明只寫這壹份（翊文 12-22：「這些在手作彷也會更新嗎，本來就是自動連動的才對吧?」）。
//   選隊員、手作坊（systems.js 的 cellarPartFx）、抽屜都讀這裡；數字讀 NUM.cellarBoard.fx 和 crewHat，跟規則算的同壹份，不要在畫面另外寫。
//   回傳 [{ from 哪壹類, name 名字, say 會什麼（短，壹行放得下）, word 小圖下面寫的詞, n 壹趟幾次（0 ＝壹直有）, cost 這條是代價（畫面用紅字）, k 跟你的檢定有關（reroll 重擲、check 其他） }]
export function crewPartFx(cat, name) {
  const X = NUM.cellarBoard.fx, out = [], add = (nm, say, word, n = 0) => out.push({ from: cat, name: nm, say, word: word || nm, n }), cost = (nm, say) => out.push({ from: cat, name: nm, say, word: nm, n: 0, cost: true });
  if (cat === "心情") { const g = CREW_MOOD[name], say = { heavy: `推多 ${X.heavy}，撞得動大的`, calm: "牠下壹招變輕", cheer: "隊友再做壹件事", sway: `每回合多走 ${X.sway} 格`, steady: `第壹下少痛 ${X.steady}` }[g]; if (g) add(CREW_ROLE[g].name, say); }
  if (cat === "姿勢") { const l = { sit: [`沒走路少痛 ${X.sit}`, "坐著少痛"], rest: [`過場後理智回 ${NUM.cellarBoard.restSan}`, "回理智"], thumb: [`旁邊推多${X.thumb}少痛${X.thumbGuard}`, "幫旁邊推"], squat: ["撐住不倒", "撐得住", 1], climb: [`爬${X.climb}階，下推加倍`, "爬得高"] }[CREW_POSE[name]]; if (l) add(name, ...l); }
  if (cat === "顏色") { const c = crewColor(name), l = { warm: [`燈邊推多 ${X.warm}`, "燈邊推多"], swim: ["走水不會慢", "走水不慢"], glow: ["自己會發亮", "會發亮"], dark: ["暗處不掉理智", "不怕暗"] }[c]; if (l) add(name, ...l); if (c === "sturdy") add("很壯", `體力多 ${X.sturdy}`); }
  if (cat === "稀有度") { add("力氣", String(CREW_POWER[name] || 1), `力氣 ${CREW_POWER[name] || 1}`); if (name === "失敗作") add("失敗作", "不會先被盯上", "不被注意"); }
  if (cat === "帽子") {
    const h = crewHat(name), tag = (k, n = 1) => out.slice(-n).forEach(t => { t.k = k; }); if (h.cap) add("擋壹下", h.knock ? "擋壹次，牠退壹格" : "替隊友擋掉", "", h.cap); if (h.rally) add("全隊鼓勁", h.colors ? "幾種顏色就推多幾" : h.glad ? `推多 ${h.rallyN}，開心 ${h.rallyN + h.glad}` : `兩回合推多 ${h.rallyN}`, "", h.rally); if (h.lamp) add("放燈", "在腳邊放壹盞燈", "", h.lamp); if (h.encore) add("再動壹次", "不花動作，隊友再做", "", h.encore); if (h.seeds) add("丟瓜子", "小的不出手，大的不走", "", h.seeds); if (h.tentacle) add("大力推", h.tentacleSan ? "推兩倍撞退，扣理智" : "推兩倍，撞退", "", h.tentacle); if (h.ask) { add("真的嗎", "牠重想下壹招", "", h.ask); cost("別太相信", "可能換成更糟的"); } if (h.reroll) { add("重擲", "檢定沒過再擲", "", h.reroll); tag("reroll"); }
    if (h.treat) add("帶點心", "每場自帶壹杯熱可可"); if (h.skill) { add("會說話", `檢定 +${h.skill}`); tag("check"); } if (h.look) add("看得遠", `看懂再遠 ${h.look} 格`); if (h.sanCut) add("沉得住氣", `理智少掉 ${h.sanCut}`); if (h.stareCut) add("聽不見", `被盯著少扣 ${h.stareCut}`); if (h.rest) add("歇口氣", `過場後理智回 ${h.rest}`, "回理智"); if (h.restAll) add("大家歇", `過場後每人理智回 ${h.restAll}`, "回理智"); if (h.swim) add("防水", "走水不會慢", "走水不慢"); if (h.soft) { add("好聲好氣", "沒說動不扣理智"); tag("check"); } if (h.blurt) { add("先開口", "沒看懂也能說話", "敢先開口"); cost("講太快", `沒看懂成功率 −${h.blurt}`); tag("check", 2); } if (h.nap) { add("催你去睡", "回理智也照顧受傷", "催你去睡"); add("再睡壹下", `壹天多休息 ${h.nap} 次`); } if (h.sorry) { add("會反省", "沒說動牠不生氣"); add("下次改進", `再說成功率 +${h.sorry}`); tag("check", 2); } if (h.hp) add("肚子大", `體力多 ${h.hp}`); if (h.auto) { add("關不掉", `回合結束自己推 ${h.auto}`); cost("真的關不掉", "想說話也照推"); } if (h.bulk) add("買越多", "第二樣道具不花動作"); if (h.later) { add("明年壹定", `第${h.ready}回合起推多 ${h.later}`); cost("還沒做好", `前${h.ready - 1}回合推少 ${h.early}`); } if (h.peak) { add("護著大家", `大家理智少掉 ${h.peak}`); cost("山不能倒", `戴的蹲下每人扣 ${h.quake}`); }
    if (h.burn) cost("有點燙", `開打時扣理智 ${h.burn}`); if (h.slow) cost("懶得動", `前兩回合少走 ${h.slow} 格`); if (h.squat) add("撐住", "撐住不倒", "撐得住", h.squat); if (h.light) add("頭燈", "自己會發亮", "會發亮"); if (h.pinkN) add("粉紅隊長", `粉紅的推多 ${h.pinkN}`); if (h.minPower) add("有底", `力氣至少 ${h.minPower}`);
  }
  return out;
}
// 身上這頂壞了（0%，沒有本事）。戴著帽盒借的就不算
export const hatOut = u => !!u.out && !u.own;
// 這隊員的帽子不用按的（壹直有的、自己會重擲的、代價）：要按的招有自己的鈕，不重複寫；自己那頂壞了就沒有。跟 hatAlways 不同：那支是算磨損的
export const hatPassive = u => (hatOut(u) ? [] : crewPartFx("帽子", u.look.帽子)).filter(t => !Object.values(HAT_ACTS).some(a => a[1] === t.name));
// 這隻會的，壹樣壹列。力氣另外畫成格子，不寫在這裡
export function crewTraits(it) {
  const p = it.pick || {}, out = ["心情", "姿勢", "顏色", "稀有度", "帽子"].filter(c => c !== "帽子" || !it.out).flatMap(c => crewPartFx(c, p[c])).filter(t => t.name !== "力氣");
  if (it.perfect) out.push({ from: "完美", name: "完美", say: `體力多 ${NUM.cellarBoard.fx.perfect}`, word: "體力 +" + NUM.cellarBoard.fx.perfect, n: 0 }); return out;
}
// 小圖下面寫的兩個詞：帽子的招先寫，再來是顏色、姿勢（角色另外有圖示，不重複寫）
const CREW_WORD_ORDER = ["帽子", "顏色", "姿勢", "稀有度", "完美"];
export function crewWords(it, n = 2) { const l = crewTraits(it); return [...new Set(CREW_WORD_ORDER.flatMap(c => l.filter(t => t.from === c).map(t => t.word)))].slice(0, n); }
// 換上去差在哪：a 換成 b，力氣差多少、多了什麼、少了什麼
export function crewDiff(a, b) { const w = it => (it ? [...new Set([crewRole(crewUnit(it)).name].concat(crewWords(it, 9)).map(t => (t === "會發亮" ? "不怕暗" : t)))] : []), x = w(a), y = w(b); return { power: crewUnit(b).pw - (a ? crewUnit(a).pw : 0), plus: y.filter(v => !x.includes(v)), minus: x.filter(v => !y.includes(v)) }; }
export const crewLines = it => [`力氣 ${crewUnit(it).pw}`].concat(crewTraits(it).map(t => `${t.name}：${t.say}${t.n ? `，壹趟 ${t.n} 次` : ""}`));
// 這幾隻合起來：力氣加總、有沒有撞得動大的、會安撫、會鼓舞、招有幾個；缺的列在 miss
export function crewCover(us) {
  const B = NUM.cellarBoard, tricks = us.reduce((n, u) => n + Object.values(u.left).reduce((a, v) => a + v, 0), 0), o = { power: us.reduce((n, u) => n + u.pw, 0), big: us.some(u => u.gift === "heavy" || u.pw >= B.bumpBig), calm: us.some(u => u.gift === "calm"), cheer: us.some(u => u.gift === "cheer"), tricks };
  o.miss = [["big", "撞得動大的"], ["calm", "會安撫的"], ["cheer", "會鼓舞的"]].filter(([k]) => !o[k]).map(x => x[1]); return o;
}
const crewSwim = u => u.color === "swim" || u.hat.swim > 0;
// 這壹場適合帶誰：needs 是 scene.js 的 scNeeds；回傳壹句原因，不特別適合就是空字串
export function crewFit(u, needs) { const has = k => needs.some(n => n.k === k); return has("water") && crewSwim(u) ? "走水裡不會慢" : has("dark") && (u.color === "dark" || u.light > 0) ? "不怕暗" : has("high") && u.pose === "climb" ? "爬得上高處" : has("mark") && u.gift === "calm" ? "塗得掉牠記的" : ""; }
// 選隊員的篩選（翊文 12-22：「如何Filter等等的也有想到嗎」；參考收藏抽屜 web/src/core/ui_strip.js 改的）：照「會什麼」分，不用記哪頂帽子有什麼招。
//   同壹組選好幾個＝其中壹個就算；不同組要都符合。x ＝ { u 隊員, fit 適合這場的原因, last 上次帶過 }
export const CREW_TAGS = [
  { id: "fit", group: "這壹場", name: "★ 適合這場", on: x => !!x.fit }, { id: "last", group: "這壹場", name: "上次帶過", on: x => !!x.last },
  ...Object.entries(HAT_ACTS).map(([id, [k, name]]) => ({ id, group: "帽子的招", hat: true, name, on: x => x.u.left[k] > 0 })), { id: "reroll", group: "帽子的招", hat: true, name: "重擲", on: x => x.u.left.reroll > 0 }, { id: "skill", group: "帽子的招", hat: true, name: "檢定加成", on: x => x.u.hat.skill > 0 },
  { id: "dark", group: "本事", name: "不怕暗", on: x => x.u.color === "dark" || x.u.light > 0 }, { id: "swim", group: "本事", name: "走水不慢", on: x => crewSwim(x.u) }, { id: "climb", group: "本事", name: "爬得高", on: x => x.u.pose === "climb" }, { id: "squat", group: "本事", name: "撐得住", on: x => x.u.left.squat > 0 }, { id: "thumb", group: "本事", name: "幫旁邊推", on: x => x.u.pose === "thumb" },
  { id: "p4", group: "力氣", name: "力氣 4", on: x => x.u.pw === 4 }, { id: "p3", group: "力氣", name: "力氣 3", on: x => x.u.pw === 3 }, { id: "p2", group: "力氣", name: "力氣 2", on: x => x.u.pw === 2 }, { id: "p1", group: "力氣", name: "力氣 1", on: x => x.u.pw === 1 },
];
export const crewMatch = (x, picks) => { const by = {}; CREW_TAGS.filter(t => picks.includes(t.id)).forEach(t => (by[t.group] = by[t.group] || []).push(t)); return Object.values(by).every(l => l.some(t => t.on(x))); };
// 每個選項現在還有幾隻（照其他組已經選的算）：0 隻的不給按，才不會選完才發現什麼都沒有
export const crewCounts = (list, picks) => Object.fromEntries(CREW_TAGS.map(t => { const rest = picks.filter(p => CREW_TAGS.find(q => q.id === p).group !== t.group); return [t.id, list.filter(x => t.on(x) && crewMatch(x, rest)).length]; }));
