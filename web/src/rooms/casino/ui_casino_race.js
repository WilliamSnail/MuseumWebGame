// ================================================================
//  佩佩賽跑的畫面（決定 0265；畫面和資料格式照佩佩賽跑規劃第五、六節）。全館同壹場：點頁籤就進來。
//  伺服器給什麼就畫什麼，這裡不算賠率、不抽結果。四步：看馬 cheer → 押 bet → 跑 run → 結算 pay。
//  立體跑道在 race_3d.js（立體動畫）：await makeRace({ host, caps, now }) → { set(view, mine), play(view, mine), free() }；回 null 就用下面的平面跑道。
//  NUM.casino.race.on 沒開以前不出現在賭場；開發版網址帶 ?mock&race=… 才看得到。
// ================================================================
import { casNum } from "../../../../shared/casino/core.js";
import { casCut } from "../../../../shared/casino/npc_reply.js";
import { casRaceLand, casRaceLane, casRaceUsed } from "../../../../shared/casino/race_odds.js";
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
import { nextSay } from "./race_say_queue.js";
import { BUBBLE_MS } from "./holdem_show.js"; // 泡泡停多久跟德州一樣
import { RACE_WHO } from "./race_who.js";
import { raceIcon } from "./race_icons.js";
import { markWait } from "./casino_mark.js";

