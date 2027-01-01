// ================================================================
//  佩佩賽跑的畫面（決定 0265；畫面和資料格式照佩佩賽跑規劃第五、六節）。全館同壹場：點頁籤就進來。
//  伺服器給什麼就畫什麼，這裡不算賠率、不抽結果。四步：看馬 cheer → 押 bet → 跑 run → 結算 pay。
//  立體跑道在 race_3d.js（立體動畫）：await makeRace({ host, caps, now }) → { set(view, mine), play(view, mine), free() }；回 null 就用下面的平面跑道。
//  NUM.casino.race.on 沒開以前不出現在賭場；開發版網址帶 ?mock&race=… 才看得到。
// ================================================================
import { casRaceHorses } from "../../../../shared/casino/race.js";
import { casNum } from "../../../../shared/casino/core.js";
import { casCut } from "../../../../shared/casino/npc_reply.js";
import { casRaceLand, casRaceLane, casRaceUsed } from "../../../../shared/casino/race_odds.js";
import { RACE_YELLS, casRaceYellText } from "../../../../shared/casino/race_yell.js";
import { casWhere } from "./ui_npc_off.js";
import { COUNT, flatStanding, raceTime } from "./race_time.js";
import { CAS_RACE_TEXT } from "../../../../shared/casino/text.js";
import { nowMs } from "../../../../shared/core/logic_base.js";
import { NUM } from "../../../../shared/core/config.js";
import { NET } from "../../core/net_firebase.js";
import { reseatToasts } from "../../fx/fx_misc.js";
import { PANELS, ADDONS, itemHTML, setChips } from "../../core/ui_core.js";
import { UI, btn, h, icon, note, snd } from "../../core/ui_dom.js";
import { keep, swapKids } from "./casino_keep.js";
import { faceEl, npcFace, seatsFrame } from "./ui_casino_seats.js";
import { CHIPS } from "./ui_casino_blackjack.js";
import { gameIntro } from "./ui_casino_felt.js";
import { safeThings } from "./race_key.js";
import { closedDrawer, frontPillow, haveStock, openDrawer, pillowCells } from "./race_drawer.js";
import { paidChips } from "./race_chips.js";
import { askTurn, makeAsk } from "./race_ask.js";
import { nextSay, sayWait } from "./race_say_queue.js";
import { BUBBLE_MS } from "./holdem_show.js"; // 泡泡停多久跟德州一樣
import { RACE_WHO } from "./race_who.js";
import { countBtn, readyBtn, readyMark, readyNew, readyOn, readyPress, readySay, readyTake, SURE_MS } from "./race_ready.js";
import { raceIcon } from "./race_icons.js";
import { capLines, fold, groupBets, movedLines, RACE_LINES_MAX, resultRows, stakeOf } from "./race_lines.js";
import { dropChip, stakeEl } from "./race_stake.js";
import { betHow, betIcon, BET_KINDS } from "./race_bet_icons.js";
import { betName as betWords, comboCard, capWhy, comboGo, comboOn, comboSay, comboStep, comboTitle, isCombo, KIND, shortPhone, tapPick } from "./race_combo.js";
import { betChip } from "./race_result.js";
import { hexKey, hexStats } from "./race_hex.js";
import { raceLook } from "./race_look.js";
import { moveDots, trackFacts, trackOf, trackSvg } from "./race_minimap.js";
import { markWait } from "./casino_mark.js";
import { friendInvites } from "./ui_invite_friends.js";
import { inviteFriends } from "../../../../shared/social/invites.js";
import { cardInvite } from "../../panels/ui_party.js";

// 能力讀 NUM（賠率也是讀它），拿手的那句讀文字檔
const ABILITY = [["速度", "speed"], ["耐力", "stamina"], ["衝刺", "dash"], ["腳步", "feet"], ["爬坡", "climb"], ["轉彎", "turn"]];
const pepeOf = p => Object.assign({ good: CAS_RACE_TEXT.good[p] }, NUM.casino.race.pepe[p]);
const STYLE = { 1: "衝前面", 0: "跟中間", "-1": "放後面" };
const FORM = ["很好", "普通", "想睡"], FACE = ["good", "normal", "sleepy"];
const formTag = f => [raceIcon(FACE[f]), h("span", null, FORM[f])]; // 手機卡片上只留圖示，字在下面那塊
const formSay = f => h("em", { class: "race-formsay f" + f }, formTag(f));
// 腳步只有剛打蠟的地板才有用：不只換顏色，也寫字
const off = (key, wax) => key === "feet" && !wax, on = (key, wax) => key === "feet" && wax;
const MANY_TURNS = 8; // 幾個彎以上，轉彎那格亮起來
const statClass = (key, c) => {
  if (off(key, c.wax)) return "off";
  if (on(key, c.wax)) return "lit";
  const t = trackOf(c), f = t && trackFacts(t);
  return f && ((key === "climb" && f.up > 0) || (key === "turn" && f.turns >= MANY_TURNS)) ? "lit" : null;
};
// 四項各壹句（格數讀 NUM）
const abilityTips = () => {
  const K = NUM.casino.race.k;
  return [["speed", "直路才有用"], ["stamina", `過了第 ${K.tireAt} 格才看得出來，越長越重要`], ["dash", `只算最後 ${Math.round(K.dashFrac * 10)} 成路`], ["feet", "剛打蠟的地板才有用"], ["climb", "有上坡的賽道才看得出來"], ["turn", "彎越多越重要"]];
};
// 這場誰吃香、誰吃虧是規則算的（casRaceFavored）：1、-1、0
const suits = (p, d) => ((d.fav || []).includes(p) ? 1 : (d.bad || []).includes(p) ? -1 : 0);
// 「6 彎・上坡 2」；舊伺服器沒有賽道就回空字串
const roadSay = c => { const t = trackOf(c); if (!t) return ""; const f = trackFacts(t); return `${f.turns} 彎・上坡 ${f.up}・下坡 ${f.down}`; };
const secSay = c => (c.aboutSec ? `約 ${c.aboutSec} 秒` : ""); // runSec 是整個「跑」那步，不能拿來說 // 這壹場大概跑多久：開跑前就要說
const UNITS = [100, 1000, 10000, 100000];
const STEPS = { cheer: ["看馬", "挑壹隻，幫牠加油"], bet: ["押", "選壹隻，再按「押」"], run: ["跑", "開跑了，看誰先衝線"], pay: ["結算", "下壹場快開始了"] };
const SAY_MS = 3000, BUB_GAP = 6, BUB_MIN = 130, BUB_MAX = 220, FACES = 6, TRAVELERS = 6; // 跑道邊最多站 6 位旅客（全館共用）
const THREE = import.meta.glob("./race_3d.js"); // 只能用 import() 載入
const DEV_ON = import.meta.env.DEV && /[?&]race=/.test(location.search);

const nameOf = p => RACE_WHO[p][3];
const arts = [];
const pepeArt = (p, cls) => {
  if (!arts[p]) { const [color, mood, hat] = RACE_WHO[p]; arts[p] = itemHTML({ kind: "pepe", key: "", pick: { 稀有度: "普通", 心情: mood, 顏色: color, 帽子: hat, 姿勢: "站著" } }, { noBg: true }); }
  return h("span", { class: "race-art" + (cls ? " " + cls : ""), "aria-hidden": "true", html: arts[p] });
};
const faceOf = w => (w.npc ? npcFace(w.uid, w.name) : faceEl(w.uid, w.uid === myId()));
const myId = () => (NET.me ? NET.me.id : null);

// 跑到第 n 拍，五隻各在第幾格（踩到東西怎麼算，跟伺服器用同壹支）
const liveOn = (v, p) => v.things.filter(t => t.p === p && t.beat != null);
const flying = (v, t) => t.beat != null && v.step === "run" && t.beat >= beatNow(v); // 丟了、還沒落下
function spots(v, n) {
  return [0, 1, 2, 3, 4].map(p => {
    const lane = casRaceLane(v.things, p);
    let x = v.up === p ? NUM.casino.race.cheerPlus : 0, used = 0;
    (v.run ? v.run.beats.slice(0, n) : []).forEach((beat, b) => {
      for (const t of liveOn(v, p)) if (t.beat === b) [x, used] = casRaceLand(x, t.d, lane, used);
      [x, used] = casRaceLand(x, beat[p], lane, used);
    });
    return Math.max(0, x);
  });
}
const beatNow = v => (!v.run ? 0 : v.step === "pay" ? v.run.beats.length : Math.max(0, Math.min(v.run.beats.length, Math.floor((nowMs() - v.run.start) / v.run.beatMs))));

// ---------- 平面跑道：五條直的跑道，左邊起跑、右邊終點 ----------
function flatRace({ host }) {
  const el = h("div", { class: "race-flat" });
  host.append(el);
  const lanes = [0, 1, 2, 3, 4].map(p => {
    const run = h("span", { class: "race-runner" }, pepeArt(p)), items = h("span", { class: "race-items" });
    el.append(h("div", { class: "race-lane", role: "img", "aria-label": nameOf(p) + "佩佩的跑道" }, h("b", null, nameOf(p)), h("div", { class: "race-road" }, items, run), h("i", { class: "race-flag" })));
    return { run, items };
  });
  let now = [0, 0, 0, 0, 0], L = Infinity;
  const set = v => {
    L = v.L; const at = now = spots(v, beatNow(v));
    lanes.forEach(({ run, items }, p) => {
      run.style.left = `${Math.min(100, at[p] / v.L * 100)}%`; run.classList.toggle("dash", !!v.run && v.step === "run" && (v.run.surge || []).some(s => s.p === p && [0, 1].includes(beatNow(v) - s.beat)));
      items.replaceChildren(...v.things.filter(t => t.p === p && t.beat == null).map(t => h("span", { class: "race-thing" + (t.d < 0 ? " slip" : ""), style: `left:${t.at == null ? 50 : t.at / v.L * 100}%`, title: t.d > 0 ? "抱枕：踩到多跑壹格" : "香蕉皮：踩到少壹格" }, t.d > 0 ? "枕" : "皮", h("small", null, "・" + (t.by === myId() ? "你" : (v.who.find(w => w.uid === t.by) || { name: "旅客" }).name)))));
    });
  };
  return { set, play: async v => set(v), standing: () => flatStanding(now, L), free: () => el.remove() };
}

// ---------- 場子 ----------
let R = null; // { m, view, mine, busy, unit, sel（看哪隻）, kind（押第壹／前兩名）, pick（選抱枕）, track, host, say }
const alive = st => R === st && st.m.layer.isConnected;

