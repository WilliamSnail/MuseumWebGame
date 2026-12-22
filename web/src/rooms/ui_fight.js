// ================================================================
//  打怪物的畫面（地下室改版，決定 0067、0068；規劃 docs/規劃/舊的/地下室改版規劃.md 第八節「一眼看得出要怎麼做」）
//  規則在 shared/cellar/fight.js、shared/coop/fight.js；伺服器在 functions/coop/core.js。這個檔只畫伺服器給的樣子，什麼都不算。
//  ui_coop.js 在 phase 是 "fight" 的時候叫 fightStage（上面的舞台）和 fightCard（下面的卡片）。
//  第八節的十條：最上面一行寫現在要做什麼；能按的有框有字；按之前就看得到結果；下一招是一句白話、指到誰；
//    壓力和理智用條；誰選好了、還剩幾秒一直看得到；結果寫得出為什麼；手機按鈕在下半部、夠大。
//  怪物的圖還沒生成（docs/素材/地下室素材清單.md）：先用程式畫的剪影。素材好了換 foeArt 就好。
// ================================================================
// @retired 舊的地下 到期 2027-01-31 地下重造（決定 0207）換掉的；NUM.ui.crate 改回 false 才走得到
import { NUM } from "../../../shared/core/config.js";
import { FIGHT_MOVES, FIGHT_ROLE_TEXT, fightTraitOf, fightTraitText } from "../../../shared/cellar/fight.js";
import { COOP } from "../../../shared/coop/base.js";
import { nowMs } from "../../../shared/core/logic.js";
import { diceWords, itemHTML } from "../core/ui_core.js"; import { btn, celebrateEl, h, snd, sndFile } from "../core/ui_dom.js";
import { FIGHT_SFX, fightSfxKey } from "../../../shared/game/fight_sfx.js";

const ACT_TEXT = { push: "推", see: "看穿", calm: "安撫", guard: "擋", flee: "逃跑", retreat: "撤退", point: "指出弱點", taunt: "引開", inspire: "鼓舞", share: "分膽", comfort: "安慰", reveal: "看清" };
// 合作的新行動圖示（素材 3-6，一條五格）、角色徽章（3-7，一條五格）
const TEAM_ICON = { taunt: 0, inspire: 1, share: 2, comfort: 3, reveal: 4 };
const ROLE_ICON = { tank: 0, support: 1, healer: 2, dps: 3, scout: 4 };
// 怪物個性的小圖示（素材 3-16，一條九格，順序跟 FIGHT_TRAIT_KINDS 一樣）
const TRAIT_ICON = { shell: 0, thick: 1, slippery: 2, stubborn: 3, grow: 4, steal: 5, mark: 6, veil: 7, blur: 8 };
const teamIcon = act => (act in TEAM_ICON ? h("span", { class: "fg-ico tm", style: { backgroundPosition: `${TEAM_ICON[act] * 25}% 0` }, "aria-hidden": "true" }) : null);
const roleBadge = r => h("span", { class: "fg-role", title: FIGHT_ROLE_TEXT[r] }, h("i", { style: { backgroundPosition: `${(ROLE_ICON[r] || 0) * 25}% 0` }, "aria-hidden": "true" }), FIGHT_ROLE_TEXT[r]);
const MOVE_TEXT = { cap: "棒球帽：擋下這壹招", crown: "皇冠：這壹下骰子最大", tentacle: "觸手帽：大力推（自己扣理智）", wizard: "巫師帽：大家的推都加", beanie: "毛帽：回壹點理智", rest: "躺平：回壹點理智", squat: "斯拉夫蹲：這回合不會倒", cheer: "比讚：下回合大家的推都加" };
// 招式按鈕的提示：限定帽子借用觸手帽的算法但不扣理智（決定 0085），不能照原本寫「自己扣理智」
const moveTip = (o, desc) => (o.move && o.ok ? (o.act === "tentacle" && o.noSan ? "大力推（自己不扣理智）" : (MOVE_TEXT[o.act] || "").split("：")[1] || desc(o)) : desc(o));
const INTENT_ICON = { hit: "撲", scare: "嚇", all: "全", grow: "多", veil: "？", blur: "？" };
const odds = n => (n >= 85 ? "幾乎壹定成" : n >= 65 ? "大概七成" : n >= 45 ? "大概壹半" : n >= 25 ? "大概三成" : "很難");

