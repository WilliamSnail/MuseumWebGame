// ================================================================
//  拚經濟小遊戲「追加預算」的畫面（決定 0200；規則 shared/casino/econ_card.js，伺服器 casino act econCard）
//  草案：.claude/交接/拚經濟小遊戲_介面草案_美術.md（美術統籌 12-18）。主角只有兩個：沒開拚時是三張卡，開拚後是關數的梯子和收手鈕。
//  數字都是伺服器算好的（econCard 檢視）；這裡只畫和演。跳字壹行壹行出來，籌碼、莊家等跳完才變。
//  12-24 重排（翊文：「拚的時候顯示的字詞似乎會被擋住」）：拚的時候整頁換成壹個舞台，不用捲：上面是街和現在這句話，中間是撥款和成功率，最下面是按鈕。
//  街是立體的（econ_town_3d.js）；沒有顯示卡、還沒載好，就只有關數的圓牌。
//  登記成 ADDONS.casinoEcon（ui_casino.js 的拚經濟頁籤叫它）；動畫只演壹次，沒有無限循環。演出中點畫面任何地方就跳過（pause、skip）。
// ================================================================
import { CAS_ECON } from "../../../../shared/casino/text.js";
import { casFill, casNum } from "../../../../shared/casino/core.js"; import { casEconArc } from "../../../../shared/casino/econ_card.js"; import { isoWeek } from "../../../../shared/story/core.js"; import { todayStr } from "../../../../shared/core/logic.js"; import { STORY_LIB } from "../../panels/ui_story.js";
import { ADDONS, setChips } from "../../core/ui_core.js"; import { btn, h, note, snd, sndFile } from "../../core/ui_dom.js";
import { gpuOk } from "../../fx/gl_ok.js"; import { solid3d } from "../../fx/gl_warm.js"; import { casinoAct, casinoRefresh, casinoState } from "./ui_casino.js";

const U = CAS_ECON.ui, BARS = { steady: 1, normal: 2, bold: 3 };
// 這個賭場階段的狀態：跳字、演出中、結束畫面、說明開著沒、尺展開沒
let E = null;
const st = () => { const S = casinoState(); if (!E || E.S !== S) E = { S, lines: [], playing: false, end: null, help: false, week: false, sinking: false, roll: null, pick: -1, was: null, topAt: 0, fast: false, wake: new Set() }; return E; };
const wan = n => casNum(n);
// 演出從哪個時間點開始：畫面中途重畫時，用負的 animationDelay 接著演，不會從頭再演壹次
const since = t0 => ({ animationDelay: -Math.max(0, Math.round(performance.now() - t0)) + "ms" });

