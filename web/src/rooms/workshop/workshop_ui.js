// ================================================================
//  手作坊：選零件（12-23 整間重排）
//  左邊展台（佩佩、名牌、擲骰換一隻、上一步），「做」壹直看得到；右邊抽屜櫃，每壹格寫著現在選了什麼，拉開是整面的選項。
//  選項 9 個以下用大卡（寫出在地下會什麼），多的用小卡。按「做」換到 workshop_reveal.js，同壹個版面、燈暗下來。
// ================================================================
import { GEN_TEXT, NUM } from "../../../../shared/core/config.js";
import { CATS, RARITY_ORDER, ROLLED, allOpts, blockedWhy, canMake, clampN, decoOpen, describePepe, doUnlock, finishMake, fromKey, isBlocked, isCapMat, isFree, isUnlocked, knownTotal, makeCost, maniaQuirk, num, optOf, pad, partOf, pepeKey, pickOne, possibilities, quirkName, startMake, unlockState, usable } from "../../../../shared/core/logic.js";
import { hatWhy } from "../../../../shared/social/hatcraft.js";
import { swapList } from "../../../../shared/social/hatswap.js";
import { FRESH_KEY, freshUnder, isFresh } from "../../../../shared/core/fresh.js";
import { cellarFxShort, cellarPartFx } from "../../../../shared/core/systems.js";
import { ART } from "../../core/art.js";
import { ADDONS, P, RCOLOR, SCREENS, costText, freshMark, freshTag, frogHTML, inspHave, persist, placeTarget, quirkMakeBox, rdot, showEvents, updateStatus } from "../../core/ui_core.js";
import { hatFromTo } from "../../core/ui_hat.js";
import { pickGrid } from "../../core/ui_pickgrid.js";
import { $, $$, UI, btn, every, h, icon, later, motionOff, note, snd, wait } from "../../core/ui_dom.js";
import { armTwice, disarm } from "../../core/ui_twice.js";
import { roomHead } from "../../core/ui_room.js";
import { FX } from "../../fx/fx.js";
import { askHatSwap } from "../../panels/ui_hatswap.js";
import { keysBelow } from "../cellar/crate_keep.js";
import { enliven } from "../ui_curio.js";
import { colorGame } from "../ui_rooms_collect.js";
import { hatCard, hatMat, hatMatShort, hatOnlyPic, hatStage } from "./workshop_hat.js";
import { missOf, missSort } from "./workshop_miss.js";
import { giftMini, hatStock, makePlan, readyHat, stockCorner, stockMini } from "./workshop_stock.js";
import { CAT_ICON, afraidBar, afraidText, benchStage, cellarFxBox, quietGo, rarityRanges } from "./workshop_parts.js";

const BIG_MAX = 9; // 幾個以下用大卡