// 生好的圖（翊文 11-12，原圖 assets/cellar2/，tools/assets/cut_frames.py 切成一條）：
//   怪物一張三格：平常、出招、安靜下來（[格寬, 格高]）；特效一條 n 格；行動圖示一條六格
const FOE_ART = { f1a: [300, 284], f1b: [300, 270], f1g: [188, 300], f2a: [296, 295], f2b: [300, 256], f2g: [240, 300], f3a: [260, 300], f3b: [249, 300], f3g: [276, 300], f4a: [253, 300], f4b: [300, 300], f4g: [300, 300], f5a: [252, 300], f5b: [252, 300], f5g: [252, 300] };
const FX_ART = { push: 7, see: 6, san: 6, stamp: 6, calm: 6, guard: 6, brave: 12, grow: 6, flee: 6, phase: 8 }; // 格數要跟 fight.css 的 steps(N) 一樣
const ACT_ICON = { push: 0, see: 1, calm: 2, guard: 3, flee: 4, retreat: 5 };
// 招式圖示一條 16 格（原圖後面兩排是重複的，只用前 8 格）
const MOVE_ICON = { cap: 0, crown: 1, tentacle: 2, wizard: 3, beanie: 4, rest: 5, squat: 6, cheer: 7 };
export const moveIcon = mv => (mv in MOVE_ICON ? h("span", { class: "fg-ico mv", style: { backgroundPosition: `${(MOVE_ICON[mv] * 100 / 15).toFixed(3)}% 0` }, "aria-hidden": "true" }) : null);
export const actIcon = act => (act in ACT_ICON ? h("span", { class: "fg-ico", style: { backgroundPosition: `${ACT_ICON[act] * 20}% 0` }, "aria-hidden": "true" }) : null);
export const fightFx = (kind, cls = "") => (FX_ART[kind] ? h("div", { class: `fg-fx k-${kind} ${cls}`, style: { "--n": FX_ART[kind] }, "aria-hidden": "true" }) : null);
// 怪物：有圖的用圖（三個姿勢），還沒有圖的先畫壹塊蓋著布的剪影，兩點反光。第二階段布滑下來壹點
function foeSprite(f, lunge) {
  const a = FOE_ART[f.foe];
  if (!a) return h("div", { class: "fg-foe-art", html: foeArt(f) });
  return h("div", { class: "fg-foe-art", role: "img", "aria-label": "怪物" },
    h("div", { class: "fg-sprite" + (lunge ? " lunge" : ""), style: { backgroundImage: `url(/cellar_fight/foe-${f.foe}.webp)`, "--ar": (a[0] / a[1]).toFixed(3) } }));
}
function foeArt(f) {
  const dim = f.phase === 2 ? 0.55 : 0.82;
  return `<svg viewBox="0 0 200 200" role="img" aria-label="看不清楚的東西"><ellipse cx="100" cy="184" rx="62" ry="9" fill="rgba(0,0,0,.28)"/><path d="M38 182 C34 120 52 46 100 40 C148 46 166 120 162 182 C140 172 126 190 100 180 C74 190 60 172 38 182 Z" fill="rgba(34,26,40,${dim})" stroke="rgba(214,178,94,.55)" stroke-width="2"/><path d="M58 150 C70 132 78 160 92 140 M110 146 C120 128 132 158 144 138" fill="none" stroke="rgba(214,178,94,.25)" stroke-width="2"/><circle class="fg-eye" cx="84" cy="96" r="4" fill="#F6E6B4"/><circle class="fg-eye" cx="116" cy="96" r="4" fill="#F6E6B4"/></svg>`;
}
const nameOf = (v, id) => (id === "helper" ? "館方助手" : (v.members.find(m => m.id === id) || {}).name || "");