function stamp(tier, name) {
  return h("span", { class: "ec-stamp t-" + tier, "aria-label": "風險 " + name }, h("b", null, name), h("i", { "aria-hidden": "true" }, "▮".repeat(BARS[tier] || 1)));
}
function bar(pct) {
  return h("span", { class: "ec-bar", role: "img", "aria-label": `成功率 ${pct}%` }, h("span", { style: { width: Math.max(0, Math.min(100, pct)) + "%" } }));
}
// 單張卡：整張都能點，右下另放「選這張」
function cardEl(c, can) {
  const go = () => { if (can) start(c.i); };
  const el = h("div", { class: "ec-card t-" + c.tier + (can ? "" : " off"), role: "button", tabindex: can ? "0" : "-1", "aria-disabled": can ? null : "true", onclick: go, onkeydown: e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } } },
    h("div", { class: "ec-head" }, stamp(c.tier, c.tierName), h("b", { class: "ec-title" }, c.title)),
    h("p", { class: "ec-line" }, c.line),
    c.perkText ? h("p", { class: "ec-perk" }, h("b", null, c.perkName), "：", c.perkText) : null,
    h("div", { class: "ec-meta" },
      h("span", null, U.pay, " ", h("b", null, wan(c.pend))),
      h("span", { class: "ec-odds" }, h("span", { class: "w1" }, U.odds1), U.odds, " ", h("b", null, c.odds + "%"), bar(c.odds)),
      c.marketName ? h("span", { class: "ec-mk" }, U.push, "：", c.marketName, c.marketPct ? h("small", { class: c.marketPct > 0 ? "up" : "down" }, " " + sgn(c.marketPct)) : null) : null,
      h("span", { class: "ec-pick" }, btn(U.pick, ev => { ev.stopPropagation(); go(); }, "primary", { disabled: can ? null : true }))));
  return el;
}
// 梯子：過了的實心打勾、現在的金圈、後面空心
function ladder(n, stage, sunk) {
  const out = [];
  for (let i = 1; i <= n; i++) {
    if (i > 1) out.push(h("span", { class: "ec-rung" + (i <= stage ? " on" : "") }));
    out.push(h("span", { class: "ec-dot" + (i < stage ? " ok" : i === stage ? " now" : "") + (sunk ? " out" : ""), style: sunk ? { animationDelay: (n - i) * 0.12 + "s" } : null }, h("b", null, i < stage ? "✓" : String(i)), h("small", null, "關")));
  }
  return h("div", { class: "ec-ladder", role: "img", "aria-label": casFill(U.stage, { n: stage }) }, out);
}
// 立體的街：進這個頁籤就先載，選卡的時候多半已經好了
const solid = solid3d("拚經濟", async () => { if (!gpuOk()) return null; const [x, m] = await Promise.all([import("./econ_town_3d.js"), import("../../fx/gl_mats.js")]); await m.matsReady(); await x.townWarm(); return x; });
const townOf = () => { const x = solid.now(); return x ? x.town() : null; };
const act3 = (name, ...a) => { const t = townOf(); return t && !document.hidden ? Promise.race([Promise.resolve(t[name](...a)), new Promise(ok => setTimeout(ok, 1800))]) : null; }; // 分頁在背景時畫面不走：不等它