SCREENS.workshop = (root, params) => {
  const free = isFree(P);
  if (ADDONS.capsTick) ADDONS.capsTick(); // 剛用掉壹頂鴨舌帽：早就又做到的，現在給
  const pick = P.wsPick;
  if (params.preset) {
    const miss = [];
    CATS.forEach(c => { const v = params.preset[c]; if (c === ROLLED && !free) return; if (usable(P, c).includes(v)) pick[c] = v; else miss.push(v); });
    if (miss.length) note(`還沒解鎖或不能用：${miss.join("、")}`, "bad");
    params.preset = null;
  }
  CATS.forEach(c => { if (!usable(P, c).includes(pick[c])) pick[c] = usable(P, c)[0]; });
  const rollable = c => usable(P, c).filter(n => free || (!isCapMat(n) && (c !== "帽子" || !hatWhy(P, n)))); // 隨機換的不挑九頂鴨舌帽：材料只有壹份，不要不小心用掉。別的帽子只挑手上有的（決定 0231）
  if (P.swapNext) {
    P.swapNext = false;
    const cs = CATS.filter(c => c !== ROLLED && rollable(c).length > 1);
    if (cs.length) {
      const c = pickOne(cs); const others = rollable(c).filter(n => n !== pick[c]); pick[c] = pickOne(others);
      later(() => note(`你的手不聽使喚：${c}被換成了「${pick[c]}」`, "bad"), 400);
    }
  }
  const cats = () => CATS.filter(c => !partOf(c).deco || decoOpen(P, c));
  const isRolled = c => c === ROLLED && !free; // 稀有度不能選，做的時候擲
  let tab = params.tab && cats().includes(params.tab) ? params.tab : CATS.find(c => c !== ROLLED);
  const hold = UI.wsHold || (UI.wsHold = {});
  let rolling = false, fxOpen = false, look = null; // look：帽子說明現在寫哪壹頂（鎖著的也可以看）；null＝戴著的那頂
  const narrow = matchMedia("(max-width: 899px)");

  const { el: stage, flag, frog: frogBox, tools, plate } = benchStage("展台：可以把帽子拖到青蛙頭上");
  const quirkRow = h("div", { class: "wb-qk" });
  const makeBtn = h("button", { type: "button", class: "wb-make", onClick: () => make() });
  const drawers = h("div", { class: "wb-drs", role: "tablist", "aria-label": "抽屜" });
  const lockRow = h("div", { class: "wb-lockrow" }); // 手機：鎖頭放在拉開的抽屜裡（抽屜那排太窄，放不下兩個按鈕）
  const afraidBox = h("div", { class: "wb-afraid-host" });
  const cards = h("div", { class: "wb-cards", role: "listbox", "aria-label": "選項" });
  const more = h("div", { class: "wb-more" });
  const foot = h("div", { class: "wb-foot" });
  const hatSide = h("div", { class: "wb-hside" }), tray = h("div", { class: "wb-tray" }, lockRow, afraidBox, cards, more, hatSide);
  root.classList.add("wb");
  root.append(roomHead(GEN_TEXT.workshop, null),
    h("div", { class: "wb-body" }, stage, quirkRow, h("section", { class: "wb-cab" }, drawers, tray, foot), makeBtn));

  // ---------- 展台 ----------
  const drawFrog = anim => {
    frogBox.innerHTML = frogHTML(pick, free ? { fx: true } : {});
    enliven(frogBox, pick);
    if (anim) { frogBox.classList.remove(anim); void frogBox.offsetWidth; frogBox.classList.add(anim); }
  };
  frogBox.addEventListener("click", () => {
    frogBox.classList.remove("jump"); void frogBox.offsetWidth; frogBox.classList.add("jump");
    const moods = usable(P, "心情").filter(m => m !== pick.心情);
    if (moods.length) { frogBox.innerHTML = frogHTML(Object.assign({}, pick, { 心情: pickOne(moods) })); later(() => drawFrog(), 650); }
  });
  const drawPlate = () => {
    const owned = free ? (P.pepes[pepeKey(pick)] ? [pick[ROLLED]] : []) : RARITY_ORDER.filter(r => P.pepes[pepeKey(Object.assign({}, pick, { [ROLLED]: r }))]);
    flag.classList.toggle("new", !owned.length);
    flag.replaceChildren(...(owned.length ? ["已收藏 ", ...owned.map(r => rdot(r))] : ["新的！"]));
    const d = describePepe(pick);
    plate.replaceChildren(h("b", null, d.title), h("span", null, d.extra), free ? h("small", null, rdot(pick[ROLLED]), " ", pick[ROLLED], "　", d.no) : h("small", null, "稀有度：做出來才知道"));
  };
  const twice = armTwice(makeBtn, { ms: 3000, off: () => drawMake(), on: () => { makeBtn.classList.add("arm"); makeBtn.setAttribute("aria-label", "再按壹次：花帽扣 1 個修好並做"); makeBtn.replaceChildren(h("b", { class: "wb-mk2" }, "再按壹次"), h("span", null, `花掉帽扣 ${NUM.hats.mendClasp}，修好並做`)); } });
  const drawMake = () => {
    disarm(); makeBtn.classList.remove("arm"); // 換了別頂、別隻，剛才按的第壹下不算
    const cost = makeCost(P, pick), can = canMake(P, pick), mat = !free && can.ok && isCapMat(pick.帽子), hm = hatMat(pick.帽子), out = !!hm && !hm.left; // out：帽子的材料用完了，鈕上只寫短的，怎麼再拿到寫在帽子說明裡
    quirkRow.replaceChildren(...[quirkMakeBox(pick)].filter(Boolean)); // 11-08：怪癖讓這隻多花或少花幾靈感，要明顯
    makeBtn.classList.toggle("no", !can.ok);
    makeBtn.setAttribute("aria-label", free ? "做！" : costText("做", cost));
    const plan = makePlan(pick);
    if (plan && !(plan.way === "use" && !can.ok)) { drawPlan(plan, cost); return; }
    const matNote = mat ? h("small", { class: "wb-mat" }, icon("hat"), `會用掉「${pick.帽子}」${hatMat(pick.帽子).left === 1 ? "最後" : ""}壹份材料`) : null;
    makeBtn.replaceChildren(...[h("b", null, free ? "做！" : "做"), free ? null : h("span", null, `花 ${cost} 靈感`), can.ok ? (free ? null : inspHave(cost)) : h("small", { class: "wb-why" }, out ? "這頂帽子的材料用完了" : can.reason), matNote].filter(Boolean));
  };
  // 帽子要素材（決定 0231）：鈕上寫用哪壹頂、做完剩多少；手上沒有、素材夠，就壹次造好再做
  const drawPlan = (plan, cost) => {
    const n = plan.s.need, ready = plan.way === "craft" || plan.way === "fix", ok = plan.way === "use" || (ready && plan.can.ok), pill = h("small", { class: "wb-mat" }, plan.way === "use" ? `用手上的${pick.帽子}` : "做完這頂", hatFromTo(plan.from, plan.to, { last: plan.last ? "to" : "" }));
    makeBtn.classList.toggle("no", !ok);
    makeBtn.setAttribute("aria-label", plan.way === "no" ? `現在做不了：${plan.why}。看怎麼拿` : (plan.way === "craft" ? "造壹頂並" : plan.way === "fix" ? (plan.by === "clasp" ? "用帽扣" : "") + "修好並" : "") + costText("做", cost));
    const pays = plan.way === "fix" ? { [plan.by]: NUM.hats[plan.by === "clasp" ? "mendClasp" : "mend"] } : n || {};
    if (ready) makeBtn.replaceChildren(h("b", { class: "wb-mk2" }, plan.way === "craft" ? "造壹頂並做" : (plan.by === "clasp" ? "用帽扣" : "") + "修好並做"), h("span", null, [`花 ${cost} 靈感`, pays.cloth ? `帽布 ${pays.cloth}` : "", pays.clasp ? `帽扣 ${pays.clasp}` : ""].filter(Boolean).join("、")), ok ? pill : h("small", { class: "wb-why" }, plan.can.reason));
    else makeBtn.replaceChildren(...[h("b", null, "做"), h("span", null, `花 ${cost} 靈感${plan.cloth ? `、帽布 ${plan.cloth}` : ""}`), ...(ok ? [plan.cloth ? null : inspHave(cost), pill] : [h("small", { class: "wb-why" }, plan.why), plan.way === "no" ? h("small", { class: "wb-mat wb-see" }, "看怎麼拿") : null])].filter(Boolean));
  };
  // 幫收藏裡的佩佩換帽子（決定 0284）：先用共用的大格子挑壹隻，跟展台同壹個樣子的排最前面，再開換帽子的視窗
  //   換好以後展台換成牠現在的樣子，才看得到；有還沒解開的零件就不換展台。按「上壹步」只改展台，帽子不會換回去
  const parts = CATS.filter(c => c !== ROLLED), alike = it => parts.every(c => it.pick[c] === pick[c]);
  const swapped = key => {
    const p = fromKey(key);
    if (parts.every(c => usable(P, c).includes(p[c]))) { UI.undo.push(Object.assign({}, pick)); UI.undo = UI.undo.slice(-30); parts.forEach(c => { pick[c] = p[c]; }); look = null; persist(); }
    drawAll("jump");
  };
  const pickSwap = () => {
    const busy = keysBelow(), why = it => (swapList(P, it.key, { busy }).ok ? "" : P.injured && P.injured[it.key] ? "養傷中" : "在地下");
    pickGrid({ title: () => "幫哪壹隻換帽子", lead: () => "點壹隻，再挑帽子", done: "關掉", used: it => !!why(it), usedWord: why,
      strip: { tabs: ["pepe"], selected: alike, last: it => !alike(it) },
      onPick: it => { if (why(it)) return false; later(() => askHatSwap(it.key, swapped), 0); return "done"; } });
  };
  const drawTools = () => {
    const canSwap = NUM.hats.open && !free, any = Object.keys(P.pepes).length > 0;
    tools.classList.toggle("three", canSwap);
    tools.replaceChildren(
      btn([icon("dice"), h("span", null, "擲骰", h("span", { class: canSwap ? "wb-wide" : null }, "換一隻"))], () => rollAll(), "wb-t", { "aria-label": "擲骰換一隻", title: "每一類隨機換一個；鎖住的那一類不變" }), // 壹檢查略過：舊的字原樣搬來
      btn([icon("undo"), h("span", null, "上一步")], () => { const u = UI.undo.pop(); if (u) { Object.assign(pick, u); CATS.forEach(c => { if (!usable(P, c).includes(pick[c])) pick[c] = usable(P, c)[0]; }); drawAll("jump"); } else note("沒有上一步了"); }, "wb-t", { disabled: !UI.undo.length }),
      ...(canSwap ? [btn([icon("hat"), h("span", null, "換帽子")], () => pickSwap(), "wb-t wb-swapt", { disabled: !any, title: any ? "幫收藏裡的佩佩換帽子" : "還沒有收藏，做出來才能換" })] : []));
  };

  // ---------- 抽屜 ----------
  const lockTitle = c => (hold[c] ? `「${c}」鎖住了：擲骰換一隻時不會變` : `鎖住「${c}」：擲骰換一隻時不會變`); // 壹檢查略過：引用按鈕上的字
  const lockBtn = (c, withText) => h("button", { type: "button", class: "wb-lk" + (hold[c] ? " on" : ""), "aria-pressed": String(!!hold[c]), "aria-label": lockTitle(c), title: lockTitle(c),
    onClick: () => { hold[c] = !hold[c]; snd("click"); drawDrawers(); } }, h("i", { "aria-hidden": "true" }), withText ? h("span", null, lockTitle(c)) : null);
  // 簽到限定、調色盤的顏色：拿到了才算進總數（11-09）
  const total = c => allOpts(c).filter(n => !(optOf(c, n).forbidden || optOf(c, n).limited || optOf(c, n).mix) || isUnlocked(P, c, n)).length;
  const drawDrawers = () => {
    const list = cats();
    drawers.dataset.n = String(list.length);
    drawers.replaceChildren(...list.map(c => h("div", { class: "wb-dr" + (c === tab ? " on" : ""), role: "presentation" },
      h("button", { type: "button", class: "wb-db", role: "tab", "aria-selected": String(c === tab), "aria-label": `${c}：${isRolled(c) ? "做的時候擲骰決定" : pick[c]}`, onClick: () => { if (tab === c) return; tab = c; UI.params.tab = c; snd("click"); drawDrawers(); drawCards(); cards.classList.add("in"); } },
        h("span", { class: "wb-dt" }, icon(CAT_ICON[c] || "sparkle"), h("span", null, c)), h("b", { class: !isRolled(c) && String(pick[c]).length > 6 ? "long" : null }, isRolled(c) ? ["擲骰", h("span", { class: "wb-wide" }, "決定")] : pick[c]), h("small", null, `${usable(P, c).length}／${total(c)}`),
        freshUnder(P, "workshop", FRESH_KEY.opt(c, "")) || isFresh(P, "workshop", FRESH_KEY.cat(c)) ? freshTag("tab-fresh") : null), // 這壹格有新選項（11-08）
      isRolled(c) ? null : lockBtn(c))));
    lockRow.replaceChildren(...(isRolled(tab) ? [] : [lockBtn(tab, true)]));
  };

  // ---------- 選項 ----------
  const shown = (cat, name) => {
    const st = unlockState(P, cat, name), o = optOf(cat, name);
    if (st.state === "open") return true;
    if (o.forbidden && st.state === "forbidden" && P.myth < o.myth - 4) return false; // 太遠的禁忌選項先不露面
    if (o.mix) return false; // 調色盤的顏色：調出來才出現（提示在融合室的調色盤）
    return !o.limited || !!missOf(name); // 還沒拿到的限定帽子也列，主題展、每週特展的配件除外（決定 0284）
  };
  const cardFor = (cat, name, big) => {
    const st = unlockState(P, cat, name), o = optOf(cat, name), open = st.state === "open";
    const blocked = open && isBlocked(P, cat, name), rolledTab = isRolled(cat), on = pick[cat] === name && !rolledTab;
    const preview = Object.assign({}, pick, { [cat]: name });
    const word = open && !rolledTab ? cellarFxShort(cat, name) : "", fx = word ? cellarPartFx(cat, name) : [];
    const stock = cat === "帽子" ? hatStock(name) : null, hm = cat === "帽子" ? hatMat(name) : null, miss = cat === "帽子" ? missOf(name) : null, left = hm ? hm.left : null; // 九頂鴨舌帽：材料剩幾份（決定 0223）
    const lines = [h("b", null, name)];
    if (blocked) { const why = blockedWhy(P, cat, name); lines.push(h("small", { class: "wb-bad", title: afraidText(cat, name, why) }, why && why.kind === "bout" ? "不敢碰（發作）" : "不敢碰")); }
    else if (open && rolledTab) { const r = rarityRanges().find(x => x.name === name); lines.push(h("small", { class: "wb-say" }, r ? `擲到 ${pad(r.from, 2)}–${pad(Math.min(r.to, 99), 2)}` : "神話＋01")); }
    else if (open) { if (word) lines.push(h("em", { title: fx.map(f => f.where + "：" + f.text).join("；") }, word)); if (big && fx[0]) lines.push(h("small", { class: "wb-say" }, fx[0].text.replace(/^[^：]{2,4}：/, () => ""))); }
    else lines.push(h("small", { class: "wb-need" }, icon("lock"), h("span", null, st.state === "buy" ? `花 ${st.cost} 靈感解鎖` : st.state === "forbidden" ? `禁忌：神話 ${o.myth}` : miss ? miss.word : st.text)));
    const art = cat === ROLLED ? h("span", { class: "wb-a orb" }, h("i", { style: { "--c": open ? RCOLOR[name] : "#a89a80" } }))
      : cat === "帽子" ? h("span", { class: "wb-a hat" }, hatOnlyPic(name)) // 帽子頁只畫帽子（翊文 12-24：「格子也改」）；鎖著的塗黑寫在 css
      : h("span", { class: "wb-a", html: open ? frogHTML(preview) : ART.frog(preview, { silhouette: true }) });
    const card = h("button", { type: "button", role: "option", "aria-selected": String(on), "aria-label": `${cat}：${name}${open ? (stock ? `（${stockCorner(stock)}）` : left === null ? "" : left ? `（材料剩 ${left} 份）` : "（材料用完了）") : "（" + (st.text || "鎖住") + "）"}`,
      class: "wb-c" + (on ? " on" : "") + (open ? "" : " lock") + (st.state === "buy" ? (st.ok ? " buy" : " buy short") : "") + (blocked ? " afraid" : "") + (left === 0 || (stock && stock.cap && !stock.use) ? " out" : "") + (name.length > 6 ? " long" : "") + (o.forbidden ? " forbidden" : ""), dataset: { name } },
      art, h("span", { class: "wb-ct" }, lines));
    if (stock) { card.append(h("i", { class: "wb-left" + (stock.hand.length ? " has" : " out") }, stockCorner(stock))); card.classList.add("stock"); $(".wb-ct", card).prepend(...stockMini(stock)); } // 帽子要素材（決定 0231）
    const gift = cat === "帽子" && !open ? giftMini(name) : null; if (gift) { card.classList.add("stock"); $(".wb-ct", card).prepend(gift); } // 別人送的，自己沒解開
    if (miss && miss.now) card.append(h("i", { class: "wb-left" }, "這週有"));
    if (hm) card.append(h("i", { class: "wb-left" + (left ? "" : " out") }, hatMatShort(hm))); // 剩幾份貼在角上，不用點也看得到
    if (cat === "帽子" && name === (look || pick.帽子)) card.classList.add("look");
    freshMark(card, isFresh(P, "workshop", FRESH_KEY.opt(cat, name))); // 新解開的選項、剛能解鎖的選項：卡片角上「新」（11-08）
    const arm = on => { card.classList.toggle("armed", on); card.querySelector(".wb-need > span:last-child").replaceChildren(...(on ? ["再按一次", h("i", { class: "wb-armc" }, `：花 ${st.cost} 靈感`)] : [`花 ${st.cost} 靈感解鎖`])); }; // 壹檢查略過：舊的字原樣搬來
    const twice = armTwice(card, { ms: 3000, on: () => arm(true), off: () => arm(false) }); // 變回來只換字，不能整排重畫：改按別張的時候，正在按的那張會被換掉
    const activate = () => {
      if (cat === "帽子" && !open) { snd("click"); showHat(name); return; } // 鎖著的帽子：先看說明，解鎖的鈕在說明裡
      if (open) {
        if (blocked) { snd("error"); note(afraidText(cat, name, blockedWhy(P, cat, name)), "bad"); card.classList.add("shake"); return; }
        if (cat === "帽子" && pick.帽子 === name) { showHat(name); return; }
        if (rolledTab) { note("稀有度做出來才知道：按「做」之後擲 d100。"); return; }
        select(cat, name);
      } else if (st.state === "buy") {
        if (!st.ok) { snd("error"); note(`靈感不夠：解鎖要 ${st.cost}，你有 ${P.insp}`, "bad"); return; }
        if (!twice.press()) return;
        const r = doUnlock(P, cat, name);
        if (!r.ok) { note(r.reason, "bad"); return; }
        snd("unlock");
        const ev = r.events[0];
        FX.floatText(card, `${num(ev.from)} → ${num(ev.to)}`, "good");
        if (!rolledTab) pick[cat] = name;
        drawAll("jump");
        const pn = $(".wb-poss b", foot); if (pn) { pn.textContent = num(ev.from); FX.countTo(pn, ev.to); }
        showEvents(r.events.slice(1));
        updateStatus(); persist();
      } else { snd("error"); note(st.text || "還不能解鎖"); }
    };
    if (cat === "帽子" && open && !blocked) {
      UI.cleanup.push(FX.makeDraggable(card, { type: "hat", data: name, panY: true, onTap: activate }));
      card.addEventListener("click", e => { if (e.detail === 0) activate(); });
    } else card.addEventListener("click", activate);
    return card;
  };
  // 帽子說明換壹頂：點的那壹張留在原來的高度（手機的說明插在中間，不留住會跳走）
  const keepAt = (name, draw) => { const at = () => { const c = $$(".wb-c", cards).find(x => x.dataset.name === name); return c ? c.getBoundingClientRect().top : 0; }, y = at(), sc = [cards, hatSide].map(e => e.scrollTop); draw(); [cards, hatSide].forEach((e, i) => { e.scrollTop = sc[i]; }); const d = at() - y; if (narrow.matches && d) window.scrollBy(0, d); };
  const showHat = name => { keepAt(name, () => { look = name; drawCards(); }); hatSide.scrollTop = 0; seeHat(name); };
  // 手機：說明插在那排下面，常被黏在底下的「做」擋住。往下捲到看得完，但點的那頂不捲出去
  const seeHat = name => {
    if (!narrow.matches) return;
    const c = $$(".wb-c", cards).find(x => x.dataset.name === name), card = $(".wb-hat", cards);
    if (!c || !card) return;
    const d = Math.min(card.getBoundingClientRect().bottom - makeBtn.getBoundingClientRect().top + 8, c.getBoundingClientRect().top - 72);
    if (d > 4) window.scrollBy({ top: d, behavior: "smooth" });
  };
  const unlockHat = name => {
    const r = doUnlock(P, "帽子", name);
    if (!r.ok) { snd("error"); note(r.reason, "bad"); return; }
    snd("unlock"); pick.帽子 = name; look = null;
    drawAll("jump");
    const pn = $(".wb-poss b", foot); if (pn) { pn.textContent = num(r.events[0].from); FX.countTo(pn, r.events[0].to); }
    showEvents(r.events.slice(1)); updateStatus(); persist();
  };
  const drawHat = () => {
    const on = tab === "帽子";
    tray.classList.toggle("hats", on); hatSide.replaceChildren(); $$(".wb-hat", cards).forEach(x => x.remove()); // 視窗從手機寬拉成電腦寬時，插在格子裡的那張要收掉
    if (!on) { hatStage(null); return; }
    const name = look || pick.帽子, card = hatCard(name, { pick, onUnlock: () => unlockHat(name), redraw: () => keepAt(name, () => { drawMake(); drawCards(); }) }), at = $$(".wb-c", cards).find(x => x.dataset.name === name);
    if (narrow.matches && at) at.after(card); else hatSide.append(card);
    hatStage(card, name);
  };
  const drawCards = () => {
    const names = allOpts(tab).filter(n => shown(tab, n)), game = tab === "顏色", big = names.length + (game ? 1 : 0) <= BIG_MAX;
    cards.className = "wb-cards " + (big ? "big" : "many") + (big && names.length + (game ? 1 : 0) > 6 ? (names.length + (game ? 1 : 0) > 8 ? " three" : " four") : "");
    const hats = tab === "帽子", open = hats && NUM.hats.open && !free, caps = hats ? names.filter(open ? n => isCapMat(n) && hatStock(n) : hatMat) : [], miss = hats ? missSort(names) : [], rest = names.filter(n => !caps.includes(n) && !miss.includes(n)); // 要用材料的帽子自己壹組、放最前面，用完的排後面
    const has = n => (open ? !!hatStock(n).use : hatMat(n).left > 0);
    caps.sort((a, b) => has(b) - has(a));
    const group = (title, sub, list) => [h("h3", { class: "wb-gt" }, title, h("small", null, sub)), h("div", { class: "wb-cg" }, list.map(n => cardFor(tab, n, big)))];
    if (hats) cards.replaceChildren(...(caps.length ? group(open ? "做到那件事才有" : "要用材料", open ? "不能修，都壞了才能再拿" : "做壹隻用掉壹份", caps) : []), ...(open ? group("其他帽子", `自己造的做壹隻磨 ${NUM.hats.make}%，可以修；棒球帽不會磨`, rest) : caps.length ? group("隨時能戴", "做幾隻都可以", rest) : [h("div", { class: "wb-cg" }, rest.map(n => cardFor(tab, n, big)))]), ...(miss.length ? group("還沒拿到", `${miss.length} 頂，點壹頂看說明`, miss) : []), ...[ADDONS.hatNote && !free ? ADDONS.hatNote() : null].filter(Boolean)); // 最後壹行是主題展的限定配件（決定 0035）
    else cards.replaceChildren(...rest.map(n => cardFor(tab, n, big)),
      ...(game ? [h("button", { type: "button", class: "wb-c game", title: "拖三個顏料混出目標顏色，越準靈感越多", onClick: () => colorGame(pick.顏色) }, h("span", { class: "wb-a" }, icon("palette")), h("span", { class: "wb-ct" }, h("b", null, "調色小遊戲"), big ? h("small", { class: "wb-say" }, "混出目標顏色，越準靈感越多") : null))] : []));
    afraidBox.replaceChildren(...[afraidBar(tab)].filter(Boolean));
    more.replaceChildren(...[isRolled(tab) ? h("p", { class: "card-note" }, `稀有度不能選：按「做」之後擲 d100，01 是完美作品、${NUM.fumbleFrom}–100 是失敗作。可以花心情把骰子壓低。`) : null].filter(Boolean));
    drawHat();
  };
  narrow.addEventListener("change", drawHat); UI.cleanup.push(() => narrow.removeEventListener("change", drawHat), () => hatStage(null));
  cards.addEventListener("keydown", e => {
    if (!["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"].includes(e.key)) return;
    const all = $$(".wb-c", cards), i = all.indexOf(document.activeElement);
    if (i < 0) return;
    const cols = getComputedStyle(all[i].parentElement).gridTemplateColumns.split(" ").length, step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key];
    all[clampN(i + step, 0, all.length - 1)].focus(); e.preventDefault();
  });
  const select = (cat, name) => {
    if (pick[cat] === name) return;
    UI.undo.push(Object.assign({}, pick)); UI.undo = UI.undo.slice(-30);
    pick[cat] = name;
    const c0 = $$(".wb-c", cards).find(x => x.dataset.name === name), y = c0 ? c0.getBoundingClientRect().top : 0;
    look = null;
    drawAll("jump");
    const c1 = cat === "帽子" && narrow.matches && c0 ? $$(".wb-c", cards).find(x => x.dataset.name === name) : null;
    if (c1) { window.scrollBy(0, c1.getBoundingClientRect().top - y); seeHat(name); }
    persist();
  };
  const drawFoot = () => {
    const box = cellarFxBox(pick); // 11-14：選項在地下的效果和數字，做之前就看得到
    box.open = fxOpen;
    box.addEventListener("toggle", () => { fxOpen = box.open; });
    foot.replaceChildren(h("div", { class: "wb-poss" }, h("span", null, "你已經打開的可能性"), h("b", null, num(possibilities(P))), possibilities(P) <= knownTotal(P) ? h("small", null, `／${num(knownTotal(P))}`) : null, h("small", { class: "wb-mul" }, cats().map(c => usable(P, c).length).join(" × "))), box);
  };
  const drawAll = anim => {
    const had = document.activeElement && cards.contains(document.activeElement) ? document.activeElement.dataset.name : null;
    drawFrog(anim); drawPlate(); drawMake(); drawTools(); drawDrawers(); drawCards(); drawFoot();
    if (had) { const c = $$(".wb-c", cards).find(x => x.dataset.name === had); if (c) c.focus({ preventScroll: true }); } // 用鍵盤選的：重畫之後還停在同壹張
  };

  async function rollAll() {
    if (rolling) return;
    rolling = true;
    UI.undo.push(Object.assign({}, pick)); UI.undo = UI.undo.slice(-30);
    snd("dice");
    const cs = CATS.filter(c => !isRolled(c) && !hold[c]);
    const final = {};
    cs.forEach(c => { final[c] = pickOne(rollable(c)); });
    const steps = motionOff() ? 1 : 9;
    for (let s = 0; s < steps; s++) {
      cs.forEach(c => { pick[c] = pickOne(rollable(c)); });
      frogBox.innerHTML = frogHTML(pick);
      $$(".wb-c", cards).forEach(x => x.classList.toggle("flash", x.dataset.name === pick[tab]));
      await wait(55 + s * 14);
    }
    Object.assign(pick, final);
    rolling = false;
    if (UI.screen === "workshop") drawAll("jump");
    persist();
  }
  function make() {
    if (rolling) return; // 還在換的時候按「做」：等它停，才不會做到中間閃過的那壹隻
    if (free) { quietGo("reveal", { res: finishMake(P, Object.assign({}, pick), {}) }); return; }
    const plan = makePlan(pick);
    if (plan && plan.way === "no") { snd("click"); if (tab !== "帽子") { tab = "帽子"; UI.params.tab = tab; drawDrawers(); } showHat(pick.帽子); const w = $(".wb-hat .wb-lend") || $(".wb-hat .wb-way, .wb-hat .wb-again"); if (w) { w.classList.remove("look"); void w.offsetWidth; w.classList.add("look"); w.scrollIntoView({ block: "center", behavior: motionOff() ? "auto" : "smooth" }); } return; } // 做不了：帶去看怎麼拿
    if (plan && plan.way === "fix" && plan.by === "clasp" && plan.can.ok && !twice.press()) { snd("click"); return; } // 帽扣要自己選才花（決定 0231）：按兩下才算
    if (plan && plan.can && plan.can.ok) readyHat(plan, pick.帽子);
    const r = startMake(P, Object.assign({}, pick));
    if (!r.ok) { snd("error"); note(plan && plan.why ? plan.why : r.reason, "bad"); return; }
    const mq = maniaQuirk(P); // 紅色狂這類：少花或多花的那 1 靈感飄出來，再留壹則提示
    if (mq) { const hit = pick[mq.cat] === mq.opt, t = `${quirkName(mq)}：${hit ? "少花" : "多花"} 1 靈感`; FX.floatText(makeBtn, t, hit ? "good" : "bad"); note(`${t}（這次花 ${r.cost} 靈感）`, hit ? "good" : "bad"); }
    const now = plan && makePlan(pick), hatUsed = now && now.way === "use" ? now : null; // 挑好的那壹頂，揭曉才真的磨
    updateStatus();
    quietGo("reveal", { pick: Object.assign({}, pick), roll: r.roll, hat: hatUsed ? hatUsed.id : undefined, hatTo: hatUsed ? hatUsed.to : undefined, hatLast: hatUsed ? hatUsed.last : undefined });
  }
  placeTarget(stage, ["hat"], name => {
    if (!usable(P, "帽子").includes(name)) return false;
    select("帽子", name);
    frogBox.classList.remove("hat-snap"); void frogBox.offsetWidth; frogBox.classList.add("hat-snap");
    snd("click");
    return true;
  });
  drawAll();
  if (P.bout && P.bout.i === 2) every(() => { if (!$(".fx-overlay")) rollAll(); }, 1700);
};
