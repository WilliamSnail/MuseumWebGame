// ================================================================
//  圖鑑室的牆（12-24，翊文選「甲加乙」）：壹種長相壹格，320 格分成 16 小頁（心情 × 顏色）。規則在 shared/core/codex.js，樣式 css/rooms/codex_wall.css（字首 cxw-）
//    codexWall({ params, filt, show, peek, beyond, onClear }) → { el, first }：show(pick, want) 換說明牌、peek(格子) 手機把說明牌貼在下面、beyond(格子) 最後壹格的下壹格
//    starRow(P, pick, now, on)：說明牌上的四顆星，有的可以點（同壹種長相的每壹級都看得到、取得了名）
//    wallCard()：改版那天的壹張卡。舊存檔第壹次進圖鑑室跳壹次，新玩家不跳（P.news.wall320）
//  大：長相幾格、這壹頁的佩佩｜中：16 小頁、四顆星｜小：收藏、框色說明、整排還缺幾顆
// ================================================================
import { LIMITED_ITEMS, NUM } from "../../../shared/core/config.js";
import { limitedInfo } from "../../../shared/social/signin.js";
import { ROLLED, codexCount, describePepe, fromKey, isFree, usable } from "../../../shared/core/logic.js";
import { STARS, LOOK_CATS, LOOK_TOTAL, PAGE_CATS, lookCount, lookKey, lookPages, madeLooks, rowsLeft } from "../../../shared/core/codex.js";
import { baseOpts, codexMoodPages, isBasePick } from "../../../shared/core/logic_base.js";
import { ART } from "../core/art.js";
import { P, RCOLOR, frogHTML, miniLayer, persist } from "../core/ui_core.js";
import { $, $$, UI, btn, h, later, snd } from "../core/ui_dom.js";

const PAGES = lookPages(), pageOf = pick => PAGES.findIndex(p => PAGE_CATS.every(c => p[c] === pick[c]));
export const starName = r => r.split("級稀有").join("級"); // 傳說級稀有 → 傳說級
const rarChar = r => r[0]; // 格子角上的字：普、稀、超、傳（最高做到哪一級）。星星只講收到幾顆：四顆收齊才放 ★
export const STAR_ASK = [["none", "還沒亮"], ...STARS.map(r => [r, "缺" + starName(r)])]; // 篩選「缺哪壹顆星」