// 舞台：從選好卡到回到卡片，都是這壹個畫面，只換裡面的字。正在拚的那張記在 e.was（還沒過第壹關、已經結束，伺服器都不再給 run）
function playEl(v, e) {
  const r = v.run, w = r || e.was || {}, busy = e.playing, x = e.end, stage = r ? r.stage : x ? w.stage || 0 : 0, sunk = e.sinking || !!(x && x.kind === "bust");
  const late = !!r && r.today === false, top = !!r && (late || r.stage >= v.stages), frozen = !!r && !top && !r.canMore, fx = top && e.topAt, t3 = townOf();
  const say = h("div", { class: "ec-say", role: "log", "aria-live": "polite", "aria-label": "拚經濟的過程" }, (e.lines.length ? e.lines.slice(-2) : [w.line || casFill(U.stage, { n: stage })]).map((l, i, a) => h("p", { class: i === a.length - 1 ? "last" : "" }, l)));
  const scene = h("div", { class: "ec-scene" + (t3 ? " gl" : "") + (e.sinking ? " sinking" : "") }, ladder(v.stages, stage, sunk));
  if (t3) { t3.host(scene); if (!busy) t3.set(stage, sunk); }
  const odds = e.roll ? null : r && !top ? r.nextOdds : null, no = [];
  if (x) no.push(endEl(e));
  else {
    no.push(h("div", { class: "ec-sums" }, h("p", { class: "ec-pend" }, h("span", null, r ? U.pend : U.pay), " ", h("b", null, wan(w.pend || 0))), r && !top ? h("p", { class: "ec-np" }, h("span", null, U.nextPay), " ", h("b", null, wan(r.nextPend))) : null));
    no.push(e.roll ? rollEl(e) : odds != null ? h("div", { class: "ec-roll still" }, h("span", { class: "ec-rlab" }, U.next), h("span", { class: "ec-rbar" }, h("span", { class: "ok", style: { width: odds + "%" } })), h("b", { class: "ec-rres" }, odds + "%")) : null);
    no.push(h("p", { class: "ec-risk" }, !r ? w.line || "" : late ? U.late : top ? U.top : frozen ? U.frozen : r.floor ? casFill(U.moreFloor, { x: r.mult, n: wan(r.floor) }) : casFill(U.moreRisk, { x: r.mult })));
    if (!busy && r && !top && !frozen && v.me && r.stage + 1 === v.me.deepAt && !v.me.deepToday) no.push(h("p", { class: "ec-snext" }, casFill(CAS_ECON.deepNext, { n: v.me.deepAt })));
    if (w.perkText && !late) no.push(h("p", { class: "ec-perk" }, w.perkText));
  }
  const acts = x ? [btn(U.back, () => { e.end = null; e.was = null; e.lines = []; e.fast = false; casinoRefresh(); }, "primary ec-back")]
    : [top || !r ? null : btn(U.more, more, "ec-more", { disabled: busy || frozen ? true : null }), busy && !e.fast ? btn(U.skip, () => skip(e), "ec-stop") : btn(busy ? U.busy : U.stop, stop, "primary ec-stop", { disabled: busy || !r ? true : null })];
  return h("section", { class: "cas-sec ec ec-play t-" + (w.tier || "normal") + (e.fast ? " ec-fast" : "") + (fx ? " topfx" : ""), style: fx ? since(e.topAt) : null },
    h("div", { class: "ec-head" }, w.tier ? stamp(w.tier, CAS_ECON.tiers[w.tier] || "") : null, h("b", { class: "ec-title" }, w.title || CAS_ECON.title), fx ? h("b", { class: "ec-topfx", style: since(e.topAt) }, U.topFx) : h("span", { class: "ec-left" }, v.left > 0 ? casFill(U.left, { n: v.left }) : U.done)),
    say, scene, h("div", { class: "ec-desk" }, no), h("div", { class: "ec-acts" }, acts));
}
function endEl(e) {
  const x = e.end;
  return h("div", { class: "ec-end k-" + x.kind },
    x.kind === "bust" ? h("p", { class: "ec-lost" }, h("s", null, wan(x.lost)), " ", h("small", null, U.sunk)) : null,
    x.kind === "bust" && x.world > 0 ? h("p", { class: "ec-world" }, casFill(U.world, { n: wan(x.world) })) : null, // 決定 0205：錢沒了，對世界的效果還在
    x.kind === "fail" ? h("p", { class: "ec-lost" }, U.failed) : null,
    x.kind === "stop" ? h("div", { class: "ec-seal", style: since(x.t0) }, h("small", null, U.seal), h("b", null, wan(x.amount))) : null); // 收手那句已經在跳字裡了，不重複
}
// 本週全館的尺：爛｜普通｜好，三角是現在的位置；人太少就是灰的「還在算」
// 擲成功率：指針從左掃到右再退回來，停在成功區（金）或失敗區（暗紅），0.9 秒、只演壹次
// 伺服器只回成功或失敗；指針停的位置是畫面挑的（落在對的那壹區），不是真的骰子點數
function rollEl(e) {
  const R = e.roll;
  if (!R) return null;
  const res = R.done ? (R.win ? U.rollOk : U.rollBad) : "";
  return h("div", { class: "ec-roll" + (R.done ? (R.win ? " done win" : " done lose") : ""), role: "img", "aria-label": casFill(U.rollLabel, { p: R.odds }) + (res ? "：" + res : "") },
    h("span", { class: "ec-rlab" }, casFill(U.rollLabel, { p: R.odds })),
    h("span", { class: "ec-rbar" }, h("span", { class: "ok", style: { width: R.odds + "%" } }),
      h("i", { class: "ec-needle", "aria-hidden": "true", style: R.done ? { left: R.pos + "%" } : Object.assign({ "--to": R.pos + "%" }, since(R.t0)) })),
    h("b", { class: "ec-rres" }, res));
}
// 數字往上跳：直接改那個元素的字，不重畫整個賭場；分頁在背景時 rAF 不跑，用計時器保底
// 跳過了就直接是最後的數字
async function countUp(e, sel, from, to, ms) {
  const el = document.querySelector(sel);
  if (!el || !(to > from) || e.fast) return;
  el.classList.add("ec-up");
  const t0 = performance.now();
  const step = t => { if (e.fast || !el.isConnected) return; const k = Math.min(1, (t - t0) / ms); el.textContent = wan(Math.round(from + (to - from) * (1 - (1 - k) ** 3))); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
  await pause(e, ms + 60);
  el.textContent = wan(to);
}
// 點壹下跳過（12-19）：演出中點畫面任何地方（或按 Esc；聽 click，手指滑動捲畫面不算），還在等的停頓都馬上結束，後面不再等、不再演
// 結果照舊是伺服器回的；跳過只省畫面。跳過後 .ec-fast 把這壹段的 CSS 動畫都關掉，直接是最後的樣子
function pause(e, ms) {
  if (e.fast) return Promise.resolve();
  return new Promise(ok => {
    const done = () => { clearTimeout(t); e.wake.delete(done); ok(); };
    const t = setTimeout(done, ms);
    e.wake.add(done);
  });
}
function skip(e) {
  if (!e.playing || e.fast) return;
  e.fast = true;
  [...e.wake].forEach(f => f());
  casinoRefresh();
}
// 追加成功：撥款旁邊浮出「×倍數」
function multPop(mult) {
  const el = document.querySelector(".ec-pend");
  if (el && mult) el.appendChild(h("span", { class: "ec-mult", "aria-hidden": "true" }, "×" + mult));
}

function weekEl(v, e) {
  const W = v.week, span = (W.good - W.bad) * 2, lo = W.bad - span / 4;
  const pos = W.ready ? Math.max(2, Math.min(98, ((W.idx - lo) / span) * 100)) : 50;
  const arc = casEconArc(((STORY_LIB.weeks[isoWeek(todayStr())] || {}).week), W.last); // 這週劇情照上週結果寫的那一行（沒寫就沒有）
  const box = h("div", { class: "ec-week" + (W.ready ? "" : " wait"), role: "button", tabindex: "0", "aria-expanded": e.week ? "true" : "false", onclick: () => { e.week = !e.week; casinoRefresh(); }, onkeydown: ev => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); e.week = !e.week; casinoRefresh(); } } },
    h("div", { class: "ec-wtop" }, h("b", null, U.week), h("small", null, W.last ? CAS_ECON.weekLast[W.last] : U.weekEnd)),
    h("div", { class: "ec-rule" },
      h("span", { class: "seg bad" }, CAS_ECON.weekBand.down), h("span", { class: "seg mid" }, CAS_ECON.weekBand.flat), h("span", { class: "seg good" }, CAS_ECON.weekBand.up),
      h("i", { class: "ec-tri", style: { left: pos + "%" }, "aria-hidden": "true" }, "▼")),
    h("p", { class: "ec-wnow" }, W.ready ? casFill(CAS_ECON.weekNow, { band: CAS_ECON.weekBand[W.band] }) : casFill(CAS_ECON.weekWait, { runs: Math.max(0, W.minRuns - W.n), ppl: Math.max(0, W.minPeople - W.people) })),
    arc ? h("p", { class: "ec-wnow ec-warc" }, arc) : null,
    e.week ? h("p", { class: "ec-wmore" }, `${casFill(CAS_ECON.weekNote, { n: wan(W.idx), good: wan(W.good), bad: wan(W.bad) })}（這週 ${W.n} 次、${W.people} 人）`) : null);
  return box;
}

