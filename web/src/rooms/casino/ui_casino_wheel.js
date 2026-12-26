// ================================================================
//  佩佩轉盤的畫面（決定 0150，翊文 11-21；規則 shared/casino/wheel.js，伺服器 casino act wheel）
//  25 格的盤：4 色 × 6 格＋1 個特別格（虹彩）。結果（落在哪壹格）由伺服器擲，畫面只演出來：盤轉到那壹格停下。
//  押法是壹張下注表（翊文 12-23：「這些介面好像有點太複雜」）：左邊顏色、上面稀有度，交叉的格子是兩個都中；特別格在最下面。也可以直接點盤上的壹格押單格。
//  滑鼠移到押法上，盤上會中的那幾格會亮；押了就壹直亮著。每種押法的機率、賠率、單筆上限都來自 sbInfo（ui_casino_sb.js）。
//  登記成賭場牌桌頁籤的第二個遊戲（ADDONS.casinoGame）；動畫是壹次性的（沒有無限循環）。
// ================================================================
import { casNum } from "../../../../shared/casino/core.js";
import { WHEEL_COLORS, WHEEL_DEF, WHEEL_RARITIES, WHEEL_SLOTS, WHEEL_SPECIAL } from "../../../../shared/casino/wheel.js";
import { ADDONS } from "../../core/ui_core.js"; import { UI, h, holdFor, snd, wait } from "../../core/ui_dom.js";
import { casinoAct, casinoGiver, casinoRefresh, casinoState } from "./ui_casino.js";
import { gpuOk } from "../../fx/gl_ok.js"; import { HOLD_MS, solid3d } from "../../fx/gl_warm.js";
import { gameIntro, howTo, onTable } from "./ui_casino_felt.js";
import { sbAdd, sbBar, sbInfoLoad, sbList, sbNew, sbOpt, sbPct, sbResult, sbShowResult } from "./ui_casino_sb.js";
import { markWait } from "./casino_mark.js";

const COLOR = { 紅: "#B8322A", 綠: "#2E7D4A", 黃: "#D9B21C", 黑: "#26221F", 虹彩: "#8A5AB8" };
const MARK = { 普通: "", 稀有: "◆", 超稀有: "◆◆", 傳說: "★", 特別: "✦" };
const NS = "http://www.w3.org/2000/svg";
const el = (tag, attrs, ...kids) => { const n = document.createElementNS(NS, tag); for (const k in attrs || {}) n.setAttribute(k, attrs[k]); kids.forEach(c => c && n.append(c)); return n; };
const N = WHEEL_SLOTS.length, STEP = 360 / N;

