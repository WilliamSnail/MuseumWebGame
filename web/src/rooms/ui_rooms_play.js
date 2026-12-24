// ================================================================
//  第 3 版的畫面：選職業、技能成長、融合室、館長室、地下收藏庫、每週特展
// ================================================================
// ---------- 選職業（系統 L） ----------
// ---------- 第 4 版：從別的檔拿的（從第 3 版轉成模組時自動產生；之後新增用到的名字就手動加） ----------
import { CELLAR_POWER, CELLAR_REWARDS, COLOR_POWER, LEGACY, LIMITED_FX, MOOD_BEATS, NUM, SKILLS, UPGRADES } from "../../../shared/core/config.js";
import { BOOK_SEQUELS, FUSION_TEXT, JOBS, JOB_TEXT, LEGACY_TEXT, RECIPE_TEXT, ROOM_HINTS3, SKILL_TEXT, UPGRADE_TEXT, VISITOR_TEXT } from "../../../shared/core/systems_text.js";
import { BOOK4, ENDING_CELLAR } from "../../../shared/cellar/text.js";
import { ENDINGS, FORBIDDEN_BOOKS, NEXT_VISITOR } from "../../../shared/core/content.js";
import { ART } from "../core/art.js";
import { FX } from "../fx/fx.js";
import { CATS, ROLLED, activeQuirks, asList, clampN, decoOpen, exhibitById, fill, finishMake, fromKey, isFree, maxSan, nextVisitor, num, pad, partOf, quirkName, rarityRank } from "../../../shared/core/logic.js";
import { buyUpgrade, canFuse, limitedFxShort, cellarAdvance, cellarApply, cellarFloors, cellarResolve, currentRoom, fusionBlood, fusionChances, fusionLeft, fusionLimit, fusionPrice, fusionRarityCost, healInjured, injureDaysOf, leaveCellar, matchMix, matchRecipe, memberPower, pairIdOf, paletteView, repairFailed, skillGrowth, startCellar, startFusion, teamPower, upgradeState } from "../../../shared/core/systems.js";
import { cellarFloor, hasUp, isCapMat, teamItems } from "../../../shared/core/logic_base.js";
import { jobInfo, jobSkill, skillOf } from "../../../shared/core/legacy.js";
import { FRESH_KEY, freshUnder, isFresh, markFresh } from "../../../shared/core/fresh.js";
import { RETIRE_ENDINGS, cellarDarkLoss, chooseJob, legacyOptions, retireCheck, traitDesc, traitHits, traitName, traitTag, visitorMade, visitorRecord } from "../../../shared/core/legacy.js";
import { cleanName, renameVisitor } from "../../../shared/social/visitors.js";
import { ADDONS, P, PANELS, SCREENS, setCellarSnd, actionTick, ask, collectionItems, costText, freshMark, freshTag, go, inspHave, itemHTML, itemTitle, limitPill, lossFlow, miniLayer, persist, persistNow, placard, placeTarget, ptNode, quirkCard, rerender, sanFlow, sanShort, sanWords, showEvents, updateStatus } from "../core/ui_core.js"; import { $, $$, UI, sndFile, btn, h, holdFor, icon, later, note, snd, wait } from "../core/ui_dom.js"; import { collectionStrip } from "../core/ui_strip.js";
import { onescreenDrawer, roomHead } from "../core/ui_room.js";
import { pickGrid } from "../core/ui_pickgrid.js";
import { hatKeepRow, keepOn } from "../panels/ui_hatkeep.js";
import { SOCIAL } from "../../../shared/social/gifts.js";
import { crewPartFx } from "../../../shared/cellar/crew.js";

