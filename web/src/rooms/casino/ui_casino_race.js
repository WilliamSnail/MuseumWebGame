// ================================================================
//  佩佩賽跑的畫面（決定 0265；畫面和資料格式照佩佩賽跑規劃第五、六節）。全館同壹場：點頁籤就進來。
//  伺服器給什麼就畫什麼，這裡不算賠率、不抽結果。四步：看馬 cheer → 押 bet → 跑 run → 結算 pay。
//  立體跑道在 race_3d.js（立體動畫）：await makeRace({ host, caps }) → { set(view), play(view), free() }；回 null 就用下面的平面跑道。
//  NUM.casino.race.on 沒開以前不出現在賭場；開發版網址帶 ?mock&race=… 才看得到。
// ================================================================
import { casNum } from "../../../../shared/casino/core.js";
import { NUM } from "../../../../shared/core/config.js";
import { NET } from "../../core/net_firebase.js";
import { ADDONS, itemHTML, setChips } from "../../core/ui_core.js";
import { UI, btn, h, icon, note, snd } from "../../core/ui_dom.js";
import { keep, swapKids } from "./casino_keep.js";
import { faceEl, npcFace, seatsFrame } from "./ui_casino_seats.js";
import { CHIPS } from "./ui_casino_blackjack.js";
import { RACE_WHO } from "./race_who.js";
import { markWait } from "./casino_mark.js";

// 能力讀 NUM.casino.race.pepe；規則還沒進來以前用規劃第二節的表（進來以後這份拿掉）
const ABILITY = [["速度", "speed"], ["耐力", "stamina"], ["衝刺", "dash"], ["腳步", "feet"]];
const DRAFT = [[5, 2, 2, 2, 1, "短的、乾的"], [3, 2, 2, 5, 0, "剛打蠟"], [3, 5, 2, 3, 0, "長的"], [3, 2, 5, 3, -1, "最後衝"], [3, 3, 3, 3, 0, "看心情"]]
  .map(([speed, stamina, dash, feet, style, good]) => ({ speed, stamina, dash, feet, style, good }));
const pepeOf = p => Object.assign({}, DRAFT[p], NUM.casino.race && NUM.casino.race.pepe && NUM.casino.race.pepe[p]); // good（拿手的）是文字，不在 NUM，之後放文字檔
const STYLE = { 1: "衝前面", 0: "跟中間", "-1": "放後面" };
const FORM = ["很好", "普通", "想睡"];
const UNITS = [100, 1000, 10000, 100000];
const STEPS = { cheer: ["看馬", "點壹隻看能力，幫牠加油或丟東西"], bet: ["押", "點壹隻就押下去；押了不能取消，可以再加"], run: ["跑", "跑的時候不能押"], pay: ["結算", "下壹場快開始了"] };
const SAY_MS = 3000, FACES = 6;
const THREE = import.meta.glob("./race_3d.js"); // 還沒有那支檔的時候是空的
const DEV_ON = import.meta.env.DEV && /[?&]race=/.test(location.search);

const nameOf = p => RACE_WHO[p][3];
const arts = [];
const pepeArt = (p, cls) => {
  if (!arts[p]) { const [color, mood, hat] = RACE_WHO[p]; arts[p] = itemHTML({ kind: "pepe", key: "", pick: { 稀有度: "普通", 心情: mood, 顏色: color, 帽子: hat, 姿勢: "站著" } }, { noBg: true }); }
  return h("span", { class: "race-art" + (cls ? " " + cls : ""), "aria-hidden": "true", html: arts[p] });
};
const faceOf = w => (w.npc ? npcFace(w.uid, w.name) : faceEl(w.uid, w.uid === myId()));
const myId = () => (NET.me ? NET.me.id : null);

