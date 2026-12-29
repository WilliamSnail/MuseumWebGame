// ================================================================
//  地下重造（決定 0207）：木箱的介面。永遠只問壹件事：去哪（規劃第五節「功能變多也不能變難找」）。
//    mountCrate(root, o)  o：{ trial 試玩, pid 要接回去的隊伍, at 任務點過來的 { floor, scene }, onExit, onFail(錯誤) 「再打開」也打不開 }；回傳 { close, join(pid), pid() }
//  ・打開就能玩：燈停在建議的那層，大按鈕寫好去哪，按壹下就進去。
//  ・壹層最多三個選項；只有壹個就不列。大金鈕只有壹顆，不加頁籤、不多壹層選單。新東西要是牆上掛的、箱子裡擺的壹樣東西（標題牌、規矩的卷軸、本週異狀的紙、每層第壹次的獎勵：翊文 12-22 看過樣圖）。
//  ・找人壹起下去也在這壹頁（翊文 12-22：「本身那個介面就整合邀請的功能，不必跟單人分開」）：沒邀人就是自己下去，邀到人就是壹起。人和連線在 crate_people.js。
//  ・換人才打開選隊員：空位在上、收藏排在下面，每隻寫出會什麼。
// ================================================================
import { CELLAR } from "../../../../shared/cellar/text.js";
import { crewBoost, crewCall, crewCover, crewUnit } from "../../../../shared/cellar/crew.js";
import { hashStr, traitSum } from "../../../../shared/core/logic_base.js";
import { scCanGo, scGuard, scPlaces, scRoomScene, scSee, SCENE_ART } from "../../../../shared/cellar/scene.js";
import { scFind, scOfDay } from "../../../../shared/cellar/scene_day.js";
import { SCENE_DAY, SCENE_FLOORS, SCENE_TRY } from "../../../../shared/cellar/scene_try.js";
import { SCENE_MAPS } from "../../../../shared/cellar/scene_maps.js";
import { SCENE_POOL } from "../../../../shared/cellar/scene_pool.js";
import { roomOpen, roomsLeft, sceneDone, startStoryRoom, storyWeek, taskDone, todayTaken } from "../../../../shared/story/core.js";
import { storyState } from "../../../../shared/story/state.js";
import { startTrial, trialRooms, trialState } from "../../../../shared/core/shop.js";
import { fetchKey, fetchMark, fetchOf } from "../../../../shared/story/fetch.js";
import { restOf, restSit } from "../../../../shared/cellar/chest.js";
import { restTalk } from "../../../../shared/cellar/rest_chat.js";
import { gainSan } from "../../../../shared/core/logic_base.js";
import { capNote } from "../../../../shared/social/caps.js";
import { hatDown, hatUp } from "../../../../shared/social/hatcraft.js";
import { crateAgain, crateGift, crateGiftOwe, crateGiftPaid, crateGiftSwap, crateGot, crateLeft, crateMarks, crateMine, crateMore, crateOnce, crateOwe, crateSettle, crateTake, crateWalk, crateWays } from "../../../../shared/cellar/pay.js";
import { treatHave, treatWhy } from "../../../../shared/cellar/treat.js";
import { hatboxOf, hatboxUse } from "../../../../shared/cellar/hatbox.js";
import { bpDay, bpEvent } from "../../../../shared/cellar/board_party.js";
import { allEvents } from "../../panels/ui_events.js";
import { eventRunOf } from "../../../../shared/story/events.js";
import { STORY_LIB, curWeek } from "../../panels/ui_story.js";
import { CELLAR_FOES, CELLAR_REWARDS, NUM, SKILLS } from "../../../../shared/core/config.js";
import { skillOf } from "../../../../shared/core/legacy.js";
import { leaveCellar } from "../../../../shared/core/systems.js";
import { canStartCellar, describePepe, fromKey, isFree, nowMs, taipeiDay, todayStr } from "../../../../shared/core/logic_base.js";
import { ADDONS, P, collectionItems, go, itemHTML, itemTitle, lossFlow, persist, setCellarSnd, showEvents } from "../../core/ui_core.js";
import { UI, h, note, snd } from "../../core/ui_dom.js";
import { swapUnder } from "../../core/quiet_render.js";
import { CELLAR_ITEMS, isFind, pocketAll, pocketAuto } from "../../../../shared/cellar/items.js";
import { BD_TEXT } from "../../../../shared/cellar/board_text.js";
import { openCrateBoard } from "./board_ui.js";
import { brokeSay, gotMedal, gotView } from "./crate_got.js"; import { giftHome, giftView } from "./crate_gift.js"; import { chestSay, parcelHome, parcelOpen, parcelView } from "./crate_parcel.js"; import { parcelGlow, parcelHeld } from "../../../../shared/cellar/parcel.js"; import { parcelReady } from "../../core/ui_bundle.js";
import { crateHats } from "./crate_hats.js";
import { openRoomCard } from "./crate_room.js";
import { walkDown } from "./crate_walk.js";
import { NET } from "../../core/net_firebase.js";
import { makePeople } from "./crate_people.js";
import { dropRun, keepRun, leftHats, readRun } from "./crate_keep.js";
import { bdLeave } from "../../../../shared/cellar/board.js";
import { crateNpc } from "./crate_npc.js";
import { marksLent, marksZero } from "./crate_marks.js";
import { openPick } from "./crate_pick.js";
import { crateIcon, itemIcon } from "./board_icons.js";
import { openRules, rulesHang } from "./crate_rules.js";
import { crateTall, makeCrateView } from "./crate_view.js";
import { flatStage, makeFlatCrate } from "./board_flat.js";
import { stage, webglOk } from "./gl_kit.js";