// 這個賭場階段（casinoState 的 S）的狀態：押的注、結果、盤轉了多少度（累加，不倒轉）
let W = null;
const state = () => {
  const S = casinoState();
  if (!W || W.S !== S) W = Object.assign(sbNew(), { S, rot: 0, svg: null, g: null, busy: false, hitSlot: null });
  return W;
};
// 盤：SVG 只做壹次，之後每次重畫都放同壹個節點（不然轉到壹半被換掉）
function wheelEl(st, info) {
  if (st.svg) return st.svg;
  const R = 150, r = 54, cx = 160, cy = 160;
  const pt = (a, rad) => [cx + rad * Math.sin((a * Math.PI) / 180), cy - rad * Math.cos((a * Math.PI) / 180)];
  const g = el("g", { class: "wh-rot" });
  WHEEL_SLOTS.forEach((s, i) => {
    const a0 = i * STEP, a1 = (i + 1) * STEP, [x0, y0] = pt(a0, R), [x1, y1] = pt(a1, R), [x2, y2] = pt(a1, r), [x3, y3] = pt(a0, r);
    const path = el("path", { d: `M${x0} ${y0} A${R} ${R} 0 0 1 ${x1} ${y1} L${x2} ${y2} A${r} ${r} 0 0 0 ${x3} ${y3} Z`, fill: COLOR[s.color], stroke: "#F3E3A8", "stroke-width": "1.5", class: "wh-cell", "data-i": String(i), role: "button", tabindex: "0", "aria-label": `第 ${i + 1} 格 ${s.color}${s.rar}` });
    const [tx, ty] = pt(a0 + STEP / 2, (R + r) / 2 + 12);
    const mark = el("text", { x: tx, y: ty, "text-anchor": "middle", "dominant-baseline": "middle", class: "wh-mark", transform: `rotate(${a0 + STEP / 2} ${tx} ${ty})` });
    mark.textContent = MARK[s.rar] || "";
    const [nx, ny] = pt(a0 + STEP / 2, R - 12);
    const num = el("text", { x: nx, y: ny, "text-anchor": "middle", "dominant-baseline": "middle", class: "wh-num", transform: `rotate(${a0 + STEP / 2} ${nx} ${ny})` });
    num.textContent = String(i + 1);
    g.append(path, mark, num);
  });
  const svg = el("svg", { viewBox: "0 0 320 320", class: "wh-svg", role: "group", "aria-label": "25 格轉盤" }, el("circle", { cx, cy, r: R + 6, fill: "none", stroke: "#7B5226", "stroke-width": "8" }), g,
    el("circle", { cx, cy, r: r - 4, fill: "#17432E", stroke: "#D6B25E", "stroke-width": "3" }), el("path", { d: "M160 4 L172 -8 L148 -8 Z", fill: "#F3E3A8", transform: "translate(0 14)", class: "wh-pointer" }));
  st.svg = svg; st.g = g;
  svg.addEventListener("click", e => { const c = e.target.closest && e.target.closest(".wh-cell"); if (c && !st.busy) { sbAdd(st, st.info || info, { id: "n:" + c.getAttribute("data-i"), max: ((st.info || info).types.find(t => t.id === "n:" + c.getAttribute("data-i")) || {}).max || 0 }); redraw(); } });
  return svg;
}
const redraw = () => casinoRefresh();
// 盤上哪幾格會中：押了的框起來（lit），正指著的亮起來（peek）
const wins = (id, i) => WHEEL_DEF.outcomes[i].hit(id);
const light = (st, cls, ids) => { if (st.g) st.g.querySelectorAll(".wh-cell").forEach((c, i) => c.classList.toggle(cls, ids.some(id => wins(id, i)))); };
// 立體的盤（casino_wheel_3d.js）：停著也是立體的。平面的盤留著、看不見，點格子靠它。還沒好先放同色的木盤（.gl-wait），等太久才給平面的
export const SLOTS3D = WHEEL_SLOTS.map(s => ({ color: COLOR[s.color], mark: MARK[s.rar] }));
const solid = solid3d("轉盤", async () => { if (!gpuOk()) return null; const [x, m] = await Promise.all([import("./casino_wheel_3d.js"), import("../../fx/gl_mats.js")]); await m.matsReady(); return x; }, x => x.wheelWarm(SLOTS3D));
let since = 0, late = 0;
function drawn() {
  const x = solid.now(), stage = document.querySelector(".wh-stage"), st = W;
  if (x) { clearTimeout(late); x.wheelDrawn(stage, stage && st && { svg: st.svg, slots: SLOTS3D, rot: st.rot, slot: st.hitSlot }); return; }
  if (!stage || !gpuOk()) { since = 0; return; }
  const left = (since = since || performance.now()) + HOLD_MS - performance.now(), flat = () => document.querySelectorAll(".wh-stage.gl-wait").forEach(s => s.classList.remove("gl", "gl-wait"));
  if (left > 0) { stage.classList.add("gl", "gl-wait"); clearTimeout(late); late = setTimeout(flat, left); }
  solid.ready().then(y => { if (!y) flat(); else if (!st.busy) drawn(); }); // 平面的已經在轉了：轉完重畫再換
}
onTable(drawn);
// 盤轉到那壹格：讓那壹格的中心停在最上面（指針的位置），多轉 4 圈
async function spinTo(st, slot) {
  const from = st.rot;
  st.rot += 360 * 4 + ((360 - ((st.rot % 360) + 360) % 360) % 360) - slot * STEP - STEP / 2;
  const g = st.g, stage = st.svg && st.svg.closest(".wh-stage");
  if (!g) return;
  const x = solid.now(), show = x && stage ? x.wheelSpin({ slot, from, to: st.rot, onHop: () => snd("click") }) : null;
  g.style.transition = show ? "none" : "transform 3.2s cubic-bezier(.12,.6,.18,1)";
  g.style.transformOrigin = "160px 160px";
  g.style.transform = `rotate(${st.rot}deg)`;
  snd("flip");
  if (!show) { await wait(3300); return; }
  UI.cleanup.push(show.end); stage.addEventListener("click", show.rush); // 點壹下快轉
  await Promise.race([show.done, holdFor(show.ms + 700)]); // 分頁在背景時畫面不走，時間到就往下
  show.end();
}
export function wheelPane() {
  const st = state(), S = casinoState(), w = S && S.w;
  gameIntro("wheel");
  const info = sbInfoLoad(S, redraw);
  if (!info) return markWait("翻開轉盤……");
  const wh = info.failed ? null : info.wheel;
  if (!wh || !wh.on) return h("p", { class: "nb-empty" }, wh && !wh.on ? "轉盤今天休息。" : "現在讀不到轉盤的資料。");
  st.info = wh;
  const types = wh.types, byId = id => types.find(t => t.id === id);
  const busy = st.busy || (S && S.busy);
  // 表上的壹格。name：表頭和特別格才寫字，中間的格子看左邊和上面就知道
  const at = (id, cls, name, mark) => {
    const t = byId(id); if (!t) return h("span", { class: "wh-none", "aria-hidden": "true" }); // 盤上沒有這種（例如紅色的傳說）
    const b = sbOpt(st, wh, t, { busy, onChange: redraw, cls: "wh-bet " + cls + (st.result && wins(id, st.result.outcome.slot) ? " won" : ""), face: [name ? h("b", null, name) : null, h("strong", null, mark ? h("i", null, mark) : null, "×" + t.mult), h("small", null, sbPct(t.p))] });
    b.addEventListener("pointerenter", () => light(st, "peek", [id])); b.addEventListener("pointerleave", () => light(st, "peek", [])); return b;
  };
  const singles = sbList(st).filter(x => x.id.startsWith("n:") && x.id !== "n:" + WHEEL_SPECIAL);
  const board = h("div", { class: "wh-board", role: "group", "aria-label": "下注表" },
    h("span", { class: "wh-corner", "aria-hidden": "true" }, "點壹格", h("br"), "就押"), WHEEL_RARITIES.map(r => at("r:" + r, "wh-top", r, MARK[r])),
    WHEEL_COLORS.map(c => [at("c:" + c, "wh-side wh-" + c, c), WHEEL_RARITIES.map(r => at("x:" + c + r, "wh-in wh-" + c))]),
    h("div", { class: "wh-more" }, at("n:" + WHEEL_SPECIAL, "wh-虹彩", "特別格", MARK["特別"]), singles.length ? singles.map(x => { const i = +x.id.slice(2); return at(x.id, "wh-" + WHEEL_SLOTS[i].color, `第 ${i + 1} 格`); }) : h("p", null, "押單格：點盤上的格子")));
  light(st, "lit", sbList(st).map(x => x.id)); light(st, "peek", []);
  // 轉完不清下注：下壹轉可以照押，要重押按「清掉」（Yuga 12-26）
  const go = async () => {
    if (st.busy) return;
    const bets = sbList(st);
    st.busy = true; st.result = null;
    const r = await casinoAct("wheel", { bets }, async r => { await spinTo(st, r.spin.outcome.slot); st.hitSlot = r.spin.outcome.slot; st.result = r.spin; snd(r.spin.net > 0 ? "coin" : "error"); st.busy = false; }); // 忙碌要在這裡先放掉：casinoAct 回來前會重畫壹次，還忙著的話押法會整排鎖住（12-23）
    st.busy = false;
    if (!r || !r.ok) redraw(); else sbShowResult(8);
  };
  const hit = st.result ? WHEEL_SLOTS[st.result.outcome.slot] : null;
  // 左：盤、籌碼和「轉！」；右：下注表、結果。窄的和很高的視窗照舊上下排（casino_bj.css 的 .wh-pane）
  return [h("div", { class: "wh-pane" }, h("div", { class: "wh-left" },
    h("div", { class: "wh-stage" }, wheelEl(st, wh),
      h("p", { class: "wh-say" + (hit ? " hit" : ""), role: "status" }, hit ? `停在第 ${st.result.outcome.slot + 1} 格：${hit.color}・${hit.rar}` : (casinoGiver() || {}).text || "點壹種押法，或直接點盤上的壹格押單格。")),
    sbBar(st, wh, { chips: w ? w.chips : 0, busy, onChange: redraw, go, goText: "轉！" })),
    h("div", { class: "wh-right" }, board, st.result ? sbResult(st.result, wh) : null)),
    howTo(["左邊是顏色，上面是稀有度。押「紅」是紅色都算中；押中間的格子，顏色和稀有度都要對才算中。", `25 格：4 色 × 6 格，外加 1 個特別格（虹彩，沒押它的全輸）。稀有度：◆＝稀有、◆◆＝超稀有、★＝傳說。`, `每種押法的「×」是贏了拿回幾倍（含本金），旁邊是中獎機率；平均每押 100 拿回 ${100 - Math.round(wh.edge * 100)}。`, `壹轉最多押 ${wh.maxBets} 種；總注最多 ${casNum(wh.top)}；任何結果最多贏 ${casNum(wh.maxWin)}。`, "轉完下注會留著，可以直接再轉；想重新押就按「清掉」。"]),
  ];
}
ADDONS.casinoGame({ id: "wheel", name: "轉盤", ic: "star", pane: wheelPane });
