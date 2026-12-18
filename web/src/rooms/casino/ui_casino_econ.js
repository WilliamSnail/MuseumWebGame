// ================================================================
//  拚經濟小遊戲「追加預算」的畫面（決定 0200；規則 shared/casino/econ_card.js，伺服器 casino act econCard）
//  草案：.claude/交接/拚經濟小遊戲_介面草案_美術.md（美術統籌 12-18）。主角只有兩個：沒開拚時是三張卡，開拚後是關數的梯子和收手鈕。
//  數字都是伺服器算好的（econCard 檢視）；這裡只畫和演。跳字壹行壹行出來，籌碼、莊家等跳完才變。
//  登記成 ADDONS.casinoEcon（ui_casino.js 的大禮包頁籤叫它）；動畫只演壹次，沒有無限循環。
// ================================================================
import { CAS_ECON } from "../../../../shared/casino/text.js";
import { casFill, casNum } from "../../../../shared/casino/core.js";
import { ADDONS, setChips } from "../../core/ui_core.js"; import { btn, h, note, snd, sndFile, wait } from "../../core/ui_dom.js";
import { casinoAct, casinoRefresh, casinoState } from "./ui_casino.js";

const U = CAS_ECON.ui, BARS = { steady: 1, normal: 2, bold: 3 };
// 這個賭場階段的狀態：跳字、演出中、結束畫面、說明開著沒、尺展開沒
let E = null;
const st = () => { const S = casinoState(); if (!E || E.S !== S) E = { S, lines: [], playing: false, end: null, help: false, week: false, sinking: false }; return E; };
const wan = n => casNum(n);