async function act(st, data) {
  if (st.busy) return;
  st.busy = true; draw();
  try {
    const r = await NET.call("casinoRace", Object.assign({ race: st.view && st.view.race, nonce: nonce() }, data));
    if (!alive(st)) return;
    if (!r || r.ok === false) { snd("error"); note((r && r.reason) || "沒辦法。", "bad"); }
    else take(st, r);
  } catch (e) { snd("error"); note((e && e.message) || "沒辦法。", "bad"); }
  if (alive(st)) { st.busy = false; draw(); }
}
// 畫面的兩份：公開的 raceView/now、自己的 raceView/u/{uid}（假伺服器跟著回傳帶回來）
// 最長的跑道，畫面會比伺服器的結算晚壹兩秒：跑道演完以前先收著，名次和籌碼不露
const trackDone = v => (v && v.run && v.run.order ? v.run.start + raceTime(v).end * 1000 : 0);
function held(st, r) {
  if (st.held) { Object.assign(st.held, r); return true; }
  const v = r.view, was = st.view;
  if (!v || !was || was.step !== "run" || v.step !== "pay" || v.race !== was.race) return false;
  const wait = trackDone(v) - nowMs();
  if (wait <= 0) return false;
  st.held = Object.assign({}, r);
  setTimeout(() => { const x = st.held; st.held = null; st.view = null; if (alive(st) && x) { take(st, x); draw(); } }, wait);
  return true;
}
// 兩條路來的，慢的那份可能是舊的：跑到後面了不能退回前面壹段
// 館友小卡「邀請壹起看賽馬」：全館同壹場，不用先開桌
cardInvite("race", "race", () => !!UI.net && !!NUM.casino.race.on);
// 邀人時「已經在場」的：現在站在跑道邊的。押了、加了油但人走掉的（away）可以再邀
const watchingNow = v => v.who.filter(w => !w.away).map(w => w.uid);
const older = (was, v) => !!(was && was.race === v.race && was.step === "run" && was.run && (v.step === "bet" || v.step === "cheer" || (v.step === "run" && v.run && v.run.beats.length < was.run.beats.length)));
function take(st, r) {
  if (held(st, r)) return;
  if (typeof r.chips === "number") setChips(r.chips);
  if (r.mine) st.mine = r.mine;
  if (r.mine && r.mine.bets && r.mine.bets.length) (st.played || (st.played = new Set())).add(r.mine.race);
  const back = r.mine && r.mine.lastNet && r.mine.lastNet.back ? r.mine.lastNet.race : null;
  if (back != null && st.toldBack !== back) { st.toldBack = back; note("換新版，這場的注退回了。", "good"); }
  if (r.view && !older(st.view, r.view)) {
    readyTake(st.ready, st.view, r.view, r.mine, nowMs());
    if (st.view && (st.view.race !== r.view.race || st.view.step !== r.view.step)) { st.pick = false; st.aim = null; st.two = []; st.toss = {}; if (st.view.race !== r.view.race) st.say.queue = st.say.live = []; if ((st.sheet === "invite" && r.view.step === "run" && st.view.step !== "run") || (st.sheet === "next" && st.view.race !== r.view.race)) st.sheet = null; /* 邀人那張只有開跑那一刻收（要看比賽）：挑人挑到一半換階段、換場都留著 */ st.sel = st.view.race !== r.view.race ? null : st.sel; }
    st.view = Object.assign({}, r.view, { things: safeThings(r.view.things) });
    for (const s of r.view.say || []) if (s.n > st.say.seen) {
      st.say.seen = s.n;
      if (s.yell) { if (s.uid !== myId()) addBub(st, s); continue; } // 館友喊的直接冒、不排隊（塞住旅客的話）；自己的按下去就冒過了
      for (const text of casCut(s.text)) st.say.queue.push({ ...s, text }); // 「｜」分開的照德州分兩顆講
    }
  }
  else if (r.mine && st.view) readyTake(st.ready, null, st.view, r.mine, nowMs());
  const paid = paidChips(st.mine, st.view, nowMs(), trackDone(st.view)); // 別人先結算的：籌碼只在自己那份裡
  if (paid != null && st.paidRace !== st.view.race) { st.paidRace = st.view.race; setChips(paid); } // 一場只照它改一次，之後花掉的不蓋回去
}
// 自己那份可能還是上壹場的（兩份分開到）：上壹場押的、加油的、輸贏不能畫在這壹場
function mineNow(st) {
  const m = st.mine || {}, v = st.view, zero = () => [0, 0, 0, 0, 0];
  const base = Object.assign({ pillows: [], fan: zero().map(() => ({ n: 0, win: 0 })), chips: 0 }, m);
  return m.race === v.race ? base : Object.assign(base, { race: v.race, cheer: null, bets: [], net: null, max: { first: zero(), two: zero() }, yell: m.yell && { left: NUM.casino.race.yell.perRace, next: 0 } });
}
// 聽伺服器的兩份
function listen(st) {
  if (!NET.me) return;
  const on = (path, key) => st.offs.push(NET.watch(path, x => { if (!alive(st) || !x || !x.j) return; const d = JSON.parse(x.j); if (key === "view" && d.until < nowMs() - STALE_MS) return; /* 沒人玩的時候留在那裡的舊場子：等新的 */ take(st, { [key]: d }); draw(); }));
  on("raceView/now", "view");
  on(`raceView/u/${NET.me.id}`, "mine");
}
const nonce = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
// 「我還在看」和「這壹步到了」：不鎖畫面、失敗不吵人，下次再叫
async function ping(st) {
  st.pinged = nowMs();
  try { const r = await NET.call("casinoRace", { act: "tick", nonce: nonce() }); if (alive(st) && r && r.ok !== false) { take(st, r); draw(); } } catch (e) { /* 斷線：下次再叫 */ }
}
async function openRace() {
  if (R && alive(R)) return;
  const st = R = { m: null, view: null, mine: null, busy: false, unit: UNITS[1], sel: null, kind: "first", two: [], pick: false, sheet: null, track: null, host: h("div", { class: "race-host" }), bigMap: false, say: { seen: 0, queue: [], live: [], until: 0 }, aim: null, ready: readyNew(), clock: 0, offs: [], pinged: 0, due: "" };
  st.ask = makeAsk({ send: () => ping(st), now: nowMs, alive: () => alive(st) });
  st.m = seatsFrame("賽馬", "Hamachi 賭場賽馬", () => { clearInterval(st.clock); st.offs.forEach(off => off()); if (st.track) st.track.free(); if (R === st) R = null; setTimeout(reseatToasts, 400); NET.call("casinoRace", { act: "leave", nonce: nonce() }).catch(() => {}); });
  st.m.layer.querySelector(".nb-frame").classList.add("race-frame");
  st.clock = setInterval(() => tick(st), 500);
  listen(st); draw(); act(st, { act: "look" }); st.pinged = nowMs();
  let track = null;
  const load = THREE["./race_3d.js"];
  if (load) try { track = await (await load()).makeRace({ host: st.host, caps: RACE_WHO.map(w => w[2]), now: nowMs }); } catch (e) { /* 立體的載不到就用平面的 */ }
  if (!alive(st)) { if (track) track.free(); return; }
  st.flat = !track; st.track = track || flatRace({ host: st.host });
  draw();
}
// 叫跑道做事：立體的壞了（丟例外）就換平面的，畫面不能停
function onTrack(st, how, v) {
  const fail = () => { if (!alive(st) || st.flat) return; try { st.track.free(); } catch (e) { /* 已經壞了 */ } st.host.replaceChildren(); st.flat = true; st.track = flatRace({ host: st.host }); st.track.set(st.view, mineNow(st)); };
  try { const r = st.track[how](v, mineNow(st)); if (r && r.catch) r.catch(fail); } catch (e) { fail(); }
}
const left = v => Math.max(0, Math.ceil((v.until - nowMs()) / 1000)); // 時間都用伺服器的
// 伺服器壹分鐘沒聽到就當走了
const PING_MS = 30000, STALE_MS = 10000;
// 只換字、不換元素：多壹個少壹個元素，全站的 :has() 樣式都要重查壹遍，手機會頓壹下
function setText(el, text) { const t = el.firstChild; if (t && t.nodeType === 3 && !t.nextSibling) { if (t.nodeValue !== text) t.nodeValue = text; } else el.textContent = text; }
// 時間到了催壹次；已經換了就不用催。同時最多壹個在路上、大家輪流問（race_ask.js）
const askAt = (st, at, same) => st.ask.when(at, () => !!st.view && same(), askTurn(st.view.who, myId()));
function tick(st) {
  if (!alive(st)) return;
  if (!st.offs.length) listen(st); // 開畫面時還沒登入好的話，登入好了再聽
  if (!st.view) return;
  const v = st.view, n = countLeft(st) || left(v);
  for (const el of st.m.surface.querySelectorAll(".race-left")) setText(el, `${n} 秒`);
  const say = st.say;
  if (nowMs() >= say.until && say.queue.length) { const s = nextSay(say.queue, v.run, nowMs()); say.until = s ? nowMs() + (v.step === "cheer" ? sayWait(say.queue, s.uid, v.until - nowMs(), SAY_MS) : SAY_MS) : 0; if (s) addBub(st, s); }
  if (v.step === "pay") fillSaying(st); else showBubs(st);
  if (st.sheet === "invite") { // 館友上線、離開跑道邊：視窗開著也要跟著換（名單變了沒有人會叫 draw）
    const sig = inviteFriends(NET.roster, watchingNow(v)).map(x => x.id).join();
    if (sig !== st.askSig) { st.askSig = sig; draw(); }
  }
  // 大家都按好了、場子還沒往下（伺服器那一下沒搶到）：催一次
  const c = v.ready, stuck = `${v.race} ${v.step}`;
  if (c && c.of > 0 && c.n === c.of && (v.step === "cheer" || v.step === "bet") && st.askedGo !== stuck) { st.askedGo = stuck; askAt(st, nowMs() + 800, () => `${st.view.race} ${st.view.step}` === stuck); }
  if (v.step === "run" && v.run) {
    const wait = Math.ceil((v.run.start - nowMs()) / 1000);
    if (st.flat && wait >= 1 && wait <= 3 && st.counted !== wait) { st.counted = wait; snd("raceTick", wait); }
    if (st.flat && st.track) onTrack(st, "set", v);
    updateRank(st);
    updateDots(st);
    const sig = liveSig(st) + runDo(st) + yellSig(st) + countLeft(st);
    if (sig !== st.sig) { st.sig = sig; draw(); }
    // 下一段到時間了就催；沒收到以前，跑道自己慢下來等
    const next = v.run.next;
    if (next && st.asked !== next && !(COUNT > NUM.casino.race.lockSec && st.soon === v.race && !v.run.beats.length)) { st.asked = next; askAt(st, next, () => st.view && st.view.step === "run" && st.view.run && st.view.run.next === next); }
  }
  // 押完要馬上換到跑：晚知道的話，第壹眼就已經跑到壹半
  if (v.step === "bet" && v.until - nowMs() < 1000 && st.soon !== v.race) { st.soon = v.race; 
    const mine = () => st.view && st.view.race === v.race, C = NUM.casino.race;
    askAt(st, v.until, () => mine() && st.view.step === "bet");
    if (COUNT > C.lockSec) askAt(st, v.until + (COUNT - C.lockSec) * 1000, () => mine() && (st.view.step === "bet" || (st.view.step === "run" && !st.view.run.beats.length))); // 第壹段什麼時候抽是算得出來的，不等「換到跑」那份回來才問
  }
  if (!n && v.step !== "bet" && st.due !== v.step + v.race) { st.due = v.step + v.race; askAt(st, v.until, () => st.view.step + st.view.race === v.step + v.race); }
  if (!document.hidden && nowMs() - st.pinged >= PING_MS) st.ask.go();
}
// ---------- 台詞泡泡（長相用德州的 .seats-bub；從說的人頭像冒出來） ----------
function addBub(st, s) {
  const w = st.view.who.find(x => x.uid === s.uid), name = w ? w.name : "旅客";
  const el = h("p", { class: "seats-bub race-bub", "data-uid": s.uid }, h("span", { class: "race-bub-who" }, name + "說："), w || !s.name ? s.text : `${s.name}：${s.text}`); // 名字只念給讀螢幕的人聽：尖角已經指著他；沒站在跑道邊的沒有頭像可指，名字寫出來
  st.say.live = st.say.live.filter(b => b.uid !== s.uid).concat({ uid: s.uid, until: nowMs() + BUBBLE_MS, el, text: s.text }).slice(-2);
}
const narrow = () => window.matchMedia("(max-width: 999px)").matches;
function showBubs(st) {
  const layer = st.el && st.el.say;
  if (!layer || !layer.isConnected) return;
  st.say.live = st.say.live.filter(b => b.until > nowMs());
  if (narrow()) st.say.live = st.say.live.slice(-1); // 手機放兩顆會蓋住佩佩：輪流講
  for (const el of [...layer.children]) if (!st.say.live.some(b => b.el === el)) el.remove();
  for (const b of st.say.live) if (b.el.parentNode !== layer) layer.append(b.el);
  // 沒有泡泡、位置也沒變就不量：量壹次就要把整頁的樣式算完
  const key = st.say.live.map(b => b.uid + b.text).join() + window.innerWidth + st.view.step; if (st.say.live.length && layer.dataset.key !== key) placeBubs(st); layer.dataset.key = key;
}
// 尖角指著說的人，不出框；兩顆不能疊，放不下（兩個人站太近又靠邊）舊的那顆先收
function placeBubs(st) {
  const layer = st.el.say, box = layer.getBoundingClientRect(), W = box.width, max = narrow() ? W : Math.min(BUB_MAX, W);
  const centre = uid => { const face = [...st.el.faces.querySelectorAll(".race-who")].find(el => el.dataset.uid === uid) || st.el.faces.querySelector(".race-rest"); const r = face ? face.getBoundingClientRect() : box; return r.left + r.width / 2 - box.left; };
  const fit = (q, cap) => { q.b.el.style.maxWidth = cap + "px"; q.w = q.b.el.offsetWidth; q.left = Math.max(0, Math.min(W - q.w, q.x - q.w / 2)); };
  const list = st.say.live.map(b => ({ b, x: centre(b.uid) })).sort((a, b) => a.x - b.x);
  list.forEach(q => fit(q, max));
  const [l, r] = list;
  if (r && l.left + l.w + BUB_GAP > r.left) {
    const mid = Math.max(l.x + 18, Math.min(r.x - 18, W / 2)), room = [mid - BUB_GAP / 2, W - mid - BUB_GAP / 2];
    if (Math.min(...room) < BUB_MIN) { st.say.live.shift().el.remove(); placeBubs(st); return; }
    fit(l, Math.min(max, room[0])); fit(r, Math.min(max, room[1]));
    l.left = Math.max(0, Math.min(l.left, mid - BUB_GAP / 2 - l.w)); r.left = Math.min(W - r.w, Math.max(r.left, mid + BUB_GAP / 2));
  }
  list.forEach(q => { q.b.el.style.left = q.left + "px"; q.b.el.style.setProperty("--tail", Math.max(14, Math.min(q.w - 14, q.x - q.left)) + "px"); });
}