export function codexWall({ params, filt, show, peek, beyond, onClear, toggle }) {
  const cats = Object.keys(filt).filter(k => k !== "star" && k !== ROLLED && filt[k]), on = cats.length > 0 || !!filt.star;
  const all = madeLooks(P), deco = cats.filter(c => !(c in PAGES[0].looks[0]) || !["心情", "顏色", "帽子", "姿勢"].includes(c)), made = deco.length ? madeLooks(P, p => deco.every(c => p[c] === filt[c])) : all;
  const swapped = new Set(Object.keys(P.pepes).filter(k => P.pepes[k].x).map(fromKey).filter(p => p && isBasePick(p)).map(lookKey)); // 換帽子換來的：有這壹隻，還沒親手做過
  const perfect = new Set(Object.keys(P.pepes).filter(k => P.pepes[k].perfect && !P.pepes[k].x).map(k => lookKey(fromKey(k))));
  const hit = look => { const e = made.get(lookKey(look)); return cats.every(c => deco.includes(c) || look[c] === filt[c]) && (!filt.star || (filt.star === "none" ? !e : !!e && !e.stars.has(filt.star))); };
  const lit = page => page.looks.filter(l => made.has(lookKey(l))).length;
  const hits = PAGES.map(p => (on ? p.looks.filter(hit).length : 0)), beyondOn = !on && (isFree(P) || P.mythFrom.book3);
  const at = params.at && fromKey(params.at) ? pageOf(fromKey(params.at)) : -1;
  let now = params.beyond ? PAGES.length - 1 : at >= 0 ? at : UI.codexPage ?? Math.max(0, PAGES.findIndex(p => lit(p)));
  if (on && !hits[now] && hits.some(Boolean)) now = hits.findIndex(Boolean); // 這頁沒有符合的：翻到有的那壹頁

  const tiles = PAGES.map((p, i) => {
    const n = lit(p), full = n === p.looks.length, none = on && !hits[i];
    return h("button", { type: "button", class: "cxw-pg" + (full ? " full" : "") + (none ? " none" : ""), disabled: none, "aria-label": `${p.心情}・${p.顏色}：${on ? `符合 ${hits[i]} 格` : full ? "滿了" : `亮了 ${n} 格，共 ${p.looks.length} 格`}`, onClick: () => { turn(i); snd("flip"); if (matchMedia("(max-width: 560px) and (orientation: portrait)").matches) head.scrollIntoView({ block: "start", behavior: "smooth" }); } }, // 手機：小頁佔掉整個畫面，點了帶到那頁的格子
      h("i", { html: frogHTML(p.looks[0]), "aria-hidden": "true" }), h("b", null, on ? `${hits[i]} 格` : full ? "滿了" : [String(n), h("small", null, `／${p.looks.length}`)]), h("em", { style: { "--p": n / p.looks.length * 100 + "%" } }));
  });
  const moods = [...new Set(PAGES.map(p => p.心情))], per = PAGES.length / moods.length;
  const head = h("div", { class: "cxw-pgh" }), grid = h("div", { class: "cxw-g" }), own = lookCount(P);
  const rows = rowsLeft(P);
  const el = h("div", { class: "cxw" }, h("div", { class: "cxw-in" },
    h("div", { class: "cxw-map" },
      h("div", { class: "cxw-n" }, h("div", { class: "cxw-num" }, h("b", null, `長相 ${own}`, h("small", null, `／${LOOK_TOTAL}`)), h("span", null, `收藏 ${codexCount(P)}`)), toggle),
      moods.map((m, i) => h("div", { class: "cxw-row" }, h("span", null, m), tiles.slice(i * per, (i + 1) * per)))),
    h("div", { class: "cxw-page" }, head, grid,
      rows.length ? h("p", { class: "cxw-rows" }, `整排亮了，星星還沒收齊：${rows.slice(0, 2).map(r => `${r.opt}還缺 ${r.left} 顆`).join("、")}${rows.length > 2 ? `，還有 ${rows.length - 2} 排` : ""}`) : null)));

  const locked = look => !isFree(P) && LOOK_CATS.some(c => !usable(P, c).includes(look[c])); // 選項還沒解鎖：剪影上蓋一把鎖
  const cell = look => {
    const id = lookKey(look), e = made.get(id), has = !e && swapped.has(id), r = e ? e.best : null, d = describePepe(look);
    return `<button type="button" class="cxw-c${e ? " own" : has ? " swapped" : ""}${r === STARS[3] ? " foil" : ""}${e && perfect.has(id) ? " perfect" : ""}"${r ? ` data-r="${r}" style="--r:${RCOLOR[r]}"` : ""} data-id="${id}"${on && !hit(look) ? " disabled" : ""} aria-label="${d.title}・${d.extra}${e ? `（最高做到${starName(r)}，有 ${e.stars.size} 顆星）` : has ? "（換帽子換來的，還沒做過）" : "（還沒做過）"}">`
      + `${r === STARS[3] ? '<i class="cxw-shine"></i>' : ""}<span class="cxw-pic">${e || has ? frogHTML(Object.assign({}, look, r ? { [ROLLED]: r } : {})) : ART.frog(look, { silhouette: true })}</span>${r ? `<b class="cxw-star">${e.stars.size === STARS.length ? "★" : rarChar(r)}</b>` : ""}${!e && !has && locked(look) ? `<span class="cxw-lock">${ART.icon("lock")}</span>` : ""}</button>`;
  };
  const pickCell = b => { // 換說明牌
    $$(".sel", grid).forEach(x => x.classList.remove("sel")); b.classList.add("sel");
    const look = PAGES[now].looks.find(l => lookKey(l) === b.dataset.id), e = made.get(b.dataset.id);
    show(Object.assign({}, look, e ? { [ROLLED]: e.best } : {}));
  };
  const moodDeco = m => { // 這個心情 4 頁送的裝飾和進度
    const it = LIMITED_ITEMS.find(x => x.from === "album" && x.mood === m); if (!it) return "";
    const n = codexMoodPages(P, m), all = baseOpts("顏色").length;
    return n === all ? `${m}四頁全亮：拿到「${limitedInfo(it.id).name}」` : `${m}四頁全亮送「${limitedInfo(it.id).name}」：${n}／${all}`;
  };
  function turn(i, quiet) {
    now = UI.codexPage = i; const p = PAGES[i], n = lit(p);
    tiles.forEach((t, j) => { t.classList.toggle("on", j === i); t.setAttribute("aria-pressed", String(j === i)); });
    head.replaceChildren(h("b", null, `${p.心情}・${p.顏色}`), h("span", { class: "codex-count" }, on ? `顯示 ${hits[i]} 格，亮了 ${p.looks.filter(l => hit(l) && made.has(lookKey(l))).length} 格` : n === p.looks.length ? (P.codexPaid && P.codexPaid[p.id] ? "這頁滿了，獎勵拿過了" : "這頁滿了") : `這頁亮了 ${n}／${p.looks.length}`),
      !on && n < p.looks.length && !isFree(P) ? h("small", { class: "cxw-prize" }, `滿了送靈感 ${NUM.codexPage.insp}${NUM.hats.open ? `、帽布 ${NUM.codexPage.cloth}` : ""}`) : null,
      !on && !isFree(P) && moodDeco(p.心情) ? h("small", { class: "cxw-prize" }, moodDeco(p.心情)) : null,
      on ? btn("清掉篩選", onClear, "small") : h("small", { class: "cxw-key" }, "框和角上的字＝最高稀有度；★＝四顆收齊"));
    const beyondHere = beyondOn && i === PAGES.length - 1;
    grid.innerHTML = p.looks.map(cell).join("") + (beyondHere ? `<button type="button" class="cell-beyond" aria-label="最後壹格的下壹格"><span>？</span></button>` : ""); // 《圖鑑之外》：讀過之後，最後壹頁的第 21 格（篩選的時候不出現）
    grid.classList.toggle("more", !!beyondHere);
    const f = $(".cxw-c.own:not(:disabled)", grid) || $(".cxw-c:not(:disabled)", grid); if (f && !quiet) pickCell(f);
  }
  grid.addEventListener("click", e => {
    const bb = e.target.closest(".cell-beyond"); if (bb) { beyond(bb); return; }
    const b = e.target.closest(".cxw-c"); if (b) { const again = b.classList.contains("sel"); pickCell(b); peek(b, again); }
  });
  turn(now, true);
  if (params.beyond) later(() => { const bb = $(".cell-beyond", grid); if (bb) { bb.scrollIntoView({ block: "center", behavior: "smooth" }); bb.classList.add("call"); } }, 400);
  const start = () => { // 說明牌不要空著：換完帽子回來停在那隻，不然放這頁的第壹隻
    const want = at >= 0 ? params.at : null, c = want && $$(".cxw-c", grid).find(x => x.dataset.id === lookKey(fromKey(want)));
    if (c) { c.classList.add("sel"); show(fromKey(want), want); later(() => c.scrollIntoView({ block: "nearest" }), 0); params.at = null; }
    else if (!params.beyond) turn(now);
  };
  return { el, start };
}

