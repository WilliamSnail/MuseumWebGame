import { pepeKey, pillowKeyOf } from "../../../../shared/core/logic.js";
// 抱枕要用真的編號，立體跑道才畫得出來；青蛙那個有印花
const PICK = { 尺寸: "標準", 材質: "絨毛", 填充: "軟綿綿" };
const CLOUD = pillowKeyOf(PICK, ""), FROG = pillowKeyOf(PICK, "p:" + pepeKey({ 稀有度: "普通", 心情: "開心", 顏色: "綠", 帽子: "巫師帽", 姿勢: "站著" }));
// ================================================================
//  佩佩賽跑的假資料（決定 0265）。照佩佩賽跑規劃第六節：公開的壹份＋自己的壹份。
//  網址 ?mock&race=cheer｜bet｜run｜pay｜flow#casino:賽跑。規則還沒寫好以前畫面用它；不算真的賠率、不抽真的結果。
// ================================================================
import { NUM } from "../../../../shared/core/config.js";
import { casRaceAboutSec, casRaceHit, casRaceRunSec } from "../../../../shared/casino/race.js";
import { casSbPay } from "../../../../shared/casino/side_bets.js";
import { trackMock } from "./race_track_mock.js";
import { casRaceFit } from "../../../../shared/casino/race_odds.js";
const SECS = { cheer: 20, bet: 20, run: 25, pay: 15 };
const NPCS = [["npc:v-jie", "杰哥"], ["npc:v-wei", "阿偉"], ["npc:v-bin", "彬彬"], ["npc:v-weima", "阿偉的阿嬤"]];
const SAY = [["npc:v-jie", "我跟你說，看腳就知道。"], ["npc:v-bin", "對不起，我幫你加油了。"], ["npc:v-weima", "慢慢跑，不要跌倒。"]];
const BEATS = [[4,3,2,2,3],[4,2,2,1,3],[3,3,3,3,3],[3,3,3,2,2],[2,2,3,2,3],[2,3,3,4,2],[2,3,3,4,3],[1,3,3,4,2],[2,3,3,3,2],[1,3,2,3,2],[1,2,2,3,2]]; // 照結算的名次湊的：黃、黑、綠過終點
let me = null; // 這個分頁的假場子
// race=flow：照時間走的壹場，押 6 秒 → 跑（分段抽，過了時間又有人問才抽）→ 結算，量卡不卡用。
//   &lag=秒 伺服器回得多慢；&late=毫秒 伺服器的鐘比這台慢多少
const arg = k => +(new RegExp("[?&]" + k + "=([\\d.]+)").exec(location.search) || [])[1] || 0;
export const raceLag = () => arg("lag") * 1000;
function flow(uid) {
  const now = Date.now() - arg("late"), F = me && me.t0 ? me : (me = { t0: now, n: 0, step: "bet" }), bet = F.t0 + 6000, start = bet + 3000;
  if (F.step === "bet" && now >= bet) F.step = "run"; if (F.step === "run" && now >= bet + 25000) F.step = "pay";
  if (F.step !== "bet") while (F.n < 12 && (F.step === "pay" || now >= start + F.n * 850 - NUM.casino.race.lockSec * 1000)) F.n += 4;
  const { view: v, mine } = build(F.step, uid), all = F.n >= 12; mine.bets = []; v.who[0].bets = []; v.until = F.step === "bet" ? bet : bet + (F.step === "run" ? 25000 : 40000);
  if (v.run) Object.assign(v.run, { start, seg: 4, beats: BEATS.slice(0, F.n), next: all ? null : start + F.n * 850 - NUM.casino.race.lockSec * 1000 }, all ? {} : { order: null, close: null, tie: null });
  return { view: v, mine };
}