function pane(o) {
  const S = casinoState(), e = st(), v = S && S.ecc;
  if (!v) return [o.sec(CAS_ECON.title, h("p", { class: "cas-note" }, "還沒拿到今天的卡。"))];
  if (!solid.now()) solid.ready().then(x => { if (x && casinoState() === S && document.querySelector(".ec-play")) casinoRefresh(); });
  if (e.playing || e.end || v.run) return [playEl(v, e)];
  const can = v.left > 0 && !S.busy;
  const head = h("div", { class: "ec-top" },
    h("h3", null, CAS_ECON.title),
    h("span", { class: "ec-left" }, v.left > 0 ? casFill(U.left, { n: v.left }) : U.done),
    btn(e.help ? U.helpHide : U.help, () => { e.help = !e.help; casinoRefresh(); }, "ec-help", { "aria-expanded": e.help ? "true" : "false" }));
  const help = e.help ? h("ul", { class: "ec-helptext" }, CAS_ECON.cardHelp.map(t => h("li", null, t))) : null;
  const me = v.me && v.me.best ? h("p", { class: "ec-me" }, casFill(CAS_ECON.meLine, { n: v.me.best }), v.me.streak > 1 ? "・" + casFill(CAS_ECON.meStreak, { n: v.me.streak }) : null) : null;
  const today = v.today ? h("p", { class: "ec-today" }, casFill(CAS_ECON.todayLine, v.today)) : null;
  return [
    h("section", { class: "cas-sec ec" }, head, help,
      h("div", { class: "ec-cardsh" }, h("b", null, U.cards), v.cards.some(c => c.stock) ? h("span", { class: "ec-tag", title: U.stockTip }, CAS_ECON.stockTag) : null),
      v.budgetPct > 0 && v.budgetPct < 100 ? h("p", { class: "ec-risk" }, casFill(CAS_ECON.tightNote, { p: v.budgetPct, b: wan(v.budget), t: wan(v.budgetLine) })) : null, // 決定 0202：館方預算吃緊
      h("div", { class: "ec-cards" + (v.left > 0 ? "" : " spent") }, v.cards.map(c => cardEl(c, can))),
      today, weekEl(v, e), outEl(v), me, o.houseLine()),
    o.reportEl(),
  ];
}

