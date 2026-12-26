// ================================================================
//  佩佩賽跑的畫面（決定 0265；做法 docs/規劃/多人/佩佩賽跑規劃.md 第二、五、六節）。
//  伺服器給什麼就畫什麼，這裡不算輸贏、不算賠率。手機直拿壹屏看完，寬的電腦右邊壹欄。
//  立體跑道在 race_3d.js（立體動畫）：makeRace({ host, caps }) → { set(view), play(view), throwAt(k, at, uid), free() }。
//  那支檔還沒有的時候用下面的平面跑道（同壹個介面）。
//  NUM.casino.race.on 沒開以前不出現在賭場；開發版網址帶 ?mock&race=… 才看得到。
// ================================================================
import { casNum } from "../../../../shared/casino/core.js";
import { NUM } from "../../../../shared/core/config.js";
import { NET } from "../../core/net_firebase.js";
import { ADDONS, setChips } from "../../core/ui_core.js";
import { UI, btn, h, icon, note, snd } from "../../core/ui_dom.js";
import { keep, swapKids } from "./casino_keep.js";
import { faceEl, seatsFrame } from "./ui_casino_seats.js";
import { SB_UNITS } from "./ui_casino_sb.js";
import { markWait } from "./casino_mark.js";

const BIRDS = [{ name: "紅", hat: "▲" }, { name: "黃", hat: "■" }, { name: "綠", hat: "●" }, { name: "黑", hat: "◆" }, { name: "虹", hat: "★" }];
const STEPS = { cheer: ["加油", "選壹隻幫牠加油；最多人選的那隻多跑壹格"], bet1: ["第壹次押", "點賠率就押下去"], run1: ["開跑", "先跑三隻"], bet2: ["第二次押", "賠率照現在的位置重算了，可以再押"], run2: ["開跑", "剩下兩隻"], pay: ["結算", "看這壹段的輸贏"], rest: ["休息", "下壹場快開始了"] };
const BUBBLE_MS = 4000;
const THREE = import.meta.glob("./race_3d.js"); // 還沒有那支檔的時候是空的
const DEV_ON = import.meta.env.DEV && /[?&]race=/.test(location.search);

const chip = (p, cls) => h("i", { class: `race-bird b${p}${cls ? " " + cls : ""}`, "aria-label": BIRDS[p].name + "佩佩" }, h("small", null, BIRDS[p].hat), BIRDS[p].name);

// ---------- 平面跑道 ----------
// 16 格排成蛇形：手機 4 欄、寬的 8 欄（CSS 決定欄數，這裡只給每格的次序）
function flatRace({ host }) {
  const el = h("div", { class: "race-flat" });
  host.append(el);
  const set = v => {
    const cells = Array.from({ length: v.L }, (_, i) => {
      const thing = v.things.find(t => t.at === i);
      return h("div", { class: "race-cell" + (i === v.L - 1 ? " goal" : ""), style: `--i:${i}` },
        h("b", { class: "race-no" }, i === v.L - 1 ? "終點" : String(i + 1)),
        thing ? h("span", { class: "race-thing" + (thing.d < 0 ? " slip" : ""), title: thing.d > 0 ? "抱枕：踩到多跑壹格" : "香蕉皮：踩到退壹格" }, thing.d > 0 ? "枕" : "皮") : null,
        h("div", { class: "race-stack" }, (v.cells[i] || []).map(p => chip(p))));
    });
    el.replaceChildren(...cells);
  };
  return { set, play: async v => set(v), throwAt: () => {}, free: () => el.remove() };
}

// ---------- 桌子 ----------
let R = null; // { m, pid, view, busy, unit, pick（丟東西選到哪：{ k, key, p }）, seen（看過的泡泡編號）, bub, track, trackHost, clock }
const alive = st => R === st && st.m.layer.isConnected;