// ---------- 各塊 ----------
// 12-26 照「甲」排（翊文選的）：四步進度條 → 跑道（字蓋在上面）→ 五張卡 → 一排動作。卡片四步都不換位置。
function runDo(st) {
  const v = st.view, m = mineNow(st);
  if (v.run && v.run.order && nowMs() > trackDone(v)) return "都跑完了，等壹下領獎";
  if (m.bets.length) return STEPS.run[1];
  const t = v.things.find(t => t.by === myId() && flying(v, t));
  return t ? `${THING[t.d]}等壹下就到` : "挑壹隻，丟東西給牠";
}
// 抽屜拉開時，標題那行先把後果講清楚（丟以前要知道；不另外佔位子）。沒拉開回空字串
function pickSay(st) {
  const v = st.view, p = st.sel, cheer = v.step === "cheer";
  if (!st.pick || p == null || !(cheer || v.step === "run") || !haveStock(mineNow(st).pillows).length || v.things.some(t => t.d === 1 && (t.by === myId() || (cheer && t.p === p)))) return "";
  return narrow() ? `丟哪個給${nameOf(p)}？不會還` : `丟哪個抱枕給${nameOf(p)}？牠多跑壹格、賠率變低，抱枕不會還`;
}
function headRow(st) {
  const v = st.view, at = Object.keys(STEPS).indexOf(v.step);
  return h("div", { class: "race-headrow" },
    h("ol", { class: "race-steps", "aria-label": "這壹場走到哪" }, Object.values(STEPS).map(([name], i) => h("li", { class: i === at ? "now" : i < at ? "past" : null, "aria-current": i === at ? "step" : null }, `${i + 1} ${name}`, i === at ? h("span", { class: "race-left", "data-keep": "", role: "timer" }, `${left(v)} 秒`) : null))),
    h("p", { class: "race-do" }, readyTell(st) ? readyTell(st) : comboOn(v) && isCombo(st.kind) ? comboTitle(st.kind, narrow()) : v.step === "pay" && v.run ? `${nameOf(v.run.order[0])}佩佩第壹名！` : pickSay(st) || (v.step === "run" ? runDo(st) : STEPS[v.step][1]), v.small && (v.step === "cheer" || v.step === "bet") ? h("small", null, "現在是小注") : null),
    v.step === "cheer" || v.step === "bet" ? infoLine(st) : null,
    plateOnTrack(v) ? null : plate(v));
}
const plate = v => h("p", { class: "race-plate" }, h("b", null, `${v.L} 格`), h("b", { class: v.wax ? "wax" : null }, v.wax ? [raceIcon("feet"), "打蠟（滑）"] : "乾的"));
// 矮手機有四顆鈕：指示那行收掉（大按鈕已經寫了），格數和地板掛到跑道左下角（有小圖就寫在小圖的字裡）
const plateOnTrack = v => comboOn(v) && shortPhone();
const floorSay = v => (v.wax ? [`${v.L} 格`, raceIcon("feet"), "打蠟"] : `${v.L} 格・乾的`); // 寫在右下小地圖裡，要短
function faces(st) {
  const v = st.view, here = v.who.filter(w => !w.away), list = here.slice(0, FACES), full = here.filter(w => w.npc).length >= TRAVELERS;
  const marks = v.step === "cheer" || v.step === "bet", humans = here.filter(w => !w.npc).length;
  const pressed = w => !!st.count || (w.uid === myId() ? readyOn(st.ready, v) : !!w.ready);
  return h("div", { class: "race-faces" }, list.map(w => h("div", { class: "race-who" + (w.uid === myId() ? " me" : ""), "data-uid": w.uid }, faceOf(w), h("b", null, w.uid === myId() ? "你" : w.name), marks ? readyMark(w, humans, pressed(w)) : null)),
    here.length > FACES || full ? h("small", { class: "race-rest" }, here.length > FACES ? h("span", null, `還有 ${here.length - FACES} 位`) : null, full ? h("span", null, "旅客滿了") : null) : null,
    waitSlot(st) || h("button", { type: "button", class: "race-invite", onClick: () => invite(st) }, "＋邀人"));
}
// 約了別桌的旅客、還沒走到：「邀人」那格換成他的頭像；點開名單，他那張卡的鈕是取消（決定 0278）
function waitSlot(st) {
  const list = st.view.coming || [], x = list[0];
  return x ? h("button", { type: "button", class: "race-invite is-wait", "aria-label": `${x.name}打完這手就過來`, onClick: () => invite(st) }, npcFace("npc:" + x.id, x.name), h("span", null, list.length > 1 ? `等 ${list.length} 位` : "等等來")) : null;
}
async function invite(st) {
  st.sheet = "invite"; st.guests = null; st.guestsWhy = ""; st.sentTo = new Set(); draw(); // st.asked 是催伺服器記時間用的，不要拿來放別的
  // 旅客讀不到：只有旅客那段說，館友那段照樣能邀
  try { const r = await NET.call("casinoRace", { act: "npcWho", nonce: `${Date.now()}` }); if (!alive(st)) return; if (r && r.ok !== false) st.guests = r.list || r.who || [], st.off = r.off || []; else st.guests = [], st.off = [], st.guestsWhy = (r && r.reason) || "現在問不到。"; }
  catch (e) { st.guests = []; st.off = []; st.guestsWhy = "現在問不到。"; }
  if (alive(st)) draw();
}
const sheetBox = (st, label, ...kids) => h("div", { class: "race-sheet hex", role: "dialog", "aria-label": label },
  h("p", { class: "race-sheet-head" }, h("b", null, label), btn("關掉", () => { st.sheet = null; draw(); }, "small")), ...kids);
