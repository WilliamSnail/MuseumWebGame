// ================================================================
//  拚經濟小遊戲「追加預算」的畫面（決定 0200；規則 shared/casino/econ_card.js，伺服器 casino act econCard）
//  草案：.claude/交接/拚經濟小遊戲_介面草案_美術.md（美術統籌 12-18）。主角只有兩個：沒開拚時是三張卡，開拚後是關數的梯子和收手鈕。
//  數字都是伺服器算好的（econCard 檢視）；這裡只畫和演。跳字壹行壹行出來，籌碼、莊家等跳完才變。
//  登記成 ADDONS.casinoEcon（ui_casino.js 的大禮包頁籤叫它）；動畫只演壹次，沒有無限循環。演出中點畫面任何地方就跳過（pause、skip）。
// ================================================================
import { CAS_ECON } from "../../../../shared/casino/text.js";
import { casFill, casNum } from "../../../../shared/casino/core.js";
import { ADDONS, setChips } from "../../core/ui_core.js"; import { btn, h, note, snd, sndFile } from "../../core/ui_dom.js";
import { casinoAct, casinoRefresh, casinoState } from "./ui_casino.js";

const U = CAS_ECON.ui, BARS = { steady: 1, normal: 2, bold: 3 };
// 這個賭場階段的狀態：跳字、演出中、結束畫面、說明開著沒、尺展開沒
let E = null;
const st = () => { const S = casinoState(); if (!E || E.S !== S) E = { S, lines: [], playing: false, end: null, help: false, week: false, sinking: false, roll: null, pick: -1, topAt: 0, fast: false, wake: new Set() }; return E; };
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
function cardEl(c, v, can, pick, e) {
  const go = () => { if (can) start(c.i); };
  const el = h("div", { class: "ec-card t-" + c.tier + (can ? "" : " off") + (pick < 0 ? "" : pick === c.i ? " picked" : " dim"), role: "button", tabindex: can ? "0" : "-1", "aria-disabled": can ? null : "true", onclick: go, onkeydown: e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } } },
    h("div", { class: "ec-head" }, stamp(c.tier, c.tierName), h("b", { class: "ec-title" }, c.title)),
    h("p", { class: "ec-line" }, c.line),
    c.perkText ? h("p", { class: "ec-perk" }, h("b", null, c.perkName), "：", c.perkText) : null,
    h("div", { class: "ec-meta" },
      h("span", null, U.pay, " ", h("b", null, wan(c.pend))),
      h("span", { class: "ec-odds" }, h("span", { class: "w1" }, U.odds1), U.odds, " ", h("b", null, c.odds + "%"), bar(c.odds)),
      c.marketName ? h("span", { class: "ec-mk" }, U.push, "：", c.marketName, c.marketPct ? h("small", { class: c.marketPct > 0 ? "up" : "down" }, " " + sgn(c.marketPct)) : null) : null,
      h("span", { class: "ec-pick" }, pick === c.i && e.playing && !e.fast ? btn(U.skipShort, ev => { ev.stopPropagation(); skip(e); }, "primary") : btn(U.pick, ev => { ev.stopPropagation(); go(); }, "primary", { disabled: can ? null : true }))),
    pick === c.i ? rollEl(e) : null);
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
function runEl(v, e) {
  const r = v.run, busy = e.playing;
  const risk = r.floor ? casFill(U.moreFloor, { x: r.mult, n: wan(r.floor) }) : casFill(U.moreRisk, { x: r.mult });
  const top = r.stage >= v.stages, frozen = !top && !r.canMore;
  const fx = top && e.topAt;
  return h("div", { class: "ec-run t-" + r.tier + (e.sinking ? " sinking" : "") + (fx ? " topfx" : ""), style: fx ? since(e.topAt) : null },
    h("div", { class: "ec-head" }, stamp(r.tier, CAS_ECON.tiers[r.tier] || ""), h("b", { class: "ec-title" }, r.title), fx ? h("b", { class: "ec-topfx", style: since(e.topAt) }, U.topFx) : null),
    ladder(v.stages, r.stage, e.sinking),
    h("p", { class: "ec-pend" }, U.pend, " ", h("b", null, wan(r.pend))),
    e.roll ? rollEl(e) : top ? h("p", { class: "ec-risk" }, U.top) : h("p", { class: "ec-next" }, U.next, " ", h("b", null, r.nextOdds + "%"), bar(r.nextOdds), h("span", { class: "ec-np" }, U.nextPay, " ", h("b", null, wan(r.nextPend)))),
    top || e.roll ? null : h("p", { class: "ec-risk" }, frozen ? U.frozen : risk),
    !e.roll && !top && !frozen && v.me && r.stage + 1 === v.me.deepAt && !v.me.deepToday ? h("p", { class: "ec-snext" }, casFill(CAS_ECON.deepNext, { n: v.me.deepAt })) : null,
    r.perkText ? h("p", { class: "ec-perk" }, r.perkText) : null,
    h("div", { class: "ec-acts" },
      top ? null : btn(U.more, more, "ec-more", { disabled: busy || frozen ? true : null }),
      busy && !e.fast ? btn(U.skip, () => skip(e), "primary ec-stop") : btn(busy ? U.busy : U.stop, stop, "primary ec-stop", { disabled: busy ? true : null })));
}
function endEl(e) {
  const x = e.end;
  return h("div", { class: "ec-end k-" + x.kind },
    x.kind === "bust" ? h("p", { class: "ec-lost" }, h("s", null, wan(x.lost)), " ", h("small", null, U.sunk)) : null,
    x.kind === "bust" && x.world > 0 ? h("p", { class: "ec-world" }, casFill(U.world, { n: wan(x.world) })) : null, // 決定 0205：錢沒了，對世界的效果還在
    x.kind === "stop" ? h("div", { class: "ec-seal", style: since(x.t0) }, h("small", null, U.seal), h("b", null, wan(x.amount))) : null, // 收手、失敗的那句已經在跳字裡了，不重複
    btn(U.back, () => { e.end = null; e.lines = []; e.fast = false; casinoRefresh(); }, ""));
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
// 提示：演出中，選的那張卡的鈕、追加時的收手鈕都換成「點壹下跳過」（放在畫面下方會蓋到跳字）
// 追加成功：撥款旁邊浮出「×倍數」
function multPop(mult) {
  const el = document.querySelector(".ec-pend");
  if (el && mult) el.appendChild(h("span", { class: "ec-mult", "aria-hidden": "true" }, "×" + mult));
}

function weekEl(v, e) {
  const W = v.week, span = (W.good - W.bad) * 2, lo = W.bad - span / 4;
  const pos = W.ready ? Math.max(2, Math.min(98, ((W.idx - lo) / span) * 100)) : 50;
  const box = h("div", { class: "ec-week" + (W.ready ? "" : " wait"), role: "button", tabindex: "0", "aria-expanded": e.week ? "true" : "false", onclick: () => { e.week = !e.week; casinoRefresh(); }, onkeydown: ev => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); e.week = !e.week; casinoRefresh(); } } },
    h("div", { class: "ec-wtop" }, h("b", null, U.week), h("small", null, W.last ? CAS_ECON.weekLast[W.last] : U.weekEnd)),
    h("div", { class: "ec-rule" },
      h("span", { class: "seg bad" }, CAS_ECON.weekBand.down), h("span", { class: "seg mid" }, CAS_ECON.weekBand.flat), h("span", { class: "seg good" }, CAS_ECON.weekBand.up),
      h("i", { class: "ec-tri", style: { left: pos + "%" }, "aria-hidden": "true" }, "▼")),
    h("p", { class: "ec-wnow" }, W.ready ? casFill(CAS_ECON.weekNow, { band: CAS_ECON.weekBand[W.band] }) : casFill(CAS_ECON.weekWait, { runs: Math.max(0, W.minRuns - W.n), ppl: Math.max(0, W.minPeople - W.people) })),
    e.week ? h("p", { class: "ec-wmore" }, `${casFill(CAS_ECON.weekNote, { n: wan(W.idx), good: wan(W.good), bad: wan(W.bad) })}（這週 ${W.n} 次、${W.people} 人）`) : null);
  return box;
}