async function act(st, data) {
  if (st.busy) return;
  st.busy = true; draw();
  try {
    const r = await NET.call("casinoRace", Object.assign({ pid: st.pid, nonce: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}` }, data));
    if (!alive(st)) return;
    if (!r || r.ok === false) { snd("error"); note((r && r.reason) || "沒辦法。", "bad"); }
    else take(st, r);
  } catch (e) { snd("error"); note((e && e.message) || "沒辦法。", "bad"); }
  if (alive(st)) { st.busy = false; draw(); }
}
function take(st, r) {
  if (r.pid !== undefined) st.pid = r.pid;
  if (!("view" in r)) return;
  st.view = r.view;
  if (!r.view) return;
  if (typeof r.view.mine.chips === "number") setChips(r.view.mine.chips);
  for (const s of r.view.say || []) if (s.n > st.seen) {
    st.seen = s.n; st.bub[s.uid] = { text: s.text, until: Date.now() + BUBBLE_MS };
    setTimeout(() => { if (alive(st)) draw(); }, BUBBLE_MS + 100);
  }
}

async function openRace() {
  if (R && alive(R)) return;
  const st = R = { m: null, pid: null, view: null, busy: false, unit: SB_UNITS[1], pick: null, seen: 0, bub: {}, track: null, trackHost: h("div", { class: "race-host" }), clock: 0 };
  st.m = seatsFrame("佩佩賽跑", "Hamachi 賭場佩佩賽跑", () => { clearInterval(st.clock); if (st.track) st.track.free(); if (R === st) R = null; });
  st.m.layer.querySelector(".nb-frame").classList.add("race-frame");
  st.clock = setInterval(() => tick(st), 500);
  const load = THREE["./race_3d.js"];
  let make = flatRace;
  if (load) try { make = (await load()).makeRace || flatRace; } catch (e) { /* 立體的載不到就用平面的 */ }
  if (!alive(st)) return;
  try { st.track = make({ host: st.trackHost, caps: BIRDS.map(b => b.hat) }); } catch (e) { st.track = flatRace({ host: st.trackHost }); }
  draw(); // 先畫框，再問桌子
  act(st, { act: "open" });
}
const left = v => Math.max(0, Math.ceil((v.until - Date.now()) / 1000));
function tick(st) {
  if (!alive(st) || !st.view) return;
  const el = st.m.surface.querySelector(".race-left"), n = left(st.view);
  if (el) el.textContent = `${n} 秒`;
  if (!n && !st.busy && st.ticked !== st.view.n) { st.ticked = st.view.n; act(st, { act: "tick" }).then(() => { st.ticked = 0; }); }
}

// 為什麼現在不能按（有字就是不能）
const whyBet = (st, v, k, p) => (!v.odds[k][p] ? "這隻現在不能押" : v.mine.chips < st.unit ? "籌碼不夠" : "");
const betOn = (v, k, p) => v.mine.bets.filter(b => b.k === k && b.p === p).reduce((a, b) => a + b.amt, 0);
function oddsBtn(st, v, k, p) {
  const why = whyBet(st, v, k, p), mine = betOn(v, k, p), word = k === "first" ? "第壹" : "墊底";
  return h("button", { type: "button", class: "race-odd" + (mine ? " on" : ""), disabled: st.busy ? true : null, "aria-disabled": why ? "true" : null, "aria-label": `押${BIRDS[p].name}佩佩${word}，賠 ${v.odds[k][p]} 倍`,
    onClick: () => { if (why) { note(why, "bad"); return; } snd("coin"); act(st, { act: "bet", k, p, amt: st.unit, n: v.n }); } },
    h("small", null, word), h("b", null, v.odds[k][p] ? "×" + v.odds[k][p] : "－"), mine ? h("i", null, casNum(mine)) : null);
}
// 丟東西：選某隻前面第 1～3 格
const spotOf = (v, p, d) => { const at = v.cells.findIndex(c => c.includes(p)) + d, bad = at >= v.L - 1 ? "終點" : (v.cells[at] || []).length ? "那格有佩佩" : v.things.some(t => t.at === at) ? "那格有東西" : ""; return { at, bad }; };
function runner(st, v, p) {
  const rank = v.rank.indexOf(p) + 1, betting = v.step === "bet1" || v.step === "bet2";
  const who = v.seats.filter(s => (betting || v.step === "cheer" ? s.me : true) && ((s.bets || []).some(b => b.p === p) || s.cheer === p));
  let acts;
  if (v.step === "cheer" && st.pick) acts = h("button", { type: "button", class: "race-go" + (st.pick.p === p ? " on" : ""), "aria-pressed": String(st.pick.p === p), onClick: () => { st.pick.p = p; draw(); } }, st.pick.p === p ? "就牠" : "丟牠");
  else if (v.step === "cheer") acts = h("button", { type: "button", class: "race-go" + (v.mine.cheer === p ? " on" : ""), disabled: st.busy || v.mine.cheer != null ? true : null, onClick: () => { snd("coin"); act(st, { act: "cheer", p }); } }, v.mine.cheer === p ? "加油中" : "加油");
  else acts = [oddsBtn(st, v, "first", p), oddsBtn(st, v, "last", p)];
  return h("div", { class: "race-run" + (v.up === p ? " up" : ""), role: "group", "aria-label": `${BIRDS[p].name}佩佩，現在第 ${rank} 名` },
    h("div", { class: "race-id" }, chip(p, "big"), h("small", { class: v.up === p ? "cheered" : null }, v.up === p ? `${rank} 名・加油` : `第 ${rank} 名`)),
    h("div", { class: "race-acts" + (betting ? "" : " locked") }, acts),
    h("div", { class: "race-backers", "aria-hidden": "true" }, who.map(s => faceEl(s.uid, s.me))));
}
function seatChip(st, s) {
  const b = st.bub[s.uid];
  return h("div", { class: "race-seat" + (s.me ? " me" : "") + (s.ready ? " ready" : "") },
    faceEl(s.uid, s.me), h("b", null, s.me ? "你" : s.name.replace(/^阿偉的(?=阿嬤)/, "")), s.net != null ? h("small", { class: s.net > 0 ? "win" : s.net < 0 ? "lose" : "" }, (s.net > 0 ? "+" : "") + casNum(s.net)) : null,
    b && b.until > Date.now() ? h("p", { class: "race-bub", role: "status" }, b.text) : null);
}
function bottom(st, v) {
  if (v.step === "cheer") {
    const m = v.mine;
    if (m.threw) return h("p", { class: "race-tip" }, "這壹段丟過了。");
    if (st.pick) {
      const k = st.pick, name = k.k === "banana" ? "香蕉皮" : (m.pillows.find(x => x.key === k.key) || {}).name;
      return h("div", { class: "race-pick" }, h("p", null, k.p == null ? `丟${name}：先在上面選壹隻` : `丟${name}：丟到${BIRDS[k.p].name}佩佩前面第幾格？`),
        h("div", { class: "race-row" }, k.p == null ? null : [1, 2, 3].map(d => { const s = spotOf(v, k.p, d); return btn(s.bad ? `${d} 格（${s.bad}）` : `${d} 格`, () => { st.pick = null; if (st.track) st.track.throwAt(k.k, s.at); act(st, { act: "throw", k: k.k, at: s.at, key: k.key }); }, "small", { disabled: s.bad ? true : null }); }),
          btn("不丟了", () => { st.pick = null; draw(); }, "small")));
    }
    return h("div", { class: "race-row" },
      m.pillows.filter(x => x.n > 0).slice(0, 2).map(x => btn(`丟${x.name}（${x.n}）`, () => { st.pick = { k: "pillow", key: x.key, p: null }; draw(); }, "small")),
      m.pillows.some(x => x.n > 0) ? null : h("span", { class: "race-tip" }, "沒有抱枕可丟（抱枕部做得出來）"),
      btn(m.banana ? "丟香蕉皮（1）" : "香蕉皮用掉了", () => { st.pick = { k: "banana", p: null }; draw(); }, "small", { disabled: m.banana ? null : true }));
  }
  if (v.step === "bet1" || v.step === "bet2") return h("div", { class: "race-row race-units", role: "group", "aria-label": "壹次押多少" },
    SB_UNITS.map(u => h("button", { type: "button", class: "race-unit" + (st.unit === u ? " on" : ""), "aria-pressed": String(st.unit === u), onClick: () => { st.unit = u; draw(); } }, casNum(u))));
  if (v.step === "pay" && v.pay) { const mine = v.pay.rows.find(r => (v.seats.find(s => s.me) || {}).uid === r.uid); return h("p", { class: "race-result" }, `第壹：${BIRDS[v.pay.first].name}　墊底：${BIRDS[v.pay.last].name}　`, h("b", null, !mine ? "你這段沒押" : mine.net >= 0 ? `你贏 ${casNum(mine.net)}` : `你輸 ${casNum(-mine.net)}`)); }
  return h("p", { class: "race-tip" }, v.step === "rest" && v.sum != null ? `這場冠軍：${BIRDS[v.sum].name}佩佩` : "跑的時候不能押。");
}
// 寬的電腦右欄：大家押了什麼、怎麼玩
function sidePane(v) {
  return h("div", { class: "race-bets" }, h("h3", null, "大家押了什麼"),
    v.seats.map(s => h("p", null, h("b", null, s.me ? "你" : s.name), " ", s.bets && s.bets.length ? s.bets.map(b => `${BIRDS[b.p].name}${b.k === "first" ? "第壹" : "墊底"} ${casNum(b.amt)}`).join("、") : h("span", { class: "dim" }, v.step === "cheer" || (!s.me && /^bet/.test(v.step)) ? "這壹步完才看得到" : "沒押"))),
    h("h3", null, "怎麼玩"), h("ul", null, ["同壹格的佩佩會疊起來，下面的跑，上面的被載走；同壹格最上面的算前面。", "先加油、丟東西，才算賠率。", "押「這段第壹」或「這段墊底」，賠率在押的那壹刻鎖住。"].map(t => h("li", null, t))));
}
function draw() {
  const st = R;
  if (!st || !st.m || !st.m.layer.isConnected) return;
  const v = st.view, chips = typeof UI.chips === "number" ? UI.chips : null;
  st.m.setTop([chips == null ? null : h("span", { class: "cas-chips" }, icon("dice"), " 籌碼 ", h("b", null, casNum(chips))), btn("回賭場", () => st.m.close(), "small seats-leave")].filter(Boolean));
  if (!v) { if (!st.wait) { st.wait = markWait("正在畫跑道……"); st.m.surface.replaceChildren(st.wait); } return; }
  if (v.step !== "cheer") st.pick = null;
  let E = st.el;
  if (!E) {
    const part = c => h("div", { class: c });
    E = st.el = { head: part("race-head"), l: part("race-seats l"), r: part("race-seats r"), runs: part("race-runs"), bot: part("race-bottom"), side: part("race-side") };
    E.root = h("div", { class: "race" }, E.head, h("div", { class: "race-mid" }, E.l, st.trackHost, E.r), E.runs, E.bot, E.side);
  }
  if (!E.root.isConnected) st.m.surface.replaceChildren(E.root);
  const [name, tip] = STEPS[v.step];
  swapKids(E.head, [h("p", null, h("span", null, `第 ${v.leg} 段`), h("b", null, name), h("span", { class: "race-left", role: "timer" }, `${left(v)} 秒`)), h("small", null, tip)]);
  const seats = v.seats.slice(0, 6);
  swapKids(E.l, seats.slice(0, 3).map((s, i) => keep(E.l.children[i], seatChip(st, s))));
  swapKids(E.r, seats.slice(3).map((s, i) => keep(E.r.children[i], seatChip(st, s))));
  if (st.track) { if (/^run/.test(v.step) && st.played !== v.n) { st.played = v.n; st.track.play(v); } else st.track.set(v); }
  swapKids(E.runs, [0, 1, 2, 3, 4].map(p => keep(E.runs.children[p], runner(st, v, p), [st.unit, v.n, v.mine.chips])));
  swapKids(E.bot, [keep(E.bot.firstElementChild, bottom(st, v), [v.n])]);
  swapKids(E.side, [keep(E.side.firstElementChild, sidePane(v))]);
}

// ---------- 入口 ----------
if ((NUM.casino.race && NUM.casino.race.on) || DEV_ON) {
  ADDONS.casinoGame({ id: "race", name: "佩佩賽跑", ic: "star", pane: () => { setTimeout(() => openRace(), 0); return markWait("正在畫跑道……"); } });
  NET.on("logout", () => { if (R) R.m.close(); });
}