// &pillows=0／3／12：抽屜照空的、三種、很多種
function stockMock() {
  const n = (location.search.match(/[?&]pillows=(\d+)/) || [])[1], mats = ["棉布", "絨毛", "桃皮絨"], fills = ["扁扁的", "剛剛好", "軟綿綿", "澎到爆"];
  const base = [{ key: CLOUD, name: "雲朵抱枕", n: 2 }, { key: FROG, name: "青蛙抱枕", n: 1 }, { key: pillowKeyOf({ 尺寸: "標準", 材質: "棉布", 填充: "剛剛好" }, ""), name: "棉布抱枕", n: 4 }];
  if (n === undefined) return base.slice(0, 2);
  return Array.from({ length: +n }, (_, i) => base[i] || { key: pillowKeyOf({ 尺寸: i % 2 ? "小抱枕" : "標準", 材質: mats[i % 3], 填充: fills[i % 4] }, "x" + i), name: mats[i % 3] + "抱枕", n: 1 + (i % 3) });
}
function build(step, uid) {
  const after = step !== "cheer", running = step === "run" || step === "pay";
  const who = [{ uid, name: "你", npc: false, cheer: step === "cheer" ? null : 1, bets: [], net: null }, { uid: "u-mi", name: "阿咪", npc: false, cheer: 0, bets: [{ k: "two", p: 0, amt: 5000, m: 1.3 }], net: -5000 },
    ...NPCS.map(([id, name], i) => ({ uid: id, name, npc: true, cheer: [1, 0, 1, 4][i], bets: i === 3 ? [] : [{ k: i % 2 ? "two" : "first", p: [2, 0, 3][i], amt: [10000, 20000, 1000][i], m: [3.9, 1.4, 2.2][i] }], net: [-10000, -20000, -1000, 0][i] }))];
  if (!running) who.forEach(w => { w.bets = []; });
  if (step !== "pay") who.forEach(w => { w.net = null; });
  const mine = { race: 41, cheer: after ? 1 : null, threw: { pillow: false, banana: after }, pillows: stockMock(),
    bets: running ? [{ k: "first", p: 1, amt: 10000, m: 3.4 }] : [], fan: [{ n: 0, win: 0 }, { n: 7, win: 3 }, { n: 2, win: 0 }, { n: 1, win: 1 }, { n: 4, win: 1 }], yell: /[?&]cool\b/.test(location.search) ? { left: 2, next: Date.now() + 5000 } : { left: NUM.casino.race.yell.perRace, next: 0 }, max: { first: [2000000, 2000000, 2000000, 2000000, 250000], two: [3000000, 3000000, 3000000, 3000000, 1000000] }, net: step === "pay" ? 24000 : null, chips: 9960000, lastNet: { race: 40, net: -1000 } };
  if (running && /[?&]many\b/.test(location.search)) mine.bets = [...[1, 2, 3, 4, 5, 6].map(n => ({ k: "first", p: 1, amt: 2500, m: 2.7, m0: n < 4 ? 3.4 : 2.9 })), { k: "first", p: 2, amt: 1000, m: 4.6, m0: 4.6 }]; // &many：同壹隻分 6 次押
  if (running) who[0].bets = mine.bets;
  if (step === "pay") who[0].net = mine.net;
  // &ready：阿咪先按好了。&solo：館友只有自己
  if (/[?&]solo\b/.test(location.search)) who.splice(1, 1);
  const humans = who.filter(w => !w.npc);
  if (/[?&]ready\b/.test(location.search) && humans[1]) humans[1].ready = true;
  const view = {
    ready: { n: humans.filter(w => w.ready).length, of: humans.length },
    r: 1, race: 41, step, until: Date.now() + SECS[step] * 1000, L: 28, wax: !/[?&]dry\b/.test(location.search), // &dry：照乾地板用
    next: { L: 36, wax: false, pepe: [{ form: 2, last: [1, 4, 2, 5] }, { form: 1, last: [1, 2, 1, 3] }, { form: 0, last: [3, 4, 3, 5] }, { form: 1, last: [2, 3, 5, 1] }, { form: 1, last: [] }] },
    pepe: [{ form: 1, last: [1, 4, 2, 5, 1] }, { form: 0, last: [2, 1, 3, 1, 4] }, { form: 1, last: [4, 3, 5, 2, 3] }, { form: 2, last: [3, 5, 1, 4, 2] }, { form: 1, last: [5, 2, 4, 3, 5] }],
    was: { first: [6.0, 3.4, 5.1, 4.6, 4.9], two: [2.6, 1.5, 2.2, 2.0, 2.1] },
    odds: after ? { first: [6.3, 2.7, 5.4, 6.8, 4.9], two: [2.8, 1.3, 2.3, 2.9, 2.1] } : null,
    cheered: [0, 1, 2, 3, 4].map(p => who.reduce((n, w) => n + (w.cheer === p && (after || w.uid !== uid) ? (w.npc ? 1 : 2) : 0), 0)), up: after ? 1 : null, // 館友壹人兩票、旅客壹票
    tie: false, small: false,
    full: { first: [false, false, false, false, false], two: [false, after, false, false, false] },
    things: after ? [{ p: 3, at: 12, d: -1, by: uid }, /[?&]hug\b/.test(location.search) ? { p: 1, at: 8, d: 1, by: "u-mi", key: CLOUD } : { p: 0, at: 17, d: 1, by: "u-mi", key: CLOUD }] : [{ p: 0, at: null, d: 1, by: "u-mi", key: CLOUD }],
    // &hug：第一名（黃）的跑道上有阿咪的抱枕，看結算那句
    who: who.map(w => Object.assign(w, step === "cheer" && w.uid === uid ? { cheer: null } : null)),
    run: running ? { start: Date.now() - (step === "run" ? 1200 : 26000), beatMs: 850, beats: BEATS, order: [1, 3, 2, 4, 0], close: false, tie: false } : null,
    // &long：照版面用。最左和最右的兩個人說最長的台詞
    // &talk=uid,uid：指定誰說（me 是自己），量尖角用
    say: (/[?&]talk=/.test(location.search) ? decodeURIComponent(/[?&]talk=([^&#]+)/.exec(location.search)[1]).split(",").map(id => [id === "me" ? uid : id, "讓我看看！跑道好長，像法棍。"]) : /[?&]long\b/.test(location.search) ? [[uid, "讓我看看！跑道好長，像法棍。"], ["npc:v-weima", "你開外掛喔？教壹下……不是。"]] : SAY).map(([id, text], n) => ({ n: n + 1, uid: id, text, at: null })),
  };
  if (view.odds && /[?&]top\b/.test(location.search)) view.odds.first[3] = NUM.casino.race.top; // &top：黑的賠率到頂
  if (/[?&]track\b/.test(location.search)) { // &track：隨機賽道、吃香吃虧、結算追回幾格
    // 吃香吃虧、秒數照規則那支算，不自己編
    for (const [c, set] of [[view, { L: Number(new URLSearchParams(location.search).get("len") || 105), track: Number(new URLSearchParams(location.search).get("seed") || 7), ver: 1 }], [view.next, { L: 75, track: 11, ver: 1 }]]) Object.assign(c, set, casRaceFit({ ...set, wax: c.wax }), { runSec: casRaceRunSec(set.L), aboutSec: casRaceAboutSec(set.L) });
    if (view.run && view.run.order) view.run.back = { p: 2, cell: "up", n: 3 };
  }
  if (/[?&]combo\b/.test(location.search)) { // &combo：連贏、照順序開著（賠率是隨便寫的，只看版面）；押了的那兩筆結算看得到合行
    const grid = f => [0, 1, 2, 3, 4].map(i => [0, 1, 2, 3, 4].map(j => (i === j ? 0 : f(i, j))));
    if (view.odds) Object.assign(view.odds, { pair: grid((i, j) => [8.4, 6.2, 9.6, 12.5, 10.2][(i + j) % 5]), order: grid((i, j) => [16.8, 12.4, 19.2, 25, 100][(i + j) % 5]) });
    if (running) mine.bets.push({ k: "pair", p: 1, q: 4, amt: 10000, m: 9.6 }, { k: "order", p: 4, q: 0, amt: 1000, m: 100 });
  }
  // &lose：只押壹筆第壹、沒中。&max：押很多種，看結算放不放得下
  if (running && /[?&]lose\b/.test(location.search)) mine.bets.splice(0, mine.bets.length, { k: "first", p: 0, amt: 10000, m: 6.3 });
  if (running && /[?&]max\b/.test(location.search)) mine.bets.push(...[0, 2, 3, 4].map(p => ({ k: "first", p, amt: 100000, m: 4.9 })), ...[0, 1, 2, 3].map(p => ({ k: "two", p, amt: 100000, m: 2.1 })), { k: "pair", p: 1, q: 3, amt: 100000, m: 8.4 }, { k: "order", p: 1, q: 3, amt: 100000, m: 100 });
  // &miss：兩隻的沒中（順序反了、只中壹隻）。&five：押的時候就已經押了五筆。&cap：每組只剩 5,000 可押
  if (running && /[?&]miss\b/.test(location.search)) mine.bets.splice(0, mine.bets.length, { k: "order", p: 3, q: 1, amt: 10000, m: 12.4 }, { k: "pair", p: 1, q: 4, amt: 10000, m: 9.6 });
  if (step === "bet" && /[?&]five\b/.test(location.search)) mine.bets.push({ k: "first", p: 1, amt: 100000, m: 2.7 }, { k: "two", p: 2, amt: 10000, m: 2.3 }, { k: "pair", p: 1, q: 3, amt: 10000, m: 6.2 }, { k: "order", p: 4, q: 0, amt: 1000, m: 100 }, { k: "first", p: 0, amt: 1000, m: 6.3 });
  if (view.odds && /[?&]cap\b/.test(location.search)) { const low = x => x.map(y => (Array.isArray(y) ? low(y) : 5000)); for (const k of Object.keys(view.odds)) mine.max[k] = low(view.odds[k]); }
  if (step === "pay") mine.net = who[0].net = mine.bets.reduce((a, b) => a + (casRaceHit(b, view.run.order) ? casSbPay(b.amt, b.m) : 0) - b.amt, 0); // 跟真的結算壹樣每筆加總
  if (/[?&]nobet\b/.test(location.search)) { mine.bets = []; who[0].bets = []; mine.net = null; } // &nobet：沒押的人看到的
  if (/[?&]quiet\b/.test(location.search)) view.say = []; // &quiet：沒有旅客講話
  if (running && /[?&]live\b/.test(location.search)) liveRun(view, mine, step, uid);
  if (/[?&]track=\d/.test(location.search)) onTrack(view, step);
  return { mode: step, view, mine };
}
// &track=第幾格：隨機賽道（決定 0270）。跑的時候，打開網頁 9 秒後第三名剛好跑到那壹格
const opened = Date.now();
function onTrack(v, step) {
  const { base, run, when } = trackMock(); Object.assign(v, base, { up: v.up }); if (!v.run) { v.things = []; return; }
  const start = step === "pay" ? Date.now() - base.runSec * 1000 : Math.round(opened + 9000 - when(arg("track")) * 1000); v.run = { start, ...run }; if (step === "run") v.until = start + (base.runSec - 3) * 1000;
}
// &live：跑的時候丟東西的樣子（決定 0268）。跑的那一步只給抽好的 8 拍、還沒有名次；結算給全部
function liveRun(v, mine, step, uid) {
  const done = step === "pay", seg = 4;
  v.things.push({ p: 1, at: null, d: 1, by: "u-mi", key: CLOUD, beat: 4 }, { p: 3, at: null, d: -1, by: "npc:v-weima", beat: 4 });
  v.who.forEach(w => w.bets.forEach(b => { if (b.p === 1) { b.m0 = b.m; b.m = Math.floor(b.m * 8) / 10; } }));
  Object.assign(v.run, done ? { seg, next: null } : { seg, beats: BEATS.slice(0, 8), next: v.run.start + 8 * v.run.beatMs - 2000, order: null, close: null, tie: null });
  mine.live = { pillow: false, banana: false };
}

// mode：網址的 race=…；d：畫面送的動作。假的伺服器把公開的和自己的兩份一起回（真的走 Realtime Database）
export function raceAnswer(mode, d, uid) {
  if (d.act === "npcWho") return { ok: true, list: [{ id: "v-poet", name: "阿墨" }, { id: "v-taxi", name: "成哥", from: "bj" }], off: [{ id: "v-tea", name: "阿茶", why: "先歇壹下，晚點再來" }] };
  if (d.act === "npcInvite") return { ok: false, reason: "（假的）今天先不來。" };
  if (d.act === "leave") { me = null; return { ok: true }; }
  if (mode === "flow") { const { view, mine } = flow(uid); return { ok: true, chips: mine.chips, view, mine }; }
  const step = SECS[mode] ? mode : "cheer";
  if (!me || me.mode !== step) me = build(step, uid);
  const { view: v, mine } = me, self = v.who.find(w => w.uid === uid);
  if (d.act === "yell") { mine.yell = { left: mine.yell.left - 1, next: Date.now() + NUM.casino.race.yell.gapSec * 1000 }; return { ok: true, chips: mine.chips }; }
  if (d.act === "ready") { // 好了：在場的館友都按了就往下走，照伺服器的樣子
    self.ready = mine.ready = !!d.on; const humans = v.who.filter(w => !w.npc);
    v.ready = { n: humans.filter(w => w.ready).length, of: humans.length };
    if (v.ready.n === v.ready.of && v.step === "bet") { v.step = "run"; v.until = Date.now() + 25000; v.run = { start: Date.now() + 3000, beatMs: 850, beats: [], order: null, close: null, tie: null, next: null }; }
  }
  if (d.act === "cheer") { if (mine.cheer != null) v.cheered[mine.cheer] -= 2; if (d.p != null) v.cheered[d.p] += 2; mine.cheer = self.cheer = d.p; }
  if (d.act === "throw" && v.run && /[?&]live\b/.test(location.search)) { // 跑的時候：押了的丟不進去
    if (mine.bets.length) return { ok: false, reason: "你押了，這場不能丟。" };
    if (/[?&]deny\b/.test(location.search)) return { ok: false, code: "no", reason: "這隻現在丟不得。" }; // &deny：丟不進去
    mine.live[d.k] = true; v.things.push({ p: d.p, at: null, d: d.k === "banana" ? -1 : 1, by: uid, key: d.key, beat: v.run.beats.length + 2 });
    return { ok: true, beat: v.run.beats.length, chips: mine.chips, view: JSON.parse(JSON.stringify(v)), mine: JSON.parse(JSON.stringify(mine)) };
  }
  if (d.act === "throw") {
    mine.threw[d.k] = true; if (d.k === "pillow") { const p = mine.pillows.find(x => x.key === d.key); if (p) p.n--; }
    v.things.push({ p: d.p, at: null, d: d.k === "banana" ? -1 : 1, by: uid, key: d.key });
  }
  if (d.act === "bet") {
    if (/[?&]deny\b/.test(location.search)) return { ok: false, reason: "這壹場的額度滿了。" }; // &deny：押不成
    if (mine.chips < d.amt) return { ok: false, reason: "籌碼不夠。" };
    mine.chips -= d.amt; mine.bets.push(d.q === undefined ? { k: d.k, p: d.p, amt: d.amt, m: v.odds[d.k][d.p] } : { k: d.k, p: d.p, q: d.q, amt: d.amt, m: v.odds[d.k][d.p][d.q] });
  }
  if (d.act === "tick" && v.until < Date.now()) v.until = Date.now() + SECS[step] * 1000; // 假的：停在這壹步
  return { ok: true, chips: mine.chips, view: JSON.parse(JSON.stringify(v)), mine: JSON.parse(JSON.stringify(mine)) };
}