function pane(o) {
  const S = casinoState(), e = st(), v = S && S.ecc;
  if (!v) return [o.sec(CAS_ECON.title, h("p", { class: "cas-note" }, "還沒拿到今天的卡。"))];
  const can = v.left > 0 && !v.run && !e.playing && !e.end && !(S.busy);
  const say = e.lines.length ? h("div", { class: "cas-say ec-say", role: "log", "aria-live": "polite", "aria-label": "拚經濟的過程" }, e.lines.map((l, i) => h("p", { class: i === e.lines.length - 1 ? "last" : "" }, l))) : null;
  const head = h("div", { class: "ec-top" },
    h("h3", null, CAS_ECON.title),
    h("span", { class: "ec-left" }, v.left > 0 ? casFill(U.left, { n: v.left }) : U.done),
    btn(e.help ? U.helpHide : U.help, () => { e.help = !e.help; casinoRefresh(); }, "ec-help", { "aria-expanded": e.help ? "true" : "false" }));
  const help = e.help ? h("ul", { class: "ec-helptext" }, CAS_ECON.cardHelp.map(t => h("li", null, t))) : null;
  let main;
  if (e.end) main = [say, endEl(e)];
  else if (v.run) main = [runEl(v, e), say];
  else main = [
    h("div", { class: "ec-cardsh" }, h("b", null, U.cards), v.cards.some(c => c.stock) ? h("span", { class: "ec-tag", title: U.stockTip }, CAS_ECON.stockTag) : null),
    v.left > 0 ? null : h("p", { class: "ec-done" }, U.done),
    v.budgetPct > 0 && v.budgetPct < 100 ? h("p", { class: "ec-risk" }, casFill(CAS_ECON.tightNote, { p: v.budgetPct, b: wan(v.budget), t: wan(v.budgetLine) })) : null, // 決定 0202：館方預算吃緊
    h("div", { class: "ec-cards" + (v.left > 0 ? "" : " spent") }, v.cards.map(c => cardEl(c, v, can, e.playing ? e.pick : -1, e))),
    say];
  const me = v.me && v.me.best ? h("p", { class: "ec-me" }, casFill(CAS_ECON.meLine, { n: v.me.best }), v.me.streak > 1 ? "・" + casFill(CAS_ECON.meStreak, { n: v.me.streak }) : null) : null;
  const today = v.today ? h("p", { class: "ec-today" }, casFill(CAS_ECON.todayLine, v.today)) : null;
  return [
    h("section", { class: "cas-sec ec" + (e.fast ? " ec-fast" : "") }, head, help, ...main, today, weekEl(v, e), outEl(v), me, o.houseLine()),
    o.sec("Yuga Bot 日報", ...o.reportNodes()),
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
  e.playing = true; e.fast = false; e.lines = []; e.roll = null; e.topAt = 0; e.pick = op === "start" ? data.card : -1;
  const tap = () => skip(e), esc = ev => { if (ev.key === "Escape") skip(e); };
  document.addEventListener("click", tap, true); document.addEventListener("keydown", esc, true);
  casinoRefresh();
  if (op === "start") snd("click");
  const old = S.ecc, oldCard = old && op === "start" ? old.cards.find(c => c.i === data.card) : null;
  let r;
  try { r = await casinoAct("casino", Object.assign({ act: "econCard", op }, data), async res => {
    const x = res.econRes, chips = res.wallet && res.wallet.chips;
    if (x.auto) e.lines.push(x.auto);
    const wasRun = old && old.run; // 演完才換成新的檢視：籌碼、撥款、關數先不爆雷（ui_casino.js 的 sync 也不會先換）
    if (wasRun) S.ecc = Object.assign({}, res.econCard, { run: Object.assign({}, wasRun) });
    const odds = op === "more" && wasRun ? wasRun.nextOdds : oldCard ? oldCard.odds : 0;
    if (odds > 0) await roll(e, S, odds, !!x.win);
    for (let i = 0; i < x.lines.length; i++) {
      if (casinoState() !== S) return;
      e.lines.push(x.lines[i]);
      if (e.fast) continue;
      snd("flip"); casinoRefresh();
      await pause(e, i < 2 ? 650 : 560);
    }
    if (casinoState() !== S) return;
    if (op === "more" && x.win && wasRun) { // 撥款往上跳，旁邊浮出倍數
      if (!e.fast) { multPop(wasRun.mult); snd("coin"); }
      await countUp(e, ".ec-pend b", wasRun.pend, x.pend, 650);
      await pause(e, 200);
      if (res.econCard && res.econCard.run && res.econCard.run.stage >= res.econCard.stages) e.topAt = performance.now();
    }
    e.roll = null;
    if (x.bust && !e.fast) {
      e.sinking = true; casinoRefresh(); sndFile("water-splash", 0.5); setTimeout(() => { if (!e.fast) sndFile("waves-short", 0.3); }, 900);
      await pause(e, 1300);
      e.sinking = false;
    }
    S.ecc = res.econCard;
    if (Number.isFinite(chips)) setChips(chips);
    if (x.bust || (op === "start" && !x.win)) { e.end = { kind: x.bust ? "bust" : "fail", lost: x.lost, world: x.world }; snd(x.loot ? "coin" : "error"); }
    else if (op === "stop") e.end = { kind: "stop", amount: x.amount, t0: performance.now() };
    else if (e.topAt) snd("bell");
    else if (op === "start") snd("coin");
    if (op === "stop") { // 收手：蓋「撥款」章，數字從 0 跳上去
      casinoRefresh(); await pause(e, 260);
      if (!e.fast) snd("stamp");
      await countUp(e, ".ec-seal b", 0, x.amount, 700); snd("coin");
    }
    if (x.rescued) { note("把莊家拚回來了！", "good"); snd("unlock"); }
    if (ADDONS.casinoCelebrate) ADDONS.casinoCelebrate(x.ach); // 賭場成就、每週收藏（ui_casino.js 的 celebrate）
  }); } finally { document.removeEventListener("click", tap, true); document.removeEventListener("keydown", esc, true); }
  e.playing = false; e.pick = -1; e.roll = null; e.wake.clear(); casinoRefresh();
  return r;
}
// 擲成功率的演出：先畫指針掃，0.9 秒後停住、亮出成功或失敗
async function roll(e, S, odds, win) {
  // 畫面的位置，不影響結果；三成停在邊界旁邊，演「差壹點」（好不好玩審查 12-19）
  const edge = Math.random() < 0.3, k = edge ? (win ? 0.88 : 0.08) + Math.random() * 0.06 : 0.2 + Math.random() * 0.6;
  e.roll = { odds, win, pos: Math.round(win ? odds * k : odds + (100 - odds) * k), t0: performance.now(), done: e.fast };
  casinoRefresh();
  const el = document.querySelector(".ec-roll");
  if (el && el.scrollIntoView) el.scrollIntoView({ block: "center" });
  if (!e.fast) { snd("dice"); await pause(e, 900); }
  if (casinoState() !== S || !e.roll) return;
  e.roll.done = true; casinoRefresh(); snd(win ? "click" : "error");
  // 跳過了也讓成功／失敗亮 0.18 秒、響壹聲（好不好玩審查 12-19：跳過後結果還要有份量）
  await (e.fast ? new Promise(ok => setTimeout(ok, 180)) : pause(e, 300));
}
const start = card => play("start", { card });
const more = () => play("more", {});
const stop = () => play("stop", {});

ADDONS.casinoEcon = pane;
