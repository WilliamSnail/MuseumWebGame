// ================================================================
//  地下重造（決定 0207）：木箱的介面。永遠只問壹件事：去哪（規劃第五節「功能變多也不能變難找」）。
//    mountCrate(root, o)  o：{ trial 試玩, onExit }；回傳 close()
//  ・打開就能玩：燈停在建議的那層，大按鈕寫好去哪，按壹下就進去。
//  ・壹層最多三個選項；只有壹個就不列。新功能只能是壹個場景、地圖上的壹樣東西、或「N 個新的」這壹種記號，不准在這裡加按鈕、頁籤、抽屜。
//  ・換人才打開選隊員：空位在上、收藏排在下面，每隻寫出會什麼。
// ================================================================
import { CELLAR } from "../../../../shared/cellar/text.js";
import { crewLines, crewUnit } from "../../../../shared/cellar/crew.js";
import { scCanGo, scPlaces } from "../../../../shared/cellar/scene.js";
import { SCENE_TRY } from "../../../../shared/cellar/scene_try.js";
import { CELLAR_FOES, NUM, SKILLS } from "../../../../shared/core/config.js";
import { skillOf } from "../../../../shared/core/legacy.js";
import { nowMs, todayStr } from "../../../../shared/core/logic_base.js";
import { P, collectionItems, itemHTML, itemTitle, persist, setCellarSnd } from "../../core/ui_core.js";
import { UI, h, snd } from "../../core/ui_dom.js";
import { CELLAR_ITEMS, pocketAll, pocketAuto, pocketSpend } from "../../../../shared/cellar/items.js";
import { BD_TEXT } from "../../../../shared/cellar/board_text.js";
import { openCrateBoard } from "./board_ui.js";
import { itemIcon } from "./board_icons.js";
import { makeCrateView } from "./crate_view.js";
import { flatStage, makeFlatCrate } from "./board_flat.js";
import { stage, webglOk } from "./gl_kit.js";

const TEAM_KEY = "pm4_crate_team", readTeam = () => { try { return JSON.parse(localStorage.getItem(TEAM_KEY)) || []; } catch (e) { return []; } }, keepTeam = l => { try { localStorage.setItem(TEAM_KEY, JSON.stringify(l)); } catch (e) { /* 只留在這次 */ } };
const WHEN = { today: "今天", week: "這週", base: "隨便走走" };
// 幫我挑：力氣大的先，三種本事盡量都有
function autoTeam(all) { const l = all.map(it => ({ it, u: crewUnit(it) })).sort((a, b) => b.u.pw - a.u.pw || b.u.hp - a.u.hp), out = []; for (const g of ["heavy", "calm", "cheer"]) { const x = l.find(y => y.u.gift === g && !out.includes(y)); if (x) out.push(x); } for (const x of l) if (out.length < 3 && !out.includes(x)) out.push(x); return out.slice(0, 3).map(x => x.it.key); }