// ---------- 結算演出（docs/規劃/舊的/打怪演出規劃.md；翊文 11-12：「每回合的動畫，還有戰鬥結算以及動畫」「演完才開始倒數」） ----------
// 伺服器每回合給壹串事件（v.last.round.events）。這裡把它變成壹格壹格的步驟：誰在動、跳什麼數字、播什麼特效、壓力條變多少，
// 每 NUM.fight.replayStep 毫秒播壹格，最後停在回合小結（replayTail），播完才開放下壹回合（伺服器的期限也加了這段時間）。
// 畫面壹有人選就整個重畫：進度放在 RP（模組裡），重畫時照進度畫回來。
// 打完最後壹回合（v.fight 已經沒了）：fightHold(v) 給還在演的那壹份，ui_coop.js 先畫它，演完才換到下壹步。
const RP = { key: null, steps: [], i: -1, hp: 0, hpMax: 1, finished: true, summary: null, v: null, timer: null, round: null };
let lastFightV = null, redrawFn = null;
export const fightOnRedraw = fn => { redrawFn = fn; };
const redraw = () => { if (redrawFn) redrawFn(); };
const roundKey = v => {
  const r = v && v.last && v.last.round, foe = (v.fight && v.fight.foe) || (v.fightLast && v.fightLast.foe) || "";
  return r && r.events && r.events.length ? `${v.id || ""}:${foe}:${r.phaseBefore || r.phase}:${r.round}:${r.hp}` : null;
};
const reduceMotion = () => typeof document !== "undefined" && document.body.classList.contains("reduce-motion");
// 壹件事 → 壹格：who（亮起來的座位）、pops（跳出來的字，on ＝座位 id 或 "foe"）、fxs（特效）、dhp（壓力變多少）、lunge（怪物出招）
function stepOf(v, e) {
  const me = v.me, s = { who: e.id || null, pops: [], fxs: [], dhp: 0, lunge: false, line: lineOf(v, e), sfx: fightSfxKey(e) }; // sfx：這壹步的聲音（shared/game/fight_sfx.js）
  const pop = (on, text, cls) => s.pops.push({ on, text, cls });
  const fx = (kind, on) => s.fxs.push({ kind, on });
  if (e.t === "push") { fx("push", "foe"); pop("foe", `−${e.n}`, "dmg"); s.dhp = -e.n; if (e.san) pop(e.id, `理智 −${e.san}`, "hurt"); if (e.shell) pop(e.id, "殼擋掉壹些", "miss"); else if (e.thick) pop(e.id, `被擋掉 ${e.thick}`, "miss"); else if (e.inspired) pop(e.id, `鼓舞 +${e.inspired}`, "good"); }
  else if (e.t === "inspire") { pop(e.for, `鼓舞 +${e.n}`, "good"); }
  else if (e.t === "share") { fx("brave", e.for); pop(e.for, `膽量 +${e.n}`, "good"); }
  else if (e.t === "comfort") { fx("calm", e.for); pop(e.for, `理智 +${e.n}`, "good"); }
  else if (e.t === "reveal") { if (e.ok) { fx("see", "foe"); pop("foe", "看清了", "good"); } else pop(e.id, "還是看不清", "miss"); }
  else if (e.t === "green") { s.who = null; (e.ids || []).forEach(id => pop(id, `理智 +${e.n}`, "good")); }
  else if (e.t === "trait") {
    s.who = null;
    if (e.kind === "grow") { fx("grow", "foe"); pop("foe", `+${e.n}`, "up"); s.dhp = e.n; }
    else if (e.kind === "steal") { fx("flee", e.id); pop(e.id, `${(MOVE_TEXT[e.move] || e.move).split("：")[0]}被拿走了`, "hurt"); s.shake = [e.id]; }
    else if (e.kind === "mark") { fx("stamp", e.id); pop(e.id, `被記上帳（${e.left} 回合）`, "hurt"); }
    else if (e.kind === "markHit") { s.lunge = true; fx("san", e.id); pop(e.id, `記帳到期：理智 −${e.san}`, "hurt"); s.shake = [e.id]; }
    else if (e.kind === "unmark") { fx("calm", e.id); pop(e.id, "帳塗掉了", "good"); }
  }
  else if (e.t === "calm") { if (e.ok) { fx("calm", "foe"); pop("foe", `−${e.n}`, "dmg"); s.dhp = -e.n; } else pop(e.id, "沒用", "miss"); }
  else if (e.t === "see") { if (e.ok) { fx("see", "foe"); pop("foe", "弱點！", "good"); } else pop(e.id, "沒看出來", "miss"); }
  else if (e.t === "point") { fx("see", "foe"); pop("foe", "弱點！", "good"); }
  else if (e.t === "guard") { fx("guard", e.for || e.id); pop(e.for || e.id, "擋", "good"); }
  else if (e.t === "move") pop(e.id, (MOVE_TEXT[e.move] || e.move).split("：")[0] + (e.n ? ` +${e.n}` : ""), "good");
  else if (e.t === "auto") pop(e.id, "沒選：擋", "miss");
  else if (e.t === "retreat") pop(e.id, "撤回地面", "miss");
  else if (e.t === "ghost") pop(e.id, "倒了", "hurt");
  else if (e.t === "flee") { s.who = null; s.banner = e.ok ? "逃掉了！" : "沒逃掉"; if (e.ok) fx("flee", "foe"); }
  else if (e.t === "phase") { s.who = null; fx("phase", "foe"); s.banner = "第二階段"; s.setHp = e.hp; }
  else if (e.t === "win") { s.who = null; s.banner = "牠安靜下來了"; s.cel = "calm"; }
  else if (e.t === "over") { s.who = null; s.banner = e.over === "away" ? "牠自己走掉了" : e.over === "lose" ? "大家都倒了" : null; }
  else if (e.t === "foe") {
    s.who = null; s.lunge = !e.cancel;
    if (e.cancel) { fx("calm", "foe"); pop("foe", "沒出手", "good"); }
    else if (e.kind === "grow") { fx("grow", "foe"); pop("foe", `+${e.n}`, "up"); s.dhp = e.n; }
    else {
      const hits = e.kind === "all" ? (e.hits || []).map(x => ({ id: x.id, san: x.san, blocked: x.blocked })) : [{ id: e.blocked || e.hit, san: e.san, blocked: e.blocked, miss: e.miss || e.dodge, down: e.down, scare: e.kind === "scare" }];
      hits.forEach(x => {
        if (!x.id) return;
        if (x.blocked) { fx("guard", x.id); pop(x.id, "擋下了", "good"); }
        else if (x.miss) pop(x.id, "躲開了", "good");
        else if (x.san) { if (x.id === me) fx("san", x.id); pop(x.id, `理智 −${x.san}`, "hurt"); }
        else if (x.scare || e.kind === "all") { if (x.id === me) fx("brave", x.id); pop(x.id, "膽量擋住了", "good"); }
        else if (x.down) pop(x.id, "壹隻倒下", "hurt");
        else pop(x.id, "沒事", "good");
        s.shake = (s.shake || []).concat(x.id);
      });
    }
  }
  return s;
}
// 回合小結：壓力 −X（誰推了多少）／你：理智變多少
function summaryOf(v, r) {
  const by = {}; let down = 0, up = 0, mine = 0;
  r.events.forEach(e => {
    if ((e.t === "push" || (e.t === "calm" && e.ok)) && e.n) { by[e.id] = (by[e.id] || 0) + e.n; down += e.n; if (e.t === "push" && e.san && e.id === v.me) mine += e.san; }
    if (e.t === "foe" && !e.cancel) {
      if (e.kind === "grow") up += e.n || 0;
      if (e.hit === v.me && e.san) mine += e.san;
      (e.hits || []).forEach(x => { if (x.id === v.me && x.san) mine += x.san; });
    }
  });
  const who = Object.keys(by).map(id => `${nameOf(v, id)} −${by[id]}`).join("、");
  return `這回合：壓力 −${down}${who ? `（${who}）` : ""}${up ? `，牠又多了 +${up}` : ""}／你：${mine ? `理智 −${mine}` : "理智沒少"}`;
}
// 每次畫之前叫：有新的一回合就開始演（重新整理、斷線回來時，那一回合早就演完的就不重播）
export function fightReplaySync(v) {
  if (v && v.fight) lastFightV = v;
  const key = roundKey(v);
  if (!key || key === RP.key) { beatSync(v); return; }
  const r = v.last.round;
  if (RP.timer) clearTimeout(RP.timer);
  Object.assign(RP, { key, round: r, steps: r.events.map(e => stepOf(v, e)).filter(s => s.line || s.banner), i: -1, hp: r.hpBefore != null ? r.hpBefore : r.hp, hpMax: r.hpMaxBefore || r.hpMax, finished: false, summary: summaryOf(v, r), v: v.fight ? null : lastFightV, timer: null });
  const late = v.deadline && v.fight && nowMs() > v.deadline - COOP.fightMs; // 演出的時間早就過了（斷線回來）
  if (reduceMotion() || late || !RP.steps.length) { fightReplaySkip(false); return; }
  const tick = () => {
    RP.i++;
    const s = RP.steps[RP.i];
    if (s) {
      if (s.setHp != null) { RP.hp = s.setHp; RP.hpMax = s.setHp; } else RP.hp = Math.max(0, Math.min(RP.hpMax, RP.hp + s.dhp));
      const fs = s.sfx && !s.lunge ? FIGHT_SFX[s.sfx] : null; // 這壹步有專屬的聲音（11-16）就用它，不然照舊
      if (fs && fs.file) sndFile(fs.file, fs.g || 0.4); else if (fs && fs.snd) snd(fs.snd); else snd(s.lunge ? "hurt" : s.dhp < 0 ? "click" : "tick");
      RP.timer = setTimeout(tick, NUM.fight.replayStep);
    } else { RP.timer = setTimeout(() => { RP.finished = true; RP.timer = null; if (lastFightV) beatSync(lastFightV); redraw(); }, NUM.fight.replayTail); }
    redraw();
  };
  RP.timer = setTimeout(tick, 300);
}