function stamp(tier, name) {
  return h("span", { class: "ec-stamp t-" + tier, "aria-label": "風險 " + name }, h("b", null, name), h("i", { "aria-hidden": "true" }, "▮".repeat(BARS[tier] || 1)));
}
function bar(pct) {
  return h("span", { class: "ec-bar", role: "img", "aria-label": `成功率 ${pct}%` }, h("span", { style: { width: Math.max(0, Math.min(100, pct)) + "%" } }));
}
// 單張卡：整張都能點，右下另放「選這張」
function cardEl(c, v, can) {
  const go = () => { if (can) start(c.i); };
  const el = h("div", { class: "ec-card t-" + c.tier + (can ? "" : " off"), role: "button", tabindex: can ? "0" : "-1", "aria-disabled": can ? null : "true", onclick: go, onkeydown: e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } } },
    h("div", { class: "ec-head" }, stamp(c.tier, c.tierName), h("b", { class: "ec-title" }, c.title)),
    h("p", { class: "ec-line" }, c.line),
    c.perkText ? h("p", { class: "ec-perk" }, h("b", null, c.perkName), "：", c.perkText) : null,
    h("div", { class: "ec-meta" },
      h("span", null, U.pay, " ", h("b", null, wan(c.pend))),
      h("span", { class: "ec-odds" }, h("span", { class: "w1" }, U.odds1), U.odds, " ", h("b", null, c.odds + "%"), bar(c.odds)),
      c.marketName ? h("span", { class: "ec-mk" }, U.push, "：", c.marketName, c.marketPct ? h("small", { class: c.marketPct > 0 ? "up" : "down" }, " " + sgn(c.marketPct)) : null) : null,
      h("span", { class: "ec-pick" }, btn(U.pick, e => { e.stopPropagation(); go(); }, "primary", { disabled: can ? null : true }))));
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
  return h("div", { class: "ec-run t-" + r.tier + (e.sinking ? " sinking" : "") },
    h("div", { class: "ec-head" }, stamp(r.tier, CAS_ECON.tiers[r.tier] || ""), h("b", { class: "ec-title" }, r.title)),
    ladder(v.stages, r.stage, e.sinking),
    h("p", { class: "ec-pend" }, U.pend, " ", h("b", null, wan(r.pend))),
    top ? h("p", { class: "ec-risk" }, U.top) : h("p", { class: "ec-next" }, U.next, " ", h("b", null, r.nextOdds + "%"), bar(r.nextOdds), h("span", { class: "ec-np" }, U.nextPay, " ", h("b", null, wan(r.nextPend)))),
    top ? null : h("p", { class: "ec-risk" }, frozen ? U.frozen : risk),
    !top && !frozen && v.me && r.stage + 1 === v.me.deepAt && !v.me.deepToday ? h("p", { class: "ec-snext" }, casFill(CAS_ECON.deepNext, { n: v.me.deepAt })) : null,
    r.perkText ? h("p", { class: "ec-perk" }, r.perkText) : null,
    h("div", { class: "ec-acts" },
      top ? null : btn(U.more, more, "ec-more", { disabled: busy || frozen ? true : null }),
      btn(busy ? U.busy : U.stop, stop, "primary ec-stop", { disabled: busy ? true : null })));
}
function endEl(e) {
  const x = e.end;
  return h("div", { class: "ec-end k-" + x.kind },
    x.kind === "bust" ? h("p", { class: "ec-lost" }, h("s", null, wan(x.lost)), " ", h("small", null, U.sunk)) : null,
    x.kind === "stop" ? h("p", { class: "ec-fin" }, casFill(CAS_ECON.cardStop, { n: wan(x.amount) })) : null, // 失敗的結尾那句已經在跳字裡了，不重複
    btn(U.back, () => { e.end = null; e.lines = []; casinoRefresh(); }, ""));
}
// 本週全館的尺：爛｜普通｜好，三角是現在的位置；人太少就是灰的「還在算」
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
    h("div", { class: "ec-cards" + (v.left > 0 ? "" : " spent") }, v.cards.map(c => cardEl(c, v, can))),
    say];
  const me = v.me && v.me.best ? h("p", { class: "ec-me" }, casFill(CAS_ECON.meLine, { n: v.me.best }), v.me.streak > 1 ? "・" + casFill(CAS_ECON.meStreak, { n: v.me.streak }) : null) : null;
  const today = v.today ? h("p", { class: "ec-today" }, casFill(CAS_ECON.todayLine, v.today)) : null;
  return [
    h("section", { class: "cas-sec ec" }, head, help, ...main, today, weekEl(v, e), outEl(v), me, o.houseLine()),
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
  e.playing = true; e.lines = []; casinoRefresh();
  const r = await casinoAct("casino", Object.assign({ act: "econCard", op }, data), async res => {
    const x = res.econRes, chips = res.wallet && res.wallet.chips;
    if (x.auto) e.lines.push(x.auto);
    const wasRun = S.ecc && S.ecc.run; // 演完才換成新的檢視：籌碼、撥款先不爆雷
    if (wasRun) S.ecc = Object.assign({}, res.econCard, { run: Object.assign({}, wasRun) });
    for (let i = 0; i < x.lines.length; i++) {
      if (casinoState() !== S) return;
      e.lines.push(x.lines[i]); snd("flip"); casinoRefresh();
      await wait(i < 2 ? 650 : 560);
    }
    if (x.bust) {
      e.sinking = true; casinoRefresh(); sndFile("water-splash", 0.5); setTimeout(() => sndFile("waves-short", 0.3), 900);
      await wait(1300);
      e.sinking = false;
    }
    S.ecc = res.econCard;
    if (Number.isFinite(chips)) setChips(chips);
    if (x.bust || (op === "start" && !x.win)) { e.end = { kind: x.bust ? "bust" : "fail", lost: x.lost }; snd(x.loot ? "coin" : "error"); }
    else if (op === "stop") { e.end = { kind: "stop", amount: x.amount }; snd("coin"); }
    else snd("coin");
    if (x.rescued) { note("把莊家拚回來了！", "good"); snd("unlock"); }
    if (ADDONS.casinoCelebrate) ADDONS.casinoCelebrate(x.ach); // 賭場成就、每週收藏（ui_casino.js 的 celebrate）
  });
  e.playing = false; casinoRefresh();
  return r;
}
const start = card => play("start", { card });
const more = () => play("more", {});
const stop = () => play("stop", {});

ADDONS.casinoEcon = pane;