// 選職業（每一位參觀者都一樣，第一位也是；11-08 翊文：「6 個職業自己選，再抽優缺點」，決定 0028）：
//   從 6 個職業選一個 → 抽一個小優點、一個小缺點（shared/core/legacy.js 的 chooseJob）→ 馬上存檔 → 蓋一張卡寫抽到什麼、有什麼效果（drawReveal）。
//   抽到就定了，不能重抽：存好之後 P.job 有值，重新整理也不會再選。
//   以前換人時是從 3 位候選人挑（pickCandidate，拿掉了）。候選人那一頁原本有的「前一位留下的」「取名字」搬到這一頁，做法照舊。
export function pickJob() {
  return new Promise(res => {
    if (!P || isFree(P) || P.job || typeof JOBS === "undefined") { res((P && P.job) || null); return; }
    const m = miniLayer(JOB_TEXT.pick, JOB_TEXT.sub);
    m.card.classList.add("wide", "job-modal");
    const got = legacyLine(P.legacy); // 前一位留下的（以前寫在候選人上面）：選職業之前就看得到，例如傳下來的技能
    if (got) m.card.append(h("p", { class: "cand-got" }, icon(P.legacy.type === "relic" ? "medal" : "star"), h("span", null, got)));
    // 理智歸零、退休換人時，新的這位還沒有名字：在這裡取（不填就叫「第 N 位參觀者」）。從標題「新參觀者」來的已經取好了
    let nameBox = null;
    const nameErr = h("p", { class: "vs-err", role: "alert" });
    if (!P.vname) {
      nameBox = nameInput("", `第 ${P.visitor} 位參觀者`);
      m.card.append(h("label", { class: "cand-name" }, h("b", null, VISITOR_TEXT.candName), nameBox, h("small", null, legacyFill(VISITOR_TEXT.candNameHint, { x: P.visitor }))), nameErr);
    }
    m.card.append(h("p", { class: "job-draw-note" }, icon("dice"), h("span", null, LEGACY_TEXT.drawNote)));
    let busy = false;
    const grid = h("div", { class: "job-grid" }, JOBS.map(j => {
      const b = h("button", { type: "button", class: "job" },
        h("span", { class: "job-badge", html: ART.jobBadge ? ART.jobBadge(j.id) : ART.icon("medal") }),
        h("b", null, j.name), h("span", { class: "job-skill" }, `拿手：${j.skill}`),
        h("span", { class: "job-desc" }, j.desc), j.motto ? h("span", { class: "job-motto" }, `「${j.motto}」`) : null);
      b.addEventListener("click", async () => {
        if (busy) return;
        if (nameBox && nameBox.value.trim()) {
          if (!renameVisitor(P, P.vid, nameBox.value)) { nameErr.textContent = nameError(nameBox.value); snd("error"); nameBox.focus(); return; }
        }
        const r = chooseJob(P, j.id);
        if (!r) return;
        busy = true;
        persistNow(); // 抽到的馬上存（不等幾秒），重新整理也不能重抽
        m.close(); snd("unlock");
        updateStatus();
        await drawReveal(r);
        note(legacyFill(LEGACY_TEXT.drawDone, { who: visitorLabel(P), job: j.name, perk: traitName(r.perk), flaw: traitName(r.flaw) }), "good");
        if (UI.screen === "lobby") rerender(); // 大廳旁邊的「誰在館裡」換成新的名字、職業（11-08）
        res(j.id);
      });
      return b;
    }));
    m.card.append(grid);
    (nameBox || grid.querySelector("button")).focus();
  });
}
// 選好職業之後蓋的卡（決定 0028）：抽到的小優點、小缺點（名字＋效果）、拿手和技能（加減多少）、開場的心情和理智。
// 已經存好了，這裡只是給玩家看清楚；只有「知道了」，沒有重抽
export function drawReveal(r) {
  return new Promise(res => {
    const j = jobInfo(r.job);
    const m = miniLayer(LEGACY_TEXT.drawTitle, legacyFill(LEGACY_TEXT.drawSub, { who: visitorLabel(P), job: j.name }));
    m.card.classList.add("wide", "draw-modal");
    const sign = v => (v > 0 ? `+${v}` : `−${-v}`);
    const whyOf = what => r.why.filter(w => w.what === what).map(w => `${w.id === "legacy" ? LEGACY_TEXT.drawLegacy : traitName(w.id)} ${sign(w.v)}`).join("、");
    const fromTo = (a, b, what) => (a === b ? String(b) : `${a} → ${b}${whyOf(what) ? `（${whyOf(what)}）` : ""}`);
    const drawn = (id, kind, i) => (id ? h("div", { class: "draw-card " + kind, style: { "--i": i } },
      h("span", { class: "draw-kind" }, kind === "perk" ? LEGACY_TEXT.perk : LEGACY_TEXT.flaw),
      h("b", { class: "draw-name" }, traitName(id)),
      h("span", { class: "draw-desc" }, traitDesc(id))) : null);
    const skills = h("div", { class: "cand-skills" }, SKILLS.map(s => {
      const d = r.delta[s] || 0;
      return h("span", { class: "cand-sk" + (s === r.main ? " main" : "") + (d > 0 ? " up" : d < 0 ? " down" : "") },
        h("small", null, s), h("b", null, String(r.skills[s])), d ? h("i", null, sign(d)) : null);
    }));
    const ok = btn(LEGACY_TEXT.drawOk, () => { m.close(); res(); }, "primary");
    m.card.append(
      h("div", { class: "draw-head" }, h("span", { class: "job-badge", html: ART.jobBadge ? ART.jobBadge(r.job) : ART.icon("medal") }),
        h("span", { class: "draw-id" }, h("b", null, j.name), h("span", { class: "job-skill" }, `拿手：${r.main} ${r.value}`))),
      h("div", { class: "draw-cards" }, drawn(r.perk, "perk", 0), drawn(r.flaw, "flaw", 1)),
      skills,
      r.moodAgain ? h("p", { class: "cand-start" }, `賭徒的運氣：心情再擲壹次是 ${r.moodAgain.value}，取高的`) : null,
      h("p", { class: "cand-start" }, `開場：心情 ${fromTo(r.moodFrom, r.mood, "mood")}・理智 ${fromTo(r.sanityFrom, r.sanity, "sanity")}`),
      h("div", { class: "rv-btns" }, ok));
    snd("flip");
    ok.focus();
  });
}
// 技能成長（CoC 的經驗檢定）：每天第一次進館
export function growthFlow() {
  return new Promise(res => {
    if (!UI.pendingGrowth || !P || isFree(P)) { res(); return; }
    UI.pendingGrowth = false;
    const g = skillGrowth(P);
    persist();
    if (!g.length) { res(); return; }
    const m = miniLayer("技能成長", "昨天用成功過的技能，擲 d100 比技能值大就 +1D10。");
    const why = traitHits(P, "growth").map(traitTag).join("、"); // 小優點「學得快」、小缺點「慢熱」（11-08）
    m.card.append(h("div", { class: "growth" }, g.map(x => h("p", null,
      h("b", null, x.skill), `：擲出 ${pad(x.roll.total, 2)}　`,
      x.up ? h("span", { class: "good" }, `＞ ${x.value - x.gain}，+${x.gain} → ${x.value}${x.adj && why ? `（${why}）` : ""}`) : `≤ ${x.value}，這次沒有長進`))),
      h("div", { class: "rv-btns" }, btn("好", () => { m.close(); res(); }, "primary")));
    g.filter(x => x.up).forEach(x => note(fill(JOB_TEXT.growth, x.skill), "good"));
    m.card.querySelector(".btn").focus();
  });
}