// ---------- 每壹步的節奏（規劃第七節；翊文 11-12：「要讓玩家知道每個步驟要開始了，不是瞬間就切換了」） ----------
// 回合軌道：① 牠亮招 → ② 你們選（選好了蓋「鎖定」）→ ③ 結算。
// 新的壹招出來的時候先演 REVEAL_MS（木牌掉下來、紅線指到要被打的人、座位閃紅、低沉的鼓），演完按鈕才從底下滑上來。
// 進度放在 BEAT（模組裡），畫面重畫時照進度畫回來。重新整理、斷線回來時，那壹招早就亮過了就不重演
const REVEAL_MS = 1200;
const BEAT = { key: null, until: 0, entered: null, timer: null };
const intentKey = v => (v && v.fight ? `${v.id || ""}:${v.fight.foe}:${v.fight.phase}:${v.fight.round}` : null);
function beatSync(v) {
  const k = intentKey(v);
  if (!k || replaying(v) || k === BEAT.key) return;
  BEAT.key = k; BEAT.until = 0;
  if (BEAT.timer) { clearTimeout(BEAT.timer); BEAT.timer = null; }
  const started = v.deadline ? v.deadline - COOP.fightMs : 0; // 這壹回合開始倒數的時間
  if (reduceMotion() || (started && nowMs() > started + 4000)) { BEAT.entered = k; return; }
  BEAT.until = nowMs() + REVEAL_MS;
  snd("drum");
  BEAT.timer = setTimeout(() => { BEAT.timer = null; redraw(); }, REVEAL_MS);
}
const revealing = v => intentKey(v) === BEAT.key && nowMs() < BEAT.until;
// 現在在第幾步：1 亮招、2 選、3 結算
const stepOf3 = v => (replaying(v) ? 3 : revealing(v) ? 1 : 2);
const TRACK = ["牠亮招", "你們選", "結算"], TRACK_NO = ["①", "②", "③"];
function fightTrack(step, text) {
  return h("span", { class: "fg-track", role: "status" }, TRACK.map((t, i) => h("span", { class: "fg-tk" + (i + 1 === step ? " on" : i + 1 < step ? " done" : ""), title: `${TRACK_NO[i]} ${t}` },
    h("i", null, TRACK_NO[i]), i + 1 === step ? h("b", null, text || t) : h("small", null, t))));
}
// 下壹招會打到誰、可能扣多少（fightView.risk，伺服器給的；看不清楚就沒有）
function riskText(fv, seatId) {
  const r = fv.risk;
  if (!r || !(r.to === seatId || r.kind === "all")) return null;
  if (r.kind === "hit") return "可能壹隻佩佩倒下";
  if (r.san) return `可能理智 −${diceWords(r.san)}`;
  return r.kind === "scare" || r.kind === "all" ? "要扣理智" : null;
}
// 紅線：從怪物拉到要被打的人（畫好之後量位置再畫；舞台重畫就重量）
function drawAim(st) {
  if (!st.isConnected) return;
  st.querySelectorAll(".fg-aim").forEach(x => x.remove());
  const foe = st.querySelector(".fg-foe-box"), seats = [...st.querySelectorAll(".fg-seat.aimed")];
  if (!foe || !seats.length) return;
  const R = st.getBoundingClientRect(), a = foe.getBoundingClientRect(), NS = "http://www.w3.org/2000/svg";
  if (!R.width || !a.width) return;
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "fg-aim"); svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("viewBox", `0 0 ${R.width} ${R.height}`);
  const x0 = a.left + a.width / 2 - R.left, y0 = a.top + a.height * 0.7 - R.top;
  seats.forEach(s => {
    const b = s.getBoundingClientRect(), x1 = b.left + b.width / 2 - R.left, y1 = (b.top > a.bottom ? b.top : b.top + b.height / 2) - R.top;
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", `M${x0.toFixed(1)},${y0.toFixed(1)} Q${((x0 + x1) / 2).toFixed(1)},${(Math.min(y0, y1) - 10).toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`);
    svg.append(p);
  });
  st.append(svg);
}
// 跳過：直接到小結（again ＝要不要重畫）
export function fightReplaySkip(again = true) {
  if (RP.timer) clearTimeout(RP.timer);
  RP.timer = null; RP.i = RP.steps.length; RP.finished = true;
  if (RP.round) { RP.hp = RP.round.hp; RP.hpMax = RP.round.hpMax; }
  if (again) redraw();
}
const replaying = v => !RP.finished && RP.key === roundKey(v);
// 打完最後一回合、還在演：給演出用的那一份（最後一回合開始時的樣子＋這一回合的事件）
export function fightHold(v) {
  if (!v || v.fight || !replaying(v) || !RP.v) return null;
  return Object.assign({}, RP.v, { last: v.last, fightLast: v.fightLast, members: v.members });
}