export async function mountCrate(root, o = {}) {
  let dead = false, view = null, board = null, sel = 0, place = 0, busy = true, n = 0; const all = () => collectionItems("pepe").filter(it => !(P.injured || {})[it.key]);
  const best = (P.cellar && P.cellar.best) || 0, floors = CELLAR.map(f => ({ n: f.floor, name: f.name, say: f.intro, st: P.cellar && P.cellar.floorsDone && P.cellar.floorsDone[f.floor] ? "done" : f.floor <= best + 1 ? "next" : "lock", foes: CELLAR_FOES.filter(x => x.floor === f.floor).sort((a, b) => (a.boss ? 1 : 0) - (b.boss ? 1 : 0)).map(x => x.id) }));
  const places = f => (f.n === 1 ? scPlaces({ week: [SCENE_TRY] }) : []); // 第二步只做 B1；每天、每週的在第三步接上
  let team = readTeam().filter(k => all().some(it => it.key === k)); if (!team.length) team = autoTeam(all());
  // 帶的道具：試玩六種都能帶；正式的看背包。壹趟最多三樣，預設幫你挑好
  const have = () => (o.trial ? Object.keys(CELLAR_ITEMS).map(id => ({ id, n: 1, tool: !!CELLAR_ITEMS[id].tool, ready: true })) : pocketAll(P, todayStr())), carry = NUM.cellarBoard.item.carry; let bag = o.trial ? ["bucket", "cocoa", "umbrella"] : pocketAuto(P, todayStr());
  const host = h("div", { class: "crate" }); root.append(host);

  async function open(from) {
    busy = true; const tags = h("div", { class: "crate-tags" }), box = h("div", { class: "crate-stage" }, tags), card = h("div", { class: "crate-side" });
    host.replaceChildren(h("div", { class: "crate-home" }, h("button", { type: "button", class: "crate-back crate-exit", "aria-label": "回大廳", onClick: () => { if (!busy) o.onExit(); } }, h("span", { "aria-hidden": "true" }, "←"), "回大廳"), box, card));
    const flat = !webglOk(), st = flat ? flatStage() : stage(); box.prepend(st.canvas); view = await (flat ? makeFlatCrate : makeCrateView)({ st, floors, sel }); if (dead) { view.free(); return; } setCellarSnd(null, "room");
    const wide = () => matchMedia("(min-width: 900px)").matches, fit = () => { if (!view || !box.clientWidth) return; view.fit(box.clientWidth, box.clientHeight, wide()); drawTags(); }, ro = new ResizeObserver(fit); ro.observe(box);
    const pick = i => { if (busy || i === sel) return; sel = i; place = 0; snd("click"); view.select(i); drawTags(); drawCard(); };
    function drawTags() { tags.replaceChildren(...floors.map((f, i) => { const b = view.box(i), fresh = places(f).filter(p => p.fresh && scCanGo(f.n, best, p.when)).length; return h("button", { type: "button", class: `crate-tag ${f.st}${i === sel ? " on" : ""}`, "aria-pressed": String(i === sel), "aria-label": `B${f.n} ${f.st === "lock" ? "還不能去" : f.name}${fresh ? `，${fresh} 個新的` : ""}`, style: { left: b.left + "px", top: b.top + "px", width: b.width + "px", height: b.height + "px" }, onClick: () => pick(i) }, h("b", null, "B" + f.n), h("small", null, f.st === "done" ? "走過了" : f.st === "next" ? "下壹層" : "還沒到"), fresh ? h("i", null, `${fresh} 個新的`) : null); })); }
    function drawCard() {
      const f = floors[sel], ps = places(f).filter(p => scCanGo(f.n, best, p.when)), lock = f.st === "lock" && !ps.length, none = !lock && !ps.length, can = !lock && !none && team.length > 0; if (place >= ps.length) place = 0;
      const go = h("button", { type: "button", class: "crate-go" + (can ? "" : " lock"), onClick: () => enter(ps[place]) }, lock ? `要先走過 B${f.n - 1}` : none ? "這層還在整理" : !team.length ? "先挑隊員" : `提燈去「${ps[place].title}」`);
      card.replaceChildren(h("h1", null, `B${f.n}　${lock ? "？？？" : f.name}`), h("p", { class: "crate-say-floor" }, lock ? "燈還照不到這裡。" : f.say),
        ps.length > 1 ? h("div", { class: "crate-places", role: "radiogroup", "aria-label": "去哪裡" }, ps.map((p, i) => h("button", { type: "button", role: "radio", "aria-checked": String(i === place), class: "crate-place" + (i === place ? " on" : ""), onClick: () => { place = i; snd("click"); drawCard(); } }, h("b", null, p.title), h("small", { class: p.fresh ? "new" : "" }, WHEN[p.when])))) : null,
        h("div", { class: "crate-crew" }, h("div", { class: "crate-crew-l", "aria-label": "這次帶的佩佩" }, [0, 1, 2].map(i => { const it = all().find(x => x.key === team[i]); return h("span", { class: "crate-crew-one" + (it ? "" : " empty"), html: it ? itemHTML(it, { noBg: true }) : "", title: it ? itemTitle(it) : "空位" }); }), bag.length ? h("span", { class: "crate-crew-bag", "aria-label": "帶的道具：" + bag.map(id => BD_TEXT.items[id][0]).join("、") }, bag.map(itemIcon)) : null), h("button", { type: "button", class: "crate-swap", onClick: () => { if (!busy) swap(); } }, team.length ? "換人" : "挑隊員")), go, o.trial ? h("p", { class: "crate-trial" }, "試玩：只有 B1 這壹場，不會動到你的存檔。") : null);
    }
    async function enter(p) {
      if (busy) return; if (!p || !team.length) { snd("error"); if (p && !team.length) swap(); return; }
      busy = true; snd("whoosh"); tags.replaceChildren(); await view.enter(); if (dead) return; ro.disconnect(); view.free(); view = null; await play();
    }
    const freeAll = () => { ro.disconnect(); if (view) { view.free(); view = null; } }; open.free = freeAll;
    fit(); drawCard(); if (from) await view.back(); busy = false; if (import.meta.env.DEV) window.__crate = { floors, get view() { return view; }, st, pick, get busy() { return busy; }, get team() { return team; } };

    // ---------- 選隊員 ----------
    function swap() {
      const veil = h("div", { class: "crate-veil crate-pickv" }), list = all().map(it => ({ it, u: crewUnit(it), l: crewLines(it) })).sort((a, b) => b.u.pw - a.u.pw || b.u.hp - a.u.hp); let gift = "";
      const GIFT = [["", "全部"], ["heavy", "生氣：推得多"], ["calm", "會安撫"], ["cheer", "會鼓舞"], ["sway", "多走壹格"], ["steady", "站得穩"]].filter(([k]) => !k || list.some(x => x.u.gift === k));
      const done = () => { keepTeam(team); veil.remove(); drawCard(); }, draw = () => {
        const old = veil.querySelector(".crate-pick-list"), y = old ? old.scrollTop : 0, put = k => { if (team.includes(k)) team = team.filter(x => x !== k); else if (team.length < 3) team = team.concat(k); else { snd("error"); return; } snd("click"); draw(); };
        veil.replaceChildren(h("div", { class: "crate-pick", role: "dialog", "aria-modal": "true", "aria-label": "挑隊員" }, h("div", { class: "crate-pick-top" }, h("h2", null, "帶誰下去"), h("button", { type: "button", class: "crate-swap", onClick: () => { team = autoTeam(all()); snd("submit"); draw(); } }, "幫我挑")),
          h("div", { class: "crate-slots" }, [0, 1, 2].map(i => { const x = list.find(y => y.it.key === team[i]); return h("button", { type: "button", class: "crate-slot" + (x ? "" : " empty"), "aria-label": x ? `換下 ${itemTitle(x.it)}` : "空位", onClick: () => { if (x) put(x.it.key); } }, x ? [h("span", { class: "crate-slot-a", html: itemHTML(x.it, { noBg: true }) }), h("small", null, x.l[1] || x.l[0]), h("i", { "aria-hidden": "true" }, "✕")] : h("small", null, "空位")); })),
          have().length ? h("div", { class: "crate-bag" }, h("b", null, `帶的道具 ${bag.length}／${carry}`), h("div", null, have().map(x => h("button", { type: "button", class: "crate-bagone" + (bag.includes(x.id) ? " on" : "") + (x.ready ? "" : " no"), "aria-pressed": String(bag.includes(x.id)), "aria-label": `${BD_TEXT.items[x.id][0]}：${BD_TEXT.items[x.id][1]}`, onClick: () => { if (!x.ready) { snd("error"); return; } if (bag.includes(x.id)) bag = bag.filter(k => k !== x.id); else if (bag.length < carry) bag = bag.concat(x.id); else { snd("error"); return; } snd("click"); draw(); } }, itemIcon(x.id), h("span", null, h("b", null, BD_TEXT.items[x.id][0], x.n > 1 ? ` ×${x.n}` : ""), h("small", null, x.ready ? BD_TEXT.items[x.id][1] : BD_TEXT.ui.daily)))))) : h("span"),
          h("div", { class: "crate-gifts" }, GIFT.map(([k, t]) => h("button", { type: "button", class: "crate-gift" + (gift === k ? " on" : ""), "aria-pressed": String(gift === k), onClick: () => { gift = k; draw(); } }, t))),
          h("div", { class: "crate-pick-list" }, list.filter(x => !gift || x.u.gift === gift).map(x => h("button", { type: "button", class: "crate-one" + (team.includes(x.it.key) ? " on" : ""), "aria-pressed": String(team.includes(x.it.key)), onClick: () => put(x.it.key) }, h("span", { class: "crate-one-a", html: itemHTML(x.it, { noBg: true }) }), h("span", { class: "crate-one-t" }, h("b", null, itemTitle(x.it)), h("small", null, x.l.join("・")))))),
          h("button", { type: "button", class: "crate-go" + (team.length ? "" : " lock"), onClick: () => { if (team.length) done(); } }, team.length ? "就帶這幾隻" : "至少帶壹隻")));
        const now = veil.querySelector(".crate-pick-list"); if (now) now.scrollTop = y;
      };
      veil.addEventListener("click", e => { if (e.target === veil && team.length) done(); }); draw(); host.append(veil);
    }
  }
  async function play() {
    const items = team.map(k => all().find(it => it.key === k)).filter(Boolean).map(it => Object.assign({}, it, { name: itemTitle(it), label: (P.pepes[it.key] || {}).nm || "" }));
    board = await openCrateBoard(host, { scene: SCENE_TRY, crew: items, san: Math.max(10, P.sanity || 50), skills: Object.fromEntries(SKILLS.map(s => [s, skillOf(P, s)])), seed: (nowMs() + n++) % 2147483647 || 1, trial: o.trial, bag,
      onEnd: (r, next) => { board = null; if (!o.trial) { pocketSpend(P, r.used, todayStr()); persist(); bag = pocketAuto(P, todayStr()); } if (dead) return; if (next === "again") play(); else if (next === "lost") lost(); else open(true); } });
  }
  function lost() { host.replaceChildren(h("div", { class: "crate-veil" }, h("div", { class: "crate-card" }, h("h2", null, "燈閃了壹下"), h("p", null, "手機把畫面收走了。再打開就好，這場要重來。"), h("button", { type: "button", class: "crate-go", onClick: () => open() }, "再打開")))); }
  const show = UI.crateShow; UI.crateShow = ""; // 開發用：#crate:board、#crate:pick
  if (show === "board") play(); else { await open(); if (show === "pick") { const b = host.querySelector(".crate-swap"); if (b) b.click(); } }
  return () => { dead = true; setCellarSnd(null, "room"); if (board && board.close) board.close(); if (open.free) open.free(); host.remove(); };
}