// ---------- 參觀者一位接一位（翊文 11-08，roguelike 的繼承；規則在 shared/core/legacy.js） ----------
// LEGACY_TEXT 裡的 {名字} 換成值
export const legacyFill = (t, o = {}) => Object.keys(o).reduce((s, k) => s.split("{" + k + "}").join(String(o[k])), String(t));
// 遺物（或前任留下的遺物）→ 收藏列的格式，畫圖、寫名字用
export function relicItem(r) {
  if (!r || typeof r.key !== "string") return null;
  if (r.kind === "pillow") return { kind: "pillow", key: r.key };
  const pick = fromKey(r.key);
  return pick ? { kind: r.kind, key: r.key, pick, perfect: !!r.perfect } : null;
}
// 前一位留給這一位的東西，寫成一句話
export function legacyLine(L) {
  if (!L) return null;
  const who = whoOf(L.from, L.fromName); // 11-08：有名字寫名字（以前的沒有，寫「第 N 位參觀者」）
  if (L.type === "relic") { const it = relicItem(L); return legacyFill(L.mood ? LEGACY_TEXT.gotRelic : LEGACY_TEXT.gotRelicNoMood, { who, name: it ? itemTitle(it) : "?", mood: L.mood }); }
  if (L.type === "skill") return legacyFill(LEGACY_TEXT.gotSkill, { who, skill: L.skill, plus: L.plus });
  return null;
}
// ---------- 多位參觀者的名字（11-08 翊文：「玩家可以選擇和命名多個參觀者」，決定 0018；規則在 shared/social/visitors.js） ----------
// 名字是玩家打的字：一律用 h() 的字串（純文字）放，不用 html:
// 稱呼：有名字「阿明（第 2 位參觀者）」，沒有「第 2 位參觀者」
export const whoOf = (n, name) => (name ? `${name}（第 ${n || 1} 位參觀者）` : `第 ${n || 1} 位參觀者`);
export const visitorLabel = v => whoOf(v && v.visitor, v && v.vname);
// 名字為什麼不行（cleanName 回傳 null 的時候）
export function nameError(raw) {
  const t = String(raw == null ? "" : raw).trim();
  if (!t) return VISITOR_TEXT.errEmpty;
  if ([...t].length > LEGACY.nameMax) return legacyFill(VISITOR_TEXT.errLong, { max: LEGACY.nameMax });
  return VISITOR_TEXT.errBad;
}
export function nameInput(value, placeholder) {
  return h("input", { class: "t-input vs-input", type: "text", maxlength: String(LEGACY.nameMax), autocomplete: "off", spellcheck: "false",
    placeholder: placeholder || VISITOR_TEXT.placeholder, value: value || "", "aria-label": VISITOR_TEXT.label });
}
// 問名字（新參觀者、改名字）：回傳整理好的名字；按「算了」或 Esc 回傳 null
export function askVisitorName({ title = VISITOR_TEXT.add, sub = "", value = "", ok = VISITOR_TEXT.next } = {}) {
  return new Promise(res => {
    const m = miniLayer(title, sub);
    m.card.classList.add("vs-ask");
    const input = nameInput(value);
    const err = h("p", { class: "vs-err", role: "alert" });
    const done = v => { m.close(); res(v); };
    const form = h("form", { class: "vs-form" }, input, err,
      h("div", { class: "rv-btns" }, h("button", { type: "submit", class: "btn primary" }, ok), btn(VISITOR_TEXT.cancel, () => done(null), "ghost")));
    form.addEventListener("submit", e => {
      e.preventDefault();
      const nm = cleanName(input.value);
      if (!nm) { err.textContent = nameError(input.value); snd("error"); input.focus(); return; }
      done(nm);
    });
    m.layer.addEventListener("keydown", e => { if (e.key === "Escape") { e.stopPropagation(); done(null); } });
    m.card.append(form);
    input.focus(); input.select();
  });
}
// 小優點、小缺點的小框（館長室的名片、牆上的詳細）
export function traitBox(id, kind) {
  if (!id) return null;
  return h("span", { class: "cand-trait " + kind }, h("b", null, `${kind === "perk" ? LEGACY_TEXT.perk : LEGACY_TEXT.flaw}・${traitName(id)}`), h("span", null, traitDesc(id)));
}
// A. 換人之前：留一樣東西給下一位。回傳 nextVisitor 要的 leave（{ type: "relic", item }、{ type: "skill" }、null ＝什麼都不留）
export function legacyFlow() {
  return new Promise(res => {
    if (!P || isFree(P)) { res(null); return; }
    const opt = legacyOptions(P);
    const m = miniLayer(legacyFill(LEGACY_TEXT.leaveTitle, { who: visitorLabel(P) }), LEGACY_TEXT.leaveSub);
    m.card.classList.add("wide", "lg-modal");
    const body = h("div", { class: "lg-body" });
    m.card.append(body);
    const done = v => { m.close(); res(v); };
    const showMain = () => {
      const relicB = h("button", { type: "button", class: "lg-opt", disabled: !opt.relic.ok }, h("span", { class: "lg-ic" }, icon("medal")), h("b", null, LEGACY_TEXT.relic),
        h("span", { class: "lg-desc" }, opt.relic.ok ? legacyFill(opt.relic.mood ? LEGACY_TEXT.relicDesc : LEGACY_TEXT.relicDescNoMood, { who: visitorLabel(P), mood: opt.relic.mood }) : LEGACY_TEXT.relicNone));
      relicB.addEventListener("click", () => { snd("click"); showRelic(); });
      const skillB = opt.skill.ok ? h("button", { type: "button", class: "lg-opt" }, h("span", { class: "lg-ic" }, icon("star")), h("b", null, LEGACY_TEXT.skill),
        h("span", { class: "lg-desc" }, legacyFill(LEGACY_TEXT.skillDesc, opt.skill))) : null;
      if (skillB) skillB.addEventListener("click", () => { snd("unlock"); done({ type: "skill" }); });
      body.replaceChildren(h("div", { class: "lg-grid" }, relicB, skillB), h("div", { class: "rv-btns" }, btn(LEGACY_TEXT.none, () => done(null), "ghost")));
      (opt.relic.ok ? relicB : skillB || body.querySelector(".btn")).focus();
    };
    const showRelic = () => {
      let chosen = null;
      const preview = h("div", { class: "lg-preview" }, h("div", { class: "relic-glass" }), h("div", { class: "lg-pv-t" }, h("b", null, LEGACY_TEXT.relicEmpty), h("span", { class: "relic-label" }, legacyFill(LEGACY_TEXT.relicLabel, { who: visitorLabel(P) }))));
      const ok = btn([icon("medal"), " ", LEGACY_TEXT.relicOk], () => { if (chosen) { snd("unlock"); done({ type: "relic", item: { kind: chosen.kind, key: chosen.key } }); } }, "primary", { disabled: true });
      const kinds = ["pepe", "failed", "pillow", "repaired"];
      const strip = collectionStrip({ tabs: kinds, start: kinds.find(k => collectionItems(k).length) || "pepe", title: LEGACY_TEXT.relicPick, hint: LEGACY_TEXT.relicHint,
        onPick: item => {
          chosen = item; ok.disabled = false; snd("click");
          preview.replaceChildren(h("div", { class: "relic-glass" }, h("div", { class: "relic-art", html: itemHTML(item) })),
            h("div", { class: "lg-pv-t" }, h("b", null, itemTitle(item)), h("span", { class: "relic-label" }, legacyFill(LEGACY_TEXT.relicLabel, { who: visitorLabel(P) }))));
          strip.refresh();
        },
        selected: item => !!chosen && chosen.kind === item.kind && chosen.key === item.key });
      body.replaceChildren(preview, strip, h("div", { class: "rv-btns" }, ok, btn(LEGACY_TEXT.back, showMain, "ghost")));
      const first = strip.querySelector(".strip-item");
      if (first) first.focus({ preventScroll: true });
    };
    showMain();
  });
}
// ---------- 退休換人（11-08 翊文：「好，加些其他的」，docs/決定/0025-退休換人.md；規則在 shared/core/legacy.js 的 retireCheck） ----------
// 結局的名字（牆上「看完「館長」，退休了。」）
export function endingTitle(id) {
  if (id === "cellar") return (typeof ENDING_CELLAR !== "undefined" && ENDING_CELLAR.title) || id;
  return (ENDINGS[id] && ENDINGS[id].title) || id;
}
// 牆上「怎麼結束的」：退休的那幾種（理智歸零另外寫）
export function retireWords(endedBy) {
  if (endedBy === "retire") return LEGACY_TEXT.endRetire;
  if (RETIRE_ENDINGS.includes(endedBy)) return legacyFill(LEGACY_TEXT.endEnding, { ending: endingTitle(endedBy) });
  return null;
}
// 不能退休的原因寫成字
export function retireReason(c) {
  const t = { dark: LEGACY_TEXT.notDark, bout: LEGACY_TEXT.notBout, cellar: LEGACY_TEXT.notCellar, picking: LEGACY_TEXT.notPicking }[c.reason];
  return t || (c.reason === "new" ? legacyFill(LEGACY_TEXT.notNew, { x: c.days || 1 }) : "");
}
// 換下一位（理智歸零、退休都走這裡）：留一樣東西（A）→ 寫上牆（D）→ 擲心情 → 選職業、抽小優缺點、取名字（C，決定 0028）。endedBy ＝怎麼結束的
export async function retireFlow(endedBy) {
  const who = visitorLabel(P);
  const leave = await legacyFlow();
  const r = nextVisitor(P, endedBy, leave);
  markFresh(P, "office", "wall:" + r.entry.n); // 館長室的歷任參觀者牆多了一張（導覽列標「新」）
  persist();
  go("lobby", {}, { action: false });
  if (endedBy !== "russia8") note(legacyFill(LEGACY_TEXT.retired, { who }), "neutral");
  await FX.rollOverlay({ title: "下一位參觀者", sub: NEXT_VISITOR.join("　"), spec: "3D6", result: { total: r.total, faces: r.faces }, outcome: { text: `心情 ${P.mood}　理智 ${P.sanity}`, tone: "neutral" } });
  updateStatus();
  await pickJob(); // 從 6 個職業選，再抽小優點、小缺點；還沒有名字就在那一頁取
  return r;
}
// 館長室名片下面的「退休」：不用等理智用完。確認兩次
export function retireBox() {
  const c = retireCheck(P, "office");
  const b = btn(LEGACY_TEXT.officeBtn, async () => {
    if (UI.busy || !retireCheck(P, "office").ok) return;
    const who = visitorLabel(P);
    if (!(await ask(legacyFill(LEGACY_TEXT.officeAsk1, { who }), LEGACY_TEXT.retireYes, LEGACY_TEXT.retireNo))) return;
    if (!(await ask(legacyFill(LEGACY_TEXT.officeAsk2, { who }), LEGACY_TEXT.retireYes, LEGACY_TEXT.retireNo))) return;
    UI.busy = true;
    try { await retireFlow("retire"); } finally { UI.busy = false; }
  }, "ghost danger-line", { disabled: !c.ok });
  return h("div", { class: "retire-box placard" }, h("div", { class: "pl-title" }, icon("hourglass"), " ", LEGACY_TEXT.officeTitle),
    h("p", { class: "pl-line" }, LEGACY_TEXT.officeDesc), b, c.ok ? null : h("p", { class: "sub retire-why" }, retireReason(c)));
}
// 理智在哪裡用完（P.visit.where 記的是理智檢定的來源）→ 「在畫廊看「雕像」的時候」
export function whereWords(src) {
  const s = String(src || "");
  if (!s) return null;
  if (s.startsWith("book:")) {
    const id = s.slice(5), b = [].concat(FORBIDDEN_BOOKS || [], BOOK4 ? [BOOK4] : [], BOOK_SEQUELS || []).find(x => x && x.id === id);
    return b ? `在讀禁書《${b.title}》的時候` : "在讀禁書的時候";
  }
  if (s.startsWith("cellar:")) return `在地下收藏庫 B${s.slice(7, 8)}`;
  if (s === "fusion") return "在融合室";
  if (s === "beyond") return "在圖鑑室";
  const ex = exhibitById(s);
  return ex && ex.title ? `在畫廊看「${ex.title}」的時候` : null;
}