// 舞台：怪物、下壹招的牌子、壓力條、每個人的座位（誰選好了）。mine ＝我這回合剛選的（畫面先記著的）
export function fightStage(v, mine = null) {
  const f = v.fight, fv = v.fightView || {};
  const waiting = (fv.waiting || []).filter(id => !(mine && id === v.me)); // 自己按了就馬上算選好（不用等伺服器回來）
  const it = f.intent || {};
  // 結算演出（RP）：現在演到哪壹格；那壹格的特效、跳出來的字、亮起來的座位
  const play = replaying(v), cur = play ? RP.steps[RP.i] || null : null, rev = !play && revealing(v);
  const fxOn = on => (cur ? cur.fxs.filter(x => x.on === on).map(x => fightFx(x.kind, on === "foe" ? "" : "on-seat")) : []);
  const popOn = on => (cur ? cur.pops.filter(x => x.on === on).map(x => h("span", { class: "fg-pop " + x.cls }, x.text)) : []);
  const hpNow = play ? RP.hp : f.hp, hpMaxNow = play ? RP.hpMax : f.hpMax;
  const pct = Math.max(0, Math.min(100, Math.round(hpNow / Math.max(1, hpMaxNow) * 100)));
  const myPush = play ? null : (fv.options || []).find(o => o.act === "push");
  const cut = myPush ? Math.max(0, Math.round((f.hp - myPush.lo) / Math.max(1, f.hpMax) * 100)) : pct; // 你推了大概會扣到哪（淡色預告）
  const seats = f.seats.map(s => h("div", { class: "fg-seat" + (s.id === v.me ? " me" : "") + (s.ghost ? " ghost" : "") + (s.out ? " gone" : "") + (!play && it.to === s.id ? " aimed" : "") + (cur && cur.who === s.id ? " acting" : "") + (cur && (cur.shake || []).includes(s.id) ? " shake" : "") },
    ...fxOn(s.id), ...popOn(s.id),
    !play && riskText(fv, s.id) ? h("span", { class: "fg-risk" }, riskText(fv, s.id)) : null,
    h("b", { class: "fg-who" }, s.helper ? "館方助手" : nameOf(v, s.id) + (s.id === v.me ? "（你）" : ""),
      s.helper || play ? null : h("i", { class: "fg-ok" + (waiting.includes(s.id) ? "" : " on") }, s.out ? "走了" : s.ghost ? "倒了" : waiting.includes(s.id) ? "在想…" : "選好了")),
    !s.helper && (s.roles || []).length ? h("div", { class: "fg-roles" }, h("small", null, "適合"), s.roles.map(roleBadge)) : null,
    f.mark && f.mark.id === s.id ? h("span", { class: "fg-mark" }, `被記上帳：${f.mark.left} 回合後`) : null,
    h("div", { class: "fg-pepes" }, s.pepes.map(p => h("div", { class: "fg-pepe" + (p.down ? " down" : "") + (p.beat ? " beat" : ""), title: p.down ? "倒下了（受傷）" : `強度 ${p.power}${p.beat ? "（心情剋牠）" : ""}` },
      h("div", { class: "fg-art", html: itemHTML({ kind: "pepe", key: p.key, pick: p.pick, perfect: p.perfect }) }), h("small", null, p.down ? "受傷" : `強度 ${p.power}${p.beat ? "・剋牠" : ""}`))))));
  const trait = fightTraitText(fightTraitOf(f)), traitKind = (fightTraitOf(f) || {}).kind;
  const focusFoe = !!(cur && (cur.lunge || cur.fxs.some(x => x.on === "foe")));
  const st = h("div", { class: "fg-stage fl" + v.floor + (f.phase === 2 ? " p2" : "") + (play ? " replay" : "") + (rev ? " reveal" : "") + (cur && cur.who ? " has-actor" : "") + (focusFoe ? " focus-foe" : "") },
    cur && cur.banner ? h("div", { class: "fg-banner", role: "status" }, cur.banner) : null,
    cur && cur.cel ? celebrateEl(cur.cel) : null,
    h("div", { class: "fg-foe" },
      play ? h("div", { class: "fg-intent k-none", role: "status" }, h("i", null, "結"), h("span", null, h("b", null, "結算中"))) : h("div", { class: "fg-intent k-" + (it.kind || "none"), role: "status" }, h("i", null, INTENT_ICON[it.kind] || "？"), h("span", null, "下壹招：", h("b", null, fv.intent || "……"))),
      h("div", { class: "fg-foe-box" }, foeSprite(f, !!(cur && cur.lunge)), ...fxOn("foe"), ...popOn("foe")),
      h("h3", { class: "fg-name" }, fv.name || "？", f.boss ? h("small", null, f.phase === 2 ? "　第二階段" : "　守門") : h("small", null, `　等級 ${f.rank || 1}`)),
      trait ? h("p", { class: "fg-trait", title: trait.text }, traitKind in TRAIT_ICON ? h("span", { class: "fg-ticon", style: { backgroundPosition: `${TRAIT_ICON[traitKind] * 12.5}% 0` }, "aria-hidden": "true" }) : null, h("b", null, `個性：${trait.name}`), h("small", null, `　${trait.text}`)) : null,
      h("div", { class: "fg-bar", role: "img", "aria-label": `壓力 ${hpNow}／${hpMaxNow}` }, h("i", { class: "cut", style: { width: pct + "%" } }), h("i", { class: "now", style: { width: cut + "%" } }), h("span", null, `壓力 ${hpNow}／${hpMaxNow}`)),
      f.weak ? h("p", { class: "fg-flag" }, `弱點找到了：推 ×${NUM.fight.weakMult}`) : null),
    h("div", { class: "fg-seats" }, seats));
  if (!play && typeof requestAnimationFrame === "function") requestAnimationFrame(() => drawAim(st));
  return st;
}

