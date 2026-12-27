// ================================================================
//  手作坊：擲骰和揭曉（12-23 整間重排）。手作坊按「做」、融合室融合完都走這裡。
//  左邊同壹個展台，燈暗、佩佩只剩影子；右邊是骰盤、1～100 的尺、花心情。按「就這樣」燈亮，右邊換成結果。
//  擲完還沒按「就這樣」就離開：ui_core.js 的 go() 用 UI.pendingMake 照現在的結果做好。
// ================================================================
import { GEN_TEXT, NUM } from "../../../../shared/core/config.js";
import { FAILED_WORK_TEXT, PERFECT_WORK_TEXT } from "../../../../shared/core/content.js";
import { LOOK_TOTAL, lookCount } from "../../../../shared/core/codex.js";
import { FAILED, RARITY_ORDER, RNG, ROLLED, codexCount, d100Faces, describePepe, fill, finishMake, fromKey, isFree, isUnlocked, num, pad, pepeKey, pickOne, pushRoll, rarityOfRoll, rarityRank, spendRange, usable } from "../../../../shared/core/logic.js";
import { hasUp, isCapMat } from "../../../../shared/core/logic_base.js";
import { hatMadeText } from "../../../../shared/social/hatcraft.js";
import { cellarPickFx, hasTalent, rerollTens, rerollsLeft, skillCheck } from "../../../../shared/core/systems.js";
import { P, RCOLOR, ROOM_NAMES, SCREENS, checkEnding, frogHTML, go, limitPill, noteCraft, persist, rdot, sanFlow, sanWords, showEvents, updateStatus } from "../../core/ui_core.js";
import { UI, btn, h, icon, later, note, snd, wait } from "../../core/ui_dom.js";
import { roomHead } from "../../core/ui_room.js";
import { FX } from "../../fx/fx.js";
import { askHatSwap } from "../../panels/ui_hatswap.js";
import { enliven } from "../ui_curio.js";
import { benchStage, quietGo, rarityRanges } from "./workshop_parts.js";

const SHORT = { 傳說級稀有: "傳說" }; // 尺上的字：最窄的那壹段放不下五個字
const big = (label, sub, onClick) => h("button", { type: "button", class: "wb-make", onClick }, h("b", null, label), sub ? h("span", null, sub) : null);
const side = (label, sub, onClick, extra = {}) => h("button", Object.assign({ type: "button", class: "wb-side", onClick }, extra), h("b", null, label), sub ? h("small", null, sub) : null);