// ---------- 融合室（系統 J） ----------
let fuse3d = null; // 載好的立體演出 { altar, play }（fusion/fusion_3d.js）
const PARENT = ["爸爸", "媽媽"];
// 挑爸媽（共用的大格子）：挑好壹隻，另壹座還空著就接著挑，兩座都有了就關掉
function pickParent(first) {
  let i = first;
  const at = k => (UI.fusion[k] ? fusionItemUI(UI.fusion[k].key) : null), other = () => at(1 - i);
  const why = it => { const o = other(); if (!o) return ""; if (o.key === it.key && (P.pepes[it.key].n || 1) < 2) return "已經放了"; return !isFree(P) && P.day.pairs[pairIdOf(o, it)] ? "今天融過了" : ""; };
  pickGrid({ title: () => "挑" + PARENT[i], lead: () => (other() ? `${PARENT[1 - i]}是「${itemTitle(other())}」` : "挑好壹隻，會接著挑另壹隻"), done: "關掉",
    used: it => !!why(it), usedWord: why, strip: { tabs: ["pepe"], selected: it => !!UI.fusion[i] && UI.fusion[i].key === it.key },
    onPick: it => { if (why(it)) return false; UI.fusion[i] = { key: it.key }; snd("submit"); rerender(); if (other()) return "done"; i = 1 - i; return true; } });
}
SCREENS.fusion = root => {
  const slots = UI.fusion || (UI.fusion = [null, null]);
  slots.forEach((s, i) => { if (s && !P.pepes[s.key]) slots[i] = null; });
  const altar = h("div", { class: "altar" + (slots[0] && slots[1] ? " ready" : "") }, h("div", { class: "altar-art", html: ART.altar ? ART.altar() : "" }));
  const slotEl = i => {
    const it = slots[i] ? { kind: "pepe", key: slots[i].key, pick: fromKey(slots[i].key), perfect: !!(P.pepes[slots[i].key] || {}).perfect } : null;
    const el = h("div", { class: `altar-slot s${i}` + (it ? " full" : ""), "aria-label": it ? `融合台 ${i + 1}：${itemTitle(it)}` : `融合台 ${i + 1}：空的` },
      h("div", { class: "altar-frog", html: it ? itemHTML(it) : "" }),
      it ? h("div", { class: "altar-label" }, itemTitle(it)) : btn("挑" + PARENT[i], null, "primary altar-pick"),
      it ? h("button", { type: "button", class: "icon-btn ped-x", "aria-label": "拿下來", onClick: e => { e.stopPropagation(); slots[i] = null; rerender(); } }, icon("close")) : null);
    // 按石台（空的有「挑爸爸」的鈕，放好的按了可以換）：手上沒有拿著收藏，就打開大格子。要排在 placeTarget 前面：它放好會把手上的清掉
    el.addEventListener("click", () => { if (!UI.held && !UI.busy) pickParent(i); });
    placeTarget(el, ["pepe"], item => {
      if (item.kind !== "pepe") { note("只有佩佩能放上融合台。", "bad"); return false; }
      slots[i] = { key: item.key }; snd("submit"); later(rerender, 200); return true;
    });
    return el;
  };
  altar.append(slotEl(0), slotEl(1));
  const n = Object.keys(P.pepes).length;
  const info = h("div", { class: "fusion-info" }), read = h("div", { class: "fusion-read" }); // 右邊兩塊：說明（自己捲）、最下面的融合鈕（不蓋到說明）
  let foot = null, keep = null; // keep：小孩不要用我的帽子（決定 0231，帽子還沒打開就沒有）
  const A = slots[0] && fusionItemUI(slots[0].key), B = slots[1] && fusionItemUI(slots[1].key);
  fuse3d = null; // 兩隻都就位才載立體的演出（three.js 很大）；還沒載好就按融合，用原本的縮小動畫
  if (A && B) import("./fusion/fusion_3d.js").then(m => m.fusePrep([itemHTML(A), itemHTML(B)])).then(play => { if (play && altar.isConnected) fuse3d = { altar, play }; }, () => {});
  if (A && B) {
    info.classList.add("ready");
    const ch = fusionChances();
    const rec = matchRecipe(A, B);
    const rt = rec && typeof RECIPE_TEXT !== "undefined" ? RECIPE_TEXT[rec.id] : null;
    const rows = CATS.filter(c => c !== ROLLED && (!partOf(c).deco || decoOpen(P, c))).map(c => {
      const mut = partOf(c).options.filter(o => o.mutant).map(o => o.name);
      const cell = x => (c === "帽子" && !isFree(P) && isCapMat(x.pick[c]) ? `${x.pick[c]}（不會遺傳）` : x.pick[c]); // 九頂鴨舌帽（決定 0223）
      return h("tr", null, h("td", null, c), h("td", null, cell(A)), h("td", null, cell(B)), h("td", { class: "sub" }, mut.length ? mut.join("、") : "隨機"));
    });
    const blood = fusionBlood(A, B), price = fusionPrice(P, A, B), extra = fusionRarityCost(A, B);
    const mix = matchMix(A, B), mixOn = mix && !(rec && (rec.same || (rec.child && rec.child.顏色)));
    const can = canFuse(P, slots[0] && { kind: "pepe", key: slots[0].key }, slots[1] && { kind: "pepe", key: slots[1].key });
    read.append(...[
      placard([FUSION_TEXT.ready, `每一類：爸爸 ${ch.a}%、媽媽 ${ch.b}%、突變 ${ch.mutate}%`]),
      h("p", { class: "sub" }, rec ? (P.recipes[rec.id] ? `配方「${rt ? rt.name : rec.id}」會發生。` : "這一對好像會發生什麼特別的事……") : mixOn ? "" : "沒有對上配方。稀有度照樣擲 d100。"),
      mixOn ? h("p", { class: "sub pal-hit" }, P.recipes[mix.id] ? `這兩種顏色會調出「${mix.child.顏色}」。` : "這兩種顏色放在壹起，好像會調出沒看過的顏色……") : null,
      !isFree(P) ? h("p", { class: "sub" }, `血統 ${blood} 點（爸媽愈稀有愈多：稀有 ${NUM.blood}、超稀有 ${NUM.blood * 2}、傳說 ${NUM.blood * 3}${mixOn ? `；調色 +${NUM.mixBlood}` : ""}）`) : null,
      !isFree(P) ? h("p", { class: "sub" }, `融合要 ${price} 靈感${extra ? `（爸媽稀有，多收 ${extra}）` : ""}${traitHits(P, "fusion").map(t => `（${traitTag(t)}）`).join("")}，還要擲理智（${sanWords(rec && rec.san ? rec.san : NUM.fusionSan)}）`) : null,
      h("details", { class: "onescreen-card fusion-cmp" }, h("summary", null, h("b", null, "爸媽對照"), h("span", { class: "fusion-pal-open" }, "點開看每一類 ▾"), h("span", { class: "fusion-pal-close" }, "收起來 ▴")), h("table", { class: "rtable fusion-table" }, h("thead", null, h("tr", null, h("td", null, ""), h("td", null, "爸爸"), h("td", null, "媽媽"), h("td", null, "突變"))), h("tbody", null, rows)))
    ].filter(Boolean));
    keep = hatKeepRow([slots[0].key, slots[1].key], UI.fuseKeep, on => { UI.fuseKeep = on; snd("click"); rerender(); });
    foot = h("div", { class: "fusion-foot" }, fusionPill(),
      h("div", { class: "rv-btns" }, btn([icon("fusion"), isFree(P) ? " 融合" : ` ${costText("融合", price)}`], () => doFusion(), "primary big", { disabled: !can.ok }), isFree(P) ? null : inspHave(price), can.ok ? null : h("p", { class: "warn-line" }, can.reason)));
  } else { read.append(placard([FUSION_TEXT.empty, "按石台上的「挑爸爸」「挑媽媽」，或把下面的佩佩拖上去。同壹隻有兩隻以上，也可以自己跟自己融合。"])); foot = fusionPill(); }
  // 調色盤收起來（壹個畫面看得完，docs/規劃/介面/介面整合規劃.md 第六步）：點開才有
  read.append(h("details", { class: "onescreen-card fusion-palette" }, h("summary", null, h("b", null, "調色盤"), h("span", { class: "fusion-pal-open" }, "點開看顏色怎麼調 ▾"), h("span", { class: "fusion-pal-close" }, "收起來 ▴")), palettePane()));
  info.append(...[read, keep, foot].filter(Boolean));
  const strip = collectionStrip({ tabs: ["pepe"], title: "你的收藏", hint: "點一隻放上融合台", drag: true, stats: true,
    onPick: item => { const i = slots[0] ? (slots[1] ? 0 : 1) : 0; slots[i] = { key: item.key }; snd("submit"); rerender(); },
    selected: item => slots.some(s => s && s.key === item.key) });
  const newRecipes = freshUnder(P, "codex", FRESH_KEY.recipe("")); // 圖鑑室的配方頁有新的：按鈕上也標「新」（11-08）
  // 壹個畫面看得完（翊文 11-13，U-5 魔法陣＋P-6 零件）：標題壹行｜左邊魔法陣和兩座石台｜右邊說明和融合按鈕｜最下面收藏抽屜
  root.classList.add("onescreen-room", "fusion-onescreen");
  root.append(roomHead("融合室", FUSION_TEXT.intro, btn([icon("scroll"), " 配方圖鑑", newRecipes ? freshTag("tab-fresh") : null], () => go("codex", { tab: "recipes" }), "ghost")),
    h("div", { class: "onescreen-main" },
      h("div", { class: "fusion-stage" }, altar, h("p", { class: "fusion-count" }, `配對的可能性：收藏 ${num(n)} 隻 × ${num(n)} 隻 ＝ ${num(n * n)} 種`)),
      h("aside", { class: "onescreen-side fusion-side" }, info)),
    onescreenDrawer(strip, "你的收藏"));
};
export function fusionItemUI(key) { const e = P.pepes[key]; return e ? { kind: "pepe", key, pick: fromKey(key), perfect: !!e.perfect } : null; }
export async function doFusion() {
  if (UI.busy) return;
  const slots = UI.fusion;
  const f = startFusion(P, { kind: "pepe", key: slots[0].key }, { kind: "pepe", key: slots[1].key }, { noHat: keepOn([slots[0].key, slots[1].key], UI.fuseKeep) });
  if (!f.ok) { snd("error"); note(f.reason, "bad"); return; }
  UI.busy = true;
  try {
    const altar = $(".altar");
    const show = altar && fuse3d && fuse3d.altar === altar ? fuse3d.play(altar) : null;
    if (altar) altar.classList.add(show ? "fusing3d" : "fusing");
    if (show) { UI.cleanup.push(show.end); altar.addEventListener("click", show.rush); } // 點壹下快轉
    snd("fuse"); sndFile("bubbles", 0.4); updateStatus(); persist(); // 融合時咕嘟咕嘟（11-16 翊文，Pixabay「Water Bubbles」）
    await (show ? Promise.race([show.done, holdFor(show.ms + 700)]) : wait(1000)); // 分頁在背景時畫面不走，時間到就往下
    if (!isFree(P)) {
      await sanFlow(f.san, "fusion", "融合", { anchor: altar || undefined, noInvoluntary: true });
      if (P.dark) return;
    }
    if (f.mutations.length) snd("mutate");
    f.mutations.forEach(m => note(fill(FUSION_TEXT.mutate, m.name), "good"));
    await showEvents(f.events);
    UI.fusion = [null, null];
    const fusion = { blood: f.blood, minRarity: f.minRarity, title: f.title, recipe: f.recipe, fixed: f.fixed };
    if (f.fixed || isFree(P)) go("reveal", { res: finishMake(P, f.child, { natural: 50, fusion }), from: "fusion" });
    else go("reveal", { pick: f.child, roll: f.roll, fusion, from: "fusion" });
  } finally { UI.busy = false; }
}