// 上壹回合發生了什麼：壹行壹件事，寫得出為什麼
function roundLines(v, r) { return r && r.events ? r.events.map(e => lineOf(v, e)).filter(Boolean) : []; }
function lineOf(v, e) {
  const n = id => nameOf(v, id);
  {
    if (e.t === "auto") return `${n(e.id)} 沒選，當成擋`;
    if (e.t === "retreat") return `${n(e.id)} 撤回地面`;
    if (e.t === "flee") return !e.enough ? "想逃的人不到壹半，沒逃" : e.ok ? "逃掉了" : `沒逃掉（擲 ${e.roll}，要 ${e.target} 以下）`;
    if (e.t === "point") return `${n(e.id)} 指出了弱點`;
    if (e.t === "move") return `${n(e.id)} 用了${(MOVE_TEXT[e.move] || e.move).split("：")[0]}${e.n ? `（${e.move === "rest" || e.move === "beanie" ? "理智 +" : "+"}${e.n}）` : ""}`;
    if (e.t === "see") return `${n(e.id)} 看穿（${e.skill}，擲 ${e.roll}，要 ${e.target} 以下）：${e.ok ? "找到弱點" : "沒看出來"}`;
    if (e.t === "calm") return `${n(e.id)} 安撫（擲 ${e.roll}，要 ${e.target} 以下）：${e.ok ? `牠靜了壹點，壓力 −${e.n}` : "沒用"}`;
    if (e.t === "guard") return e.for && e.for !== e.id ? `${n(e.id)} 擋在 ${n(e.for)} 前面` : `${n(e.id)} 擋著`;
    if (e.t === "inspire") return `${n(e.id)} 鼓舞 ${n(e.for)}：這回合推 +${e.n}`;
    if (e.t === "share") return `${n(e.id)} 把膽量分給 ${n(e.for)}：+${e.n}`;
    if (e.t === "comfort") return `${n(e.id)} 安慰 ${n(e.for)}：理智 +${e.n}`;
    if (e.t === "reveal") return `${n(e.id)} 看清（偵查，擲 ${e.roll}，要 ${e.target} 以下）：${e.ok ? "看清楚牠要做什麼了" : "還是看不清"}`;
    if (e.t === "green") return `綠色的佩佩讓 ${(e.ids || []).map(n).join("、")} 理智 +${e.n}`;
    if (e.t === "trait") {
      if (e.kind === "grow") return `牠自己又多了壹點：壓力 +${e.n}`;
      if (e.kind === "steal") return `牠把 ${n(e.id)} 的${(MOVE_TEXT[e.move] || e.move).split("：")[0]}拿走了`;
      if (e.kind === "mark") return `牠把 ${n(e.id)} 寫進帳裡：${e.left} 回合後會重重打他（安撫成功可以塗掉）`;
      if (e.kind === "markHit") return `記帳到期：${n(e.id)} 理智 −${e.san}`;
      if (e.kind === "unmark") return `${n(e.by)} 安撫成功，帳上 ${n(e.id)} 的名字塗掉了`;
    }
    if (e.t === "push") return `${n(e.id)} 推：壓力 −${e.n}${e.shell ? "（殼擋掉壹些）" : ""}${e.thick ? `（被擋掉 ${e.thick}）` : ""}${e.inspired ? `（鼓舞 +${e.inspired}）` : ""}${e.weak ? "（打到弱點）" : ""}${e.mode === "crown" ? "（皇冠）" : e.mode === "tentacle" ? "（" + (e.hat || "觸手帽") + "）" : ""}${e.tap ? "（時機抓得好 +" + e.tap + "）" : ""}${e.san ? `，自己理智 −${e.san}` : ""}`;
    if (e.t === "phase") return "布滑了下來。牠還沒完：第二階段";
    if (e.t === "win") return "牠安靜下來了。可以登記了";
    if (e.t === "ghost") return `${n(e.id)} ${e.why === "san" ? "撐不住了" : "帶的佩佩都倒了"}`;
    if (e.t === "over") return e.over === "away" ? "拖太久，牠自己走掉了" : e.over === "lose" ? "大家都倒了" : null;
    if (e.t === "foe") {
      if (e.cancel) return "牠這壹招被安撫下來，沒出手";
      const soft = e.soft ? "（被安撫過，變弱）" : "";
      if (e.kind === "grow") return `牠又多了壹點：壓力 +${e.n}${soft}`;
      if (e.kind === "all") return "牠對大家出手：" + (e.hits || []).map(x => `${n(x.id)} ${x.blocked ? "被擋下" : x.san ? "理智 −" + x.san : "膽量擋住了"}`).join("、") + soft;
      if (e.miss) return "牠撲了個空";
      if (e.blocked) return `${n(e.blocked)} 擋下了這壹招`;
      const who = e.taunt ? `${n(e.taunt)} 把牠引開：` : e.cover ? `${n(e.cover)} 替 ${n(e.to)} 擋：` : `${n(e.hit)}：`;
      if (e.kind === "scare") return `牠嚇人。${who}${e.san ? "理智 −" + e.san : "膽量擋住了"}${soft}`;
      if (e.dodge) return `牠撲過來。${who}躲開了${soft}`;
      return `牠撲過來。${who}${e.down ? "壹隻佩佩倒下，受傷了" : "沒事"}${soft}`;
    }
    return null;
  }
}