// 說明牌上的四顆星：做過的、換帽子換來的可以點，換看那壹級的那隻
export function starRow(state, now, on) {
  return h("div", { class: "cxw-stars", role: "group", "aria-label": "這種長相的四顆星" }, STARS.map(r => {
    const s = state[r], in_ = [h("b", { "aria-hidden": "true" }, "★"), h("span", null, starName(r))];
    return s ? h("button", { type: "button", class: `cxw-s ${s}${r === now ? " on" : ""}`, style: { "--r": RCOLOR[r] }, "aria-pressed": String(r === now), "aria-label": `看${starName(r)}的這隻${s === "swapped" ? "（換帽子換來的，還沒做過）" : ""}`, onClick: () => on(r) }, in_)
      : h("span", { class: "cxw-s", "aria-label": `${starName(r)}：還缺` }, in_);
  }));
}

export function wallCard(force) {
  if (!force && (P.news.wall320 || isFree(P))) return;
  const n = lookCount(P); P.news.wall320 = true; persist();
  if (!n && !force) return;
  const m = miniLayer("圖鑑牆換了排法", `星星壹顆沒少，已經亮 ${n} 格。`);
  m.card.classList.add("cxw-card");
  m.card.append(h("ul", null, h("li", null, "壹種長相壹格，全部 320 格。"), h("li", null, "稀有度變成星星。點開壹格，看還缺哪幾顆。"), h("li", null, "「收藏」還是原本那個數字。")), btn("看我的牆", () => m.close(), "primary"));
  UI.cleanup.push(() => m.close());
}