const TEAM_KEY = "pm4_crate_team", readTeam = () => { try { return JSON.parse(localStorage.getItem(TEAM_KEY)) || []; } catch (e) { return []; } }, keepTeam = l => { try { localStorage.setItem(TEAM_KEY, JSON.stringify(l)); } catch (e) { /* 只留在這次 */ } };
// 每層第壹次走完的獎勵，掛在那壹層：小銅章跟結果卡同壹套，手機只放得下圖和數字
const prize = n => { const r = CELLAR_REWARDS[n]; if (!r) return null; const el = h("span", { class: "crate-prize" }, h("small", null, "第壹次", h("u", null, "走完")), [["insp", String(r.insp)], r.unlock && ["unlock", "", r.unlock[1]], r.key && ["key", "", r.key === "bg" ? "「背景」鑰匙" : "「手上」鑰匙"], r.book && ["book", "", "禁書"], r.ending && ["line", "", "結局"]].filter(Boolean).map(([k, t, u]) => h("span", null, gotMedal(k), t, u ? h("u", null, u) : null))); el.classList.toggle("many", el.querySelectorAll(":scope > span").length > 2); return el; };
// 每層多高（比例）：去得了的高。手機只多 0.2，大家分：最矮的那層也要有 44px 才點得到
const floorParts = (floors, big) => { const n = floors.filter(f => f.st !== "lock").length || 1; return floors.map(f => (f.st === "lock" ? 1 : big ? 2 : 1 + 0.2 / n)); };
const been = new Set(); // 這次開館走進去過的房間（重新整理就重來）
const WHEN = BD_TEXT.when; // 每種自己的顏色和小銅章（cellar_board/place.webp，順序跟這裡壹樣）；翊文 12-22：「不夠明顯分別」
// 幫我挑：力氣大的先，三種本事盡量都有
function autoTeam(all) { const l = all.map(it => ({ it, u: crewUnit(it) })).sort((a, b) => b.u.pw - a.u.pw || b.u.hp - a.u.hp), out = []; for (const g of ["heavy", "calm", "cheer"]) { const x = l.find(y => y.u.gift === g && !out.includes(y)); if (x) out.push(x); } for (const x of l) if (out.length < 3 && !out.includes(x)) out.push(x); return out.slice(0, 3).map(x => x.it.key); }