// 名單：在等的、邀得動的、現在邀不到的都是同壹種小卡，差在鈕的位置放什麼
const guestCard = (x, note, tail, cls = "") => h("p", { class: "race-guest" + cls }, npcFace("npc:" + x.id, x.name), h("span", { class: "race-guest-who" }, h("b", null, x.name), note), tail);
function inviteSheet(st) {
  const coming = st.view.coming || [], wait = new Set(coming.map(x => x.id)), free = (st.guests || []).filter(x => !wait.has(x.id)), off = (st.off || []).filter(x => !wait.has(x.id));
  const cancel = id => () => { st.sheet = null; act(st, { act: "npcCancel", npc: id }); };
  const cards = [
    ...coming.map(x => guestCard(x, h("small", null, "打完這手就過來"), x.host === myId() ? btn([icon("close"), " 取消"], cancel(x.id), "small") : h("small", { class: "race-guest-why" }, "等等來"))),
    ...free.map(x => guestCard(x, x.from !== undefined ? casWhere(x) : null, btn("邀他來看", () => { st.sheet = null; act(st, { act: "npcInvite", id: x.id }); }, "small primary"))),
    ...off.map(x => guestCard(x, null, h("small", { class: "race-guest-why" }, x.why), " off"))];
  const full = st.view.who.filter(w => w.npc && !w.away).length >= TRAVELERS; // 站滿了：只留等著走過來的（可以取消）
  const guests = full ? cards.slice(0, coming.length) : cards;
  // 電腦兩欄：左邊館友、右邊旅客；手機上下排
  const col = (...kids) => h("div", { class: "race-askcol" }, ...kids);
  const box = sheetBox(st, "邀人來看賽馬", h("div", { class: "race-askcols" },
    col(...friendInvites({ kind: "race", present: watchingNow(st.view), sent: st.sentTo, label: "邀他來看", redraw: () => { if (alive(st)) draw(); } })),
    col(h("h4", { class: "cas-ni cas-ni-h" }, "館裡的旅客"),
      full ? h("p", { class: "cas-ni-empty" }, "旅客站滿了，等有人走。") : null,
      !st.guests ? h("p", null, "正在看誰有空……") : guests.length ? h("div", { class: "race-guests" }, guests) : full ? null : h("p", null, st.guestsWhy || "現在沒有旅客有空。"))));
  box.classList.add("race-askbox");
  return box;
}
// 怎麼玩：原本寫在畫面右邊的說明搬到這裡。數字讀 NUM
function howSheet(st) {
  const C = NUM.casino.race, combos = C.combo.on || !!(st.view.odds && st.view.odds.pair);
  return sheetBox(st, "怎麼玩",
    h("ul", { class: "race-how" },
      h("li", null, "五隻比誰快，先衝線的贏。全館看的是同壹場。"),
      h("li", null, "落後太多的會跑得比較拚，領先的照自己的腳步跑。賠率已經算進去。"),
      h("li", null, `加油最多的那隻起跑＋${C.cheerPlus}（館友算 ${C.votes.human} 票、旅客算 ${C.votes.npc} 票）。牠比較會贏，押中就拿得比較少。`),
      h("li", null, "大家都按「好了」，就提早開跑：看馬那步直接開始押，押那步倒數三秒就跑。再按壹次取消。"),
      h("li", null, "抱枕：踩到的多跑壹格。香蕉皮：踩到的少壹格。"),
      h("li", null, combos ? "押的方法有四種，押了不能取消。能力已經算進賠率裡。" : "押第壹名或前兩名，押了不能取消。能力已經算進賠率裡。"),
      h("li", null, "每場的賽道不壹樣，有彎道、上坡、下坡和橋。標「吃香」的那隻在這條比平常容易贏，「吃虧」的比較難。"),
      h("li", null, "跑的時候，沒押的人可以丟東西；押了的人不能丟。"),
      h("li", null, "別人丟了東西，賠率會跟著變：那隻變容易贏就賠少壹點，反過來就賠多壹點。"),
      h("li", null, `跑的時候每個人都能喊加油，壹場 ${C.yell.perRace} 次。`),
      h("li", null, "押了的人喊自己押的那隻，有時候牠會衝壹下。每場每隻只抽壹次，多喊、多人喊不會比較容易。一開跑就喊最好，跑到後段才喊就只是喊。沒押的人喊只是喊。")),
    combos ? betHow() : null,
    h("dl", { class: "race-tips" }, abilityTips().map(([key, tip]) => h("div", null, h("dt", null, raceIcon(key), ABILITY.find(x => x[1] === key)[0]), h("dd", null, tip)))));
}
const oddsOf = (o, p) => (o && o[p] ? "×" + o[p] : "－");
const topTag = (m, top) => (m >= top ? h("small", { class: "race-capmax" }, `最高 ${top} 倍`) : null); // 賠率到頂：寫出來，才知道不是剛好這個數
// 押不下去的原因（能押回空字串）
const betWhy = (st, m, p) => (st.view.full[st.kind][p] ? "全館這隻押滿了" : !st.view.odds[st.kind][p] ? "這隻現在不能押" : st.unit > m.max[st.kind][p] ? (comboOn(st.view) ? capWhy(false, m.max[st.kind][p], st.unit, NUM.casino.minBet, "這隻") : "超過這場還能押的量") : st.unit > m.chips ? "籌碼不夠" : "");
const growing = (st, p) => st.sel === p && Date.now() - (st.selAt || 0) < 600; // 剛點的那隻：形狀從中間長出來壹次
const statRow = (a, c, p, grow) => hexStats(p, a, k => statClass(k, c), { grow });
const lastOf = last => (last.length ? last.join("、") : "還沒跑過");
const thingsOn = (v, p) => [["抱枕", 1], ["香蕉皮", -1]].map(([w, d]) => [w, v.things.filter(t => t.p === p && t.d === d)]).filter(x => x[1].length);
const byName = (v, t) => (t.by === myId() ? "你" : (v.who.find(w => w.uid === t.by) || { name: "旅客" }).name);
// 這條賽道牠比平常容易贏（吃香）還是難贏（吃虧）
const fitTag = suit => (suit ? h("em", { class: "race-fit" + (suit < 0 ? " bad" : "") }, h("span", { class: "race-wide" }, "這場"), suit > 0 ? "吃香" : "吃虧") : null);
const onHorse = (b, p) => casRaceHorses(b).includes(p); // 猜兩隻的注兩隻都算
const myBets = (m, p) => m.bets.filter(b => onHorse(b, p));
// 跑的卡片上的頭像：自己排第壹、加金圈
const meFirst = list => [...list].sort((a, b) => (b.uid === myId()) - (a.uid === myId()));
const backerFace = w => { const f = faceOf(w); if (w.uid === myId()) f.classList.add("me"); return f; };
// 下面五張卡。看馬：點了看牠、下面的鈕換成牠。押：點了選起來，押的鈕在下面。跑：名次和誰押了牠
function runner(st, p) {
  const v = st.view, mine = mineNow(st), betting = v.step === "bet", run = v.step === "run";
  const two = betting && isCombo(st.kind) ? comboCard(v, st.kind, st.two, p) : null; // 連贏、照順序的卡
  const a = pepeOf(p), suit = suits(p, v), bets = myBets(mine, p), on = two ? two.on : betting ? st.aim === p : !run && st.sel === p;
  let cls = "race-pepe" + (!betting && !run ? " hex" : "") + (two && two.dim ? " dim" : "") + (on ? " on" : "") + ((run && bets.length) ? " mine" : "");
  if (run) {
    const backers = v.who.filter(w => w.bets.some(b => onHorse(b, p))), changed = groupBets(bets).filter(g => g.moved);
    const soon = [...new Set(liveOn(v, p).filter(t => flying(v, t)).map(t => t.d))];
    if (soon.length) cls += " soon";
    const inner = [h("span", { class: "race-rk" }), pepeArt(p), h("b", { class: "race-name" }, nameOf(p)),
      soon.length ? h("span", { class: "race-soons" }, soon.map(d => h("em", { class: "race-soon" + (d < 0 ? " slip" : "") }, raceIcon(d > 0 ? "pillow" : "banana"), d > 0 ? "枕快到" : "皮快到"))) : null, // 卡片窄：寫短的，前面放小圖示
      changed.length ? h("span", { class: "race-moved" }, backers.filter(w => w.uid === myId()).map(backerFace), changed.map(g => h("span", null, g.was === null ? null : h("s", null, "×" + g.was), h("b", { class: odd(g.m) > (g.was ?? odd(g.list[0].m0)) ? "up" : "down" }, "×" + odd(g.m), odd(g.m) > (g.was ?? odd(g.list[0].m0)) ? "▲" : "▼"))))
        : h("span", { class: "race-on" }, meFirst(backers).slice(0, 3).map(backerFace), bets.length ? h("small", null, "你押的") : null)];
    return mine.bets.length ? h("div", { class: cls }, inner)
      : h("button", { type: "button", class: cls + (st.sel === p ? " on" : ""), "aria-pressed": String(st.sel === p), "aria-label": `${nameOf(p)}佩佩，丟東西給牠`, onClick: () => { st.sel = p; st.selAt = Date.now(); st.toss = {}; draw(); } }, inner);
  }
  const why = betting && !two ? betWhy(st, mine, p) : "", cheerers = v.who.filter(w => w.cheer === p && !w.away);
  const label = `${nameOf(p)}佩佩，狀態${FORM[v.pepe[p].form]}，拿手${a.good}` + (two ? `，${two.say}` : betting ? `，押${KIND[st.kind]}賠 ${v.odds[st.kind][p]} 倍` + (why ? "，" + why : "") : `，大概賠 ${v.was.first[p]} 倍`);
  const tags = [
    betting && v.up === p ? h("em", { class: "race-up" }, `起跑＋${NUM.casino.race.cheerPlus}`) : null,
    thingsOn(v, p).map(([w, list]) => h("em", { class: "race-thrown" + (w === "香蕉皮" ? " slip" : "") }, `${w} ${list.length}`)),
    null];
  const rows = betting ? stakeOf(mine.bets, waiting(st), p) : [];
  // 四種押法開著：卡片窄，各種合成壹個總數（押了什麼寫在下面那行）
  const stake = !betting ? null : stakeEl(comboOn(v) && rows.length ? [{ k: "first", n: rows.reduce((a, x) => a + x.n, 0), amt: rows.reduce((a, x) => a + x.amt, 0), units: rows.flatMap(x => x.units) }] : rows, KIND, comboOn(v), betting && !two && narrow() && v.full[st.kind][p]);
  return h("button", { type: "button", class: cls + (why ? " no" : ""), "aria-label": label, "aria-pressed": String(on), onClick: () => { if (two) st.two = tapPick(st.two, p); else if (betting) st.aim = p; st.sel = p; st.selAt = Date.now(); st.pick = false; draw(); } },
    pepeArt(p),
    h("span", { class: "race-id" }, h("b", { class: "race-name" }, nameOf(p)), h("small", { class: "race-form" }, formTag(v.pepe[p].form)),
      two ? h("strong", { class: "race-odd combo" }, two.pre, h("span", null, two.value), topTag(two.m, NUM.casino.race.combo.top[st.kind])) : betting ? (v.full[st.kind][p] ? h("strong", { class: "race-odd" }, h("span", null, oddsOf(v.odds[st.kind], p)), narrow() ? null : h("em", { class: "race-fullup" }, "滿了")) // 電腦寫在灰掉的賠率旁邊；手機併進金額小牌（stakeEl）
        : h("strong", { class: "race-odd" }, oddsOf(v.odds[st.kind], p), v.was[st.kind][p] === v.odds[st.kind][p] ? null : h("s", null, oddsOf(v.was[st.kind], p)), topTag(v.odds[st.kind][p], NUM.casino.race.top)))
        : h("strong", { class: "race-odd" }, h("small", { class: "race-about" }, "約"), oddsOf(v.was.first, p), h("span", { class: "race-fans" }, `${v.cheered[p]} 票`, cheerers.slice(0, 2).map(faceOf)))),
    betting ? null : statRow(a, v, p, growing(st, p)),
    h("span", { class: "race-line" }, CAS_RACE_TEXT.say[p]),
    h("span", { class: "race-tags" }, tags), stake, fitTag(suit)); // 吃香、吃虧自己貼在卡上，不跟別的標籤疊
}
// 點到的那一隻的底細：跑法、最近名次、你挺牠幾場贏幾場、丟在牠跑道上的
const aboutPepe = (v, m, p) => {
  const fan = m.fan[p], threw = thingsOn(v, p).flatMap(([w, list]) => list.map(t => `${byName(v, t)}丟了${w}`));
  return [STYLE[pepeOf(p).style], `最近名次 ${lastOf(v.pepe[p].last)}`, `你挺牠 ${fan.n} 場贏 ${fan.win}`].concat(threw);
};
// 上次押的那壹場（不壹定是上壹場：中間沒押、走開過都有可能）
// 只寫這次進來以後押過的：剛進賭場要重新開始，不提上次的輸贏
function lastLine(st, v, m) {
  const l = m.lastNet;
  if (!l || l.back || l.race >= v.race || !(st.played && st.played.has(l.race))) return null;
  return `${l.race === v.prev ? "上壹場" : "上次押的那場"}：${l.net > 0 ? "贏了 " + casNum(l.net) : l.net < 0 ? "輸了 " + casNum(-l.net) : "不輸不贏"}`;
}
// 電腦寬：標題那排，指示和幾格中間（蓋在跑道上會壓到終點線和牆）
function infoLine(st) {
  const v = st.view, m = mineNow(st), p = st.sel;
  if (comboOn(v)) {
    const mine = stakedLine(st);
    if (isCombo(st.kind)) return h("p", { class: "race-info" }, h("span", null, comboStep(st.kind, st.two)), redo(st), mine);
    if (mine) return h("p", { class: "race-info" }, p == null ? h("span", null, "先點壹隻") : h("b", null, `${nameOf(p)}佩佩`), mine);
    if (p == null) return h("p", { class: "race-info" }, h("span", null, "先點壹隻"), h("span", null, lastLine(st, v, m)));
  }
  if (p == null) return h("p", { class: "race-info" }, h("span", null, "賠率押的時候才定"), h("span", null, lastLine(st, v, m)));
  return h("p", { class: "race-info" }, h("b", null, `${nameOf(p)}佩佩`), aboutPepe(v, m, p).map(t => h("span", null, t)));
}
// 「你押了」：跟結算同壹套圖示，剛押的那壹組排第壹，其他大的先寫，列不下的寫幾筆
function stakedLine(st) {
  const bets = mineNow(st).bets, last = bets[bets.length - 1], isLast = g => g.list.includes(last);
  const all = groupBets(bets).sort((a, b) => isLast(b) - isLast(a) || b.amt - a.amt);
  if (!all.length) return null;
  const rows = all.slice(0, shortPhone() ? 1 : narrow() ? 2 : 3), rest = all.length - rows.length;
  return h("span", { class: "race-mine" }, h("small", null, "你押了"), rows.map(g => betChip(g, null, p => pepeArt(p), casNum(g.amt), betText(g))), rest ? h("small", null, `還有 ${rest} 筆`) : null);
}
// 兩隻都重選
const redo = st => (st.two.length ? h("button", { type: "button", class: "race-redo", onClick: () => { st.two = []; draw(); } }, "重選") : null);
// 手機：五張卡下面那塊。看馬寫完整能力，押只留一句
function detail(st) {
  const v = st.view, m = mineNow(st), p = st.sel, betting = v.step === "bet";
  if (betting && comboOn(v) && shortPhone()) // 矮手機只留壹行：指示、重選、你押了
    return h("div", { class: "race-more slim short" }, h("p", null, readyTell(st) || (isCombo(st.kind) ? comboStep(st.kind, st.two) : st.aim == null ? "先點壹隻" : `押${nameOf(st.aim)}`)), isCombo(st.kind) ? redo(st) : null, stakedLine(st));
  if (betting && isCombo(st.kind)) return h("div", { class: "race-more slim" }, h("p", null, comboSay(st.kind, st.two, nameOf)), redo(st), stakedLine(st));
  if (p == null && betting && comboOn(v) && m.bets.length) return h("div", { class: "race-more slim" }, h("p", null, "點上面壹隻選起來"), stakedLine(st));
  if (p == null) return h("div", { class: "race-more slim" }, h("p", null, betting ? "點上面壹隻選起來" : narrow() ? "點下面壹隻看能力" : "點壹隻看能力"), h("small", null, lastLine(st, v, m) || (betting ? "" : "賠率押的時候才定")), v.step === "cheer" ? hexKey() : null);
  const suit = suits(p, v), line = h("p", { class: "race-say1" }, fitTag(suit), CAS_RACE_TEXT.say[p]);
  if (betting) return h("div", { class: "race-more slim" }, h("b", null, nameOf(p)), formSay(v.pepe[p].form), line, h("small", null, `最近 ${lastOf(v.pepe[p].last)}`), comboOn(v) ? stakedLine(st) : null);
  const backers = v.who.filter(w => w.cheer === p && !w.away);
  return h("div", { class: "race-more" }, h("p", { class: "race-mt" }, h("b", null, `${nameOf(p)}佩佩`), formSay(v.pepe[p].form), h("span", { class: "race-backers" }, backers.slice(0, 3).map(faceOf), `${v.cheered[p]} 票・最近 ${lastOf(v.pepe[p].last)}`)),
    statRow(pepeOf(p), v, p, growing(st, p)), line, h("p", { class: "race-facts" }, aboutPepe(v, m, p).filter(t => !t.startsWith("最近")).join("・")),
    v.step === "cheer" ? hexKey() : null);
}
// 兩行的大鈕：第一行做什麼，第二行後果（或為什麼不行）。不行的時候照樣按得到，按了說原因
const bigBtn = (cls, title, sub, why, go, more = {}) => h("button", Object.assign({ type: "button", class: cls + (why ? " race-off" : ""), "aria-disabled": why ? "true" : null, onClick: e => (why ? note(why, "bad") : go(e)) }, more), h("b", null, title), h("small", null, why || sub));
function cheerAct(st) {
  const v = st.view, m = mineNow(st), p = st.sel;
  const count = m.pillows.reduce((n, x) => n + x.n, 0), full = k => p != null && v.things.some(t => t.p === p && t.d === k);
  const threw = d => v.things.some(t => t.by === myId() && t.d === d); // 抱枕和香蕉皮分開算
  const none = p == null ? (narrow() ? "先點壹隻" : "先點上面壹隻") : "";
  const noPillow = none || (threw(1) ? "這場丟過了" : !count ? "沒有抱枕了" : full(1) ? "已經有抱枕了" : "");
  const noPeel = none || (threw(-1) ? "這場丟過了" : full(-1) ? "已經有香蕉皮了" : "");
  const cheering = p != null && m.cheer === p;
  const drawer = st.pick && !noPillow; // 跟跑的時候同一個抽屜，往上蓋住，別的不動
  return h("div", { class: "race-card" + (drawer ? " race-has-drawer" : "") },
    bigBtn("race-go", p == null ? "幫牠加油" : cheering ? "收回加油" : `幫${nameOf(p)}加油`, cheering ? `你正在挺${nameOf(p)}` : `最多票的起跑＋${NUM.casino.race.cheerPlus}`, none, () => { snd("coin"); act(st, { act: "cheer", p: cheering ? null : p }); }, { disabled: st.busy ? true : null }),
    bigBtn("race-sub", "丟抱枕", narrow() ? ["多跑壹格", h("br"), `有 ${count} 個`] : `多跑壹格（有 ${count}）`, noPillow, () => { st.pick = true; draw(); }),
    bigBtn("race-sub", "丟香蕉皮", "少跑壹格", noPeel, () => act(st, { act: "throw", k: "banana", p })),
    drawer ? openDrawer(m.pillows, () => { st.pick = false; draw(); }, x => { st.pick = false; act(st, { act: "throw", k: "pillow", p, key: x.key }); }) : null);
}
function betAct(st, v = st.view, lock = "") {
  const combos = comboOn(v);
  const tab = (k, label, sub) => h("button", { type: "button", class: st.kind === k ? "on" : null, "aria-pressed": String(st.kind === k), onClick: () => { st.kind = k; draw(); } }, combos ? betIcon(k) : null, h("b", null, label), h("small", null, sub));
  const card = go => h("div", { class: "race-card race-bet" },
    h("div", { class: "race-kind", role: "group", "aria-label": "押哪壹種" }, combos ? Object.entries(BET_KINDS).map(([k, [name, sub]]) => tab(k, name, sub)) : [tab("first", "第壹", "跑第壹才算"), tab("two", "前兩名", "賠率比較低")]),
    h("div", { class: "blackjack-chips", role: "group", "aria-label": "壹次押多少" }, UNITS.map(u => h("button", { type: "button", class: "blackjack-chip c" + CHIPS.find(x => x[0] === u)[1], "aria-pressed": String(st.unit === u), "aria-label": "壹次押 " + casNum(u), onClick: () => { st.unit = u; draw(); } }, h("span", null, casNum(u))))),
    go);
  if (isCombo(st.kind)) {
    const g = comboGo(v, st.kind, st.two, st.unit, mineNow(st).chips, nameOf, pepeArt, mineNow(st).max, NUM.casino.minBet), [p, q] = st.two;
    return card(bigBtn("race-go" + (g.full ? "" : " race-off"), g.title, g.sub, lock || g.why, e => (g.full ? placeBet(st, st.kind, p, st.unit, e && e.currentTarget, q) : note("先點上面兩隻。", "bad")), { disabled: st.busy ? true : null }));
  }
  const m = mineNow(st), aim = st.aim, whys = [0, 1, 2, 3, 4].map(p => betWhy(st, m, p));
  const allNo = !whys.every(Boolean) ? "" : m.max[st.kind].every(n => n < UNITS[0]) ? "這場你押到上限了，下壹場再押" : m.max[st.kind].every(n => st.unit > n) ? "超過這場還能押的量，換小壹點的籌碼" : [...new Set(whys)].join("；");
  const why = lock || allNo || (aim == null ? "先點上面壹隻" : whys[aim]);
  return card(bigBtn("race-go", aim == null ? "押" : `押${nameOf(aim)}${KIND[st.kind]} ${casNum(st.unit)}`, "押了不能取消", why, e => placeBet(st, st.kind, aim, st.unit, e && e.currentTarget), { disabled: st.busy ? true : null }));
}
// ---------- 好了（決定 0306） ----------
const betCount = st => mineNow(st).bets.length + waiting(st).length;
// 提早開跑的那三秒：回剩幾秒，其他時候回 0
const countLeft = st => { const v = st.view; return v.step === "run" && st.ready.cut === v.race && v.run ? Math.max(0, Math.ceil((v.run.start - nowMs()) / 1000)) : 0; };
// 「好了」要講的話：標題那行、看馬的分頁那排、矮手機的白條都用它（那幾個地方有的會藏起來）
const readyTell = st => (st.count ? "大家都好了，要開跑了" : readySay(st.ready, st.view, betCount(st), nowMs()));
function pressReady(st) {
  const v = st.view, what = readyPress(st.ready, v, betCount(st), nowMs());
  if (what === "ignore") return;
  if (what === "sure") { st.ready.sureAt = nowMs(); setTimeout(() => { if (alive(st)) draw(); }, SURE_MS + 50); draw(); return; }
  const ask = { act: "ready", race: v.race, step: v.step, on: what === "on" }, here = () => st.view.race === ask.race && st.view.step === ask.step;
  st.ready.sureAt = 0; st.ready.want = ask.on; draw();
  st.chain = (st.chain || Promise.resolve()).then(async () => { // 排在還沒送完的押注後面
    let r;
    for (let i = 0; i < 3; i++) { // 搶不到場子會被丟掉：重送
      try { r = await NET.call("casinoRace", Object.assign({ nonce: nonce() }, ask)); } catch (e) { r = { ok: false, reason: (e && e.message) || "沒辦法。" }; }
      if (!r || !r.dropped) break;
    }
    if (!alive(st)) return;
    const stay = here(); if (stay) st.ready.want = null;
    if (r && r.dropped) { if (stay) note("沒送出去，再按壹次。", "bad"); }
    else if (!r || r.ok === false) { if (stay) note((r && r.reason) || "沒辦法。", "bad"); }
    else { if (stay) st.ready.seen = { key: `${ask.race} ${ask.step}`, on: ask.on }; take(st, r); }
    draw();
  });
}
// 押：按壹次就先放上去壹枚，壹筆壹筆照順序送；沒押成的拿回來、說原因
const waiting = st => (st.waiting || []).filter(b => st.view && b.race === st.view.race);
function placeBet(st, k, p, amt, from, q) {
  const both = q === undefined ? null : { q }, mark = { k, p, ...both, amt, race: st.view.race }, at = from && from.getBoundingClientRect(); // draw() 會換掉這顆鈕，位置先記下來
  (st.waiting || (st.waiting = [])).push(mark); snd("coin"); draw();
  st.ready.sureAt = 0;
  for (const x of casRaceHorses(mark)) dropChip(at, () => st.el && st.el.runs.children[x], amt); // 猜兩隻的兩張卡都飛
  st.chain = (st.chain || Promise.resolve()).then(async () => {
    let r;
    try { r = await NET.call("casinoRace", { race: mark.race, nonce: nonce(), act: "bet", k, p, ...both, amt }); }
    catch (e) { r = { ok: false, reason: (e && e.message) || "沒辦法。" }; }
    if (!alive(st)) return;
    st.waiting.splice(st.waiting.indexOf(mark), 1);
    if (!r || r.ok === false) betFailed(st, amt, (r && r.reason) || "沒辦法。"); else take(st, r);
    draw();
  });
}
// 沒押成：跟邀請卡同壹個地方的壹張卡；同樣的金額、原因合成壹張（×2）
function betFailed(st, amt, reason) {
  const key = `${amt}|${reason}`, old = st.fail;
  const n = old && old.key === key ? old.n + 1 : 1;
  if (old) old.close();
  st.fail = { key, n, close: ADDONS.noticeCard({ text: `${casNum(amt)} 沒押成${n > 1 ? ` ×${n}` : ""}`, sub: reason, ms: 6000, onClose: () => { st.fail = null; } }) };
}
const betName = b => betWords(b, nameOf), betText = b => `${betName(b)} ${casNum(b.amt)}`;
const odd = m => Math.floor(m * 10 + 1e-6) / 10; // 畫面取一位往下捨，跟結算一樣
const THING = { 1: "抱枕", "-1": "香蕉皮" }, FAIL_MS = 3000, THREW_MS = 4000;
// 跑的時候丟一樣。丟不進去不跳視窗：同一顆鈕換成原因，幾秒後變回來
async function toss(st, k, p) {
  if (st.busy) return;
  const stock = frontPillow(mineNow(st).pillows, st.pillow);
  st.busy = true; draw();
  let r = null;
  try { r = await NET.call("casinoRace", Object.assign({ race: st.view.race, nonce: nonce(), act: "throw", k, p }, k === "pillow" ? { key: stock.key } : null)); }
  catch (e) { r = { ok: false, reason: (e && e.message) || "沒辦法。" }; }
  if (!alive(st)) return;
  st.busy = false;
  if (r && r.ok !== false) { snd("coin"); take(st, r); }
  else {
    const late = r && r.code === "late";
    snd("error");
    st.toss = { [k]: { title: late ? "來不及丟了" : (r && r.reason) || "沒辦法。", sub: late ? (k === "pillow" ? "抱枕還在" : "") : k === "pillow" ? "抱枕還在，換壹隻試試" : "換壹隻試試", until: nowMs() + FAIL_MS } };
  }
  draw();
}
function tossBtn(st, k) {
  const v = st.view, m = mineNow(st), d = k === "pillow" ? 1 : -1, what = THING[d], p = st.sel;
  const mine = v.things.find(t => t.by === myId() && t.d === d && t.beat != null), fail = st.toss && st.toss[k];
  const count = m.pillows.reduce((n, x) => n + x.n, 0);
  const face = (cls, title, sub, go) => h("button", { type: "button", class: `race-toss ${k} ${cls}`, "aria-disabled": go ? null : "true", disabled: st.busy ? true : null, onClick: go || null }, raceIcon(k), h("span", null, h("b", { role: cls === "fail" ? "status" : null }, title), h("small", null, sub)));
  if (fail && fail.until > nowMs()) return face("fail", fail.title, fail.sub);
  if (mine && flying(v, mine)) return face("fly", `${what}飛過去了`, `等壹下就到${nameOf(mine.p)}那裡`);
  if (mine || (m.live && m.live[k])) return face("off", `丟過${what}了`, "跑的時候只能丟壹次");
  if (v.run && v.run.order && nowMs() > trackDone(v)) return face("off", `丟${what}`, "這場跑完了");
  if (p == null) return face("off", `丟${what}`, "先點上面壹隻");
  if (spots(v, beatNow(v))[p] >= v.L) return face("off", `丟${what}`, `${nameOf(p)}已經到了`);
  if (k === "banana") return face("", `${narrow() && m.yell ? "" : "丟"}${what}給${nameOf(p)}`, "少跑壹格", () => toss(st, k, p)); // 手機三顆排壹列時省壹個字
  if (!count) return face("off", "沒有抱枕了", "去抱枕部做");
  const shut = () => { st.pick = false; draw(); }, fling = x => { st.pillow = x.key; st.pick = false; toss(st, k, p); };
  if (st.pick && haveStock(m.pillows).length) return openDrawer(m.pillows, shut, fling);
  return closedDrawer(frontPillow(m.pillows, st.pillow), nameOf(p), st.busy, () => { st.pick = true; draw(); }, fling, narrow() && !!m.yell);
}
// 喊加油（翊文 12-26）：跑的時候押了、沒押都能喊，不影響輸贏。押了的喊給自己那隻，沒押的喊給點起來的那隻
const yellWait = y => Math.max(0, Math.ceil((y.next - nowMs()) / 1000));
const yellSig = st => { const y = st.view && st.view.step === "run" && mineNow(st).yell; return y ? `${y.left}:${yellWait(y)}` : ""; };
function yell(st, p) {
  const i = Math.floor(Math.random() * RACE_YELLS.length), y = st.mine.yell;
  const mine = y.can && y.can.includes(p) ? { can: y.can.filter(x => x !== p), done: (y.done || []).concat(p) } : {}; // 不等伺服器就寫「喊到了」
  st.mine = Object.assign({}, st.mine, { yell: Object.assign({}, y, mine, { left: y.left - 1, next: nowMs() + NUM.casino.race.yell.gapSec * 1000 }) });
  snd("coin");
  st.say.until = Math.max(st.say.until, nowMs() + SAY_MS); // 旅客的下壹句等壹下，不然手機上自己的泡泡馬上被蓋掉
  addBub(st, { uid: myId(), text: casRaceYellText(i, p) }); // 自己的泡泡先冒，不等伺服器
  draw();
  const ask = { act: "yell", race: st.view.race, p, i, nonce: nonce() }, send = again => NET.call("casinoRace", ask)
    .then(r => { if (!alive(st) || !r) return; if (r.dropped && again) send(false); else if (r.ok === false) note(r.reason || "沒辦法。", "bad"); }) // 排不到隊被丟掉的補送壹次（同壹個號，不會算兩次）
    .catch(() => {}); // 喊丟了就算了
  send(true);
}
// 鈕下面那行：這聲有沒有用。手機字少
function yellNote(y, p, bet) {
  const rest = narrow() ? `剩 ${y.left}` : `還能喊 ${y.left} 次`, say = s => (narrow() ? `${s}・${rest}` : `${s}，${rest}`);
  if (bet && (!y.can || y.can.includes(p))) return narrow() ? `還剩 ${y.left} 次` : rest;
  if (bet && y.done && y.done.includes(p)) return say("喊到了");
  if (bet && y.by && y.by[p]) return say(narrow() ? "有人喊了" : `${y.by[p]}喊過了`);
  return say("只是喊");
}
function yellBtn(st) {
  const m = mineNow(st), y = m.yell; // 舊伺服器沒有這欄：不畫
  if (!y) return null;
  const p = !m.bets.length ? st.sel : m.bets.some(b => onHorse(b, st.sel)) ? st.sel : m.bets[0].p, wait = yellWait(y); // 押好幾隻的：點哪隻喊哪隻
  const why = !y.left ? "這場喊夠了" : p == null ? "先點壹隻" : wait ? `${wait} 秒後` : "";
  return h("button", { type: "button", class: "race-toss yell" + (why ? " off" : ""), "aria-disabled": why ? "true" : null, "aria-label": p == null ? "喊加油" : `喊加油給${nameOf(p)}`, onClick: why ? null : () => yell(st, p) },
    raceIcon("yell"), h("span", null, h("b", null, "喊加油"), h("small", null, why || yellNote(y, p, m.bets.length))));
}
function runAct(st) {
  const m = mineNow(st);
  if (!m.bets.length) { const y = yellBtn(st); return h("div", { class: "race-card race-tossrow" + (y ? " has-yell" : "") }, tossBtn(st, "pillow"), tossBtn(st, "banana"), y); }
  return h("div", { class: "race-card race-lock" + (m.bets.some(b => isCombo(b.k)) ? " many" : "") }, h("p", null, h("b", null, "你押了，這場不能丟"), groupBets(m.bets).map(b => {
    const was = b.was, now = odd(b.m), moved = b.moved && was !== null;
    return h("span", null, `${betText(b)}：`, moved ? [`×${was} → `, h("em", { class: now > was ? "up" : "down" }, `×${now} ${now > was ? "▲ 變高了" : "▼ 變低了"}`)] : `×${now}`);
  })), yellBtn(st));
}
function payAct(st) {
  const v = st.view, d = v.next, fit = [0, 1, 2, 3, 4].filter(p => suits(p, d) > 0).map(p => nameOf(p)).join("、");
  const full = v.who.filter(w => w.npc && !w.away).length >= TRAVELERS;
  return h("div", { class: "race-card race-nextline" }, h("p", null, h("b", null, "下壹場"), h("span", null, `${d.L} 格・${d.wax ? "打蠟（滑）" : "乾的"}`), roadSay(d) ? h("span", null, roadSay(d)) : null, secSay(d) ? h("span", null, secSay(d)) : null, fit ? h("span", null, `${fit}吃香`) : null),
    btn("看能力", () => { st.sheet = "next"; draw(); }, "small"), full ? null : btn("＋邀人", () => invite(st), "small"));
}
// 下一場的能力表；結算和跑的時候點開。換步不關，最上面照樣倒數
function sheet(st) {
  const v = st.view, d = v.next;
  return h("div", { class: "race-sheet hex", role: "dialog", "aria-label": "下壹場" },
    h("p", { class: "race-sheet-head" }, h("span", { class: "race-now" }, h("b", null, "下壹場的能力"), h("small", null, v.step === "pay" ? [h("span", { class: "race-left", role: "timer" }, `${left(v)} 秒`), "後開始"] : "這場結算完開始")), btn("關掉", () => { st.sheet = null; draw(); }, "small")),
    h("div", { class: "race-sheet-top" }, h("p", { class: "race-sheet-sub" }, `下壹場：${[`${d.L} 格`, roadSay(d), secSay(d), d.wax ? "剛打蠟（滑）" : "乾的"].filter(Boolean).join("・")}。`), hexKey(),
      trackOf(d) ? h("div", { class: "race-sheet-map" }, trackSvg(trackOf(d))) : null),
    h("ul", null, [0, 1, 2, 3, 4].map(p => {
      const a = pepeOf(p), suit = suits(p, d);
      return h("li", { class: suit > 0 ? "suit" : null }, h("div", { class: "race-who-art" }, pepeArt(p), h("b", null, nameOf(p)), h("small", { class: "race-form" }, formTag(d.pepe[p].form)), fitTag(suit) || h("em", { class: "race-fit none", "aria-hidden": "true" }, "這場吃香")), // 沒標籤的留壹樣高，五張對齊
        statRow(a, d, p),
        h("p", { class: "race-note" }, h("span", { class: "race-good" }, "拿手：" + a.good), h("span", { class: "race-last" }, `最近 ${lastOf(d.pepe[p].last)}`)));
    })));
}
// 跑道角落的鳥瞰小圖：點一下放大，再點收起。跑的時候五個點跟著走
function mapBox(st) {
  const v = st.view, t = trackOf(v);
  if (!t || (v.step === "pay" && v.run)) return null;
  const f = trackFacts(t), art = trackSvg(t);
  const running = v.step === "run" && !!v.run;
  if (running) moveDots(art, t, placeNow(st));
  return h("button", { type: "button", class: "race-map" + (st.bigMap ? " big" : ""), "aria-expanded": String(!!st.bigMap), "aria-label": `賽道圖：${v.L} 格、${roadSay(v)}${secSay(v) ? "、" + secSay(v) : ""}`, onClick: () => { st.bigMap = !st.bigMap; draw(); } },
    art, h("span", { class: "race-mapfacts" }, plateOnTrack(v) ? h("b", { class: "race-floor" }, floorSay(v)) : null, h("b", null, `彎 ${f.turns}・上坡 ${f.up}・下坡 ${f.down}`), secSay(v) ? h("span", null, secSay(v)) : null,
      st.bigMap ? [h("span", null, "橘色上坡、藍色下坡"), h("span", null, t.closed ? "黑白格是起點也是終點" : "黑白格是終點"), h("span", { class: "race-mapclose" }, "收起")] : null));
}
// 五隻現在在第幾格：跟大畫面同壹個答案
const placeNow = st => (st.track ? (st.track.standing().pos || st.track.standing().at) : spots(st.view, beatNow(st.view)));
function updateDots(st) {
  const v = st.view, art = st.el && st.el.map.querySelector(".race-mapart"), t = trackOf(v);
  if (art && t && v.run && v.step === "run") { moveDots(art, t, placeNow(st)); art.parentNode.classList.toggle("dim", !st.bigMap && !!(st.track && st.track.standing().under)); } // 佩佩跑到小圖下面：小圖變淡
}
function updateRank(st) {
  if (!st.track) return; // 跑道還沒載好
  // 跑道演到哪，名次就照哪（絆倒、踩到東西只有跑道知道）。卡片不換位置，只換號碼
  st.track.standing().order.forEach((p, i) => { const no = st.el.runs.children[p] && st.el.runs.children[p].querySelector(".race-rk"); if (no && no.dataset.no !== String(i + 1)) no.dataset.no = i + 1; }); // 字寫在 css 的 attr()，不動元素
}
// 跑的時候跑道角落：誰丟了什麼給誰
// 手機只留最新壹條、過幾秒收掉（兩條會蓋住最下面那隻佩佩）
function threwFresh(st) {
  const t = st.view.things[st.view.things.length - 1], key = t ? [st.view.race, t.by, t.p, t.d, t.beat].join() : "";
  if (st.threwKey !== key) { st.threwKey = key; st.threwAt = nowMs(); }
  return nowMs() - st.threwAt < THREW_MS;
}
function threwLine(v) {
  if (!v.things.length) return null;
  const bet = mineNow(R).bets;
  if (narrow() && !threwFresh(R)) return null;
  return h("div", { class: "race-threw" }, v.things.slice(narrow() ? -1 : -2).map(t => { const w = v.who.find(x => x.uid === t.by); return h("p", null, w ? faceOf(w) : null, `${byName(v, t)}丟了${THING[t.d]}給${nameOf(t.p)}` + (t.beat != null && bet.some(b => onHorse(b, t.p)) ? "：賠率變了" : "")); }));
}
// 丟在跑道上的那件有沒有被踩到
function stepped(v, t) {
  if (t.beat != null) return t.beat < v.run.beats.length; // 跑的時候丟的：伺服器不收沒用的，抽到那一拍就是算了
  const lane = casRaceLane(v.things, t.p), i = lane.indexOf(t);
  return i >= 0 && !!((casRaceUsed(v.run.beats, t.p, lane, v.up === t.p ? NUM.casino.race.cheerPlus : 0, liveOn(v, t.p)) >> i) & 1);
}
// 第一名踩到誰丟的抱枕：全場都看得到（只是一句話，不給籌碼、不排行）
function hugLine(v) {
  const p = v.run.order[0], t = v.things.find(x => x.p === p && x.d > 0 && stepped(v, x));
  return t ? `${nameOf(p)}抱著${byName(v, t)}的抱枕領獎` : null;
}
const chipOf = (g, hit) => betChip(g, hit, p => pepeArt(p), casNum(g.amt), `${betText(g)} ${hit ? "中了" : "沒中"}`);
// 你挺的、你丟的這場怎樣（沒效果也照實寫）；押的那幾筆是圖示，在 wonCard
function myDoings(st) {
  const v = st.view, o = v.run.order, m = mineNow(st), rank = p => `${nameOf(p)}跑第 ${o.indexOf(p) + 1}`;
  const thrown = [];
  for (const t of v.things.filter(t => t.by === myId())) {
    const hit = stepped(v, t);
    thrown.push(`你丟的${t.d > 0 ? "抱枕" : "香蕉皮"}：${!hit ? "沒踩到" : t.d > 0 ? `${nameOf(t.p)}踩到了，多跑壹格` : `${nameOf(t.p)}踩到了，少跑壹格`}`);
  }
  // 重要的排前面：超過五行的時候先留輸贏和丟的東西
  return [...fold(thrown), m.cheer != null ? `你挺的${rank(m.cheer)}` : null, ...movedLines(m.bets, betName)];
}
// 結算：你的輸贏最大
const backLine = b => (b ? `${nameOf(b.p)}在${b.cell === "up" ? "上坡" : "彎道"}追回 ${b.n} 格` : null);
function wonCard(st) {
  const m = mineNow(st), n = m.net, hug = hugLine(st.view), back = backLine(st.view.run.back), all = resultRows(m.bets, st.view.run.order), short = shortPhone(), rows = all.slice(0, short && all.length > 3 ? 2 : narrow() ? 3 : RACE_LINES_MAX), rest = all.slice(rows.length), lost = rest.filter(r => !r.hit).length;
  return h("div", { class: "race-won k-" + (n > 0 ? "win" : n < 0 ? "lose" : "push"), role: "status" },
    h("b", null, n == null || !m.bets.length ? "這場你沒押" : n > 0 ? "你贏了" : n < 0 ? "你輸了" : "不輸不贏"),
    n ? h("strong", null, (n > 0 ? "+" : "−") + casNum(Math.abs(n))) : null,
    rows.length ? h("div", { class: "race-chips" }, rows.map(r => h("span", { class: "race-got" }, chipOf(r.g, r.hit), r.why ? h("small", null, r.why) : null, r.hit && (all.length === 1 || !short && !(narrow() && all.length > 3)) ? h("small", null, "拿回 " + casNum(r.pay)) : null))) : null,
    rest.length ? h("small", null, [rest.length - lost ? `還有 ${rest.length - lost} 筆中了` : null, lost ? `還有 ${lost} 筆沒中` : null].filter(Boolean).join("、")) : null,
    capLines([...myDoings(st), back, hug], short ? 1 : Math.max(2, RACE_LINES_MAX - rows.length)).map(t => h("small", { class: t === hug ? "race-hug" : null }, t)));
}
// 大家的輸贏；最後一行固定留給說話的人（沒人說話也留著，版面不跳）
const listChips = rows => [rows.slice(0, 4).map(r => chipOf(r.g, r.hit)), rows.length > 4 ? h("small", null, `還有 ${rows.length - 4} 筆`) : null]; // 名單裡壹個人最多列 4 筆
function allList(st) {
  const v = st.view;
  return h("ul", { class: "race-all" }, v.who.map(x => h("li", { class: x.uid === myId() ? "me" : null }, faceOf(x), h("b", null, x.uid === myId() ? "你" : x.name),
    h("span", { class: "race-chips" }, x.bets.length ? listChips(resultRows(x.bets, v.run.order)) : "沒押"),
    h("i", { class: x.net > 0 ? "win" : x.net < 0 ? "lose" : null }, x.net == null ? "0" : (x.net > 0 ? "+" : x.net < 0 ? "−" : "") + casNum(Math.abs(x.net))))),
    h("li", { class: "race-saying", role: "status" }));
}
function fillSaying(st) {
  const box = st.el && st.el.root.querySelector(".race-saying");
  if (!box) return;
  st.say.live = st.say.live.filter(b => b.until > nowMs());
  const b = st.say.live[st.say.live.length - 1], w = b && st.view.who.find(x => x.uid === b.uid);
  const key = b ? b.uid + b.text : "";
  if (box.dataset.key === key) return;
  box.dataset.key = key;
  box.replaceChildren(...(b ? [w ? faceOf(w) : "", h("span", null, b.text)] : []));
}
function payStage(st) {
  const o = st.view.run.order;
  return [h("ol", { class: "race-podium" }, [1, 0, 2].map(i => h("li", { class: "n" + (i + 1) }, pepeArt(o[i]), h("div", null, h("b", null, i + 1), h("span", null, nameOf(o[i])))))), wonCard(st), allList(st)]; // 手機的大家輸贏放在跑道下面，頒獎台才露得出來（draw 搬）
}
// 跑的時候畫面要跟著變的東西：快到／到了、賠率、丟不進去的字、誰衝線了
const liveSig = st => { const v = st.view; return v.step !== "run" || !v.run ? "" : JSON.stringify([v.things.map(t => flying(v, t)), mineNow(st).bets.map(b => b.m), Object.values(st.toss || {}).map(x => x.until > nowMs()), narrow() && threwFresh(st), spots(v, beatNow(v)).map(x => x >= v.L)]); };
// 看馬：大看板蓋掉跑道。電腦寬把頭像和泡泡搬到標題那排旁邊，泡泡才不會蓋住圖和指示
function lookBox(st) {
  const v = st.view, E = st.el, on = v.step === "cheer", phone = narrow();
  E.root.dataset.tab = st.tab || "track";
  E.root.dataset.hl = on ? st.hl || "" : "";
  const home = on && !phone ? E.root : E.mid;
  if (E.faces.parentNode !== home) {
    home.insertBefore(E.faces, home === E.root ? E.mid : E.stage);
    home.insertBefore(E.say, home === E.root ? E.mid : E.stage);
    E.say.dataset.key = ""; // 換了地方，尖角重量
  }
  const key = on ? [v.race, v.track, v.L, v.wax, phone, E.root.dataset.tab, st.hl, pickSay(st), readyTell(st)].join() : "";
  if (E.look.dataset.key === key) return;
  E.look.dataset.key = key;
  E.look.replaceChildren(...(on ? [raceLook(v, trackOf(v), { phone, tab: E.root.dataset.tab, onTab: k => { st.tab = k; draw(); }, say: [readyTell(st) || pickSay(st) || STEPS.cheer[1], v.small ? h("small", null, "現在是小注") : null], hl: st.hl, onHl: k => { st.hl = k; draw(); } })] : []));
}
// 提早開跑的那三秒：整個畫面照「押」畫（秒數倒數到開跑），押的那排變灰
function draw() {
  const st = R;
  if (!st || !st.m || !st.m.layer.isConnected) return;
  const real = st.view;
  st.count = real ? countLeft(st) : 0;
  if (st.count) st.view = Object.assign({}, real, { step: "bet", until: real.run.start });
  try { paint(st); } finally { st.view = real; }
}
function paint(st) {
  const v = st.view, chips = typeof UI.chips === "number" ? UI.chips : null;
  st.m.setTop([chips == null ? null : h("span", { class: "cas-chips" }, icon("dice"), " 籌碼 ", h("b", null, casNum(chips))), v ? btn("怎麼玩", () => { st.sheet = "how"; draw(); }, "small") : null, btn("回賭場", () => { st.m.close(); if (PANELS.casino) PANELS.casino({ tab: "table" }); }, "small seats-leave")].filter(Boolean));
  if (!v || !st.mine) { if (!st.wait) { st.wait = markWait("正在畫跑道……"); st.m.surface.replaceChildren(st.wait); } return; }
  let E = st.el;
  if (!E) {
    const part = c => h("div", { class: c });
    E = st.el = { head: part("race-head"), stage: part("race-ontop"), faces: part("race-top"), say: h("div", { class: "race-say", role: "status" }), runs: part("race-runs"), detail: part("race-detail"), bot: part("race-bottom"), over: part("race-over"), map: part("race-mapbox"), look: part("race-lookbox") };
    E.mid = h("div", { class: "race-mid" }, st.host, E.faces, E.say, E.stage, E.map, E.look);
    E.root = h("div", { class: "race" }, E.head, E.mid, E.runs, E.detail, E.bot, E.over);
  }
  if (!E.root.isConnected) st.m.surface.replaceChildren(E.root);
  E.root.dataset.step = v.step;
  const combos = comboOn(v), picks = st.two.join();
  if (v.step === "bet" && !combos && isCombo(st.kind)) st.kind = "first"; // 開關關掉了、或還沒有賠率
  E.root.classList.toggle("combo", combos);
  E.root.classList.toggle("is-flat", !!st.flat); E.root.classList.toggle("has-sheet", !!st.sheet);
  if (st.toastStep !== v.step) { st.toastStep = v.step; reseatToasts(); } // 開跑時提示先等著，跑完才出來
  lookBox(st);
  const picking = v.step === "cheer" || v.step === "bet", paying = v.step === "pay" && !!v.run;
  const live = liveSig(st);
  swapKids(E.head, [keep(E.head.firstElementChild, headRow(st), [v.step, v.race, v.step === "run" ? runDo(st) : "", readyTell(st), pickSay(st), st.sel, v.things.length, mineNow(st).cheer, st.kind, picks, combos && shortPhone()])]);
  swapKids(E.over, st.sheet ? [keep(E.over.firstElementChild, st.sheet === "invite" ? inviteSheet(st) : st.sheet === "how" ? howSheet(st) : sheet(st), [st.sheet, st.sheet === "invite" ? "" : v.race + v.step, JSON.stringify(v.coming || [])])] : []); // 邀人那張不因為換階段整張換掉：手指按到一半不能落空
  swapKids(E.faces, paying ? [] : [keep(E.faces.firstElementChild, faces(st))]);
  if (paying) swapKids(E.say, []);
  if (st.track) { if (v.step !== "run") onTrack(st, "set", v); else { const ran = [v.race, v.run && v.run.beats.length, v.things.length, !!(v.run && v.run.order)].join(); if (st.ran !== ran) { st.ran = ran; onTrack(st, "play", v); } } } // 跑的結果分段來：多一段、多丟一樣、名次出來都再叫一次
  // 跑道上面蓋的字：看馬和押是點到那隻的底細，跑是誰丟了什麼，結算是輸贏
  const onStage = paying ? payStage(st) : picking ? (plateOnTrack(v) && !trackOf(v) ? [plate(v)] : []) : [threwLine(v)];
  const below = paying && narrow() ? onStage.splice(-1) : [];
  swapKids(E.stage, onStage.filter(Boolean).map((el, i) => keep(E.stage.children[i], el, [v.race, v.step])));
  swapKids(E.runs, v.step === "pay" ? [] : [0, 1, 2, 3, 4].map(p => keep(E.runs.children[p], runner(st, p), [v.race, v.step]) /* 卡片按下去讀的都是現在的狀態，看得到的比樣子就夠：有變的那張才換，不要五張一起（會頓） */));
  if (v.step === "run") updateRank(st);
  const map = v.step === "cheer" ? null : mapBox(st); // 看馬有大看板
  swapKids(E.map, map ? [keep(E.map.firstElementChild, map, [v.race, v.step, st.bigMap, v.track, plateOnTrack(v)])] : []);
  if (v.step === "run") updateDots(st);
  E.detail.classList.add("hex");
  swapKids(E.detail, picking ? [keep(E.detail.firstElementChild, detail(st), [st.sel, v.race, v.step, st.kind, picks])].filter(Boolean) : below.map(el => keep(E.detail.firstElementChild, el, [v.race, v.step])));
  const bot = v.step === "cheer" ? cheerAct(st) : v.step === "bet" ? betAct(st, v, st.count ? "要開跑了" : "") : v.step === "run" ? runAct(st) : v.run ? payAct(st) : null;
  if (bot && st.count) { bot.classList.add("race-count"); for (const b of bot.querySelectorAll("button")) b.disabled = true; }
  const ready = !bot ? null : st.count ? countBtn(st.count) : v.step === "cheer" || (v.step === "bet" && v.odds) ? readyBtn(st.ready, v, betCount(st), nowMs(), () => pressReady(st)) : null;
  E.bot.classList.toggle("has-ready", !!ready);
  swapKids(E.bot, bot ? [keep(E.bot.children[0], bot, [st.busy, waiting(st).length, st.sel, st.aim, picks, combos, st.unit, st.kind, st.pick, v.race, v.step, live, yellSig(st), !!st.count]), ready && keep(E.bot.children[1], ready, [v.race, v.step])] : []);
  if (paying) fillSaying(st); else showBubs(st);
}

// ---------- 入口 ----------
if ((NUM.casino.race && NUM.casino.race.on) || DEV_ON) {
  ADDONS.casinoGame({ id: "race", name: "賽馬", ic: "star", pane: () => { setTimeout(async () => { await openRace(); gameIntro("race"); }, 0); return markWait("正在畫跑道……"); } });
  NET.on("logout", () => { if (R) R.m.close(); });
}