// 有些回合可以按時機：圈縮到金線的時候按。只加不扣；動畫減量的人不用按，直接算「按得好」
function tapRing(done) {
  if (document.body.classList.contains("reduce-motion")) { done(1); return null; }
  const start = performance.now(), DUR = 1300, AT = 0.78;
  let over = false;
  const finish = n => { if (over) return; over = true; box.remove(); done(n); };
  const box = h("div", { class: "fg-tap", role: "dialog", "aria-label": "抓時機" },
    h("p", null, "圈縮到金線的時候，按壹下"),
    h("button", { class: "fg-ring", type: "button", onclick: () => { const t = (performance.now() - start) / DUR, d = Math.abs(t - AT); snd(d < 0.07 ? "coin" : "click"); finish(d < 0.07 ? 2 : d < 0.17 ? 1 : 0); } }, h("i", { class: "goal" }), h("i", { class: "shrink", style: { animationDuration: DUR + "ms" } }), h("b", null, "按！")),
    h("small", null, "不按也沒關係，只是少壹點點"));
  setTimeout(() => finish(0), DUR + 150);
  return box;
}

// 卡片：最上面壹行寫現在要做什麼；四顆大按鈕，第二行寫結果；招式；逃跑和撤退；自己的理智和膽量
// api ＝ { act(data)：送出去, mine：我這回合選的, setMine(pick) }
export function fightCard(v, me, api) {
  const f = v.fight, fv = v.fightView || {}, opts = fv.options || [], mine = api.mine || (v.votes && v.votes[v.me]) || null;
  const seat = f.seats.find(s => s.id === v.me) || {};
  const waiting = (fv.waiting || []).filter(id => id !== v.me).map(id => nameOf(v, id));
  const picked = !!mine;
  const title = !fv.can && !opts.length ? "你在旁邊看" : seat.ghost ? "你倒了。可以指壹次弱點" : picked ? (waiting.length ? `選好了。等 ${waiting.join("、")}` : "結算中……") : "現在：選你這回合的行動";
  const card = h("div", { class: "note-card room-card cx-card fg-card" }, h("i", { class: "pin" }));
  // 結算演出中：只放「現在演到哪壹件」的紀錄和跳過；演完才開放選行動（倒數也是演完才開始）
  if (replaying(v)) {
    const r = RP.round, steps = RP.steps;
    card.append(
      h("h2", { class: "room-title fg-now" }, fightTrack(3, `結算：第 ${r.round - (r.over ? 0 : 1)} 回合`), btn("跳過", () => fightReplaySkip(), "ghost small fg-skip")),
      h("div", { class: "fg-log replay" }, h("ul", null, steps.map((st, i) => (st.line ? h("li", { class: i < RP.i ? "done" : i === RP.i ? "now" : "later" }, st.line) : null)))),
      RP.i >= steps.length ? h("p", { class: "fg-sum" }, RP.summary) : h("p", { class: "pt-hint" }, "演完才開始倒數，大家都有完整的時間選。"));
    return card;
  }
  const send = (pick, o) => {
    const go = tap => { api.setMine(Object.assign({}, pick, { tap })); api.act(Object.assign({}, pick, { tap })); snd("stamp"); }; // 鎖定「喀」
    if (o && o.tap && (pick.act === "push" || pick.act === "crown" || pick.act === "tentacle")) { const ring = tapRing(go); if (ring) card.append(ring); }
    else go(0);
  };
  const desc = o => {
    if (o.act === "push" || o.act === "crown" || o.act === "tentacle") return `壓力 −${o.lo}～${o.hi}${o.tap ? "　可以抓時機" : ""}`;
    if (o.act === "see") return o.ok ? `${odds(o.chance)}。成了之後推 ×${NUM.fight.weakMult}` : o.why;
    if (o.act === "calm") return `${odds(o.chance)}。牠這壹招變弱或取消`;
    if (o.act === "guard") return "這回合受的傷減半";
    if (o.act === "flee") return `${odds(o.chance)}。要 ${fv.fleeNeed || 1} 個人壹起選；沒有獎勵`;
    if (o.act === "retreat") return "你自己回地面，拿到的都留著";
    if (o.act === "point") return o.ok ? "隊友的推會變強" : o.why;
    if (o.act === "taunt") return o.ok ? "牠這壹招改打你，你算有擋" : o.why;
    if (o.act === "inspire") return `${o.forName} 這回合推 +${o.n}`;
    if (o.act === "share") return o.ok ? `分 ${o.n} 點膽量給 ${o.forName}` : o.why;
    if (o.act === "comfort") return `${o.forName} 理智 +${o.n}`;
    if (o.act === "reveal") return o.ok ? `${odds(o.chance)}。看清牠的下壹招` : o.why;
    return o.ok ? "" : o.why;
  };
  const big = opts.filter(o => ["push", "see", "calm", "guard", "point"].includes(o.act));
  const moves = opts.filter(o => o.move);
  const team = opts.filter(o => o.team && (o.ok || o.act === "taunt")); // 合作的新行動：不能用的不放（引開例外：寫為什麼不行）
  const exits = opts.filter(o => o.act === "flee" || o.act === "retreat");
  const mk = (o, cls) => btn([h("b", null, o.move ? moveIcon(o.act) : o.team ? teamIcon(o.act) : actIcon(o.act), o.move ? (o.hat || (MOVE_TEXT[o.act] || o.act).split("：")[0]) + (o.left > 1 ? `（還有 ${o.left} 次）` : "") : ACT_TEXT[o.act] || o.act), h("small", null, o.move && o.ok ? (MOVE_TEXT[o.act] || "").split("：")[1] || desc(o) : desc(o))],
    () => send(o.for ? { act: o.act, for: o.for } : { act: o.act }, o), cls + (mine && mine.act === o.act ? " cx-on" : ""), { disabled: !o.ok, "aria-pressed": String(!!(mine && mine.act === o.act)) });
  const last = v.last && v.last.round ? roundLines(v, v.last.round) : [];
  const sanPct = Math.max(0, Math.min(100, seat.san || 0));
  // 指令面板（翊文 11-12：「排版沒辦法一次看到所有選項，要往下滑才行不太方便」）：
  //   一行標題（要做什麼、倒數、自己的理智和膽量、逃跑撤退）→ 上一回合壹行小結（完整的在「戰報」點開）→ 四個大行動 → 幫隊友和招式的小按鈕壹排
  //   小按鈕只寫名字，說明放在 title（滑過去、長按看得到）
  // 手機：小按鈕第一次點先出說明（翊文 11-13：「手機裡這些功能是什麼看不太出來」→「好可以」），再點壹次才送出；電腦照舊壹點就送，說明在 title
  const tipEl = h("p", { class: "fg-chip-tip", "aria-live": "polite" });
  let armed = null;
  const previewFirst = () => typeof matchMedia === "function" && matchMedia("(pointer: coarse), (max-width: 760px), (max-height: 500px)").matches;
  const chipClick = (o, el) => {
    const name = o.move ? (o.hat || (MOVE_TEXT[o.act] || o.act).split("：")[0]) : ACT_TEXT[o.act] || o.act;
    const tip = moveTip(o, desc);
    if (previewFirst() && armed !== o.act && tip) {
      armed = o.act;
      tipEl.replaceChildren(h("b", null, name + "："), tip, h("small", null, "　再點壹次就用"));
      tipEl.classList.add("on");
      el.parentNode && [...el.parentNode.children].forEach(c => c.classList.toggle("armed", c === el));
      return;
    }
    send(o.for ? { act: o.act, for: o.for } : { act: o.act }, o);
  };
  const chip = o => { const b = btn([o.move ? moveIcon(o.act) : teamIcon(o.act), h("span", null, (o.move ? (o.hat || (MOVE_TEXT[o.act] || o.act).split("：")[0]) : ACT_TEXT[o.act] || o.act) + (o.left > 1 ? `×${o.left}` : ""))],
    () => chipClick(o, b), "fg-chip" + (o.team ? " team" : "") + (mine && mine.act === o.act ? " cx-on" : ""),
    { disabled: !o.ok, title: moveTip(o, desc), "aria-pressed": String(!!(mine && mine.act === o.act)) }); return b; };
  const sum = RP.summary && RP.key === roundKey(v) ? RP.summary : null;
  const roundNo = v.last && v.last.round ? v.last.round.round - (v.last.round.over ? 0 : 1) : 0;
  // 第幾步：亮招中按鈕先藏著（位置留著，不會跳）；亮完第壹次畫出來時從底下滑上來（之後有人選、整個重畫就不再滑）
  const step = stepOf3(v), hold = step === 1;
  const enter = !hold && BEAT.key === intentKey(v) && BEAT.entered !== BEAT.key;
  if (enter) { BEAT.entered = BEAT.key; snd("whoosh"); }
  const allIn = picked && !waiting.length;
  card.classList.add("fg-panel");
  if (hold) card.classList.add("hold");
  if (enter) { card.classList.add("enter"); setTimeout(() => card.classList.remove("enter"), 700); } // 滑完就拿掉（分頁在背景時動畫會停住，不拿掉按鈕會卡在半路）
  if (picked) card.classList.add("locked");
  card.append(
    h("div", { class: "fg-head" },
      h("h2", { class: "room-title fg-now" }, fightTrack(step, hold ? "牠亮招了" : title)),
      h("span", { class: "fg-timer", "aria-hidden": "true" }, h("b", { class: "fg-sec" })),
      h("span", { class: "cx-clock fg-clock-text" }),
      h("div", { class: "fg-me" }, h("span", null, `理智 ${seat.san ?? "—"}`), h("i", { class: "fg-san" }, h("i", { style: { width: sanPct + "%" } })), seat.brave ? h("span", { class: "fg-brave", title: "有隊友壯膽：扣理智的時候先扣膽量" }, `膽量 ${seat.brave}`) : null),
      h("div", { class: "fg-exits" }, exits.map(o => btn(ACT_TEXT[o.act], () => send({ act: o.act }, o), "ghost small fg-exit" + (mine && mine.act === o.act ? " cx-on" : ""), { title: desc(o), "aria-pressed": String(!!(mine && mine.act === o.act)) })))),
    last.length ? h("details", { class: "fg-report" }, h("summary", null, h("b", null, `第 ${roundNo} 回合　`), sum || last[last.length - 1], h("small", null, "　戰報 ▾")), h("ul", null, last.map(l => h("li", null, l))))
      : h("p", { class: "pt-sub fg-tip" }, `牠先亮出下壹招，大家再各選壹個行動，壹起結算。最多打 ${fv.limit || NUM.fight.maxRounds} 回合。`),
    h("div", { class: "fg-acts" }, big.map(o => mk(o, "fg-act a-" + o.act))),
    team.length || moves.length ? h("div", { class: "fg-chips" }, team.map(chip), moves.map(chip)) : null,
    team.length || moves.length ? tipEl : null);
  // 大家都鎖定了：列出這回合的順序（別人選什麼結算前看不到，只寫誰）
  if (allIn) card.append(h("ol", { class: "fg-order", "aria-label": "這回合的順序" },
    f.seats.filter(s => !s.helper && !s.out && !s.ghost).map(s => h("li", null, nameOf(v, s.id) + (s.id === v.me && mine ? `：${ACT_TEXT[mine.act] || (MOVE_TEXT[mine.act] || mine.act).split("：")[0]}` : ""))),
    f.seats.some(s => s.helper) ? h("li", null, "館方助手：推") : null,
    h("li", { class: "foe" }, `牠：${fv.intent || "……"}`)));
  return card;
}
export const fightMoveNames = () => Object.keys(FIGHT_MOVES);