// 跑到第 n 拍，五隻各在第幾格（踩到的東西在跨過那格的那壹拍算壹次；規則進來以後改用它的函式）
function spots(v, n) {
  const at = [0, 0, 0, 0, 0].map((x, p) => (v.up === p ? 1 : 0));
  const used = new Set(), ahead = v.things.filter(t => t.at != null).sort((a, b) => a.at - b.at); // 每樣只算壹次
  for (const beat of v.run ? v.run.beats.slice(0, n) : []) beat.forEach((step, p) => {
    const from = at[p]; let to = from + step;
    for (const t of ahead) if (t.p === p && !used.has(t) && from < t.at && to >= t.at) { used.add(t); to += t.d; }
    at[p] = Math.max(0, to);
  });
  return at;
}
const beatNow = v => (!v.run ? 0 : v.step === "pay" ? v.run.beats.length : Math.max(0, Math.min(v.run.beats.length, Math.floor((Date.now() - v.run.start) / v.run.beatMs))));
const order = v => (v.step === "pay" ? v.run.order : spots(v, beatNow(v)).map((x, p) => [x, p]).sort((a, b) => b[0] - a[0]).map(x => x[1]));

// ---------- 平面跑道：五條直的跑道，左邊起跑、右邊終點 ----------
function flatRace({ host }) {
  const el = h("div", { class: "race-flat" });
  host.append(el);
  const lanes = [0, 1, 2, 3, 4].map(p => {
    const run = h("span", { class: "race-runner" }, pepeArt(p)), items = h("span", { class: "race-items" });
    el.append(h("div", { class: "race-lane", role: "img", "aria-label": nameOf(p) + "佩佩的跑道" }, h("b", null, nameOf(p)), h("div", { class: "race-road" }, items, run), h("i", { class: "race-flag" })));
    return { run, items };
  });
  const set = v => {
    const at = spots(v, beatNow(v));
    lanes.forEach(({ run, items }, p) => {
      run.style.left = `${Math.min(100, at[p] / v.L * 100)}%`;
      items.replaceChildren(...v.things.filter(t => t.p === p).map(t => h("span", { class: "race-thing" + (t.d < 0 ? " slip" : ""), style: `left:${t.at == null ? 50 : t.at / v.L * 100}%`, title: t.d > 0 ? "抱枕：踩到多跑壹格" : "香蕉皮：踩到少壹格" }, t.d > 0 ? "枕" : "皮", h("small", null, "・" + (t.by === myId() ? "你" : (v.who.find(w => w.uid === t.by) || { name: "旅客" }).name)))));
    });
  };
  return { set, play: async v => set(v), free: () => el.remove() };
}

// ---------- 場子 ----------
let R = null; // { m, view, mine, busy, unit, sel（看哪隻）, kind（押第壹／前兩名）, pick（選抱枕）, track, host, say }
const alive = st => R === st && st.m.layer.isConnected;