export async function mountCrate(root, o = {}) {
  let dead = false, view = null, board = null, sel = 0, place = 0, busy = true, n = 0; const all = () => collectionItems("pepe").filter(it => !(P.injured || {})[it.key]);
  let best = crateWalk(P).best; const stOf = n => (crateWalk(P).done[n] ? "done" : o.trial || n <= best + 1 ? "next" : "lock"), floors = CELLAR.map(f => ({ n: f.floor, name: f.name, say: f.intro, st: stOf(f.floor), foes: CELLAR_FOES.filter(x => x.floor === f.floor).sort((a, b) => (a.boss ? 1 : 0) - (b.boss ? 1 : 0)).map(x => x.id) }));
  // 今天的場景（每日檔的 cellarScene；還沒有的日子，試玩用示範的）、這週慢慢變的那樣東西擺在常設房裡、任務要找的東西
  //   壹起下去的照出發那天（dayOf）：過了早上五點，今天的清單裡沒有昨天的場景，箱子上的日期也不壹樣（12-25）
  const dayOn = d => scOfDay(d === todayStr() ? curWeek() : P && !isFree(P) ? storyWeek(STORY_LIB, d, P) : null, d, o.trial ? SCENE_DAY : null); // 試玩：五層都打開，每層壹場示範
  const here = dayOn(todayStr()), { W, D, day, mach, bases, gates, scenes } = here, base = bases[1], dayOf = id => { const d = bpDay(id); return !d || d === here.date ? here : dayOn(d); }, sceneOfRun = run => trialScene(run.scene) || scFind(dayOf(run.id), run.scene); // 隊伍的那場是哪個場景：走下樓、進場、補算都問這支
  const jobs = D ? D.daily.filter(t => t.kind === "fetch" && !taskDone(P, t)).map(t => fetchOf(t, W)).filter(Boolean) : [], wantIn = sc => jobs.filter(j => (j.scene ? j.scene === sc.id : sc.put.some(p => p.id === j.id))).map(j => j.id).concat(sc === SCENE_DAY ? sc.put.filter(p => p.want).map(p => p.id) : []);
  const sceneOf = id => scenes.find(x => x.id === id) || base;
  // 每週多出來的房間、本週異狀、試煉房間：還是原本的卡片房間，只是入口搬到這裡。找過的不列。壹起下去的時候只列試煉（劇情的房間是壹個人走的）
  const found = id => !!storyState(P).spots[id] || !!((P.cellar || {}).won || {})[id];
  const trialPlace = (r, st) => ({ id: "room:" + r.id, room: r.id, title: r.title, when: "trial", say: st.state === "open" ? `過了，${r.skill}會進步。壹間壹週 ${NUM.shop.trialPerWeek} 次。` : `陪朋友去。你自己：${st.reason}` });
  const trialsOf = f => trialRooms().filter(r => r.floor === f.n).map(r => [r, trialState(P, r.id)]).filter(([r, st]) => st.state === "open" || (people.ready() && people.party.scene === "room:" + r.id)).map(([r, st]) => trialPlace(r, st)); // 隊長選了試煉：自己這週練過的也看得到要去哪
  const roomsOf = f => (o.trial ? [] : (W && !people.ready() ? roomsLeft(P, W).filter(r => r.floor === f.n).sort((a, b) => (b.day === W.dayNo) - (a.day === W.dayNo) || !!b.anomaly - !!a.anomaly || (a.day || 0) - (b.day || 0)).map(r => ({ id: "room:" + r.id, room: r.id, title: r.title, when: r.day === W.dayNo ? "today" : "week", say: r.anomaly && W.anomaly ? W.anomaly.text.join("") : r.hint || "" })) : []).concat(trialsOf(f)));
  const trialScene = id => { const r = trialRooms().find(x => "room:" + x.id === id); return r ? scRoomScene(r, "", true) : null; };
  const led = sc => !!sc && people.ready() && people.party.scene === sc.id;
  const places = f => scPlaces({ today: [day, mach].filter(x => x && x.floor === f.n), rooms: roomsOf(f), gate: scCanGo(f.n, best, "gate") || led(gates[f.n]) ? gates[f.n] : null, base: bases[f.n] || null }), canGo = (f, p) => o.trial || !!p.room || scCanGo(f.n, best, p.when === "gate" && people.ready() ? "base" : p.when), // 壹起下去：隊長選了守門，沒走過的也看得到；太深的照別的場景鎖住
    kindOf = (f, p) => (p.when === "base" && scGuard(sceneOf(p.id)) && scCanGo(f.n, best, "gate") ? "gate" : p.when); // 這週直接探索的就是守門：那格直接寫守門，走過的樓層每週都看得到壹格
  let going = base, inRoom = null, was = null; /* was：要接著走的那場（crate_keep.js） */ if (!o.trial && P.cellar && P.cellar.run && P.cellar.run.extra) leaveCellar(P); // inRoom：正在走的是劇情的房間或試煉。上次走到卡片就關掉的：還沒選，當沒來過
   if (o.at && o.at.floor >= 1) { sel = o.at.floor - 1; place = Math.max(0, places(floors[sel]).findIndex(p => p.id === o.at.scene)); } else if (day) sel = Math.max(0, floors.findIndex(x => x.n === day.floor)); // 燈停在任務說的那層；沒有就停在今天有新東西的那層
  let team = readTeam().filter(k => all().some(it => it.key === k)); if (!team.length) team = autoTeam(all());
  // 帶的道具：試玩六種都能帶（收著的不放，要拿到才看得到）；正式的看背包。壹趟最多三樣，預設幫你挑好
  const have = () => (o.trial ? Object.keys(CELLAR_ITEMS).filter(id => !isFind(id)).map(id => ({ id, n: 1, tool: !!CELLAR_ITEMS[id].tool, ready: true })) : pocketAll(P, todayStr())), carry = NUM.cellarBoard.item.carry; let bag = o.trial ? ["bucket", "cocoa", "umbrella"] : pocketAuto(P, todayStr());
  const host = h("div", { class: "crate" }); root.append(host); let redraw = null, launch = null, told = "", told2 = "", pickId = ""; // told2：隊長選的地方告訴過伺服器沒；pickId：選的是哪壹個
  // 有人進出、準備好：重畫那壹塊；剛進隊伍的時候，把我帶的先告訴大家
  const people = makePeople({ onChange() { const p = people.party; if (p && p.phase === "lobby" && people.ready() && told !== people.pid + people.quota()) { told = people.pid + people.quota(); people.mineIs(team, bag); } if (!people.ready()) told = ""; else host.querySelectorAll(".crate-kept").forEach(x => x.remove()); if (!board) freeHats(); if (redraw) redraw(); }, onRun() { if (dead || board) return; if (launch) launch(); else play(); }, onLate: late, onOut() { if (!board) return; board.close(); board = null; freeHats(); open(true); } });
  // 那場沒走完就沒有我了：用過的帽子照磨，出發記的放掉。還在走、走完還沒拿的（隊伍不在準備的樣子）不放，等結算
  const freeHats = () => { const p = people.party; if (!o.trial) leftHats(crateLeft(P, p && p.phase === "lobby" ? "" : people.pid)); };

  const crew = (n = 3) => team.slice(0, n).map(k => all().find(it => it.key === k)).filter(Boolean).concat(lentPal());
  // 借來的那隻（決定 0224）：另外接在自己的後面，不放進 team（長相壹樣的話 key 也壹樣，會認成自己的）
  const lentPal = () => { const x = people.lent(); return x ? [{ kind: "pepe", key: x.key, pick: fromKey(x.key), name: describePepe(fromKey(x.key)).title, label: "", lent: { id: x.id, key: x.key, nick: x.nick } }] : []; };
  // 本週異狀：電腦是牆上的壹張紙，手機是那壹層的小紙條。點了就選到那裡；去過了就只剩紙
  const oddRoom = !o.trial && W && W.anomaly ? W.rooms.find(r => r.anomaly) : null, odd = oddRoom && roomOpen(P, oddRoom) ? oddRoom : null; let goOdd = () => {};
  // 星盤鎖和銅門（lock_ui.js，1/4 起）：電腦掛在左牆，手機放「去哪裡」下面。壹起下去、試玩的時候不放
  const lockOn = () => (!o.trial && ADDONS.cellarLock ? ADDONS.cellarLock() : null);
  const oddNote = () => (odd ? h("button", { type: "button", class: "crate-odd", onClick: () => goOdd() }, h("b", null, "本週異狀"), h("span", null, W.anomaly.title), h("small", null, found(odd.id) ? "看過了" : `在 B${odd.floor}`)) : null);

  // over：視窗換大小要重排的時候，開著的小視窗（找人、選佩佩、規矩）留著
  async function open(from, over) {
    busy = true; const wide0 = matchMedia("(min-width: 900px)").matches, tags = h("div", { class: "crate-tags" }), box = h("div", { class: "crate-stage" }, tags), card = h("div", { class: "crate-side" });
    swapUnder(host, h("div", { class: "crate-home" }, h("header", { class: "crate-name" }, h("button", { type: "button", class: "crate-back crate-exit", "aria-label": "回大廳", onClick: () => { if (!busy) o.onExit(); } }, h("span", { "aria-hidden": "true" }, "←"), h("span", null, h("u", null, "回"), "大廳")), h("h1", { class: "crate-plate" }, "地下收藏庫"), h("div", { class: "crate-here" }, ADDONS.roomPeople ? ADDONS.roomPeople("cellar") : null), rulesHang(() => openRules(host, { team: crew() })), oddNote(), wide0 ? lockOn() : null), box, card), over);
    // 木箱四邊讓多少給招牌和牆上的東西：寫在 crate_wall.css 的 --in（上 右 下 左）。箱子多寬再寫回 --cab，牆上的東西才對得到中間
    const nm = host.querySelector(".crate-name"), inset = () => { const [t = 0, r = 0, b = 0, l = 0] = big ? getComputedStyle(nm).getPropertyValue("--in").trim().split(/\s+/).map(Number) : []; return { t, r, b, l }; }, tallNow = () => (big && box.clientHeight ? crateTall(box.clientWidth, box.clientHeight, inset(), floors.length) : 1);
    const big = wide0, tall = tallNow(), flat = !webglOk(), st = flat ? flatStage() : stage(); box.prepend(st.canvas); st.onLost = () => { if (dead || !view) return; open.free(); lost(true); }; /* 還在牆這邊就掉了：以前只剩黑的（12-25） */ view = await (flat ? makeFlatCrate : makeCrateView)({ st, floors, sel, part: floorParts(floors, big), wide: big, tall }); if (dead) { view.free(); return; } setCellarSnd(null, "room"); if (st.lost) setTimeout(() => st.onLost && st.onLost(), 0);
    let later = 0; const again = () => { open.free(); open(null, [...host.children].filter(x => x.matches(".crate-asks, .crate-veil"))); }; // 換大小要重蓋箱子：開著的小視窗留著
    const wide = () => matchMedia("(min-width: 900px)").matches, fit = () => { if (!view || !box.clientWidth) return; if (wide() !== big && !busy) { again(); return; } view.fit(box.clientWidth, box.clientHeight, big, inset()); if (big) nm.style.setProperty("--cab", Math.round(view.box(0).width * 1.23) + "px"); drawTags(); clearTimeout(later); if (big && !flat && Math.abs(tallNow() - tall) > 0.1) later = setTimeout(() => { if (!busy && view) again(); }, 350); }, ro = new ResizeObserver(fit); ro.observe(box);
    const H = crateHats(o.trial); // 帽子的吊牌（決定 0231），總開關沒開是 null
    const pick = i => { if (busy || i === sel) return; sel = i; place = 0; pickId = ""; snd("click"); view.select(i); drawTags(); drawCard(); };
    const npc = crateNpc({ img: flat }); let still = !from; // 鏡頭還在拉遠的時候，樓層的位置量不準：停了再放上去
    function drawTags() { if (!still) return; tags.replaceChildren(...floors.map((f, i) => { const b = view.box(i), fresh = places(f).filter(p => p.fresh && p.when !== "trial" && p.when !== "gate" && canGo(f, p) && !sceneDone(P, { id: p.id }, todayStr())).length; return h("button", { type: "button", class: `crate-tag ${f.st}${i === sel ? " on" : ""}`, "aria-pressed": String(i === sel), "aria-label": `B${f.n} ${f.st === "lock" ? "還不能去" : f.name}${fresh ? `，${fresh} 個新的` : ""}`, style: { left: b.left + "px", top: b.top + "px", width: b.width + "px", height: b.height + "px" }, onClick: () => pick(i) }, h("b", null, "B" + f.n), h("small", null, f.st === "done" ? "走過了" : f.st === "next" ? (o.trial ? "可以試" : "下壹層") : "還沒到"), fresh ? h("i", null, `${fresh} 個新的`) : null, odd && odd.floor === f.n && !big ? h("em", null, "本週異狀") : null, f.st === "done" || o.trial ? null : prize(f.n)); }), npc.el); npc.put(view.npc()); }
    // 這次帶的合起來：力氣加總、三種本事有沒有、招有幾個（crewCover）；缺的寫出來
    const sumRow = n => { if (!team.length) return null; const c = crewCover(crewBoost(crew(n).map(crewUnit), traitSum(P, "power"))); return h("p", { class: "crate-sum" }, h("span", null, "合起來 力氣 ", h("b", null, String(c.power))), [["big", "push", "推手"], ["calm", "calm", "安撫"], ["cheer", "cheer", "鼓舞"]].map(([k, ic, t]) => h("span", { class: c[k] ? "has" : "miss" }, crateIcon(ic), c[k] ? t : "缺" + t)), h("span", null, "招 ", h("b", null, String(c.tricks)))); };
    // 今晚的活動：跟人走完送什麼、箱子多什麼，兩行都寫。矮的手機只放得下壹行（back 那行收起來）：選到有箱子的場寫箱子，其他寫送什麼。平常只在有箱子的場寫壹句
    function tonightRows(p) {
      if (o.trial) return []; const ev = boxEv({ id: "" }, "x:" + nowMs()), here = !!p && !p.room && ((sceneOf(p.id) || {}).put || []).some(x => x.chest), gift = giftHome(P, tonight()), used = !!p && !p.room && p.when === "today" && todayTaken(P, todayStr()) && !sceneDone(P, { id: p.id }, todayStr()); // 另壹間走過、這間還沒：那份拿過了，寫在布包那行的位置（兩句放不下）
      const box = used ? h("p", { class: "crate-parcel-tip" }, BD_TEXT.got.todayTaken) : ev || here ? parcelHome(P, ev, todayStr()) : null;
      if (gift && box) (here ? gift : box).classList.add("back"); return [gift, box];
    }
    function drawCard() {
      const f = floors[sel], ps = places(f).filter(p => canGo(f, p)), lock = f.st === "lock" && !ps.length, none = !lock && !ps.length, can = !lock && !none && team.length > 0; const keep = ps.findIndex(p => p.id === pickId); if (keep >= 0) place = keep; if (place >= ps.length) place = 0; if (people.ready() && people.party.scene && !people.lead()) place = Math.max(0, ps.findIndex(p => p.id === people.party.scene)); if (people.ready() && people.lead() && ps[place] && told2 !== people.pid + ps[place].id) { told2 = people.pid + ps[place].id; people.go(ps[place].id); } // 壹起下去：去哪裡由隊長選
      const word = lock ? `要先走過 B${f.n - 1}` : none ? "這層還在整理" : !team.length ? "先選佩佩" : `提燈去「${ps[place].title}」`, L = can ? people.label(word) : null, slots = people.quota();
      const go = h("button", { type: "button", class: "crate-go" + (!can || (L && L.off) ? " lock" : L && L.plain ? " plain" : ""), "aria-disabled": (L && L.off) || people.busy ? "true" : null, onClick: () => { if (!L) { enter(ps[place]); return; } people.go(ps[place].id); if (L.off || busy) { snd("error"); return; } people.press(team, bag); } }, L ? L.text : word);
      card.replaceChildren(h("h1", null, h("b", { class: "crate-plate" }, `B${f.n}`), lock ? "？？？" : f.name, h("span", { class: "crate-wits" }, h("i", { "aria-hidden": "true" }), "理智 ", h("b", null, String(P.sanity || 0)))), h("p", { class: "crate-say-floor" }, lock ? "燈還照不到這裡。" : (ps[place] && ps[place].say) || f.say), can || (!lock && !none) ? waysRow(ps[place]) : null,
        ps.length > 1 || (ps[0] && kindOf(f, ps[0]) === "gate") ? h("div", { class: "crate-places" + (ps.length > 3 ? " many" : ""), role: "radiogroup", "aria-label": "去哪裡" }, ps.map((p, i) => h("button", { type: "button", role: "radio", "aria-checked": String(i === place), class: `crate-place k-${kindOf(f, p)}` + (i === place ? " on" : ""), onClick: () => { if (people.ready() && !people.lead()) { snd("error"); return; } place = i; pickId = p.id; snd("click"); people.go(p.id); drawCard(); } }, h("small", null, h("i", { "aria-hidden": "true" }), WHEN[kindOf(f, p)], !o.trial && p.when === "today" && !p.room && sceneDone(P, { id: p.id }, todayStr()) ? h("em", { class: "done" }, "走過了") : null, !p.room && wantIn(sceneOf(p.id)).length ? h("em", null, "任務") : null), h("b", null, p.title)))) : null,
        wide0 ? null : lockOn(), ...tonightRows(ps[place]), people.row(host, team[0]),
        // 隊員的抽屜（翊文 12-22：「我們原本不是有一個抽屜造型的嗎」）：整個抽屜都能按，拉開就是選隊員那頁；格子裡是這次帶的佩佩和道具，空格看得出還能放
        h("button", { type: "button", class: "crate-crew", "aria-label": "選佩佩、挑道具" + (bag.length ? "。帶的道具：" + bag.map(id => BD_TEXT.items[id][0]).join("、") : ""), onClick: () => { if (!busy) swap(); } }, h("span", { class: "crate-pull" }, h("i", { "aria-hidden": "true" }, "▲"), "選佩佩"),
          Array.from({ length: slots }, (_, i) => i).map(i => { const it = all().find(x => x.key === team[i]); return h("span", { class: "crate-crew-one" + (it ? "" : " empty"), html: it ? itemHTML(it, { noBg: true }) : "", title: it ? itemTitle(it) : "空位" }, it && H ? H.tag(it.key) : null); }),
          Array.from({ length: Math.max(bag.length, Math.min(carry, have().filter(x => x.ready).length)) }, (_, i) => i).map(i => h("span", { class: "crate-crew-one item" + (bag[i] ? "" : " empty") + (i ? "" : " first") }, bag[i] ? itemIcon(bag[i]) : null))), (H && H.fix(team.slice(0, slots), k => crewCall(itemTitle(all().find(x => x.key === k)), (P.pepes[k] || {}).nm), drawCard)) || sumRow(slots), go, L && L.sub ? h("p", { class: "crate-trial" }, L.sub) : people.party && people.party.fail ? h("p", { class: "crate-trial bad" }, people.party.fail.reason) : o.trial ? h("p", { class: "crate-trial" }, "試玩：五層各壹場，不會動到你的存檔。") : null);
    }
    // 這裡的牠，你用過哪幾種過法（crateWays）。第壹次來的不顯示；手機矮的時候，樓層那句話讓位給它（crate_home.css）
    function waysRow(p) { const w = p && !p.room ? crateWays(P, sceneOf(p.id)) : null, T = BD_TEXT.beenBy; if (!w) return null; return h("p", { class: "crate-been" }, w.ways.map(x => h("span", { class: x.got ? "got" : "", title: x.got ? T[x.k] : T.not + T[x.k] }, crateIcon(x.k === "find" ? "use" : x.k), T[x.k])), h("small", null, w.left ? (w.more ? T.more.replace("{n}", w.more) : "") : T.all)); }
    goOdd = () => { if (busy || found(odd.id) || people.ready()) { snd("click"); return; } sel = odd.floor - 1; pickId = "room:" + odd.id; snd("click"); view.select(sel); drawTags(); drawCard(); };
    // 隊長換到別層：跟著過去，才看得到要去哪
    const follow = () => { if (busy || !people.ready() || people.lead() || !people.party.scene) return; const i = floors.findIndex(f => places(f).some(p => p.id === people.party.scene)); if (i >= 0 && i !== sel) { sel = i; view.select(i); drawTags(); } };
    redraw = () => { if (view) { follow(); drawCard(); } }; launch = async () => { const pk = host.querySelector(".crate-pickv"); if (pk) pk.remove(); await go2(); };
    const net = () => (people.ready() && people.party.phase === "running" ? people.net().run : null);
    // 走進去：鏡頭靠近、提燈走下樓梯（crate_walk.js，也蓋住載入）、換成場景
    async function go2() { busy = true; mates = !!net(); redraw = launch = null; people.shut(); snd("whoosh"); tags.replaceChildren(); const near = view.enter(); await new Promise(r => setTimeout(r, 380)); if (dead) return; walk = walkIn((net() && sceneOfRun(net())) || going); await Promise.all([near, walk.covered]); if (dead) return; ro.disconnect(); view.free(); view = null; await play(); }
    async function enter(p) {
      if (busy) return; if (!p || !team.length) { snd("error"); if (p && !team.length) swap(); return; }
      if (!people.ready() && askKept()) return;
      if (p.room && people.lent()) { snd("flip"); people.giveBack(BD_TEXT.lend.room); return; } // 那裡的卡片算自己三隻（力氣、受傷），借來的幫不上：先還，講清楚再下去
      if (!people.ready()) people.alone(); // 不管去哪，自己下去就把邀請收掉
      if (p.room) { goRoom(p); return; }
      going = sceneOf(p.id); inRoom = null;
      await go2();
    }
    // 劇情多出來的房間、試煉：走到那裡才打開卡片（crate_room.js）。要三隻，不夠就幫你補滿
    async function goRoom(p) {
      const keys = team.concat(autoTeam(all()).filter(k => !team.includes(k))).slice(0, 3), trial = p.when === "trial", room = (trial ? trialRooms() : W.rooms).find(r => r.id === p.room), can = room ? canStartCellar(P, room.floor, keys) : { ok: false, reason: "這個地方已經不在了" };
      if (!can.ok) { snd("error"); note(can.reason, "bad"); return; } going = scRoomScene(room, "", trial); inRoom = trial ? trialRun(room, keys) : storyRun(room, keys); await go2();
    }
    const freeAll = () => { clearTimeout(later); ro.disconnect(); if (view) { view.free(); view = null; } }; open.free = freeAll;
    fit(); drawCard(); if (from) { await view.back(); if (dead) return; still = true; fit(); } busy = false; if (import.meta.env.DEV) window.__crate = { floors, get view() { return view; }, st, pick, get busy() { return busy; }, get team() { return team; }, people };

    // ---------- 選隊員 ----------
    function swap() {
      const f = floors[sel], p = places(f)[place], sc = p && !p.room ? sceneOf(p.id) : null;
      openPick(host, { slots: people.quota(), all: all(), team, bag, items: have(), carry, scene: sc, hats: H, resting: Object.keys(P.injured || {}).length, auto: () => autoTeam(all()), when: k => (P.pepes[k] || {}).s || 0, nick: k => (P.pepes[k] || {}).nm || "", onDone: (t, b) => { team = t.concat(team.slice(people.quota()).filter(k => !t.includes(k))).slice(0, 3); bag = b; keepTeam(team); people.mineIs(team, bag); if (redraw) redraw(); } }); // 開著的時候可能重排過，畫現在這壹張卡，不是當時那張
    }
  }
  const runEvent = (start, kinds) => eventRunOf(bpEvent(allEvents(), start, kinds)); // 這場算不算活動：start 是場次編號、或自己進場的時間
  // 走試煉要的：帶哪三隻、走到以後怎麼開始。壹起下去的時候每個人各開各的
  const fill3 = l => l.concat(autoTeam(all()).filter(k => !l.includes(k))).slice(0, 3), trialRun = (room, keys, id) => ({ trial: true, keys, title: room.title, begin: run => startTrial(P, room.id, keys, bpDay(run) || undefined, runEvent(id || nowMs(), ["trialBoost"])) }); // run：這壹場的編號，哪壹週的次數看出發那天； id：壹起去的那壹場，限時活動看出發（翊文 12-24）；自己去的看走進去那壹刻
  const storyRun = (room, keys) => ({ keys, title: room.title, begin: () => startStoryRoom(P, W, room.id, keys) });
  const cardOf = (rm, sc, run) => (card, got, onClose, mates = 0) => openRoomCard(card, { begin: () => rm.begin(run), art: SCENE_ART[sc.put[0].art] || SCENE_ART.note, got, title: rm.title, mates, onClose });
  // 走完一場（第五步）：正式的直接記進存檔；試玩在副本上算，只給你看會拿到什麼。籌碼從海底撈，伺服器算，晚一點才知道
  const sea = ask => ask && ask.then(x => { if (x && x.found > 0) { capNote(P, "sea"); persist(); if (ADDONS.capsTick) ADDONS.capsTick(); /* 人還在地下，卡片會等回到地面才出來（ui_party.js 的 covered） */ } return x; }); // 大肥魚帽：撈到幾次（shared/social/caps.js）
  // 活動送的（crate_gift.js）：籌碼跟伺服器領，領到才把存檔裡的記號清掉；沒連上就留著，下次來地下再領壹次
  const askGift = run => { if (demo()) return Promise.resolve(demo().paid); const ask = run && ADDONS.coopGift ? ADDONS.coopGift(run) : null; return ask ? ask.then(x => { if (x && crateGiftPaid(P, run)) persist(); return x; }) : Promise.resolve(null); };
  const giftOf = g => { const x = g.gift; if (!x) return null; return Object.assign({}, x, { tonight: taipeiDay(x.until) === todayStr(), paid: x.again || o.trial ? null : askGift(x.run), rec: () => crateGift(P, x.run), swap: (i, k) => { const r = crateGiftSwap(P, x.run, i, k); if (r.ok) persist(); return r; }, why: (k, i) => treatWhy(P, crateGift(P, x.run), k, i), have: k => treatHave(P, crateGift(P, x.run), k) }); };
  if (!o.trial && crateGiftOwe(P)) askGift(crateGiftOwe(P)).then(x => { if (x && x.found > 0) note(BD_TEXT.gift.paid.split("{n}").join(x.found.toLocaleString("en-US")), "good"); });
  // 限時活動看出發的時間，不看走完（決定 0041；翊文 12-24）：活動裡出發的，晚壹點走完、斷線隔天才補算，都有
  const demo = () => (import.meta.env.DEV && window.__gift) || null, tonight = (start = nowMs()) => (demo() ? demo().boost : runEvent(start, ["coopBoost"])); /* #crate:gift 的假資料 */
  // 寶箱算哪壹場活動（parcel.js）：編號的最後都是出發的時間，自己下去的是網頁記的，壹起下去的是伺服器記的（sure）
  const me = () => (NET.me && NET.me.id) || "", boxEv = (sc, id) => { if (import.meta.env.DEV && window.__boxEv) return window.__boxEv; /* #crate:parcel 的假資料 */ const e = bpEvent(allEvents(), String(id), NUM.cellarParcel.events); return e ? { id: e.id, date: e.date, sure: !String(id).startsWith(sc.id + ":") } : null; };
  const chestOn = (sc, id) => (kind, roam, again) => { const put = (sc.put || []).find(p => p.chest); if (o.trial || sc.room || !put) return null; const t = chestSay(P, { day: put.chest, floor: sc.floor || 1, who: me(), ev: (boxEv(sc, id) || {}).id, kind, roam, again }); persist(); return t; };
  // 開到寶箱的那場，問伺服器德州道具有沒有多壹個（同一個箱子一天一次、一天最多幾次，伺服器決定）。沒骰到、拿不到、連不上就什麼都不說
  //   small ＝小寶箱：只有牌桌道具，沒拿到也要說一句；沒登入的也是
  const askDeck = (box, small) => { const pic = small ? "small" : "big", line = k => { const l = BD_TEXT.got[k]; return Array.isArray(l) ? l[(hashStr(`${todayStr()}:${box.replace(/:s2?$/, "")}`) + (box.endsWith(":s2") ? 1 : 0)) % l.length] /* 兩個小寶箱講不同句 */ : l; }, say = k => (small ? { note: line(k), box: pic } : null); return isFree(P) || !NET.loggedIn ? (small ? Promise.resolve(say("deckNoHome")) : null) : Promise.resolve(NET.call("casinoHoldem", { act: "chest", box })).then(x => (!x || !x.ok ? null : x.noWallet ? say("deckNoHome") : x.again ? say("deckSeen") : x.got ? { deck: x.got } : x.done ? { note: line("deckDone"), box: pic } : x.full ? { note: line("deckFull"), box: pic } : say("deckNone"))).catch(() => null); };
  const deckAsk = sc => { const big = crateOnce(r => (r.chest ? askDeck(sc.id, false) : null)), small = crateOnce(r => (r.small ? askDeck(sc.id + ":s", true) : null)), small2 = crateOnce(r => (r.small2 ? askDeck(sc.id + ":s2", true) : null)); return r => (o.trial || sc.room ? [] : [big(r), small(r), small2(r)]); };
  const extras = (...list) => (list.some(Boolean) ? list.filter(Boolean) : null); // 結果卡晚到的那幾行：各自到各自出
  const whenOf = (sc, X) => ([X.day, X.mach].some(d => d && sc.id === d.id) ? "today" : "base"); // 那天的每日場景，還是常設的
  const settleOf = (sc, id, X = here) => r => { if (demo()) r.crew = demo().crew;
    const Q = o.trial ? JSON.parse(JSON.stringify(P)) : P, g = crateSettle(Q, sc, Object.assign({ id }, r, sc.room ? { over: r.over === "win" || r.settled ? "room" : r.over, settled: false } : {}), /* 試煉：路上只算扣掉的，獎勵在卡片裡 */ { day: todayStr(), from: X.date, when: whenOf(sc, X), boost: tonight(String(id)), trial: !!o.trial, ev: boxEv(sc, id), who: me() });
    const deck = deckAsk(sc);
    const seenKeys = z => (z.seen || []).map(x => (x === "thing" ? fetchKey(X.W ? X.W.label : "", x) : fetchKey(sc.id, x))); if (!o.trial) { fetchMark(P, seenKeys(r), todayStr()); persist(); } // 任務「去地下找某樣東西」也在這裡記
    return { g, lines: crateGot(g), worn: g.worn, parcel: g.parcel, gift: giftOf(g), chips: extras(!o.trial && !sc.room && g.win && !g.dup && ADDONS.cellarDive ? sea(ADDONS.cellarDive(sc.id, id)) : null, ...deck(r)), rest: o.trial || sc.room ? null : restOf(P, g, todayStr()), more: r => { const x = crateMore(Q, g, r, { day: todayStr(), sc, trial: !!o.trial, when: whenOf(sc, X), ev: boxEv(sc, id), who: me() }); if (!o.trial) { fetchMark(P, seenKeys(r), todayStr()); persist(); } const boxes = extras(...deck(r)); return { fresh: x || !!boxes, chips: boxes, lines: crateGot(g.extra), parcel: (g.extra || {}).parcel, rest: o.trial || sc.room ? null : restOf(P, g, todayStr()) }; }, sit: pick => { const x = restSit(P, g, pick, todayStr()); if (x) persist(); return x && Object.assign(x, { lines: crateGot(g) }); } };
  };
  // 回到地面以後才演：扣理智（看懂檢定、怪癖、熄燈都在 lossFlow）、解鎖、結局。演到一半離開地下的就不回來了
  async function after(got, sc) {
    if (o.trial || !got) return true; const g = got.g; bag = pocketAuto(P, todayStr()); team = team.filter(k => all().some(it => it.key === k)); best = crateWalk(P).best; floors.forEach(f => { f.st = stOf(f.n); });
    if (g.sanLoss) { crateOwe(P); const ev = await lossFlow(g.sanLoss, `cellar:${sc.floor || 1}:${sc.id}`); if (ev && ev.zero) { marksZero(sc); return false; } } if (g.restSan) { gainSan(P, g.restSan); persist(); } if (dead) return false; if (g.events.length) await showEvents(g.events); if (dead) return false;
    if (g.floor && g.floor.ending) { go("ending", { id: g.floor.ending }, { action: false }); return false; } if (ADDONS.capsTick) ADDONS.capsTick(); /* 在地下拿到鴨舌帽：回到地面才跳卡 */ return true;
  }
  // 一個人走到一半的那場（crate_keep.js）：先問要不要接著走。有就回 true
  function askKept() {
    const T = BD_TEXT.keep; let k = o.trial || people.ready() ? null : readRun(); if (!k || !launch) return false; if (host.querySelector(".crate-kept")) return true;
    const rm = k.room ? (k.room.trial ? trialRooms() : W ? W.rooms : []).find(r => r.id === k.sc.room) : null; if (k.room && !rm) { dropRun(); return false; } // 那個房間已經不在了
    const veil = h("div", { class: "crate-veil crate-kept" }), t = h("p", null, (k.s.mode === "turn" ? T.turn : T.walk).split("{t}").join(k.sc.title).split("{n}").join(String(k.s.round)));
    const now = () => { const x = readRun(); if (x && x.id === k.id) { k = x; return true; } veil.remove(); note(T.gone); return false; }; // 開著兩個分頁：按下去才讀，不拿舊的樣子接
    const on = () => { if (!now()) return; veil.remove(); if (!launch) return; people.alone(); going = k.sc; inRoom = !rm ? null : k.room.trial ? trialRun(rm, k.room.keys) : storyRun(rm, k.room.keys); was = k; launch(); };
    const up = async () => {
      if (!now()) return; if (rm && !k.room.trial) { dropRun(); veil.remove(); note(T.room); return; } const s = k.s; bdLeave(s, "me"); const got = settleOf(k.sc, k.id, dayOf(k.id))(crateMine(s, "me")), l = got.lines;
      const ok = h("button", { type: "button", class: "crate-go", onClick: async () => { veil.remove(); await after(got, k.sc); if (!dead && redraw) redraw(); } }, T.ok); // 誰要休息、掉多少理智，看得到才走
      veil.className = "crate-veil crate-bill"; /* 這時候有人邀你，帳單也要留著：按了才扣理智 */ veil.firstChild.replaceChildren(h("h2", null, T.done), l.length || got.chips ? gotView(l, { head: T.bill, chips: got.chips }) : h("p", null, T.none), ok); ok.focus();
    };
    veil.append(h("div", { class: "crate-card", role: "dialog", "aria-modal": "true", "aria-label": T.head }, h("h2", null, k.s.over ? T.over : T.head), k.s.over ? h("p", null, k.sc.title) : t, h("button", { type: "button", class: "crate-go", onClick: on }, k.s.over ? T.see : T.go), k.s.over ? null : [h("button", { type: "button", class: "crate-go plain", onClick: up }, T.up), h("p", { class: "crate-card-s" }, rm && !k.room.trial ? T.room : T.upSay)]));
    host.append(veil); return true;
  }
  // 斷線、關掉網頁以後回來，那一場已經走完：該拿的補一次（同一場只算一次，P.cellar.paid 記著）
  async function late(run) {
    if (dead || board || o.trial || !run || !run.s || !run.s.over || !NET.me || ((P.cellar || {}).paid || []).includes(run.id)) return; const X = dayOf(run.id), sc = sceneOfRun(run), r = crateMine(run.s, NET.me.id); if (!sc || !r) return;
    const got = settleOf(sc, run.id, X)(r); if (got.g.dup) return;
    if (sc.room && run.s.over === "win") { const card = h("div", { class: "crate-veil" }); host.append(card); cardOf(trialRun(trialRooms().find(x => x.id === sc.room), fill3(team), run.id), sc, run.id)(card, got, async () => { card.remove(); await after(got, sc); if (redraw) redraw(); }, Math.max(1, r.players - 1)); return; } // 試煉：題目還沒看到，回來再打開
    const veil = h("div", { class: "crate-veil" }, h("div", { class: "crate-card", role: "dialog", "aria-modal": "true" }, h("h2", null, "你不在的時候走完了"), h("p", null, sc.title), brokeSay(got.worn), parcelView(got.parcel), giftView(got.gift), gotView(got.lines, { chips: got.chips, worn: got.worn }), h("button", { type: "button", class: "crate-go", onClick: async () => { veil.remove(); await after(got, sc); } }, "收下"))); host.append(veil); parcelOpen(veil, got.parcel);
  }
  // 走進房間的那壹段：這次開館第壹次進這間放完整的，之後放短的
  let walk = null; const walkIn = sc => walkDown(root, { floor: sc.floor || 1, name: (floors.find(f => f.n === (sc.floor || 1)) || floors[0]).name, title: sc.title, full: !been.has(sc.id), onSkip: () => { if (webglOk()) stage().rush = true; } });
  // 跟隊伍走下樓梯的路上隊伍散了、或那場剛好走完：回到木箱頁，不要當成自己下去（12-24）
  let mates = false; const noMates = async () => { const r = people.pid ? people.net().run : null; if (walk) walk.gone(); walk = null; if (board) board.close(); board = null; if (dead) return; inRoom = null; going = base; host.replaceChildren(); await open(true); late(r); freeHats(); };
  async function play() {
    const net = people.ready() && people.party.phase === "running" ? people.net() : (import.meta.env.DEV && UI.crateNet) || null, withThem = mates; mates = false; if (withThem && !net) { await noMates(); return; } if (net && !net.run) { if (walk) walk.gone(); walk = null; return; } const X = net || was ? dayOf((net ? net.run : was).id) : here; /* 自己走到壹半接回來的，也照出發那天 */ if (net) going = sceneOfRun(net.run) || SCENE_TRY; const sc = going, kept = net ? null : was, id = net ? net.run.id : kept ? kept.id : `${sc.id}:${nowMs()}`; was = null;
    const rm = !net ? inRoom : sc.room ? trialRun(trialRooms().find(r => r.id === sc.room), fill3(team.filter(k => all().some(it => it.key === k))), id) : null, items = kept ? kept.crew : (rm ? rm.keys : team).slice(0, people.quota()).map(k => all().find(it => it.key === k)).filter(Boolean).map(it => Object.assign({}, it, { name: itemTitle(it), label: (P.pepes[it.key] || {}).nm || "" })).concat(net ? [] : lentPal());
    // 記下這場戴的是哪幾頂帽子：結算以前不能送人、不能換（shared/social/hatcraft.js 的 hatDown）。壹個人的做了事才記（跟 keepRun 同時）；房間、試玩不磨，不記。壹起的每次送回來都更新用過的招，算過的不再記
    const down = run => { if (o.trial || sc.room || ((P.cellar || {}).paid || []).includes(id)) return; const keys = net ? run.s.units.filter(u => u.owner === net.me && u.kind === "pepe" && !u.lent).map(u => u.key) : items.filter(it => !it.lent).map(it => it.key); if (hatDown(P, id, net ? "party" : `v${P.visitor || 0}`, keys, todayStr(), net ? (crateMine(run.s, net.me) || {}).hats : undefined)) persist(); };
    if (net && !net.run.s.over) { down(net.run); net.on(down); }
    const w = walk || walkIn(sc), full = !been.has(sc.id); walk = w; if (webglOk() && !w.skipped) stage().rush = false; await w.covered; if (dead) { w.gone(); return; } been.add(sc.id);
    if (!o.trial && parcelHeld(P)) parcelReady(); // 上次的布包還沒拆：先把演出載好
    try { board = await openCrateBoard(host, { talk: (ids, seed) => { const t = restTalk(P, ids, todayStr(), seed); if (t) persist(); return t; }, walk: w, full, scene: sc, want: wantIn(sc), net, crew: items, san: Math.max(10, P.sanity || 50), skills: Object.fromEntries(SKILLS.map(s => [s, skillOf(P, s)])), seed: (nowMs() + n++) % 2147483647 || 1, trial: o.trial, box: me(), chest: chestOn(sc, id), glow: !o.trial && !sc.room && (sc.put || []).some(p => p.chest && parcelGlow(P, p.chest)), boxDone: !o.trial && ((P.cellar || {}).pay || {}).date === todayStr() && !!P.cellar.pay.chest, power: traitSum(P, "power"), bag, items: have(), hats: o.trial ? ["燈籠帽", "鐵鍋帽", "火氣頭帶"].map(hat => ({ hat, used: false })) : hatboxOf(P, todayStr()), wore: hat => { if (!o.trial && hatboxUse(P, todayStr(), hat)) persist(); }, take: (id, used) => (o.trial ? "" : crateTake(P, id, todayStr(), used)), recall: scSee(sc, crateMarks(P)) || (o.trial ? "" : crateAgain(P, sc, todayStr())), settle: rm && !rm.trial ? null : settleOf(sc, id, X), resume: kept && kept.s, keep: net || o.trial ? null : s => (s ? (down(), keepRun({ id, sc, crew: items, s, room: rm ? { keys: rm.keys, trial: !!rm.trial } : null })) : rm && !rm.trial ? dropRun() : 0 /* 算過的靠 paid 認，見 crate_keep.js */), room: rm ? cardOf(rm, sc, id) : null,
      onEnd: async (r, next) => { board = null; walk = null; if (dead) return; if (next === "lost") { lost(); return; } if (r.got && r.got.g.win) people.giveBack(); if (!(await after(r.got, sc)) || dead) return; if (next === "again") play(); else { inRoom = null; going = base; open(true); } } });
    } catch (e) { if (!kept) throw e; console.error("地下：存著的那場接不回來", e); dropRun(); hatUp(P, kept.id); persist(); note(BD_TEXT.keep.bad); w.gone(); walk = board = null; if (dead) return; inRoom = null; going = base; host.replaceChildren(); open(true); return; } // 換了新版本，舊的樣子讀不懂：不要卡在門口
    if (net && !net.mock && !people.pid && !dead) await noMates(); // 場景還在載入的時候隊伍散了（那時候 onOut 沒有東西可以收）
  }
  function lost(home) { host.replaceChildren(h("div", { class: "crate-veil" }, h("div", { class: "crate-card" }, h("h2", null, "燈閃了壹下"), h("p", null, people.ready() || (!o.trial && readRun()) ? BD_TEXT.keep.lost : home ? "這台裝置把畫面收走了。再打開就好。" : "這台裝置把畫面收走了。再打開就好，這場要重來。"), h("button", { type: "button", class: "crate-go", onClick: async () => { try { await open(); } catch (e) { if (o.onFail) o.onFail(e); else throw e; return; } if (dead) return; const p = people.party; if (p && p.phase === "running" && launch) launch(); /* 壹起走的那場還在走：直接回去，隊友在等 */ else if (p && p.phase === "done") late(people.net().run); /* 燈閃著的時候隊友走完了：該拿的補給你 */ else askKept(); } }, "再打開")))); }
  const show = UI.crateShow; UI.crateShow = ""; // 開發用：#crate:board、#crate:pick
  if (o.pid) people.join(o.pid); if (!o.trial) marksLent();
  if (import.meta.env.DEV && (SCENE_MAPS[show] || SCENE_POOL[show])) { going = SCENE_POOL[show] || Object.assign({}, SCENE_FLOORS[SCENE_MAPS[show].floor], { base: show }); play(); } // 開發用：#crate:b3-long 直接看那張底圖、#crate:r-1d 直接看那場常設場景
  else if (show === "board") play(); else { await open(); if (!o.pid && !dead) askKept(); const at = { pick: ".crate-crew", ask: ".crate-ask" }[show], b = at && host.querySelector(at); if (b) b.click(); }
  const close = () => { dead = true; if (walk) walk.gone(); people.close(); freeHats(); /* 離開這壹頁＝離開隊伍 */ setCellarSnd(null, "room"); if (board && board.close) board.close(); if (open.free) open.free(); host.remove(); };
  return { close, join: people.join, pid: () => people.pid };
}