// ---------- 拚經濟推到外面（集團股基本價 %；shared/world/core.js 的 wmEconList）----------
const sgn = n => (n > 0 ? "+" : "−") + Math.abs(n) + "%";
function outEl(v) {
  if (!Array.isArray(v.outside)) return null;
  return h("div", { class: "ec-out" }, h("b", null, CAS_ECON.outTitle),
    v.outside.length ? [h("p", null, CAS_ECON.outLine, v.outside.map((x, i) => [i ? "、" : "", x.name, " ", h("span", { class: x.pct > 0 ? "up" : "down" }, sgn(x.pct))])), h("small", null, CAS_ECON.outNote)] : h("p", null, CAS_ECON.outNone));
}

// ---------- 動作 ----------
async function play(op, data) {
  const e = st(), S = casinoState();
  if (!S || e.playing || S.busy) return;
  e.playing = true; e.fast = false; e.lines = []; e.roll = null; e.topAt = 0; e.pick = op === "start" ? data.card : -1; e.end = null;
  const tap = () => skip(e), esc = ev => { if (ev.key === "Escape") skip(e); };
  document.addEventListener("click", tap, true); document.addEventListener("keydown", esc, true);
  const old = S.ecc, oldCard = old && op === "start" ? old.cards.find(c => c.i === data.card) : null;
  if (oldCard) e.was = { tier: oldCard.tier, title: oldCard.title, line: oldCard.line, pend: oldCard.pend, stage: 0, perkText: oldCard.perkText ? `${oldCard.perkName}：${oldCard.perkText}` : "" }; else if (old && old.run) e.was = Object.assign({}, old.run);
  const next = op === "start" ? 1 : old && old.run ? old.run.stage + 1 : 0; // 要蓋第幾棟
  { const t = townOf(); if (t && op === "start") t.set(0, false); }
  casinoRefresh();
  if (op === "start") snd("click");
  let r;
  try { r = await casinoAct("casino", Object.assign({ act: "econCard", op }, data), async res => {
    const x = res.econRes, chips = res.wallet && res.wallet.chips, did = x.op || op; // did：伺服器真的做了什麼。過了換日才按追加的，是把昨天那場收手（12-25）
    if (x.auto) e.lines.push(x.auto);
    const wasRun = old && old.run; // 演完才換成新的檢視：籌碼、撥款、關數先不爆雷（ui_casino.js 的 sync 也不會先換）
    if (wasRun) S.ecc = Object.assign({}, res.econCard, { run: Object.assign({}, wasRun) });
    const odds = did === "more" && wasRun ? wasRun.nextOdds : oldCard ? oldCard.odds : 0;
    if (odds > 0) await roll(e, S, odds, !!x.win, next);
    const built = odds > 0 && !e.fast ? (x.win ? act3("finish", next) : act3("drop", next)) : null; // 邊蓋邊跳字
    for (let i = 0; i < x.lines.length; i++) {
      if (casinoState() !== S) return;
      e.lines.push(x.lines[i]);
      if (e.fast) continue;
      snd("flip"); casinoRefresh();
      await pause(e, i < 2 ? 650 : 560);
    }
    if (casinoState() !== S) return;
    if (did === "more" && x.win && wasRun) { // 撥款往上跳，旁邊浮出倍數
      if (!e.fast) { multPop(wasRun.mult); snd("coin"); }
      await countUp(e, ".ec-pend b", wasRun.pend, x.pend, 650);
      await pause(e, 200);
      if (res.econCard && res.econCard.run && res.econCard.run.stage >= res.econCard.stages) { e.topAt = performance.now(); act3("cheer"); }
    }
    if (built && !e.fast) await built;
    e.roll = null;
    if (x.bust && !e.fast) {
      e.sinking = true; casinoRefresh(); sndFile("water-splash", 0.5); setTimeout(() => { if (!e.fast) sndFile("waves-short", 0.3); }, 900);
      act3("sink"); await pause(e, 1500);
      e.sinking = false;
    }
    S.ecc = res.econCard;
    if (Number.isFinite(chips)) setChips(chips);
    if (x.bust || (op === "start" && !x.win)) { e.end = { kind: x.bust ? "bust" : "fail", lost: x.lost, world: x.world }; snd(x.loot ? "coin" : "error"); }
    else if (did === "stop") e.end = { kind: "stop", amount: x.amount, t0: performance.now() };
    else if (e.topAt) snd("bell");
    else if (op === "start") snd("coin");
    if (did === "stop") { // 收手：蓋「撥款」章，數字從 0 跳上去
      casinoRefresh(); await pause(e, 260);
      if (!e.fast) { snd("stamp"); act3("cheer"); }
      await countUp(e, ".ec-seal b", 0, x.amount, 700); snd("coin");
    }
    if (x.rescued) { note("把莊家拚回來了！", "good"); snd("unlock"); }
    if (ADDONS.casinoCelebrate) ADDONS.casinoCelebrate(x.ach); // 賭場成就、每週收藏（ui_casino.js 的 celebrate）
  }); } finally { document.removeEventListener("click", tap, true); document.removeEventListener("keydown", esc, true); }
  e.playing = false; e.pick = -1; e.roll = null; e.sinking = false; e.wake.clear(); casinoRefresh();
  return r;
}
// 擲成功率的演出：先畫指針掃，0.9 秒後停住、亮出成功或失敗
async function roll(e, S, odds, win, next) {
  // 畫面的位置，不影響結果；三成停在邊界旁邊，演「差壹點」（好不好玩審查 12-19）
  const edge = Math.random() < 0.3, k = edge ? (win ? 0.88 : 0.08) + Math.random() * 0.06 : 0.2 + Math.random() * 0.6;
  e.roll = { odds, win, pos: Math.round(win ? odds * k : odds + (100 - odds) * k), t0: performance.now(), done: e.fast };
  casinoRefresh();
  if (!e.fast) { act3("build", next); snd("dice"); await pause(e, 900); }
  if (casinoState() !== S || !e.roll) return;
  e.roll.done = true; casinoRefresh(); snd(win ? "click" : "error");
  // 跳過了也讓成功／失敗亮 0.18 秒、響壹聲（好不好玩審查 12-19：跳過後結果還要有份量）
  await (e.fast ? new Promise(ok => setTimeout(ok, 180)) : pause(e, 300));
}
const start = card => play("start", { card });
const more = () => play("more", {});
const stop = () => play("stop", {});

ADDONS.casinoEcon = pane;