async function act(st, data) {
  if (st.busy) return;
  st.busy = true; draw();
  try {
    const r = await NET.call("casinoRace", Object.assign({ race: st.view && st.view.race, nonce: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}` }, data));
    if (!alive(st)) return;
    if (!r || r.ok === false) { snd("error"); note((r && r.reason) || "沒辦法。", "bad"); }
    else take(st, r);
  } catch (e) { snd("error"); note((e && e.message) || "沒辦法。", "bad"); }
  if (alive(st)) { st.busy = false; draw(); }
}
// 假伺服器把兩份畫面跟著回傳帶回來；接真的伺服器時改成聽 raceView/now 和 raceView/u/{uid}
function take(st, r) {
  if (typeof r.chips === "number") setChips(r.chips);
  if (r.mine) st.mine = r.mine;
  if (!r.view) return;
  if (st.view && (st.view.race !== r.view.race || st.view.step !== r.view.step)) { st.pick = false; st.sheet = null; st.ticked = 0; }
  st.view = r.view;
  for (const s of r.view.say || []) if (s.n > st.say.seen) { st.say.seen = s.n; st.say.queue.push(s); }
}

async function openRace() {
  if (R && alive(R)) return;
  const st = R = { m: null, view: null, mine: null, busy: false, unit: UNITS[1], sel: null, kind: "first", pick: false, sheet: null, track: null, host: h("div", { class: "race-host" }), say: { seen: 0, queue: [], now: null, until: 0 }, clock: 0 };
  st.m = seatsFrame("佩佩賽跑", "Hamachi 賭場佩佩賽跑", () => { clearInterval(st.clock); if (st.track) st.track.free(); if (R === st) R = null; });
  st.m.layer.querySelector(".nb-frame").classList.add("race-frame");
  st.clock = setInterval(() => tick(st), 500);
  draw(); act(st, { act: "look" });
  let track = null;
  const load = THREE["./race_3d.js"];
  if (load) try { track = await (await load()).makeRace({ host: st.host, caps: RACE_WHO.map(w => w[2]) }); } catch (e) { /* 立體的載不到就用平面的 */ }
  if (!alive(st)) { if (track) track.free(); return; }
  st.track = track || flatRace({ host: st.host });
  draw();
}
const left = v => Math.max(0, Math.ceil((v.until - Date.now()) / 1000));
function tick(st) {
  if (!alive(st) || !st.view) return;
  const v = st.view, n = left(v), el = st.m.surface.querySelector(".race-left");
  if (el) el.textContent = `${n} 秒`;
  const say = st.say;
  if (Date.now() >= say.until && (say.now || say.queue.length)) { say.now = say.queue.shift() || null; say.until = Date.now() + SAY_MS; sayLine(st); }
  if (v.step === "run") draw();
  if (!n && !st.busy && st.ticked !== v.step + v.race) { st.ticked = v.step + v.race; act(st, { act: "tick" }); }
}
function sayLine(st) {
  const el = st.m.surface.querySelector(".race-say"), s = st.say.now, w = s && st.view.who.find(x => x.uid === s.uid);
  if (el) el.textContent = s ? `${w ? w.name : "旅客"}：${s.text}` : "";
}

// ---------- 各塊 ----------
function faces(v) {
  const here = v.who.filter(w => !w.away), list = here.slice(0, FACES);
  return h("div", { class: "race-faces" }, list.map(w => h("div", { class: "race-who" + (w.uid === myId() ? " me" : "") }, faceOf(w), h("b", null, w.uid === myId() ? "你" : w.name))),
    here.length > FACES ? h("small", null, `還有 ${here.length - FACES} 位`) : null);
}
const oddsOf = (o, p) => (o && o[p] ? "×" + o[p] : "－");
// 下面壹排五隻。看馬：點了看能力；押：點了就押
function runner(st, p) {
  const v = st.view, mine = st.mine, betting = v.step === "bet";
  const got = mine.bets.filter(b => b.p === p && b.k === st.kind).reduce((a, b) => a + b.amt, 0);
  const why = betting && (v.full[st.kind][p] ? "全館這隻押滿了" : !v.odds[st.kind][p] ? "這隻現在不能押" : st.unit > mine.max[st.kind][p] ? "超過這場還能押的量" : st.unit > mine.chips ? "籌碼不夠" : "");
  const go = () => {
    if (!betting) { st.sel = p; st.pick = false; draw(); return; }
    if (why) { note(why, "bad"); return; }
    snd("coin"); act(st, { act: "bet", k: st.kind, p, amt: st.unit });
  };
  const label = `${nameOf(p)}佩佩，狀態${FORM[v.pepe[p].form]}` + (betting ? `，押${st.kind === "first" ? "第壹" : "前兩名"}賠 ${v.odds[st.kind][p]} 倍` : `，大概賠 ${v.was.first[p]} 倍`);
  return h("button", { type: "button", class: "race-pepe" + (!betting && st.sel === p ? " on" : "") + (got ? " mine" : ""), "aria-label": label, "aria-disabled": why ? "true" : null, "aria-pressed": betting ? null : String(st.sel === p), onClick: go },
    pepeArt(p), h("b", null, nameOf(p)),
    betting ? [h("s", null, oddsOf(v.was[st.kind], p)), h("strong", null, oddsOf(v.odds[st.kind], p)), h("i", null, got ? casNum(got) : " ")]
      : [h("small", null, FORM[v.pepe[p].form]), h("strong", null, oddsOf(v.was.first, p))],
    h("em", null, betting ? (v.full[st.kind][p] ? "滿了" : v.up === p ? "被加油" : " ") : `${v.cheered[p]} 票${mine.cheer === p ? "・你" : ""}`));
}
const pips = n => h("span", { class: "race-pips", role: "img", "aria-label": `${n} 點` }, [1, 2, 3, 4, 5].map(i => h("i", { class: i <= n ? "on" : null })));
const lastOf = last => (last.length ? last.join("、") + " 名" : "還沒跑過");
function ability(v, m, p) {
  const a = pepeOf(p), fan = m.fan[p];
  return [h("div", { class: "race-stats" }, ABILITY.map(([name, key]) => h("p", null, h("span", null, name), pips(a[key])))),
    h("p", { class: "race-more" }, `拿手：${a.good}・${STYLE[a.style]}`),
    h("p", { class: "race-more" }, `最近：${lastOf(v.pepe[p].last)}・你挺牠 ${fan.n} 場贏 ${fan.win}`)];
}
// 整場都能點開的能力表；跑和結算的時候看下一場
function sheet(st) {
  const v = st.view, next = st.sheet === "next", d = next ? v.next : v;
  return h("div", { class: "race-sheet", role: "dialog", "aria-label": next ? "下壹場" : "能力表" },
    h("p", { class: "race-sheet-head" }, h("b", null, next ? "下壹場" : "這壹場"), h("span", null, `${d.L} 格・${d.wax ? "剛打蠟（滑）" : "乾的"}`), btn("關掉", () => { st.sheet = null; draw(); }, "small")),
    h("table", null, h("thead", null, h("tr", null, h("th", null, ""), ABILITY.map(x => h("th", null, x[0])), h("th", null, "狀態"))),
      [0, 1, 2, 3, 4].map(p => h("tbody", null, h("tr", null, h("th", { rowspan: "2" }, pepeArt(p), h("span", null, nameOf(p))), ABILITY.map(x => h("td", null, String(pepeOf(p)[x[1]]))), h("td", null, FORM[d.pepe[p].form])),
        h("tr", null, h("td", { colspan: "5", class: "race-note" }, `拿手：${pepeOf(p).good}・最近：${lastOf(d.pepe[p].last)}`))))),
    h("p", null, "點數越多越強。賠率已經把能力算進去。"));
}
function card(st) {
  const v = st.view, m = st.mine, p = st.sel;
  if (p == null) return h("div", { class: "race-card empty" }, h("p", null, "點上面壹隻，看牠的能力表。"), h("p", null, "最多人加油的那隻多壹格：比較會贏，押中就拿得比較少。"));
  const full = k => v.things.some(t => t.p === p && t.d === k);
  if (st.pick) return h("div", { class: "race-card" }, h("p", null, `丟哪個抱枕到${nameOf(p)}佩佩的跑道？丟了就少壹個。`),
    h("div", { class: "race-row" }, m.pillows.filter(x => x.n > 0).map(x => btn(`${x.name}（${x.n}）`, () => { st.pick = false; act(st, { act: "throw", k: "pillow", p, key: x.key }); }, "small")), btn("不丟了", () => { st.pick = false; draw(); }, "small")));
  const has = m.pillows.some(x => x.n > 0);
  const threw = d => v.things.some(t => t.by === myId() && t.d === d); // 抱枕和香蕉皮分開算
  const toss = (label, off, why, go) => btn(label, () => (off ? note(why, "bad") : go()), "small" + (off ? " race-off" : ""), { "aria-disabled": off ? "true" : null });
  return h("div", { class: "race-card" }, ability(v, m, p),
    h("div", { class: "race-row" },
      btn(m.cheer === p ? "收回加油" : "幫牠加油", () => { snd("coin"); act(st, { act: "cheer", p: m.cheer === p ? null : p }); }, "small" + (m.cheer === p ? "" : " primary"), { disabled: st.busy ? true : null }),
      toss("丟抱枕", threw(1) || !has || full(1), threw(1) ? "這場丟過抱枕了" : !has ? "沒有抱枕（抱枕部做得出來）" : "這條跑道有抱枕了", () => { st.pick = true; draw(); }),
      toss("丟香蕉皮", threw(-1) || full(-1), threw(-1) ? "這場丟過香蕉皮了" : "這條跑道有香蕉皮了", () => act(st, { act: "throw", k: "banana", p }))));
}
function betPane(st) {
  const tab = (k, label) => h("button", { type: "button", class: "nb-tab" + (st.kind === k ? " on" : ""), "aria-pressed": String(st.kind === k), onClick: () => { st.kind = k; draw(); } }, label);
  return h("div", { class: "race-bet" }, h("div", { class: "race-kind", role: "group", "aria-label": "押哪壹種" }, tab("first", "第壹"), tab("two", "前兩名")),
    h("div", { class: "blackjack-chips", role: "group", "aria-label": "壹次押多少" }, UNITS.map(u => h("button", { type: "button", class: "blackjack-chip c" + CHIPS.find(x => x[0] === u)[1], "aria-pressed": String(st.unit === u), "aria-label": "壹次押 " + casNum(u), onClick: () => { st.unit = u; draw(); } }, h("span", null, casNum(u))))));
}
function ranking(st) {
  const v = st.view, mine = new Set(st.mine.bets.map(b => b.p));
  return h("ol", { class: "race-rank", "aria-label": "現在的名次" }, order(v).map((p, i) => h("li", { class: mine.has(p) ? "mine" : null }, h("span", null, String(i + 1)), pepeArt(p), h("b", null, nameOf(p)), mine.has(p) ? h("small", null, "你押的") : null)));
}
function result(st) {
  const v = st.view, o = v.run.order, n = st.mine.net;
  return h("div", { class: "race-end" },
    h("ol", { class: "race-podium" }, o.slice(0, 3).map((p, i) => h("li", null, h("span", null, `第 ${i + 1} 名`), pepeArt(p), h("b", null, nameOf(p))))),
    h("div", { class: "cas-result seats-result k-" + (n > 0 ? "win" : n < 0 ? "lose" : "push"), role: "status" }, h("b", null, n == null || !st.mine.bets.length ? "這場你沒押" : n > 0 ? "你贏了" : n < 0 ? "你輸了" : "不輸不贏"), n ? h("strong", null, (n > 0 ? "+" : "−") + casNum(Math.abs(n))) : null),
    h("p", { class: "race-next" }, `下壹場：${v.next.L} 格・${v.next.wax ? "剛打蠟（滑）" : "乾的"}`));
}
// 寬的電腦右欄
function sidePane(st) {
  const v = st.view, names = x => x.bets.map(b => `${nameOf(b.p)}${b.k === "first" ? "第壹" : "前兩名"} ${casNum(b.amt)}`).join("、");
  const cheerStep = v.step === "cheer", shown = v.step === "run" || v.step === "pay";
  return h("div", { class: "race-all" },
    v.step === "cheer" || v.step === "bet" ? [h("h3", null, "五隻的能力"), h("table", null,
      h("thead", null, h("tr", null, h("th", null, ""), ABILITY.map(a => h("th", null, a[0])), h("th", null, "狀態"), h("th", null, "賠率"))),
      h("tbody", null, [0, 1, 2, 3, 4].map(p => h("tr", null, h("th", null, nameOf(p)), ABILITY.map(a => h("td", null, String(pepeOf(p)[a[1]]))), h("td", null, FORM[v.pepe[p].form]), h("td", null, oddsOf((v.odds || v.was).first, p))))))] : null,
    h("h3", null, cheerStep ? "大家幫誰加油" : "大家押了什麼"),
    v.step === "bet" ? h("p", { class: "dim" }, "開跑的時候翻開。") : null,
    v.who.map(x => h("p", null, h("b", null, x.uid === myId() ? "你" : x.name), "　", cheerStep ? (x.cheer == null ? "還在看" : nameOf(x.cheer)) : shown || x.uid === myId() ? (x.bets.length ? names(x) : "沒押") : "")),
    h("h3", null, "怎麼玩"), h("ul", null, ["五隻同時跑，各壹條跑道，先衝線的贏。", "加油最多的那隻起跑多壹格。", "抱枕讓牠多跑壹格，香蕉皮讓牠少壹格。", "賠率已經把能力算進去，看懂能力長期也不會多賺。"].map(t => h("li", null, t))));
}
function draw() {
  const st = R;
  if (!st || !st.m || !st.m.layer.isConnected) return;
  const v = st.view, chips = typeof UI.chips === "number" ? UI.chips : null;
  st.m.setTop([chips == null ? null : h("span", { class: "cas-chips" }, icon("dice"), " 籌碼 ", h("b", null, casNum(chips))), btn("回賭場", () => st.m.close(), "small seats-leave")].filter(Boolean));
  if (!v || !st.mine) { if (!st.wait) { st.wait = markWait("正在畫跑道……"); st.m.surface.replaceChildren(st.wait); } return; }
  let E = st.el;
  if (!E) {
    const part = c => h("div", { class: c });
    E = st.el = { head: part("race-head"), faces: part("race-top"), say: h("p", { class: "race-say", role: "status" }), rank: part("race-live"), runs: part("race-runs"), bot: part("race-bottom"), side: part("race-side"), over: part("race-over") };
    E.root = h("div", { class: "race" }, E.head, E.faces, E.say, h("div", { class: "race-mid" }, st.host, E.rank), E.runs, E.bot, E.side, E.over);
  }
  if (!E.root.isConnected) { st.m.surface.replaceChildren(E.root); sayLine(st); }
  E.root.dataset.step = v.step;
  const [name, tip] = STEPS[v.step];
  swapKids(E.head, [keep(E.head.firstElementChild, h("p", null, h("b", null, name), h("span", { class: "race-left", role: "timer" }, `${left(v)} 秒`), h("span", null, `${v.L} 格・${v.wax ? "打蠟（滑）" : "乾的"}`))), keep(E.head.children[1], h("small", null, tip)), keep(E.head.children[2], btn(v.step === "run" || v.step === "pay" ? "看下壹場" : "能力表", () => { st.sheet = st.view.step === "run" || st.view.step === "pay" ? "next" : "now"; draw(); }, "small race-open"), [v.step])]);
  swapKids(E.over, st.sheet ? [keep(E.over.firstElementChild, sheet(st), [st.sheet, v.race])] : []);
  swapKids(E.faces, [keep(E.faces.firstElementChild, faces(v))]);
  if (st.track) { if (v.step === "run" && st.played !== v.race) { st.played = v.race; st.track.play(v); } else st.track.set(v); }
  swapKids(E.rank, v.step === "run" ? [keep(E.rank.firstElementChild, ranking(st))] : []);
  const pickable = v.step === "cheer" || v.step === "bet";
  swapKids(E.runs, pickable ? [0, 1, 2, 3, 4].map(p => keep(E.runs.children[p], runner(st, p), [st.kind, st.unit, st.busy, v.race, v.step, st.mine.chips])) : []);
  const bot = v.step === "cheer" ? card(st) : v.step === "bet" ? betPane(st) : v.step === "pay" ? result(st) : null;
  swapKids(E.bot, bot ? [keep(E.bot.firstElementChild, bot, [st.busy, st.sel, v.race])] : []);
  swapKids(E.side, [keep(E.side.firstElementChild, sidePane(st))]);
}

// ---------- 入口 ----------
if ((NUM.casino.race && NUM.casino.race.on) || DEV_ON) {
  ADDONS.casinoGame({ id: "race", name: "佩佩賽跑", ic: "star", pane: () => { setTimeout(() => openRace(), 0); return markWait("正在畫跑道……"); } });
  NET.on("logout", () => { if (R) R.m.close(); });
}