// 能力讀 NUM（賠率也是讀它），拿手的那句讀文字檔
const ABILITY = [["速度", "speed"], ["耐力", "stamina"], ["衝刺", "dash"], ["腳步", "feet"]];
const pepeOf = p => Object.assign({ good: CAS_RACE_TEXT.good[p] }, NUM.casino.race.pepe[p]);
const STYLE = { 1: "衝前面", 0: "跟中間", "-1": "放後面" };
const FORM = ["很好", "普通", "想睡"], FACE = ["good", "normal", "sleepy"];
const formTag = f => [raceIcon(FACE[f]), FORM[f]];
// 腳步只有剛打蠟的地板才有用：不只換顏色，也寫字
const off = (key, wax) => key === "feet" && !wax, on = (key, wax) => key === "feet" && wax;
const statClass = (key, wax) => (off(key, wax) ? "off" : on(key, wax) ? "lit" : null);
const statRow = (a, wax) => h("div", { class: "race-stats" }, ABILITY.map(([name, key]) => h("p", { class: statClass(key, wax) }, raceIcon(key), h("span", null, name), pips(a[key]), off(key, wax) ? h("small", null, "用不到") : null)));
// 四項各壹句（格數讀 NUM）
const abilityTips = wax => {
  const K = NUM.casino.race.k;
  return [["speed", "整場都有用"], ["stamina", `過了第 ${K.tireAt} 格才看得出來，越長越重要`], ["dash", `只算最後 ${K.dashAt} 格`], ["feet", wax ? "剛打蠟才有用：這場用得到" : "剛打蠟才有用：這場用不到"]];
};
const SUITS = [d => d.L === 20 || !d.wax, d => d.wax, d => d.L === 36, () => false, () => false];
const shortName = n => (n === "阿偉的阿嬤" ? ["阿偉的", h("br"), "阿嬤"] : n);
const UNITS = [100, 1000, 10000, 100000];
const STEPS = { cheer: ["看馬", "點壹隻看能力，幫牠加油或丟東西"], bet: ["押籌碼", "點壹隻選起來，再點才押；不能取消"], run: ["開跑", "跑的時候不能押"], pay: ["結算", "下壹場快開始了"] };
const SAY_MS = 3000, BUB_GAP = 6, BUB_MIN = 130, BUB_MAX = 220, KIND = { first: "第壹", two: "前兩名" }, FACES = 6, TRAVELERS = 6; // 跑道邊最多站 6 位旅客（全館共用）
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
function spots(v, n) {
  return [0, 1, 2, 3, 4].map(p => {
    const lane = casRaceLane(v.things, p);
    let x = v.up === p ? NUM.casino.race.cheerPlus : 0, used = 0;
    for (const beat of v.run ? v.run.beats.slice(0, n) : []) [x, used] = casRaceLand(x, beat[p], lane, used);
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
  let now = [0, 0, 0, 0, 0];
  const set = v => {
    const at = now = spots(v, beatNow(v));
    lanes.forEach(({ run, items }, p) => {
      run.style.left = `${Math.min(100, at[p] / v.L * 100)}%`;
      items.replaceChildren(...v.things.filter(t => t.p === p).map(t => h("span", { class: "race-thing" + (t.d < 0 ? " slip" : ""), style: `left:${t.at == null ? 50 : t.at / v.L * 100}%`, title: t.d > 0 ? "抱枕：踩到多跑壹格" : "香蕉皮：踩到少壹格" }, t.d > 0 ? "枕" : "皮", h("small", null, "・" + (t.by === myId() ? "你" : (v.who.find(w => w.uid === t.by) || { name: "旅客" }).name)))));
    });
  };
  return { set, play: async v => set(v), standing: () => ({ order: now.map((x, p) => [x, p]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map(x => x[1]) }), free: () => el.remove() };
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
function take(st, r) {
  if (typeof r.chips === "number") setChips(r.chips);
  if (r.mine) st.mine = r.mine;
  if (r.mine && r.mine.bets && r.mine.bets.length) (st.played || (st.played = new Set())).add(r.mine.race);
  if (r.view) {
    if (st.view && (st.view.race !== r.view.race || st.view.step !== r.view.step)) { st.pick = false; st.aim = null; if (st.view.race !== r.view.race) st.say.queue = st.say.live = []; if (st.sheet === "invite" || (st.sheet === "next" && st.view.race !== r.view.race)) st.sheet = st.sheet === "next" ? "now" : null; }
    st.view = Object.assign({}, r.view, { things: safeThings(r.view.things) });
    for (const s of r.view.say || []) if (s.n > st.say.seen) { st.say.seen = s.n; for (const text of casCut(s.text)) st.say.queue.push({ ...s, text }); } // 「｜」分開的照德州分兩顆講
  }
}
// 自己那份可能還是上壹場的（兩份分開到）：上壹場押的、加油的、輸贏不能畫在這壹場
function mineNow(st) {
  const m = st.mine || {}, v = st.view, zero = () => [0, 0, 0, 0, 0];
  const base = Object.assign({ pillows: [], fan: zero().map(() => ({ n: 0, win: 0 })), chips: 0 }, m);
  return m.race === v.race ? base : Object.assign(base, { race: v.race, cheer: null, bets: [], net: null, max: { first: zero(), two: zero() } });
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
  const st = R = { m: null, view: null, mine: null, busy: false, unit: UNITS[1], sel: null, kind: "first", pick: false, sheet: null, track: null, host: h("div", { class: "race-host" }), say: { seen: 0, queue: [], live: [], until: 0 }, aim: null, clock: 0, offs: [], pinged: 0, due: "", retry: 0 };
  st.m = seatsFrame("佩佩賽跑", "Hamachi 賭場佩佩賽跑", () => { clearInterval(st.clock); st.offs.forEach(off => off()); if (st.track) st.track.free(); if (R === st) R = null; setTimeout(reseatToasts, 400); NET.call("casinoRace", { act: "leave", nonce: nonce() }).catch(() => {}); });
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
// 伺服器壹分鐘沒聽到就當走了。這壹步到了：每個人錯開 0～1.5 秒再催（公開那份先換了就不用催）；催了還沒換，隔 1.5 秒再催
const PING_MS = 30000, SPREAD_MS = 1500, RETRY_MS = 1500, STALE_MS = 10000;
function tick(st) {
  if (!alive(st)) return;
  if (!st.offs.length) listen(st); // 開畫面時還沒登入好的話，登入好了再聽
  if (!st.view) return;
  const v = st.view, n = left(v);
  for (const el of st.m.surface.querySelectorAll(".race-left")) el.textContent = `${n} 秒`;
  const say = st.say;
  if (nowMs() >= say.until && say.queue.length) { const s = nextSay(say.queue, v.run, nowMs()); say.until = s ? nowMs() + SAY_MS : 0; if (s) addBub(st, s); }
  showBubs(st);
  if (v.step === "run" && v.run) {
    const wait = Math.ceil((v.run.start - nowMs()) / 1000);
    if (st.flat && wait >= 1 && wait <= 3 && st.counted !== wait) { st.counted = wait; snd("raceTick", wait); }
    if (st.flat && st.track) onTrack(st, "set", v);
    if (st.rankEl) updateRank(st);
  }
  if (!n && st.due !== v.step + v.race) { st.due = v.step + v.race; st.retry = nowMs() + Math.random() * SPREAD_MS; }
  if (!n && nowMs() >= st.retry) { st.retry = nowMs() + RETRY_MS; ping(st); }
  else if (!document.hidden && nowMs() - st.pinged >= PING_MS) ping(st);
}
// ---------- 台詞泡泡（長相用德州的 .seats-bub；從說的人頭像冒出來） ----------
function addBub(st, s) {
  const w = st.view.who.find(x => x.uid === s.uid), name = w ? w.name : "旅客";
  const el = h("p", { class: "seats-bub race-bub", "data-uid": s.uid }, h("span", { class: "race-bub-who" }, name + "說："), s.text); // 名字只念給讀螢幕的人聽：尖角已經指著他
  st.say.live = st.say.live.filter(b => b.uid !== s.uid).concat({ uid: s.uid, until: nowMs() + BUBBLE_MS, el }).slice(-2);
}
function showBubs(st) {
  const layer = st.el && st.el.say;
  if (!layer || !layer.isConnected) return;
  st.say.live = st.say.live.filter(b => b.until > nowMs());
  for (const el of [...layer.children]) if (!st.say.live.some(b => b.el === el)) el.remove();
  for (const b of st.say.live) if (b.el.parentNode !== layer) layer.append(b.el);
  placeBubs(st);
}
// 尖角指著說的人，不出框；兩顆不能疊，放不下（兩個人站太近又靠邊）舊的那顆先收
function placeBubs(st) {
  const layer = st.el.say, box = layer.getBoundingClientRect(), W = box.width, max = Math.min(BUB_MAX, W);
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
function faces(st) {
  const v = st.view, here = v.who.filter(w => !w.away), list = here.slice(0, FACES), full = here.filter(w => w.npc).length >= TRAVELERS;
  return h("div", { class: "race-faces" }, list.map(w => h("div", { class: "race-who" + (w.uid === myId() ? " me" : ""), "data-uid": w.uid }, faceOf(w), h("b", null, w.uid === myId() ? "你" : shortName(w.name)),
    v.step === "pay" && w.net != null ? h("small", { class: w.net > 0 ? "win" : w.net < 0 ? "lose" : "" }, (w.net > 0 ? "+" : "") + casNum(w.net)) : null)),
    here.length > FACES || full ? h("small", { class: "race-rest" }, here.length > FACES ? h("span", null, `還有 ${here.length - FACES} 位`) : null, full ? h("span", null, "旅客滿了") : null) : null,
    full ? null : h("button", { type: "button", class: "race-invite", onClick: () => invite(st) }, "＋邀人"));
}
async function invite(st) {
  st.sheet = "invite"; st.guests = null; draw();
  try { const r = await NET.call("casinoRace", { act: "npcWho", nonce: `${Date.now()}` }); if (!alive(st)) return; if (r && r.ok !== false) st.guests = r.list || r.who || []; else { note((r && r.reason) || "沒辦法。", "bad"); st.sheet = null; } }
  catch (e) { note("沒辦法。", "bad"); st.sheet = null; }
  if (alive(st)) draw();
}
function inviteSheet(st) {
  return h("div", { class: "race-sheet", role: "dialog", "aria-label": "邀旅客" },
    h("p", { class: "race-sheet-head" }, h("b", null, "邀旅客到跑道邊"), btn("關掉", () => { st.sheet = null; draw(); }, "small")),
    !st.guests ? h("p", null, "正在看誰有空……") : !st.guests.length ? h("p", null, "現在沒有旅客有空。")
      : h("div", { class: "race-guests" }, st.guests.map(x => h("p", { class: "race-guest" }, npcFace("npc:" + x.id, x.name), h("b", null, x.name), btn("邀他來看", () => { st.sheet = null; act(st, { act: "npcInvite", id: x.id }); }, "small primary")))));
}
const oddsOf = (o, p) => (o && o[p] ? "×" + o[p] : "－");
// 押不下去的原因（能押回空字串）
const betWhy = (st, m, p) => (st.view.full[st.kind][p] ? "全館這隻押滿了" : !st.view.odds[st.kind][p] ? "這隻現在不能押" : st.unit > m.max[st.kind][p] ? "超過這場還能押的量" : st.unit > m.chips ? "籌碼不夠" : "");
// 下面壹排五隻。看馬：點了看能力；押：點壹下選起來，再點壹下才押
function runner(st, p) {
  const v = st.view, mine = mineNow(st), betting = v.step === "bet";
  const bets = mine.bets.filter(b => b.p === p), a = pepeOf(p), suit = SUITS[p](v);
  const why = betting && betWhy(st, mine, p), aimed = betting && st.aim === p && !why;
  const go = () => {
    if (!betting) { st.sel = p; st.pick = false; draw(); return; }
    if (why) { st.aim = null; note(why, "bad"); draw(); return; }
    if (st.aim !== p) { st.aim = p; draw(); return; }
    st.aim = null; snd("coin"); act(st, { act: "bet", k: st.kind, p, amt: st.unit });
  };
  const label = `${nameOf(p)}佩佩，狀態${FORM[v.pepe[p].form]}，拿手${a.good}` + (betting ? `，押${KIND[st.kind]}賠 ${v.odds[st.kind][p]} 倍` + (v.up === p ? `，加油最多，起跑多${NUM.casino.race.cheerPlus}格` : "") + (aimed ? `，選起來了，再點壹下押 ${casNum(st.unit)}` : "") : `，大概賠 ${v.was.first[p]} 倍`);
  // 我押了多少：兩行的位置先留著。壹種押法寫兩行（押法、金額），兩種都押就各壹行
  const sums = [["第壹", "first"], ["前二", "two"]].map(([w, k]) => [w, bets.filter(b => b.k === k).reduce((n, b) => n + b.amt, 0)]).filter(x => x[1]);
  const mineLine = h("i", null, (sums.length === 1 ? [sums[0][0], casNum(sums[0][1])] : sums.length ? sums.map(([w, n]) => w[1] + casNum(n)) : ["\u00a0", "\u00a0"]).map(t => h("span", null, t)));
  const cheerers = v.who.filter(w => w.cheer === p && !w.away);
  return h("button", { type: "button", class: "race-pepe" + ((betting ? aimed : st.sel === p) ? " on" : "") + (bets.length ? " mine" : ""), "aria-label": label, "aria-disabled": why ? "true" : null, "aria-pressed": String(betting ? aimed : st.sel === p), onClick: go },
    pepeArt(p),
    h("span", { class: "race-info" }, h("b", null, nameOf(p)), h("small", { class: "race-form" }, formTag(v.pepe[p].form)),
      h("small", { class: "race-good" + (suit ? " suit" : "") }, suit ? "✓" : "", h("span", { class: "race-lbl" }, "拿手", h("span", { class: "race-colon" }, "："), h("br")), a.good.split("：")[0]), // 卡片窄：只寫前半（手機連「拿手」也省，位置給佩佩），整句在能力表
      betting ? [h("s", null, oddsOf(v.was[st.kind], p)), h("strong", null, oddsOf(v.odds[st.kind], p)), mineLine]
        : [h("strong", null, h("small", { class: "race-about" }, "約"), oddsOf(v.was.first, p)), h("span", { class: "race-fans" }, h("em", null, `${v.cheered[p]} 票`), cheerers.slice(0, 2).map(faceOf))],
      betting && v.full[st.kind][p] ? h("em", null, "滿了") : null,
      betting && v.up === p ? h("em", { class: "race-up" }, `起跑＋${NUM.casino.race.cheerPlus}`, h("br"), h("span", { class: "race-dot" }, "・"), `${v.cheered[p]} 票`) : null,
      thingsOn(v, p).length ? h("span", { class: "race-marks" }, thingsOn(v, p).map(([w, list]) => h("small", { class: w === "皮" ? "slip" : null }, `${w} ${list.length}`))) : null));
}
const pips = n => h("span", { class: "race-pips", role: "img", "aria-label": `${n} 點` }, [1, 2, 3, 4, 5].map(i => h("i", { class: i <= n ? "on" : null })));
const lastOf = last => (last.length ? last.join("、") : "還沒跑過");
// 丟在這條跑道上的東西：卡片上只寫幾個，點開那隻才寫誰丟的（手機看不到整條跑道，賠率卻跟著變）
const thingsOn = (v, p) => [["枕", 1], ["皮", -1]].map(([w, d]) => [w, v.things.filter(t => t.p === p && t.d === d)]).filter(x => x[1].length);
const byName = (v, t) => (t.by === myId() ? "你" : (v.who.find(w => w.uid === t.by) || { name: "旅客" }).name);
function ability(v, m, p) {
  const a = pepeOf(p), fan = m.fan[p];
  return [h("p", { class: "race-title" }, h("b", null, `${nameOf(p)}佩佩`), `・${STYLE[a.style]}・挺牠 ${fan.n} 場贏 ${fan.win}`),
    statRow(a, v.wax),
    h("p", { class: "race-backers" }, h("span", null, `最近名次 ${lastOf(v.pepe[p].last)}`), v.who.filter(w => w.cheer === p && !w.away).map(faceOf), v.who.some(w => w.cheer === p && !w.away) ? "挺牠" : null, thingsOn(v, p).length ? h("small", { class: "race-threw" }, thingsOn(v, p).flatMap(([w, list]) => list.map(t => `${byName(v, t)}丟了${w === "枕" ? "抱枕" : "香蕉皮"}`)).join("・")) : null)];
}
// 整場都能點開的能力表；跑和結算的時候看下一場。換步不關，最上面照樣倒數
function sheet(st) {
  const v = st.view, next = st.sheet === "next", d = next ? v.next : v;
  return h("div", { class: "race-sheet", role: "dialog", "aria-label": next ? "下壹場" : "能力表" },
    h("p", { class: "race-sheet-head" }, h("span", { class: "race-now" }, h("b", null, STEPS[v.step][0]), h("span", { class: "race-left", role: "timer" }, `${left(v)} 秒`)), btn("關掉", () => { st.sheet = null; draw(); }, "small")),
    h("p", { class: "race-sheet-sub" }, `${next ? "下壹場" : "這壹場"}：${d.L} 格・${d.wax ? "剛打蠟（滑）" : "乾的"}。格子越多越強，賠率已經算進去。`),
    h("ul", null, [0, 1, 2, 3, 4].map(p => {
      const a = pepeOf(p), suit = SUITS[p](d);
      return h("li", { class: suit ? "suit" : null }, h("div", { class: "race-who-art" }, pepeArt(p), h("b", null, nameOf(p)), h("small", { class: "race-form" }, formTag(d.pepe[p].form))),
        statRow(a, d.wax),
        h("p", { class: "race-note" }, h("span", { class: "race-good" + (suit ? " suit" : "") }, (suit ? "✓" : "") + "拿手：" + a.good), h("span", { class: "race-last" }, `最近 ${lastOf(d.pepe[p].last)}`)));
    })));
}
// 上次押的那壹場（不壹定是上壹場：中間沒押、走開過都有可能）
// 只寫這次進來以後押過的：剛進賭場要重新開始，不提上次的輸贏
function lastLine(st, v, m) {
  const l = m.lastNet;
  if (!l || l.race >= v.race || !(st.played && st.played.has(l.race))) return null;
  return h("p", { class: "race-why" }, `${l.race === v.race - 1 ? "上壹場" : "上次押的那場"}：${l.net > 0 ? "贏了 " + casNum(l.net) : l.net < 0 ? "輸了 " + casNum(-l.net) : "不輸不贏"}`);
}
function card(st) {
  const v = st.view, m = mineNow(st), p = st.sel;
  if (p == null) return h("div", { class: "race-card empty" }, h("p", null, "點上面壹隻，看牠的能力表。"), v.step === "cheer" ? h("p", null, "賠率押的時候才定。") : null, h("p", null, "最多人加油的那隻多壹格：比較會贏，押中就拿得比較少。"), lastLine(st, v, m));
  const full = k => v.things.some(t => t.p === p && t.d === k);
  if (st.pick) return h("div", { class: "race-card" }, h("p", null, `丟哪個抱枕到${nameOf(p)}佩佩的跑道？丟了牠比較會贏、賠率變低，抱枕不會還。`),
    h("div", { class: "race-row" }, m.pillows.filter(x => x.n > 0).map(x => btn(`${x.name}（${x.n}）`, () => { st.pick = false; act(st, { act: "throw", k: "pillow", p, key: x.key }); }, "small")), btn("不丟了", () => { st.pick = false; draw(); }, "small")));
  const count = m.pillows.reduce((n, x) => n + x.n, 0);
  const threw = d => v.things.some(t => t.by === myId() && t.d === d); // 抱枕和香蕉皮分開算
  const noPillow = threw(1) ? "這場丟過抱枕了" : !count ? "沒有抱枕，去抱枕部做" : full(1) ? "這條跑道已經有抱枕了" : "";
  const noPeel = threw(-1) ? "這場丟過香蕉皮了" : full(-1) ? "這條跑道已經有香蕉皮了" : "";
  const toss = (label, why, go) => btn(label, () => (why ? note(why, "bad") : go()), "small" + (why ? " race-off" : ""), { "aria-disabled": why ? "true" : null });
  return h("div", { class: "race-card" }, ability(v, m, p),
    h("div", { class: "race-row" },
      btn(m.cheer === p ? "收回加油" : "幫牠加油", () => { snd("coin"); act(st, { act: "cheer", p: m.cheer === p ? null : p }); }, "small" + (m.cheer === p ? "" : " primary"), { disabled: st.busy ? true : null }),
      toss(`丟抱枕（${count}）`, noPillow, () => { st.pick = true; draw(); }),
      toss("丟香蕉皮", noPeel, () => act(st, { act: "throw", k: "banana", p })),
      noPillow || noPeel ? h("p", { class: "race-why" }, [...new Set([noPillow, noPeel].filter(Boolean))].join("；")) : null));
}
function kindBar(st) {
  const tab = (k, label) => h("button", { type: "button", class: "nb-tab" + (st.kind === k ? " on" : ""), "aria-pressed": String(st.kind === k), onClick: () => { st.kind = k; draw(); } }, label);
  return h("div", { class: "race-kind", role: "group", "aria-label": "押哪壹種" }, tab("first", "第壹"), tab("two", "前兩名"));
}
function betPane(st) {
  const m = mineNow(st), whys = [0, 1, 2, 3, 4].map(p => betWhy(st, m, p)), aim = st.aim;
  const tip = aim != null && !whys[aim] ? `押${nameOf(aim)}佩佩${KIND[st.kind]} ${casNum(st.unit)}：再點壹下牠才押`
    : !whys.every(Boolean) ? "點壹隻選起來，再點壹下才押"
    : m.max[st.kind].every(n => n < UNITS[0]) ? "這場你押到上限了，下壹場再押" : m.max[st.kind].every(n => st.unit > n) ? "超過這場還能押的量，換小壹點的籌碼" : [...new Set(whys)].join("；");
  return h("div", { class: "race-bet" }, h("p", { class: "race-aim" + (aim != null || whys.every(Boolean) ? " hot" : ""), role: "status" }, tip), h("div", { class: "blackjack-chips", role: "group", "aria-label": "壹次押多少" }, UNITS.map(u => h("button", { type: "button", class: "blackjack-chip c" + CHIPS.find(x => x[0] === u)[1], "aria-pressed": String(st.unit === u), "aria-label": "壹次押 " + casNum(u), onClick: () => { st.unit = u; draw(); } }, h("span", null, casNum(u))))));
}
function ranking(st) {
  const mine = new Set(mineNow(st).bets.map(b => b.p));
  const rows = [0, 1, 2, 3, 4].map(p => h("li", { class: mine.has(p) ? "mine" : null }, h("span", null, ""), pepeArt(p), h("b", null, nameOf(p)),
    h("small", null, st.view.who.filter(w => w.bets.some(b => b.p === p)).slice(0, 4).map(faceOf)), mine.has(p) ? h("em", null, "你押的") : null));
  st.rows = rows;
  return h("ol", { class: "race-rank", "aria-label": "現在的名次" }, rows);
}
function updateRank(st) {
  if (!st.track) return; // 跑道還沒載好，先照原本的排法
  // 跑道演到哪，名次就照哪（絆倒、踩到東西只有跑道知道）
  st.track.standing().order.forEach((p, i) => { const li = st.rows[p]; if (li.style.order !== String(i)) li.style.order = String(i); const no = li.firstChild; if (no.textContent !== String(i + 1)) no.textContent = String(i + 1); });
}
// 丟在跑道上的那件有沒有被踩到
function stepped(v, t) {
  const lane = casRaceLane(v.things, t.p), i = lane.indexOf(t);
  return i >= 0 && !!((casRaceUsed(v.run.beats, t.p, lane, v.up === t.p ? NUM.casino.race.cheerPlus : 0) >> i) & 1);
}
// 第一名踩到誰丟的抱枕：全場都看得到（只是一句話，不給籌碼、不排行）
function hugLine(v) {
  const p = v.run.order[0], t = v.things.find(x => x.p === p && x.d > 0 && stepped(v, x));
  return t ? h("p", { class: "race-hug" }, `${nameOf(p)}抱著${byName(v, t)}的抱枕領獎`) : null;
}
// 你挺的、你丟的這場怎樣（沒效果也照實寫）
function myDoings(st) {
  const v = st.view, o = v.run.order, m = mineNow(st), rank = p => `${nameOf(p)}跑第 ${o.indexOf(p) + 1}`, lines = [];
  if (m.cheer != null) lines.push(`你挺的${rank(m.cheer)}。`);
  for (const t of v.things.filter(t => t.by === myId())) {
    const hit = stepped(v, t);
    lines.push(`你丟的${t.d > 0 ? "抱枕" : "香蕉皮"}：${!hit ? "沒踩到，沒有效果" : t.d > 0 ? "踩到了，多跑壹格" : "踩到了，少跑壹格"}（${rank(t.p)}）。`);
  }
  return lines.length ? h("div", { class: "race-doings" }, lines.map(x => h("p", null, x))) : null;
}
function result(st) {
  const v = st.view, o = v.run.order, m = mineNow(st), n = m.net, d = v.next;
  return h("div", { class: "race-end" },
    h("ol", { class: "race-podium" }, [1, 0, 2].map(i => h("li", { class: "n" + (i + 1) }, pepeArt(o[i]), h("b", null, nameOf(o[i])), h("span", null, `第 ${i + 1} 名`)))),
    h("div", { class: "cas-result seats-result k-" + (n > 0 ? "win" : n < 0 ? "lose" : "push"), role: "status" }, h("b", null, n == null || !m.bets.length ? "這場你沒押" : n > 0 ? "你贏了" : n < 0 ? "你輸了" : "不輸不贏"), n ? h("strong", null, (n > 0 ? "+" : "−") + casNum(Math.abs(n))) : null),
    h("div", { class: "race-after" }, hugLine(v), myDoings(st)),
    h("table", { class: "race-coming" }, h("caption", { class: "race-next" }, `下壹場：${d.L} 格・${d.wax ? "剛打蠟（滑）" : "乾的"}`), h("thead", null, h("tr", null, h("th", null, ""), h("th", null, "狀態"), ABILITY.map(([name, key]) => h("th", { class: statClass(key, d.wax) }, raceIcon(key), name, off(key, d.wax) ? h("small", null, "用不到") : null)))),
      h("tbody", null, [0, 1, 2, 3, 4].map(p => h("tr", null, h("th", null, nameOf(p)), h("td", { class: "race-form" }, formTag(d.pepe[p].form)), ABILITY.map(x => h("td", { class: statClass(x[1], d.wax) }, pips(pepeOf(p)[x[1]]))))))));
}
// 寬的電腦右欄
function sidePane(st) {
  const v = st.view, names = x => x.bets.map(b => `${nameOf(b.p)}${b.k === "first" ? "第壹" : "前兩名"} ${casNum(b.amt)}`).join("、");
  const who = x => (x.uid === myId() ? "你" : x.name), shown = v.step === "run" || v.step === "pay";
  const list = v.who.map(x => h("p", null, h("b", null, who(x)), "　", x.bets.length ? names(x) : "沒押", v.step === "pay" && x.net != null ? h("span", { class: x.net > 0 ? "win" : x.net < 0 ? "lose" : "" }, `　${x.net > 0 ? "+" : ""}${casNum(x.net)}`) : null));
  return h("div", { class: "race-all" },
    !shown ? [h("h3", null, "五隻的能力"), h("table", null,
      h("thead", null, h("tr", null, h("th", null, ""), ABILITY.map(([name, key]) => h("th", { class: statClass(key, v.wax) }, raceIcon(key), name)), h("th", null, "狀態"), h("th", null, "賠率"))),
      [0, 1, 2, 3, 4].map(p => h("tbody", null, h("tr", null, h("th", { rowspan: "2" }, pepeArt(p, "race-mini"), nameOf(p)), ABILITY.map(([, key]) => h("td", { class: statClass(key, v.wax) }, pips(pepeOf(p)[key]))), h("td", { class: "race-form" }, formTag(v.pepe[p].form)), h("td", { class: "race-odd" }, v.odds ? null : h("small", { class: "race-about" }, "約"), oddsOf((v.odds || v.was).first, p))),
        h("tr", null, h("td", { class: "race-note", colspan: "6" }, h("span", null, `${SUITS[p](v) ? "✓" : ""}拿手：${pepeOf(p).good.split("：")[0]}`), h("span", { class: "race-last" }, `最近 ${lastOf(v.pepe[p].last)}`)))))),
    h("dl", { class: "race-tips" }, abilityTips(v.wax).map(([key, tip]) => h("div", { class: statClass(key, v.wax) }, h("dt", null, raceIcon(key), ABILITY.find(x => x[1] === key)[0]), h("dd", null, tip))))] : null,
    v.step === "cheer" || v.step === "bet" ? null : [h("h3", null, v.step === "pay" ? "大家的輸贏" : "大家押了什麼"), list], // 加油看馬的卡片下面有小頭像；押的時候還沒翻開
    h("p", { class: "race-how" }, "先衝線的贏；加油最多起跑＋1，抱枕＋1、香蕉皮−1。"));
}
function draw() {
  const st = R;
  if (!st || !st.m || !st.m.layer.isConnected) return;
  const v = st.view, chips = typeof UI.chips === "number" ? UI.chips : null;
  st.m.setTop([chips == null ? null : h("span", { class: "cas-chips" }, icon("dice"), " 籌碼 ", h("b", null, casNum(chips))), btn("回賭場", () => { st.m.close(); if (PANELS.casino) PANELS.casino({ tab: "table" }); }, "small seats-leave")].filter(Boolean));
  if (!v || !st.mine) { if (!st.wait) { st.wait = markWait("正在畫跑道……"); st.m.surface.replaceChildren(st.wait); } return; }
  let E = st.el;
  if (!E) {
    const part = c => h("div", { class: c });
    E = st.el = { kind: part("race-kindbar"), head: part("race-head"), faces: part("race-top"), say: h("div", { class: "race-say", role: "status" }), rank: part("race-live"), runs: part("race-runs"), bot: part("race-bottom"), side: part("race-side"), over: part("race-over") };
    E.root = h("div", { class: "race" }, E.head, E.faces, E.say, h("div", { class: "race-mid" }, st.host, E.rank), E.kind, E.runs, E.bot, E.side, E.over);
  }
  if (!E.root.isConnected) st.m.surface.replaceChildren(E.root);
  E.root.dataset.step = v.step;
  if (st.toastStep !== v.step) { st.toastStep = v.step; reseatToasts(); } // 開跑時提示先等著，跑完才出來
  const [name, tip] = STEPS[v.step];
  swapKids(E.head, [keep(E.head.firstElementChild, h("p", null, h("span", { class: "race-now" }, h("b", null, name), h("span", { class: "race-left", role: "timer" }, `${left(v)} 秒`)), h("span", null, `${v.L} 格・${v.wax ? "打蠟（滑）" : "乾的"}`))), keep(E.head.children[1], h("small", null, v.small && (v.step === "cheer" || v.step === "bet") ? "現在是小注。" + tip : tip)), keep(E.head.children[2], btn(v.step === "run" || v.step === "pay" ? "看下壹場" : "能力表", () => { st.sheet = st.view.step === "run" || st.view.step === "pay" ? "next" : "now"; draw(); }, "small race-open"), [v.step])]);
  swapKids(E.over, st.sheet ? [keep(E.over.firstElementChild, st.sheet === "invite" ? inviteSheet(st) : sheet(st), [st.sheet, v.race, v.step])] : []);
  swapKids(E.faces, [keep(E.faces.firstElementChild, faces(st))]);
  swapKids(E.kind, v.step === "bet" ? [keep(E.kind.firstElementChild, kindBar(st), [st.kind])] : []);
  if (st.track) { if (v.step !== "run") onTrack(st, "set", v); else if (st.played !== v.race) { st.played = v.race; onTrack(st, "play", v); } }
  if (v.step !== "run") { st.rankEl = null; swapKids(E.rank, []); }
  else { if (!st.rankEl || st.rankRace !== v.race) { st.rankRace = v.race; st.rankEl = ranking(st); swapKids(E.rank, [st.rankEl]); } updateRank(st); }
  const pickable = v.step === "cheer" || v.step === "bet";
  swapKids(E.runs, pickable ? [0, 1, 2, 3, 4].map(p => keep(E.runs.children[p], runner(st, p), [st.kind, st.unit, st.busy, st.aim, v.race, v.step, mineNow(st).chips])) : []);
  const bot = v.step === "cheer" ? card(st) : v.step === "bet" ? betPane(st) : v.step === "pay" ? result(st) : null;
  swapKids(E.bot, bot ? [keep(E.bot.firstElementChild, bot, [st.busy, st.sel, st.aim, st.unit, st.kind, v.race])] : []);
  swapKids(E.side, [keep(E.side.firstElementChild, sidePane(st))]);
  showBubs(st);
}

// ---------- 入口 ----------
if ((NUM.casino.race && NUM.casino.race.on) || DEV_ON) {
  ADDONS.casinoGame({ id: "race", name: "賽跑", ic: "star", pane: () => { setTimeout(async () => { await openRace(); gameIntro("race"); }, 0); return markWait("正在畫跑道……"); } });
  NET.on("logout", () => { if (R) R.m.close(); });
}