// ---------- 館長室（升級、名片、修復台、送館友、歷任參觀者） ----------
SCREENS.office = (root, params) => {
  // 「送館友」要登入才有（單機沒有館友）：沒登入的人不放這個頁籤，網址帶 tab=trade 也回到名片
  const tab = params.tab === "trade" && !UI.net ? "sheet" : params.tab || "sheet";
  const OFFICE_IC = { sheet: "info", upgrades: "plus", repair: "hammer", trade: "share", history: "hourglass" };
  const tabs = h("div", { class: "seg big-tabs" }, [["sheet", "參觀者名片"], ["upgrades", "工坊升級"], ["repair", "修復台"], ["trade", "送館友"], ["history", JOB_TEXT.history]].filter(([id]) => id !== "trade" || UI.net).map(([id, n]) =>
    h("button", { type: "button", class: "seg-btn" + (id === tab ? " on" : ""), "aria-pressed": String(id === tab), onClick: () => go("office", { tab: id }, { action: false }) }, icon(OFFICE_IC[id]), h("span", null, n),
      (id === "upgrades" && freshUnder(P, "office", FRESH_KEY.up(""))) || (id === "history" && freshUnder(P, "office", "wall:")) ? freshTag("tab-fresh") : null))); // 有第壹次買得起的升級（11-08）；牆上多了一位參觀者（11-08，key 是 "wall:第幾位"）
  root.classList.add("onescreen-room", "office-onescreen", "onescreen-flow", "off-tab-" + tab);
  const body = tab === "sheet" ? officeSheet() : tab === "upgrades" ? officeUpgrades() : tab === "repair" ? officeRepair() : tab === "trade" ? officeTrade() : officeHistory();
  root.append(roomHead("館長室", (typeof ROOM_HINTS3 !== "undefined" && ROOM_HINTS3.office) || ""), tabs, h("div", { class: "onescreen-main off-main" }, h("div", { class: "off-stage" }, body)));
};
export function officeSheet() {
  if (isFree(P)) return placard(["自由模式", "自由模式沒有職業，也不擲骰。"]);
  if (!P.job) return h("div", null, placard(["還沒選職業"]), btn("選職業", async () => { await pickJob(); rerender(); }, "primary"));
  const j = jobInfo(P.job);
  const main = jobSkill(P.job);
  return h("div", { class: "sheet" },
    h("div", { class: "sheet-head placard" },
      h("div", { class: "sheet-badge", html: ART.jobBadge ? ART.jobBadge(P.job) : "" }),
      h("div", null, h("div", { class: "pl-title" }, `${visitorLabel(P)}・${j.name}`), j.desc ? h("div", { class: "pl-line" }, j.desc) : null, j.motto ? h("div", { class: "pl-aside" }, `「${j.motto}」`) : null,
        // 參觀者一位接一位（11-08）：這一位的小優缺點、前一位留下的
        P.perk || P.flaw || P.legacy ? h("div", { class: "sheet-traits" }, traitBox(P.perk, "perk"), traitBox(P.flaw, "flaw"),
          legacyLine(P.legacy) ? h("p", { class: "cand-got" }, icon(P.legacy.type === "relic" ? "medal" : "star"), h("span", null, legacyLine(P.legacy))) : null) : null)),
    h("div", { class: "sheet-left" }, h("div", { class: "sheet-stats" },
      [["心情", `${P.mood}／99`], ["理智", `${P.sanity}／${maxSan(P)}`], ["佩佩神話", String(P.myth)], ["靈感", String(P.insp)], ["做過", `${P.stats.made} 隻`], ["融合", `${P.stats.fused || 0} 次`]].map(([k, v]) => h("div", { class: "stat" }, h("span", null, k), h("b", null, v)))),
      // 怪癖放在數字正下方（翊文 11-08：「怪癖要上面一點才看的到」）
      // 11-09（決定 0027）：卡片上寫要做的那件事、還剩幾分鐘；時間到的不列
      activeQuirks(P).length ? h("div", { class: "sheet-quirks" }, h("div", { class: "sq-title" }, icon("eye"), "怪癖"), activeQuirks(P).map(q => quirkCard(q))) : null,
      ADDONS.sheet ? ADDONS.sheet() : null), // 穿了什麼裝備（決定 0032，ui_shop.js）。放左邊這壹欄：以前排在技能下面那壹列，左邊空壹大塊（翊文 11-10）
    h("div", { class: "skills placard" }, h("div", { class: "pl-title" }, "技能"),
      SKILLS.map(s => h("div", { class: "skill-row" + (s === main ? " main" : "") },
        h("span", { class: "skill-n" }, s, s === main ? "（拿手）" : ""),
        h("span", { class: "skill-bar" }, h("i", { style: { width: skillOf(P, s) + "%" } })),
        h("b", null, String(skillOf(P, s))),
        h("span", { class: "skill-tick", title: "今天用成功過，明天會擲成長" }, P.skillTicks[s] ? "✓" : ""),
        h("span", { class: "skill-desc sub" }, (typeof SKILL_TEXT !== "undefined" && SKILL_TEXT[s]) || "", traitHits(P, "skill:" + s).map(t => `（${traitTag(t)}）`).join("")))), // 放大鏡這種裝備（決定 0032）
      h("p", { class: "sub" }, "擲 d100 ≤ 技能值就成功。用成功過的技能打勾，明天第一次進館擲成長。")),
    h("details", { class: "retire-fold" }, h("summary", null, h("b", null, LEGACY_TEXT.officeTitle), h("span", { class: "off-open" }, "點開 ▾"), h("span", { class: "off-close" }, "收起來 ▴")), retireBox())); // 退休（11-08，決定 0025）
}
export function officeUpgrades() {
  return h("div", null, inspHave(), h("div", { class: "badge-grid" }, UPGRADES.map(u => {
    const t = (typeof UPGRADE_TEXT !== "undefined" && UPGRADE_TEXT[u.id]) || { name: u.id, desc: "" };
    const st = upgradeState(P, u.id);
    const b = h("div", { class: "badge upgrade" + (st.state === "owned" ? " got" : "") }, icon(st.state === "owned" ? "check" : "hammer"),
      h("b", null, t.name), h("p", { class: "sub" }, t.desc),
      st.state === "owned" ? h("p", { class: "sub" }, `已經有了・${P.upgrades[u.id]}`) :
      st.state === "req" ? h("p", { class: "sub" }, st.text) :
      btn(costText("買", u.cost), () => {
        const r = buyUpgrade(P, u.id);
        if (!r.ok) { snd("error"); note(r.reason, "bad"); return; }
        snd("unlock"); note(`買了「${t.name}」`, "good"); updateStatus(); persist(); rerender(); showEvents(r.events);
      }, st.ok ? "primary" : "ghost"),
      st.state === "buy" && !st.ok && P.insp < u.cost ? h("p", { class: "up-short" }, `還差 ${u.cost - P.insp} 靈感`) : null);
    return freshMark(b, st.state === "buy" && isFresh(P, "office", FRESH_KEY.up(u.id)));
  })));
}
export function officeRepair() {
  if (!hasUp(P, "repair")) return h("div", null, placard(["修復台還沒買", "在「工坊升級」買了修復台，就能把失敗作修成修復品、治好在地下收藏庫受傷的佩佩。"]), btn("去工坊升級", () => go("office", { tab: "upgrades" }, { action: false }), "primary"));
  const failed = collectionItems("failed");
  const hurt = Object.keys(P.injured).filter(k => P.pepes[k]).map(k => ({ kind: "pepe", key: k, pick: fromKey(k) }));
  return h("div", null, inspHave(),
    h("h3", { class: "sec-title" }, `受傷的佩佩（${hurt.length}）`),
    hurt.length ? h("div", { class: "item-grid" }, hurt.map(it => h("div", { class: "item-card" }, h("div", { class: "si-art", html: itemHTML(it) }),
      h("p", { class: "sub" }, `${itemTitle(it)}・${P.injured[it.key]} 會自己好`),
      btn(costText("治好", NUM.healCost), () => { const r = healInjured(P, it.key); if (!r.ok) { note(r.reason, "bad"); return; } snd("hug"); sndFile("repair", 0.4); note("包紮好了。", "good"); updateStatus(); persist(); rerender(); }, "ghost"))))
      : h("p", { class: "empty" }, "沒有受傷的佩佩。"),
    h("h3", { class: "sec-title" }, `失敗作（${failed.length}）`),
    failed.length ? h("div", { class: "item-grid" }, failed.map(it => h("div", { class: "item-card" }, h("div", { class: "si-art", html: itemHTML(it) }),
      h("p", { class: "sub" }, itemTitle(it)),
      btn(costText("修修看", NUM.repairCost), () => {
        sndFile("repair", 0.4); // 上發條：按下就響，不管修沒修好
        const r = repairFailed(P, it.key);
        if (!r.ok) { snd("error"); note(r.reason, "bad"); return; }
        if (r.check && !r.check.skip) note(`手工藝 ${r.check.roll.total} ≤ ${r.check.target}？${r.fixed ? "成功" : "失手了"}`, r.fixed ? "good" : "bad");
        if (r.fixed) { snd("unlock"); note("修好了，變成修復品。", "good"); showEvents(r.events); }
        updateStatus(); persist(); rerender();
      }, "ghost"))))
      : h("p", { class: "empty" }, `沒有失敗作。擲出 ${NUM.fumbleFrom}–100 才會有。`));
}
// 送館友（11-09，翊文：「這些分享不需要用分享碼了，直接可以選擇館友才對」）：選館友 → 選一隻 → 寄到他的信箱（規則在 shared/social/gifts.js，伺服器在 functions/social/visit.js 的 sendGift）。取代交換碼
export function officeTrade() {
  const free = isFree(P);
  return h("div", { class: "trade" }, h("div", { class: "share-box" },
    h("p", { class: "sub" }, `選一位館友，再挑一隻送給他：寄到他的信箱，他不在線也收得到，上線後自己領（${SOCIAL.mailDays} 天沒領就不見）。送出去就拿不回來。`),
    free ? h("p", { class: "warn-line" }, "自由模式不能送佩佩（收藏是挑戰模式的）。回挑戰模式的參觀者，才送得出去。") : null,
    h("div", { class: "rv-btns" },
      btn([icon("share"), " 選館友，送佩佩"], () => PANELS.pickFriend({ title: "送佩佩給館友", hint: "選一位館友，下一步挑要送的那隻。", onPick: p => PANELS.giftTo(p) }), "primary", { disabled: free || undefined }),
      PANELS.mail ? btn([icon("mail"), " 看信箱"], () => PANELS.mail(), "ghost") : null),
    h("p", { class: "sub" }, "館友送你的佩佩，會放在信箱（選單 → 信箱）裡，到那裡領。")));
}
// D. 歷任參觀者牆（11-08）：上面是遺物櫃，下面一位一張卡（最前面是現在這一位），點了展開詳細
export function officeHistory() {
  const list = asList(P.history), relics = asList(P.relics), free = isFree(P);
  const cards = [];
  if (!free) { const now = visitorRecord(P, null); cards.push(historyCard(Object.assign(now, { now: true }), now.madeThis)); }
  // 多位參觀者（11-08）：別的位子上的也在館裡（收著的欄位蓋在 P 上算紀錄，博物館的累計照 P 的）
  if (!free) asList(P.visitors).filter(v => v && v.slot != null).sort((a, b) => a.slot - b.slot).forEach(v => {
    const r = visitorRecord(Object.assign({}, P, v), null);
    cards.push(historyCard(Object.assign(r, { now: true, here: true }), r.madeThis));
  });
  list.forEach((x, i) => cards.push(historyCard(x, visitorMade(list, i))));
  return h("div", { class: "vw" },
    relics.length ? h("section", { class: "relic-sec" }, h("h3", { class: "sec-title" }, icon("medal"), " ", LEGACY_TEXT.relics),
      h("div", { class: "relic-shelf" }, relics.map(relicCase))) : null,
    h("h3", { class: "sec-title" }, icon("hourglass"), " ", JOB_TEXT.history),
    list.length || cards.length > 1 ? h("p", { class: "sub vw-hint" }, LEGACY_TEXT.wallHint) : h("p", { class: "empty" }, legacyFill(LEGACY_TEXT.empty, { x: P.visitor })), // 別的位子有人：不寫「前面還沒有人」
    cards.length ? h("div", { class: "vw-wall" }, cards) : null);
}
export function relicCase(r) {
  const it = relicItem(r);
  return h("figure", { class: "relic-case" }, h("div", { class: "relic-glass" }, it ? h("div", { class: "relic-art", html: itemHTML(it) }) : null),
    h("figcaption", null, h("b", null, it ? itemTitle(it) : "？"), h("span", { class: "relic-label" }, legacyFill(LEGACY_TEXT.relicLabel, { who: whoOf(r.n, r.name) }))));
}
// 牆上的一張卡。x ＝ P.history 的一筆（或現在這一位的 visitorRecord）；made ＝這一位做了幾隻（不知道是 null）
export function historyCard(x, made) {
  const j = x.job ? jobInfo(x.job) : null;
  const dash = "—";
  const stat = (label, v) => h("span", { class: "vw-stat" }, h("b", null, v), h("small", null, label));
  const isNew = "perk" in x; // 11-08 以後的紀錄才有優缺點、地下、看懂、留下什麼
  const where = whereWords(x.where);
  const end = x.now ? "還在館裡" : x.endedBy === "russia8" ? `${where ? where + "，理智用完了。" : ""}最後走進了俄國8+9 的房間。` : retireWords(x.endedBy) || "離開了。";
  const left = x.left, li = left && left.type === "relic" ? relicItem(left) : null;
  const leftEl = left ? h("div", { class: "vw-left" }, li ? h("span", { class: "vw-relic", html: itemHTML(li) }) : icon(left.type === "skill" ? "star" : "medal"),
    h("span", null, left.type === "relic" ? `留下了「${li ? itemTitle(li) : "壹件收藏"}」` : `留下了「${left.skill}」+${left.plus}`))
    : !x.now && isNew ? h("div", { class: "vw-left none" }, "什麼都沒留下") : null;
  const row = (k, v) => v == null || v === "" ? null : h("div", { class: "vw-row" }, h("span", null, k), h("span", null, v));
  const more = h("div", { class: "vw-more" },
    row("來的那天", x.from || (x.now || isNew ? dash : "（更新前來的，沒有記到）")),
    x.now ? null : row("離開那天", x.d),
    x.mins != null ? row("玩了", `${x.mins} 分鐘`) : null,
    x.best ? row("最拿手", `${x.best[0]} ${x.best[1]}`) : null,
    typeof x.myth === "number" && isNew ? row("佩佩神話", String(x.myth)) : null,
    x.quirks && x.quirks.length ? row("怪癖", x.quirks.map(q => quirkName(q)).join("、")) : null,
    x.got ? row("前任留給這位的", legacyLine(x.got)) : null,
    j && j.desc ? row("職業", `${j.name}：${j.desc}`) : null,
    traitBox(x.perk, "perk"), traitBox(x.flaw, "flaw"));
  const card = h("div", { class: "vw-card" + (x.now ? " now" : ""), role: "button", tabindex: "0", "aria-expanded": "false", "aria-label": `${x.name ? x.name + "・" : ""}第 ${x.n} 位參觀者${j ? "・" + j.name : ""}` },
    x.now ? h("span", { class: "vw-now" + (x.here ? " here" : "") }, x.here ? VISITOR_TEXT.here : LEGACY_TEXT.now) : null,
    h("div", { class: "vw-top" }, h("span", { class: "vw-badge", html: j && ART.jobBadge ? ART.jobBadge(x.job) : ART.icon("frog") }),
      // 有名字寫名字（11-08）；以前的紀錄沒有名字，照舊
      h("div", { class: "vw-id" }, h("b", null, x.name || `第 ${x.n} 位參觀者`), h("span", null, [x.name ? `第 ${x.n} 位參觀者` : null, j ? j.name : "（還沒選職業）"].filter(Boolean).join("・")))),
    x.perk || x.flaw ? h("div", { class: "vw-tags" }, x.perk ? h("span", { class: "vw-tag perk" }, traitName(x.perk)) : null, x.flaw ? h("span", { class: "vw-tag flaw" }, traitName(x.flaw)) : null) : null,
    h("div", { class: "vw-stats" }, stat("做了幾隻", made == null ? dash : num(made)), stat("地下", isNew || x.now ? (x.deepest ? `B${x.deepest}` : "沒下去") : dash), stat("看懂幾件", isNew || x.now ? String(x.understood || 0) : dash)),
    h("p", { class: "vw-end" }, end),
    leftEl, more);
  const toggle = () => { const open = card.classList.toggle("open"); card.setAttribute("aria-expanded", String(open)); snd("flip"); };
  card.addEventListener("click", toggle);
  card.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } });
  return freshMark(card, !x.now && isFresh(P, "office", "wall:" + x.n));
}