SCREENS.reveal = (root, params) => {
  if (!params.res && !params.roll) { go("workshop"); return; }
  const free = isFree(P), fusionRoom = params.from === "fusion";
  const { el: stage, frog: frogBox, plate } = benchStage("展台");
  const panel = h("section", { class: "wb-roll", "aria-live": "polite" });
  root.classList.add("wb", "dim");
  root.append(roomHead(fusionRoom ? ROOM_NAMES.fusion : GEN_TEXT.workshop, null), h("div", { class: "wb-body" }, stage, panel));

  // 還沒揭曉：手作坊自己選的，只剩影子；融合出來的本來就不知道是什麼，先不露
  frogBox.classList.add("dark");
  const pick0 = params.res ? params.res.pick : params.pick;
  if (fusionRoom) { frogBox.append(h("span", { class: "wb-q" }, "？")); plate.append(h("b", null, "剛融合好的佩佩"), h("small", null, "擲完骰才揭開")); }
  else { const d = describePepe(pick0); frogBox.innerHTML = frogHTML(pick0); plate.append(h("b", null, d.title), h("span", null, d.extra), h("small", null, "稀有度：做出來才知道")); }
  let tray = null, show3d = null, drag = null; // 要放在 reveal() 前面：自由模式不擲骰，直接揭曉。drag ＝ { min, max, set } 滑軌能拖到哪裡；沒有就是不能花
  const ready3d = import("./workshop_3d.js").then(m => { show3d = m.revealShow; }, () => {}); // 立體的演出先載好，按「就這樣」才不用等
  if (params.res) { ready3d.then(() => reveal(params.res)); return; }

  let natural = params.roll.total, pushed = false, spent = 0;
  const fu = params.fusion || null, blood = fu ? fu.blood || 0 : 0;
  const pm = UI.pendingMake = { pick: params.pick, natural, spent: 0, pushed: false, done: false, fusion: fu, hat: params.hat };
  const sync = () => { pm.natural = natural; pm.spent = spent; pm.pushed = pushed; };

  const trayHost = h("div", { class: "wb-dice" }), rule = h("div", { class: "wb-rule" }), spend = h("div", { class: "wb-spend" }), act = h("div", { class: "wb-act" }), rname = h("div", { class: "wb-rname" });
  panel.append(trayHost, rule, spend, act);

  // 1～100 的尺：每壹段是壹級；還沒解鎖的寫擲到會算哪壹級；牌子指著現在的點數。可以花心情時，尺下面多壹根滑軌，牌子變成把手，往左拉
  const drawRule = eff => {
    rule.classList.toggle("can", !!drag);
    const words = rarityRanges().map(r => `${r.from} 到 ${r.to}：${r.name}`).join("、");
    for (const [k, v] of Object.entries(drag ? { role: "slider", tabindex: "0", "aria-label": "花心情把骰子壓低。" + words, "aria-valuemin": drag.min, "aria-valuemax": drag.max, "aria-valuenow": eff, "aria-valuetext": `骰子 ${eff}` } : { role: "img", "aria-label": words })) rule.setAttribute(k, String(v));
    if (!drag) ["tabindex", "aria-valuemin", "aria-valuemax", "aria-valuenow", "aria-valuetext"].forEach(k => rule.removeAttribute(k));
    rule.replaceChildren(...rarityRanges().map(r => {
      const open = r.failed || isUnlocked(P, ROLLED, r.name), on = eff >= r.from && eff <= r.to;
      const as = open ? null : rarityOfRoll(P, r.to, r.to).rarity;
      return h("div", { class: "wb-seg" + (r.failed ? " bad" : "") + (on ? " on" : "") + (open ? "" : " locked") + (drag && (r.to < drag.min || r.from > drag.max) ? " off" : ""), "data-f": String(r.from), "data-t": String(r.to), title: `${r.name}：${r.from}–${r.to}（${r.pct}%）`, style: { "--w": String(Math.max(r.pct, 9)), "--c": r.failed ? "#7a2230" : RCOLOR[r.name] } },
        h("b", null, SHORT[r.name] || r.name), open ? h("small", null, `${r.from}–${r.to}`) : h("small", null, icon("lock"), `算${SHORT[as] || as}`),
        on ? h("i", { class: "wb-mark", style: { left: ((eff - r.from + 0.5) / r.pct * 100).toFixed(1) + "%" } }, drag ? [h("em", null, eff > drag.min ? "◀" : ""), pad(eff, 2), h("em", null, eff < drag.max ? "▶" : "")] : pad(eff, 2)) : null);
    }));
    if (drag) for (const [k, v] of [["--m", drag.min], ["--v", eff], ["--n", drag.max]]) rule.style.setProperty(k, where(v).toFixed(2) + "%"); // 滑軌：拉得到的那壹段亮著，花掉的塗紅
  };
  // 幾點在尺上的哪裡（佔整條的百分比）
  const where = v => { const g = [...rule.children].find(e => v <= +e.dataset.t), a = +g.dataset.f; return (g.offsetLeft + (v - a + 0.5) / (+g.dataset.t - a + 1) * g.offsetWidth) / rule.clientWidth * 100; };
  // 手指在尺上的位置是幾點：每壹段的寬度不照比例（窄的有放大），所以看手指在哪壹段的哪裡
  const at = x => {
    const segs = [...rule.children], g = segs.find(e => x < e.getBoundingClientRect().right) || segs[segs.length - 1], b = g.getBoundingClientRect(), a = +g.dataset.f, z = +g.dataset.t;
    return { v: Math.max(a, Math.min(z, a + Math.floor((x - b.left) / b.width * (z - a + 1)))), top: z };
  };
  let from = null;
  const lift = () => { from = null; rule.classList.remove("held"); };
  rule.addEventListener("pointerdown", e => { if (!drag || e.button) return; const m = e.target.closest(".wb-mark"), b = m && m.getBoundingClientRect(); from = { x: e.clientX, off: b ? e.clientX - b.left - b.width / 2 : 0, grab: !!m, moved: false }; rule.setPointerCapture(e.pointerId); });
  rule.addEventListener("pointermove", e => { if (!drag || !from) return; if (!from.moved && Math.abs(e.clientX - from.x) < 5) return; from.moved = true; rule.classList.add("held"); const was = now().rarity; drag.set(at(e.clientX - from.off).v); if (now().rarity !== was) snd("click"); }); // 拉過壹級的界線會喀壹聲
  rule.addEventListener("pointerup", e => { if (drag && from && !from.moved && !from.grab) { const top = at(e.clientX).top; if (top < drag.min) note(`心情還差 ${drag.min - top} 點`); else { snd("click"); drag.set(top); } } lift(); }); // 點壹下：壓到那壹級最省的點數
  rule.addEventListener("pointercancel", lift);
  rule.addEventListener("keydown", e => { const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]; if (!drag || !d) return; e.preventDefault(); drag.set(natural - spent + d); });
  const now = () => rarityOfRoll(P, natural - spent, natural);
  const msg = info => (info.perfect ? h("p", { class: "wb-msg good" }, "大成功 01：完美作品") : info.failed ? h("p", { class: "wb-msg bad" }, `大失敗 ${natural}：做壞了（${NUM.fumbleFrom}–100 是失敗作）`)
    : info.capped ? h("p", { class: "wb-msg" }, `擲到${info.want}，但它還沒解鎖，降為${info.rarity}`) : null);
  const label = info => (info.failed ? FAILED : info.rarity);

  const drawPanel = () => {
    const range = spendRange(P, natural, pushed, blood), msgBox = h("div", { class: "wb-msgs" }), done = big("就這樣", "", () => accept());
    const refresh = () => {
      const info = now();
      drawRule(natural - spent);
      rname.replaceChildren(rdot(label(info)), " ", label(info));
      msgBox.replaceChildren(...[msg(info)].filter(Boolean));
      done.lastChild.textContent = info.failed ? "收下失敗作" : `做成${info.rarity}`;
    };
    done.append(h("span"));
    drag = null;
    if (range > 0) {
      // 每壹級壹張卡，順序跟尺壹樣（左邊最好）；最右邊是現在擲到的，不用花
      const base = rarityOfRoll(P, natural, natural), left = n => P.mood - Math.max(0, n - blood);
      const cards = rarityRanges().filter(r => r.to < natural && usable(P, ROLLED).includes(r.name)).map(r => ({ name: r.name, need: natural - r.to })).filter(x => x.name !== base.rarity).concat({ name: base.rarity, need: 0 })
        .map(x => Object.assign(x, { el: h("button", { type: "button", class: "wb-quick", disabled: x.need > range ? true : null, onClick: () => { snd("click"); set(natural - x.need); } },
          h("b", null, rdot(x.name), SHORT[x.name] || x.name), h("span", null, x.need ? `花 ${x.need}` : "不用花"), h("small", null, x.need > range ? `還差 ${x.need - range}` : x.need ? `心情剩 ${left(x.need)}` : "擲到的")) }));
      const lab = h("p", { class: "wb-lab" });
      const show = () => {
        const cur = now().rarity;
        lab.replaceChildren(icon("heart"), h("span", null, spent ? `花 ${spent} 點${blood ? "（血統 " + blood + " 點先用）" : "心情"}：${pad(natural, 2)} → ${pad(natural - spent, 2)}，心情剩 ${left(spent)}` : cards.length > 1 ? `花${blood ? "血統和" : ""}心情，換更好的壹級` : `心情 ${P.mood}，可以把骰子壓低`));
        cards.forEach(x => { const on = x.name === cur; x.el.classList.toggle("on", on); x.el.setAttribute("aria-pressed", String(on)); });
      };
      const set = v => {
        const n = natural - Math.max(natural - range, Math.min(natural, v));
        if (n === spent) return;
        spent = n; sync(); rule.classList.remove("untouched"); tray.show(natural - spent); show(); refresh();
      };
      drag = { min: natural - range, max: natural, set };
      rule.classList.toggle("untouched", !spent);
      spend.className = "wb-spend"; show();
      spend.replaceChildren(msgBox, lab, cards.length > 1 ? h("div", { class: "wb-qs" + (cards.length > 3 ? " many" : ""), style: { "--n": String(cards.length) } }, cards.map(x => x.el)) : "", h("p", { class: "wb-tip" }, "拉把手，或直接點壹級。1 點心情壓低 1，最低壓到 02；01 要原本就擲出。"));
    } else {
      spend.className = "wb-spend";
      spend.replaceChildren(msgBox, h("p", { class: "wb-lab" }, !pushed && natural >= NUM.fumbleFrom ? `原本擲出 ${natural}（${NUM.fumbleFrom}–100 是失敗作）：不能花心情改。` : pushed ? "孤注一擲的這一次不能花心情。" : "這次沒有心情可以花。")); // 壹檢查略過：舊的字原樣搬來
    }
    if (fu && fu.title) spend.append(h("p", { class: "wb-tip" }, `配方「${fu.title}」${fu.minRarity ? `：至少${fu.minRarity}` : ""}`));
    if (!rerollsLeft(P) && !free && hasUp(P, "dice")) spend.append(limitPill(`骰子打磨今天用完了（壹天 ${NUM.diceRerolls} 次），明天再來`, 0));
    act.replaceChildren(...[done,
      rerollsLeft(P) ? side("重擲十位骰", `骰子打磨，今天還有 ${rerollsLeft(P)} 次`, () => reroll(), { title: "只重擲十位那顆，不算孤注壹擲" }) : null,
      !pushed ? side("孤注一擲", "重擲壹次，差了要擲理智", () => push(), { title: `重擲壹次；不能花心情。結果比原本差，要擲理智（${sanWords(NUM.pushSan)}）` }) : null].filter(Boolean));
    refresh();
    done.focus({ preventScroll: true });
  };
  const waiting = text => { drag = null; drawRule(-1); rname.replaceChildren(); spend.className = "wb-spend"; spend.replaceChildren(h("p", { class: "wb-lab" }, text)); act.replaceChildren(); };

  const run = async () => {
    tray = FX.createDiceTray(trayHost, { spec: "d100", label: "擲 d100 決定稀有度", size: 104 });
    UI.cleanup.push(() => tray.destroy());
    tray.el.querySelector(".fx-tray-readout").append(rname);
    waiting("點骰子，或把骰子丟出去。");
    await tray.throw(params.roll);
    // 藝術史學者：鑑賞成功就多擲一顆十位骰，取低的（CoC 的獎勵骰）
    if (hasTalent(P, "鑑賞")) {
      const sc = skillCheck(P, "鑑賞");
      if (sc.success) {
        const t2 = Math.floor(RNG() * 10), u = d100Faces(natural)[1];
        const alt = t2 === 0 && u === 0 ? 100 : t2 * 10 + u;
        note(`鑑賞 ${sc.roll.total} ≤ ${sc.target} 成功：多擲壹顆十位骰（${pad(t2 * 10, 2)}），取低的`, "good");
        if (alt < natural) { natural = alt; sync(); tray.show(natural); }
      } else note(`鑑賞 ${sc.roll.total} > ${sc.target}：這次看不出門道`);
    }
    if (natural === 1 || natural >= NUM.fumbleFrom) snd(natural === 1 ? "crit01" : "fumble100");
    drawPanel();
  };
  const push = async () => {
    pushed = true; spent = 0;
    const before = rarityOfRoll(P, natural, natural);
    const nr = pushRoll(P);
    natural = nr.total; sync();
    waiting("孤注一擲：再擲一次。這次不能花心情。"); // 壹檢查略過：舊的字原樣搬來
    await tray.throw(nr);
    const after = rarityOfRoll(P, natural, natural);
    const rank = i => i.failed ? -1 : rarityRank(i.rarity);
    if (rank(after) < rank(before)) {
      note("比原本還差……", "bad");
      const lucky = hasTalent(P, "幸運") ? skillCheck(P, "幸運") : null;
      if (lucky && lucky.success) note(`幸運 ${lucky.roll.total} ≤ ${lucky.target}：賭徒笑了笑，不用做理智檢定`, "good");
      else await sanFlow(NUM.pushSan, null, "孤注一擲", { noInvoluntary: true, anchor: trayHost, uk: "push" });
      if (pm.done) return;
      if (P.dark) { pm.done = true; finishMake(P, params.pick, { natural, spent: 0, pushed: true, hat: params.hat }); persist(); await checkEnding(); return; }
    }
    drawPanel();
  };
  const reroll = async () => {
    const nr = rerollTens(P, { total: natural, faces: d100Faces(natural) });
    if (!nr) return;
    spent = 0; natural = nr.total; sync();
    waiting("骰子打磨：重擲十位那顆。");
    await tray.throw(nr, { auto: true });
    drawPanel();
  };
  const accept = () => {
    if (pm.done) return;
    pm.done = true; UI.pendingMake = null;
    const res = finishMake(P, params.pick, { natural, spent, pushed, fusion: fu, hat: params.hat });
    noteCraft(); // 館內股票：手作坊今天有人做過
    persist();
    reveal(res);
  };

  // ---------- 揭曉 ----------
  async function reveal(res) {
    drag = null;
    if (tray) tray.destroy();
    panel.className = "wb-roll wb-done";
    panel.replaceChildren();
    root.classList.add("done");
    window.scrollTo(0, 0); // 手機：捲回展台，佩佩整隻看得到
    root.dataset.r = res.failed ? "failed" : res.pick[ROLLED];
    snd("whoosh");
    await wait(600);
    frogBox.innerHTML = res.failed ? frogHTML(res.pick, { failed: true }) : frogHTML(res.pick, { fx: true, perfect: res.perfect });
    frogBox.classList.remove("dark");
    frogBox.classList.add("lit");
    root.classList.remove("dim");
    if (!res.failed) enliven(frogBox, res.pick);
    const legend = ["傳說級稀有", "不可名狀"].includes(res.pick[ROLLED]) && !res.failed;
    // 揭曉：稀有度越高越熱鬧；完美作品再加一串亮音
    snd(res.failed ? "revFailed" : legend ? "revLegend" : res.pick[ROLLED] === "超稀有" ? "revSuper" : res.pick[ROLLED] === "稀有" ? "revRare" : "revCommon");
    if (res.perfect && !res.failed) later(() => snd("crit01"), 700);
    if (!res.failed && res.pick[ROLLED] === "不可名狀") later(() => snd("eerie", 2), 900);
    const d = describePepe(res.pick, { failed: res.failed }), dot = rdot(res.failed ? FAILED : res.pick[ROLLED]);
    dot.classList.add("later");
    plate.classList.toggle("gold", !!res.perfect);
    const drawPlate = () => { const x = describePepe(res.pick, { failed: res.failed }); plate.replaceChildren(h("b", null, x.title), h("span", null, x.extra), h("small", null, dot, " ", res.failed ? "失敗作" : res.pick[ROLLED], x.no ? "　" + x.no : "")); };
    drawPlate();
    if (show3d) show3d(stage, res.failed ? FAILED : res.pick[ROLLED], { perfect: res.perfect });
    if (legend) { await wait(300); FX.goldDust(stage, 3200); }
    await wait(700);
    const entry = !res.failed && P.pepes[res.key];
    const flavor = res.failed ? pickOne(FAILED_WORK_TEXT) : entry && entry.title ? `名號：「${entry.title}」` : res.perfect ? pickOne(PERFECT_WORK_TEXT) : null;
    const total = res.failed ? `失敗作 ${Object.keys(P.failed).length} 件` : `長相 ${lookCount(P)}／${LOOK_TOTAL}　收藏 ${num(codexCount(P))}`;
    // 同壹隻的每壹級：有了的亮著，沒有的剩影子（不可名狀還沒解鎖就不露面）。只有電腦放得下
    const ranks = res.failed ? null : h("div", { class: "wb-ranks" }, h("h3", null, "這壹隻的每壹級"), h("div", null, RARITY_ORDER.filter(r => r !== "不可名狀" || isUnlocked(P, ROLLED, r)).map(r => {
      const p = Object.assign({}, res.pick, { [ROLLED]: r }), got = !!P.pepes[pepeKey(p)], me = r === res.pick[ROLLED];
      return h("span", { class: (got ? "got" : "") + (me ? " me" : "") }, h("i", { html: frogHTML(p, got ? { fx: true } : {}), "aria-hidden": "true" }), h("b", null, rdot(r), " ", SHORT[r] || r), h("small", null, me ? "這次做的" : got ? "有了" : "還沒有"));
    })));
    const fxIn = () => { const fx = res.failed ? null : cellarPickFx(res.pick, { rarityKnown: true, perfect: res.perfect }); // 11-14：做好的成品，地下的效果
      return fx ? [h("h3", null, "在地下會什麼", h("small", null, fx.next ? `${fx.role}・力氣 ${fx.power}` : `強度 ${fx.power}`)),
        ...fx.lines.filter(f => !fx.next || f.where !== "力氣" || /失敗作/.test(f.name)).map(f => h("div", null, h("b", null, f.name), h("span", null, f.text))), ...(fx.lines.length ? [] : [h("p", null, "這壹隻的帽子和姿勢沒有地下的效果，只是好看。")])] : []; };
    panel.replaceChildren(
      h("div", { class: "wb-new" + (res.isNew ? "" : " had") }, h("b", null, res.isNew ? "新收藏！" : "這種你已經有了"), h("span", null, total)),
      h("div", { class: "wb-saying" }, h("p", null, fill(GEN_TEXT.done, d.full), " ", GEN_TEXT.gift), flavor ? h("p", { class: "wb-aside" }, flavor) : null, res.noHat ? h("p", { class: "wb-aside" }, `手上已經沒有「${res.noHat}」了，這隻沒有戴。`) : params.hatTo !== undefined ? h("p", { class: "wb-aside" }, res.failed ? `「${params.pick.帽子}」拿回來了，沒有磨到。` : `「${params.pick.帽子}」${hatMadeText(params.pick.帽子, params.hatTo || 0, params.hatLast)}`) : !free && params.pick && isCapMat(params.pick.帽子) ? h("p", { class: "wb-aside" }, res.failed ? `「${params.pick.帽子}」拿回來了，材料還在。` : `「${params.pick.帽子}」的材料用掉了。`) : null),
      h("div", { class: "wb-fxs" }, fxIn()), ranks || "");
    await wait(500);
    dot.classList.add("lit");
    if (res.isNew && !legend) snd("unlock");
    const item = { kind: res.kind, key: res.key, pick: res.pick, perfect: res.perfect };
    const to = (ic, text, fn) => btn([icon(ic), h("span", null, text)], fn, "wb-to");
    const next = fusionRoom ? big("回融合室", "", () => go("fusion")) : big("再做一隻", "", () => quietGo("workshop", {})); // 壹檢查略過：舊的字原樣搬來
    // 做到傳說級以上：當場就能換帽子，不用繞去圖鑑室（決定 0284）。換帽子等於換長相：item、res 換成新的，後面幾顆鈕拿的就是新的
    const swapped = key => {
      res.key = item.key = key; res.pick = item.pick = fromKey(key);
      frogBox.innerHTML = frogHTML(res.pick, { fx: true, perfect: res.perfect }); enliven(frogBox, res.pick);
      drawPlate(); panel.querySelector(".wb-fxs").replaceChildren(...fxIn());
      const row = panel.querySelector(".wb-ranks"); if (row) row.remove(); // 那排畫的是換以前的帽子
    };
    const swap = legend && NUM.hats.open && !free ? to("hat", "換帽子", () => askHatSwap(res.key, swapped)) : null;
    if (swap) swap.classList.add("wb-swap");
    panel.append(h("div", { class: "wb-act wb-next" }, next, swap,
      to("hall", "放進展廳", () => go("hall", { place: item })),
      to("pillow", "印成抱枕", () => { P.plPrint = (res.kind === "failed" ? "f:" : "p:") + res.key; go("pillow"); }),
      to("scroll", "去委託櫃台", () => go("commission"))));
    const list = panel.querySelector(".wb-fxs"); if (ranks && list.scrollHeight > list.clientHeight + 2) ranks.remove(); // 效果很多行：每壹級那排先讓位（12-24，以前標題疊在效果上面）。還是放不下就在那格裡捲
    next.focus({ preventScroll: true });
    await showEvents(res.events);
    updateStatus();
  }
  run();
};