// ---------- 地下收藏庫（系統 M） ----------
SCREENS.cellar = root => { // 任務、導覽列都來這裡，轉到地下的入口（決定 0207）
  setCellarSnd(null, "room");
  if (P.cellar.run) { leaveCellar(P); persist(); } // 改版前還沒走完的那壹趟：直接回到地面
  root.append(h("p", { class: "crate-wait" }, "點燈中…")); setTimeout(() => { if (UI.screen === "cellar") go("crate", {}, { action: false }); }, 0);
};

// 融合室的調色盤（翊文 11-10：「現有的幾個融合起來有新顏色，可以給提示，像調色盤一樣解新顏色」）
// 調出來過：寫出配方和色塊；兩種材料手上都有：給壹句提示（不說是哪兩種）；還缺材料：只說還缺
export function palettePane() {
  const dot = c => h("i", { class: "pal-dot", style: `background:${(ART.COLORS[c] || ["#888"])[0]}`, "aria-hidden": "true" });
  const cells = paletteView(P).map(v => {
    const t = (typeof RECIPE_TEXT !== "undefined" && RECIPE_TEXT[v.id]) || { name: v.id, hint: "" };
    if (v.got) return h("li", { class: "pal-cell got" }, h("span", { class: "pal-mix" }, dot(v.a), "＋", dot(v.b), "＝", dot(v.color)), h("b", null, `${v.a}＋${v.b}＝${v.color}`), h("small", null, `調出來的顏色，下地下${crewPartFx("顏色", v.color).map(x => x.say).join("、")}`));
    if (v.ready) return h("li", { class: "pal-cell ready" }, h("span", { class: "pal-mix" }, h("i", { class: "pal-dot q", "aria-hidden": "true" }, "？")), h("b", null, "你手上的顏色調得出來"), h("small", null, t.hint));
    return h("li", { class: "pal-cell" }, h("span", { class: "pal-mix" }, h("i", { class: "pal-dot q", "aria-hidden": "true" }, "？")), h("b", null, "？？？"), h("small", null, "還缺壹種顏色。先調出別的。"));
  });
  const n = cells.length, got = paletteView(P).filter(v => v.got).length;
  return h("section", { class: "palette" }, h("h3", null, `調色盤（${got}／${n}）`),
    h("p", { class: "sub" }, `兩隻佩佩的顏色對了，小孩就是新的顏色；調出來以後手作坊也能用。調色的那壹次血統多 ${NUM.mixBlood} 點。`),
    h("ul", { class: "pal-list" }, cells));
}

// 融合室：今天還能融合幾次（翊文 11-08：每天的上限要寫出來）
export function fusionPill() {
  if (isFree(P)) return null;
  const left = fusionLeft(P), lim = fusionLimit(P);
  const sub = `壹天 ${lim} 次。` + (hasUp(P, "forge2") ? "" : "館長室買「第二座融合爐」，每天多 3 次。");
  return limitPill(left ? `今天還能融合 ${left} 次` : "今天的融合次數用完了，明天再來", left, sub);
}
