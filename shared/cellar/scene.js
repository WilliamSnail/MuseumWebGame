// ================================================================
//  地下重造（決定 0207）：壹個場景的格式、檢查、打開。場景是資料（content/weeks 的 dN.json 寫 "cellarScene"，格式見 content/cellar/README.md）
//    scCheck(場景)            回傳問題的清單，沒問題是空的（每天的檢查 scene:check 用；程式試走另外在 tools/content/scene/）
//    scOpen(場景, o)          變成壹場（board.js 的 s）；o：{ players, crew, marks 以前的記號, seed }
//    scRoomScene(房間)         現在的三選壹房間（CELLAR、每週的 adds、異狀、試煉）包成壹個場景：地圖上壹個可以走過去看的地方，字原樣不動
//    scWeekBase、scDayMix、scDaily  每週換哪壹間、每天換樓梯口和擺的位置（全館壹樣）；entry 是樓梯口，三間共用，帽架這類東西放那裡就不會跟著輪掉
//    scWeekThing、scWeekCheck、scWeekLinks、scTop  這週那樣東西今天的樣子、週包的檢查、跟書對得上幾次、木箱最上面擺什麼
//    scPlaces(o)              木箱上這壹層能去哪：最多三個（今天的、這週的、直接探索；走過這層的多一格守門；規劃第五節「功能變多也不能變難找」）
//    scStray(s, who)          擺設要畫在別的地方的那壹樣 { i 第幾個擺設, x, y }；沒有就 null。只給畫面用：規則、寶箱、別人的畫面都照原本的位置
//  純函式，不碰 P、不碰畫面
// ================================================================
import { CELLAR_FOES, NUM } from "../core/config.js";
import { hashStr, mulberry32 } from "../core/logic_base.js";
import { BD_FOES } from "./board_foes.js";
import { BD_TEXT } from "./board_text.js";
import { SCENE_MAPS } from "./scene_maps.js";
import { chestOf, chestPut } from "./chest.js";
import { bdBlocked, bdCut, bdHigh, bdLit, bdNew, bdReach, bdTile } from "./board.js";
import { machErrors, machFlip, machFull, machLanes, machLays } from "./machine.js";

// 地圖上的東西用哪張圖（put 的 art；沒寫就是壹張紙）。路徑在 web/public/ 底下，都是現成的素材
export const SCENE_ART = { note: "cellar/notice.webp", tag: "cellar/tag.webp", key: "cellar/key.webp", lantern: "cellar/lantern.webp", scroll: "cellar/scroll.webp", medal: "cellar/medallion.webp", door: "cellar/door-open.webp", shut: "cellar/door-locked.webp", stand: "cellar/ped-normal.webp", broken: "cellar/ped-broken.webp",
  bucket: "cellar_board/prop-bucket.webp", chair: "cellar_board/prop-chair.webp", hatstand: "cellar_board/prop-hat-stand.webp", chest: "cellar_board/prop-chest.webp", lostbox: "cellar_board/prop-lost-box.webp", machine: "cellar_board/prop-number-machine.webp", sewing: "cellar_board/prop-sewing-kit.webp", shoes: "cellar_board/prop-shoes.webp", umbrella: "cellar_board/prop-umbrella.webp",
  carpet: "cellar_board/prop-carpet-roll.webp", oval: "cellar_board/prop-frame-oval.webp", wide: "cellar_board/prop-frame-wide.webp", tall: "cellar_board/prop-frame-tall.webp", cabinet: "cellar_board/prop-cabinet.webp", archive: "cellar_board/prop-archive-box.webp", binders: "cellar_board/prop-binders.webp", carton: "cellar_board/prop-carton.webp", // B2 地毯、B3 空畫框、B4 檔案
  memo: "cellar_board/prop-crib.webp", plank: "cellar_board/crate-side.webp", cup: "diner/prop-cup.webp", pin: "map/pin-lit.webp", stamp: "map/stamp-header.webp", quill: "lobby/ic-quill.webp" }; // 道具的圖另外在 web/src/rooms/cellar/board_icons.js
export const SCENE_THEN = ["stairs", "follow", "san", "dark", "shut"];
export const SCENE_LIMIT = { line: 30, must: 50, total: 600, mustFull: 4, reads: 2, places: 3, spots: 8 }; // spots：樓梯口附近要站得下幾個（四個人、每人帶壹隻）
const SC_BAD = /倒下|打倒|打死|流血|死掉|模型|[Pp]epe|蛙|一/; // 給玩家看的字：不寫打倒（劇情定的）；用「壹」
const SC_CALL = /(叫|喊|唸)(了|出|著)?你(的名字)?(?!們)|應聲|應了(壹|你)/; // 說話這種過法不能這樣寫（劇情定的）
const cnStr = v => typeof v === "string" && !!v.trim(), cnLen = v => [...String(v || "")].length;

// 底圖和自己寫的合起來
export function scBase(sc) {
  const b = SCENE_MAPS[sc.base] || {};
  return { map: sc.map || b.map, high: sc.map ? sc.high || null : sc.high || b.high, lamps: sc.lamps || b.lamps || [], decor: sc.map ? sc.decor || [] : sc.decor || b.decor || [], start: sc.start || b.start, floor: sc.floor || b.floor || 1, cut: (sc.map ? sc.cut : sc.cut || b.cut) || [], machine: (sc.map ? sc.machine : sc.machine || b.machine) || null };
}
export function scOpen(sc, o = {}) {
  const b = scBase(sc), foes = (sc.put || []).filter(p => p.foe), things = (sc.put || []).filter(p => !p.foe), needs = new Set((sc.ways || []).filter(w => w.kind === "find" && !w.hide).map(w => w.need));
  return bdNew({ id: sc.id, floor: b.floor, map: b.map, high: b.high || undefined, lamps: b.lamps, decor: b.decor, cut: b.cut, machine: b.machine, start: b.start, goalAt: sc.goalAt || null, rounds: sc.rounds,
    ways: (sc.ways || []).map(w => ({ kind: w.kind, to: w.to, need: w.need, skill: w.skill, mod: w.mod, then: w.then, hide: !!w.hide, ok: !!w.ok, no: !!w.no, okMark: w.okMark, noMark: w.noMark })),
    foes: foes.map(f => ({ id: f.id, foe: f.foe, hard: f.hard || 1, x: f.at[0], y: f.at[1], name: f.name, mood: f.mood, hot: f.hot, extra: f.extra })),
    things: things.map(t => Object.assign({ id: t.id, x: t.at[0], y: t.at[1], name: t.look || "", text: t.text || "", art: t.art || null, take: needs.has(t.id), low: !!t.low, solid: !!t.solid, room: t.room || null }, t.deck ? { deck: true } : {}, t.chest ? chestOf(`${t.chest}:${sc.id}:${o.box || ((o.players || [])[0] || {}).id || ""}`, t.story ? NUM.cellarMap.dayChestOdds : undefined) : {})).map(t => scRoomWords(sc, b, t)),
    players: o.players || [], crew: o.crew || [], seed: o.seed || hashStr(`scene:${sc.id}`) });
}
// 可以動的擺設：只放美術統籌和延伸劇情世界兩邊都說可以的（12-24）。其他的不要加進來：衣帽架、展台、畫框、櫃子、失物箱、號碼機、椅子、燈，有的是線索、有的點得到
//   紙箱也不要：好幾場的牠就是紙箱疊的，還會問第幾箱，紙箱自己換位置會讓人數錯
const SC_STRAY = ["umbrella", "bucket", "shoes", "carpet", "sewing"];
// 壹場最多壹樣，走進來就在那裡，中途不換。場上有同壹張圖、可以拿的東西，那壹樣就不換：兩個長得壹樣，會走錯去拿它（躲水那場的水桶）。同壹個人回到同壹場，位置壹樣。畫面上不寫字、說明和公告也不要寫
export function scStray(s, who) {
  const p = s.players.find(q => q.id === who) || s.players[0], u = p && s.units.find(q => q.kind === "you" && q.owner === p.id); if (!u || !(p.san < NUM.cellarBoard.stray)) return null;
  const D = s.decor || [], r = mulberry32(hashStr(`stray:${s.id}:${p.id}`)), far = (x, y) => (x - u.x) ** 2 + (y - u.y) ** 2, H = s.map.length, W = s.map[0].length;
  const full = new Set(D.map(d => [d[1], d[2]]).concat(s.lamps.map(l => [l[0], l[1]]), s.machine ? machFull(s.machine, s) : []).map(String)), near = new Set(s.things.concat(s.units).filter(q => !q.gone).map(q => q.x + "," + q.y)), has = l => l.some(c => near.has(String(c)));
  const back = (x, y) => has([[x, y + 1], [x, y + 2]]); // 躲在人和東西後面：看不到，也疊到牠的名牌（高的擋兩格）
  const free = (x, y) => !full.has(x + "," + y) && !back(x, y) && !has([[x, y], [x, y - 1], [x - 1, y], [x + 1, y], [x - 1, y + 1], [x + 1, y + 1]]); // 不擋後面那格；旁邊的名牌也不疊（手機的字比格子寬）
  const shown = (x, y) => !back(x, y) && !has([[x, y], [x - 1, y + 1], [x + 1, y + 1]]); // 平常看得到：同壹格沒有東西、前面沒有站著牠、手機上沒有被斜前面的名牌蓋住
  for (const [, i] of D.map((d, n) => [r(), n]).sort((a, b) => a[0] - b[0])) {
    const [k, x0, y0] = D[i]; if (!SC_STRAY.includes(k) || !shown(x0, y0) || s.things.some(t => t.art === k)) continue; // 平常看不到的不換：看起來會像多出壹個，不像換了位置（劇情定的）
    const wall = bdTile(s, x0, y0) === "#", to = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if ((y === 0) === (y0 === 0) && bdTile(s, x, y) === (wall ? "#" : ".") && !bdCut(s, x, y) && bdHigh(s, x, y) === bdHigh(s, x0, y0) && far(x, y) <= far(x0, y0) && free(x, y)) to.push([x, y]); // 牆頭上的只換牆頭、地上的只換最裡面那排；只會變近，不會變遠
    if (to.length) { const [x, y] = to[Math.floor(r() * to.length)]; return { i, x, y }; }
  }
  return null;
}
// 這壹場要注意什麼（選隊員的時候寫在旁邊）：從怪物和地圖算出來，不用另外寫。[{ k, t }]，最多四個
export function scNeeds(sc) {
  const b = scBase(sc), foes = (sc.put || []).filter(p => p.foe && !p.extra).map(p => BD_FOES[p.foe]).filter(Boolean), out = [], add = (k, t) => out.push({ k, t }), any = f => foes.some(f), cells = b.map.flatMap((r, y) => [...r].map((ch, x) => [x, y, ch]).filter(c => c[2] !== "#"));
  if (any(f => f.big)) add("big", "很重"); if (any(f => f.paper)) add("paper", "怕水"); if (any(f => (f.trait || {}).kind === "stubborn")) add("stubborn", "很難講話"); if (any(f => (f.trait || {}).kind === "mark")) add("mark", "會記帳");
  if (b.map.some(r => r.includes("~"))) add("water", "有水"); if (b.map.some(r => r.includes("="))) add("wax", "地板很滑"); if (b.map.some(r => r.includes("%"))) add("cloth", "有白布"); if (cells.filter(([x, y]) => !b.lamps.some(l => Math.abs(l[0] - x) + Math.abs(l[1] - y) <= NUM.cellarBoard.lampLight)).length * 2 > cells.length) add("dark", "很暗"); if ((b.high || []).some(r => /2/.test(r))) add("high", "有高架子");
  return out.slice(0, 4);
}
// 以前留下的記號看到什麼：第壹條對得上的；都對不上就是最後那條（沒有記號的）
export function scSee(sc, marks = []) { const l = (sc.see || []).filter(x => !x.mark || marks.includes(x.mark)); return l.length ? l[0].text : ""; }

export function scCheck(sc) {
  const bad = [], L = SCENE_LIMIT, B = NUM.cellarBoard, put = Array.isArray(sc && sc.put) ? sc.put : [], ways = Array.isArray(sc && sc.ways) ? sc.ways : [], must = Array.isArray(sc && sc.must) ? sc.must : [];
  if (!sc || typeof sc !== "object") return ["場景要是壹個物件"];
  ["id", "title"].forEach(k => { if (!cnStr(sc[k])) bad.push(`${k} 要寫`); });
  if (!(sc.floor >= 1 && sc.floor <= 5)) bad.push("floor 要是 1～5");
  if (sc.base && !SCENE_MAPS[sc.base]) bad.push(`沒有「${sc.base}」這張底圖`);
  const b = scBase(sc);
  // 地圖
  if (!Array.isArray(b.map) || b.map.length !== B.h || b.map.some(r => typeof r !== "string" || r.length !== B.w || /[^.~#=%]/.test(r))) { bad.push(`map 要 ${B.h} 排、每排 ${B.w} 個字，只能用 . ~ # = %`); return bad; }
  if (b.high && (b.high.length !== B.h || b.high.some(r => !/^[0-2]+$/.test(r) || r.length !== B.w))) { bad.push(`high 要 ${B.h} 排、每排 ${B.w} 個 0～2`); return bad; }
  if (!Array.isArray(b.cut) || b.cut.some(c => !Array.isArray(c) || c.length !== 2 || (b.map[c[1]] || "")[c[0]] !== "#")) { bad.push("cut（挖掉的格子）要是 [[欄, 排], …]，那幾格在 map 裡要寫 #"); return bad; }
  if (b.lamps.concat(b.decor.map(d => [d[1], d[2]])).some(p => bdCut(b, p[0], p[1]))) bad.push("燈、擺設放在挖掉的格子上");
  if (!Array.isArray(b.start)) { bad.push("start（樓梯口）要寫"); return bad; }
  const ids = put.map(p => p.id); if (new Set(ids).size !== ids.length || ids.some(i => !cnStr(i))) bad.push("put 的 id 要寫、不能重複");
  if (put.some(p => !Array.isArray(p.at) || bdTile(b, p.at[0], p.at[1]) === "#")) { bad.push("put 的 at 要在走得到的格子上"); return bad; }
  const foes = put.filter(p => p.foe), things = put.filter(p => !p.foe); foes.forEach(f => { if (!BD_FOES[f.foe]) bad.push(`${f.id}：沒有「${f.foe}」這隻怪物`); if (f.hard != null && ![1, 2, 3].includes(f.hard)) bad.push(`${f.id}：hard 要是 1～3`); });
  if (foes.some(f => !BD_FOES[f.foe])) return bad;
  if (b.machine) { const l = machErrors(Object.assign({}, b, { foes: foes.map(f => f.at), puts: things.map(t => t.at) })); if (l.length) return bad.concat(l.map(e => e.t)); }
  // 走得到
  const s = scOpen(Object.assign({}, sc, { put: things }), { players: [{ id: "x", san: 50, skills: {} }], crew: [], seed: 1 }), me = s.units[0], ok = new Set(bdReach(s, me).map(p => p.x + "," + p.y).concat([me.x + "," + me.y])); // 擋路的東西照真的擋；怪物不算（安靜了就過得去）
  if (bdBlocked(s, b.start[0], b.start[1])) bad.push("start 站不上去");
  put.forEach(p => { if (!(p.solid ? [[1, 0], [-1, 0], [0, 1], [0, -1]].some(d => ok.has([p.at[0] + d[0], p.at[1] + d[1]].join())) : ok.has(p.at.join()))) bad.push(`「${p.id}」走不到（壹次只能爬壹階）`); });
  if (new Set(put.map(p => p.at.join())).size !== put.length) bad.push("兩樣東西放在同壹格");
  if (foes.some(f => Math.abs(f.at[0] - b.start[0]) + Math.abs(f.at[1] - b.start[1]) < 3)) bad.push("怪物離樓梯口至少要三格");
  // 樓梯口站得下嗎、壹進去會不會就貼著牠
  { const near = [...ok].map(k => k.split(",").map(Number)).filter(p => Math.abs(p[0] - b.start[0]) + Math.abs(p[1] - b.start[1]) <= 4); if (near.length < L.spots) bad.push(`樓梯口附近只站得下 ${near.length} 個，至少要 ${L.spots} 個`);
    else { const t = scOpen(Object.assign({}, sc, { put: things }), { players: [{ id: "x", san: 50, skills: {} }], crew: [1, 2, 3].map(() => ({ owner: "x", kind: "pepe", left: {}, hat: {}, hp: 1, hpMax: 1, mv: 1, pw: 1 })), seed: 1 }); foes.forEach(f => { if (t.units.some(u => Math.abs(u.x - f.at[0]) + Math.abs(u.y - f.at[1]) <= (f.hot ? B.near : 1))) bad.push(`「${f.id}」壹開始就貼著隊伍，放遠壹點`); }); } }
  things.filter(t => t.art && !SCENE_ART[t.art]).forEach(t => bad.push(`「${t.id}」的 art 沒有「${t.art}」（可以用：${Object.keys(SCENE_ART).join("、")}）`));
  // 過法
  const big = foes.filter(f => !f.extra);
  if (big.length) {
    const kinds = new Set(ways.map(w => w.kind)); if (ways.length < 3 || kinds.size < 2) bad.push("有怪物的場景至少三種過法（push、find、talk 不要都壹樣）");
    if (!ways.some(w => w.kind === "push" || (w.kind === "find" && !w.skill))) bad.push("至少壹種過法不用擲骰");
  }
  if (must.length >= L.mustFull && ways.length) bad.push(`必寫句 ${L.mustFull} 句以上的那天不寫過法，只走過去看`);
  if (!big.length && !sc.goalAt) bad.push("沒有怪物的場景要寫 goalAt（走到哪裡算看完）");
  if (sc.goalAt && !things.some(t => t.id === sc.goalAt)) bad.push(`goalAt「${sc.goalAt}」不在 put 裡`);
  if (sc.goalAt && ways.some(w => w.kind === "find" && !w.hide && w.need === sc.goalAt)) bad.push(`goalAt「${sc.goalAt}」會被撿走，就走不到了，換壹樣`);
  ways.forEach(w => { const t = w.kind === "find" && !w.hide && things.find(x => x.id === w.need); if (t && t.solid) bad.push(`「${t.id}」要能撿，不能是擋路的`); if (w.kind === "talk" && w.to && foes.some(f => f.id === w.to && f.extra)) bad.push(`說話的對象「${w.to}」不能是順便多出來的那隻`); });
  ways.forEach((w, i) => {
    const at = `過法 ${i + 1}`; if (!["push", "find", "talk"].includes(w.kind)) { bad.push(`${at} 的 kind 要是 push、find、talk`); return; }
    if (!cnStr(w.do) || !cnStr(w.ok)) bad.push(`${at} 要寫 do、ok`);
    if ((w.kind !== "find" || w.skill) && (!cnStr(w.no) || !SCENE_THEN.includes(String(w.then || "").split(" ")[0]))) bad.push(`${at} 要寫 no 和 then（${SCENE_THEN.join("、")}）`);
    if (String(w.then || "").startsWith("follow") && !cnStr(w.follow)) bad.push(`${at} 的 then 是 follow，要寫 follow 那壹句`);
    if (/^san/.test(w.then || "") && !/^san \d+(D\d+)?\/\d+(D\d+)?$/.test(w.then)) bad.push(`${at} 的 then 要寫擲多少，例如 san 0/1D3`);
    if (w.kind === "talk") [w.do, w.ok, w.no, w.follow].filter(cnStr).forEach(t => { if (SC_CALL.test(t)) bad.push(`${at}：「${t.slice(0, 12)}」不行。說話壹定是玩家先開口，牠不主動叫人、不喊名字`); });
    if (w.kind === "find" && !things.some(t => t.id === w.need)) bad.push(`${at} 的 need 不在 put 裡`);
    if (w.kind !== "find" && w.to && !foes.some(f => f.id === w.to)) bad.push(`${at} 的 to 不是這場的怪物`);
    [].concat(w.okMark || [], w.noMark || []).forEach(m => { if (!/^[a-z]+=[a-z]+$/.test(m)) bad.push(`${at} 的記號要寫成 coat=chair 這樣`); });
  });
  // 字
  const texts = [sc.open, sc.end].concat(things.map(t => t.text), ways.flatMap(w => [w.do, w.ok, w.no, w.follow]), (sc.see || []).map(x => x.text), Object.values(sc.mate || {}).map(m => m && m.text)).filter(cnStr);
  texts.forEach(t => { if (cnLen(t) > L.line) bad.push(`「${t.slice(0, 12)}…」超過 ${L.line} 字`); if (SC_BAD.test(t)) bad.push(`「${t.slice(0, 12)}…」有不能用的字（${SC_BAD.exec(t)[0]}）`); });
  const total = texts.reduce((n, t) => n + cnLen(t), 0); if (total > L.total) bad.push(`字太多：${total}，最多 ${L.total}（必寫句不算）`);
  must.forEach(m => { if (!m || !cnStr(m.text) || cnLen(m.text) > L.must) bad.push(`必寫句要有字、${L.must} 字以內`); });
  // 必寫句、線索：走進去就看得到，不能藏在暗處、低理智、過了才有的地方
  must.filter(m => m && m.on).forEach(m => { const t = things.find(x => x.id === m.on); if (!t) bad.push(`必寫句掛的「${m.on}」不在 put 裡（不能掛在怪物上）`); else if (t.low || !bdLit(Object.assign({}, s, { units: [] }), t.at[0], t.at[1])) bad.push(`必寫句掛的「${m.on}」要放在燈照得到的地方，不能是低理智才看到的`); });
  things.filter(t => t.clue).forEach(t => { if (t.low) bad.push(`線索「${t.clue}」不能是低理智才看到的`); if (!bdLit(Object.assign({}, s, { units: [] }), t.at[0], t.at[1])) bad.push(`線索「${t.clue}」要放在燈照得到的地方`); });
  // 記號
  const see = sc.see || []; if (see.length && see[see.length - 1].mark) bad.push("see 最後壹句要是「沒有記號」時看到的"); if (new Set(see.map(x => x.mark && x.mark.split("=")[0]).filter(Boolean)).size > L.reads) bad.push(`壹個場景最多看 ${L.reads} 樣記號`);
  Object.entries(sc.mate || {}).forEach(([id, m]) => { if (!m || !["push", "find", "talk"].includes(m.when) || !cnStr(m.text)) bad.push(`隊友 ${id} 要寫 when（反對哪壹種過法）和 text`); });
  return bad;
}
// 隊友反對的那句：場景的 mate ＝ { 旅客 id: { when: push｜find｜talk, text } }。他在場、有人照他反對的做法動手了，就回 { id, text }；沒有回 null
//   ev：剛剛做的那件事（bdAct 給的）。旅客自己做的不算
export function scMate(sc, s, ev) {
  const l = (s.players || []).filter(p => p.npc && !p.away && ((sc && sc.mate) || {})[p.npc]); if (!l.length) return null;
  const mine = id => { const u = s.units.find(x => x.id === id); return !!u && u.side === "us" && !l.some(p => p.id === u.owner); }, ways = sc.ways || [], need = (ways.find(w => w.kind === "find") || {}).need, skill = (ways.find(w => w.kind === "talk") || {}).skill;
  const did = { push: ev.some(e => e.t === "push" && mine(e.id)), find: ev.some(e => e.t === "got" && e.thing === need && mine(e.id)), talk: ev.some(e => e.t === "roll" && e.skill === skill) }, p = l.find(x => did[sc.mate[x.npc].when]);
  return p ? { id: p.id, text: sc.mate[p.npc].text } : null;
}
// 這個地方現在去得了嗎：今天的從樓梯口直接進得去，不看走到第幾層（不然新玩家看不到今天寫的）；其他的要先走過上壹層
export const scCanGo = (floor, best, when) => when === "today" || floor <= (best || 0) + (when === "gate" ? 0 : 1);
// 爬得上去嗎（畫地圖頁用）：兩格差幾階
export const scStep = (b, p, q) => Math.abs(bdHigh(b, p[0], p[1]) - bdHigh(b, q[0], q[1]));

// 現在的三選壹房間 → 場景：走到那個地方打開原本的卡片（字、選項、檢定都用舊的規則；畫面 crate_room.js）
//   trial：試煉多壹隻擋路的，先推開或請牠讓開才走得過去。劇情的房間沒有怪物，只是走過去看
const ROOM_ART = [[/帽架|衣架/, "hatstand"], [/抱枕|縫|針線/, "sewing"], [/椅/, "chair"], [/傘/, "umbrella"], [/鞋/, "shoes"], [/號碼|取票/, "machine"], [/杯|茶/, "cup"], [/箱|櫃|架/, "lostbox"], [/燈/, "lantern"], [/鑰匙|鎖/, "key"], [/桶|水/, "bucket"], [/畫|框/, "oval"], [/牌/, "tag"]];
export const scRoomArt = title => (ROOM_ART.find(([r]) => r.test(title || "")) || [0, "memo"])[1];
const GUARD = { 1: "f1a", 2: "f2b", 3: "f3a", 4: "f4b", 5: "f5b" }, GUARD_WAYS = [
  { kind: "push", to: "guard", do: "把擋路的推開", ok: "牠退到旁邊，讓出路來。", no: "你們被請回樓梯口。要看的東西還在原來的地方。", then: "stairs" },
  { kind: "talk", to: "guard", skill: "說服", do: "請牠讓開", ok: "牠看了看你，往旁邊挪了壹步。", no: "牠沒有要讓的意思。", then: "san 0/1D2" }];
export function scRoomScene(room, seedText = "", trial = false) {
  const list = Object.keys(SCENE_MAPS), same = list.filter(k => SCENE_MAPS[k].floor === room.floor && !SCENE_MAPS[k].machine), base = (same.length ? same : list)[hashStr(room.id + seedText) % (same.length || list.length)], m = SCENE_MAPS[base];
  const put = [{ id: "place", look: room.title, at: m.goal, room: room.id, art: scRoomArt(room.title) }]; if (trial) put.push({ id: "guard", foe: GUARD[room.floor] || GUARD[1], hard: 2, at: m.foes[0], hot: true, name: "擋路的" });
  return { id: `room:${room.id}`, title: room.title, floor: room.floor || 1, base, goalAt: "place", room: room.id, open: room.intro || room.hint || "", end: "", put, ways: trial ? GUARD_WAYS : [], must: [] };
}
// ---------- 每週、每天不壹樣的地方（全館同壹天都壹樣） ----------
// 這壹週，這壹層開的是哪壹間常設房：照順序輪，所以連著兩週壹定不壹樣（那壹層只有壹張底圖就沒得換）。week：那週週壹的日期 "YYYY-MM-DD"
export function scWeekBase(floor, monday, pick = null) { // pick：週包指定的底圖（{ 1: "b1-pipes" }）；沒寫才照順序輪
  if (pick && SCENE_MAPS[pick[floor]] && SCENE_MAPS[pick[floor]].floor === floor) return pick[floor];
  const l = Object.keys(SCENE_MAPS).filter(k => SCENE_MAPS[k].floor === floor && !SCENE_MAPS[k].fixed); if (!l.length) return null; // fixed：每週都在、不輪的地方（主線常用到）
  const n = Math.floor(Date.parse(monday + "T00:00:00Z") / 604800000); return l[(n + floor) % l.length];
}
// 同壹間房，今天從哪個樓梯口進來、怪物和東西擺在哪：照日期換。回傳 { base, start, foes: 位置, puts: 位置, flip 左右對調 }
export function scDayMix(base, day) {
  const m = SCENE_MAPS[base], r = mulberry32(hashStr(`mix:${day}:${base}`)), W = NUM.cellarBoard.w, flip = r() < 0.5, fx = p => (flip ? [W - 1 - p[0], p[1]] : p.slice()), mix = a => { const l = a.map(p => p.slice()); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
  const lays = m.machine ? machLays(m) : [{ map: m.map, machine: null }], lay = lays.length > 1 ? lays[Math.floor(r() * lays.length)] : lays[0]; // 書架今天站哪幾格：不然去幾次就背起來
  const starts = m.starts || [m.start], row = x => (flip ? x.split("").reverse().join("") : x);
  return { base, flip, map: lay.map.map(row), high: m.high.map(row), lamps: m.lamps.map(fx), decor: (m.decor || []).map(d => [d[0]].concat(fx([d[1], d[2]]))), start: fx(starts[Math.floor(r() * starts.length)]), foes: [m.foes[0]].concat(mix(m.foes.slice(1))).map(fx), puts: mix(m.puts).map(fx), goal: fx(m.goal), entry: (m.entry || []).map(fx), cut: (m.cut || []).map(fx), machine: lay.machine ? (flip ? machFlip(lay.machine, W) : lay.machine) : null };
}
// 常設場景今天的擺法：同壹場，樓梯口、左右、怪物和東西的位置每天換（scDayMix），全館同壹天都壹樣。base：擺在哪張底圖（沒寫就是場景自己的）。
//   換完要過得了 scCheck（走得到、離樓梯口夠遠）；不過就換下壹種擺法，都不行才用原來的。自己畫了地圖的場景不換
export function scDaily(sc, day, base = sc.base) {
  if (!sc || sc.map || !SCENE_MAPS[base]) return sc;
  const own = sc.decor && base === sc.base ? sc.decor : null, W = NUM.cellarBoard.w; // 場景自己指定的擺設要留著，只跟著左右對調（12-24：以前換成底圖的，椅子那場沒有椅子）
  for (let k = 0; k < 8; k++) {
    const m = scDayMix(base, k ? `${day}#${k}` : day), foes = m.foes.slice(), spots = m.puts.concat([m.goal], m.entry), decor = own ? own.map(([k, x, y]) => [k, m.flip ? W - 1 - x : x, y]) : m.decor, used = new Set(own ? decor.map(d => d[1] + "," + d[2]) : []), take = l => { const p = l.find(q => !used.has(q.join())); if (p) used.add(p.join()); return p; };
    const put = [], main = (sc.put || []).filter(p => p.foe && !p.extra), rest = (sc.put || []).filter(p => p.foe && p.extra); let ok = true;
    for (const p of main.concat(rest)) { const at = take(foes); if (!at) ok = false; put.push(Object.assign({}, p, { at })); } for (const p of (sc.put || []).filter(x => !x.foe)) { const at = p.id === sc.goalAt && !used.has(m.goal.join()) ? take([m.goal]) : take(spots); if (!at) ok = false; put.push(Object.assign({}, p, { at })); }
    if (!ok) continue; const out = Object.assign({}, sc, { base, map: m.map, high: m.high, lamps: m.lamps, decor, start: m.start, put: (sc.put || []).map(p => put.find(q => q.id === p.id)) }, m.cut.length ? { cut: m.cut } : {}, m.machine ? { machine: m.machine } : {}); if (!scCheck(out).length) return out;
  } return sc;
}
// 這壹週每層的常設場景：{ 1: 場景, … }。輪到哪張底圖就用寫在那張底圖上的場景；那張還沒有人寫，就把那層原來的（fallback）擺到那張圖上。day：有給就換成今天的擺法（scDaily）
//   pool：content/cellar/scenes 打包出來的（SCENE_POOL）；week：週包（cellarWeek.rooms 指定主場）。同壹張底圖有好幾場就照「第幾次輪到」換（12-23：以前照週數，三張底圖、三場的時候永遠是同壹場）。since：場景寫了哪個週壹，那週起才排進來（週中加新的，不會換掉這週正在開的）。網頁和伺服器都叫這個
export function scBases(monday, week, pool, fallback, day = null) {
  const pick = (week && week.cellarWeek && week.cellarWeek.rooms) || null, n = Math.floor(Date.parse(monday + "T00:00:00Z") / 604800000), out = {}, turns = f => Object.keys(SCENE_MAPS).filter(k => SCENE_MAPS[k].floor === f && !SCENE_MAPS[k].fixed).length || 1; // turns：這層幾週輪完壹圈
  for (const f of Object.keys(fallback || {})) { const b = scWeekBase(+f, monday, pick), l = Object.values(pool || {}).concat(Object.values(fallback)).filter(x => x.floor === +f && x.base === b && !(x.since > monday)); const sc = l.length ? l[Math.floor(n / turns(+f)) % l.length] : fallback[f], thing = week && week.cellarWeek && week.cellarWeek.thing; out[f] = day ? scWithSmall(scWithChest(scDaily(sc, day, b || sc.base), day, thing), day, thing) : sc; } return out;
}
// 守門每週都找得到（翊文 12-23）：這層這週的常設場景（bases）沒有守門，就另外開一場。走過這層的人才看得到（scCanGo 的 "gate"）
//   從有守門的常設場景裡照週輪；一天一種擺法，跟常設的一樣。沒有寶箱，也不放這週那樣東西
export const scGuard = sc => (sc.put || []).some(p => p.foe && !p.extra && (CELLAR_FOES.find(f => f.id === p.foe) || {}).boss);
export function scGates(monday, bases, pool, fallback, day) {
  const n = Math.floor(Date.parse(monday + "T00:00:00Z") / 604800000), out = {};
  for (const f of Object.keys(bases || {})) { if (scGuard(bases[f])) continue; const l = Object.values(fallback || {}).concat(Object.values(pool || {})).filter(x => x.floor === +f && scGuard(x) && !(x.since > monday) && !(SCENE_MAPS[x.base] || {}).machine); /* 機關房只在劇本指定的那週開 */ if (l.length) out[f] = scDaily(l[n % l.length], day); }
  return out;
}
// 把今天的寶箱擺進常設場景（chest.js）：走得到、離怪物三格以上、不佔這週那樣東西（thing）的位置；擺不下就沒有
export function scWithChest(sc, day, thing = null) {
  if (!sc || (sc.put || []).some(p => p.id === "chest")) return sc; const b = scBase(sc), used = new Set((sc.put || []).map(p => p.at.join()).concat([b.start.join(), ((thing && thing.at) || []).join()], b.machine ? machFull(b.machine, b).map(String) : [])), foes = (sc.put || []).filter(p => p.foe), s = scOpen(sc, { players: [{ id: "x", san: 50, skills: {} }], crew: [], seed: 1 }), hid = new Set((b.decor || []).flatMap(d => [`${d[1]},${d[2]}`, `${d[1]},${d[2] - 1}`])), open = l => { const c = l.filter(p => !hid.has(p.x + "," + p.y)); return c.length ? c : l; }; // hid：前面有擺設會擋住
  const w = Object.assign({}, chestPut(Object.assign({}, sc, { start: b.start }), day, open(bdReach(s, s.units[0]).filter(p => !used.has(p.x + "," + p.y) && bdTile(s, p.x, p.y) !== "~" && !foes.some(f => Math.abs(f.at[0] - p.x) + Math.abs(f.at[1] - p.y) <= 2)))), sc.start ? {} : { start: undefined });
  return w;
}
const scStoryChest = sc => Object.assign({}, sc, { put: (sc.put || []).map(p => (p.id === "chest" ? Object.assign({ story: true }, p) : p)) });
// 常設場景再放小寶箱（決定 0279、0296）：只骰牌桌道具，寫 deck 不寫 chest，所以靈感、布包、口袋道具那些都不認它
//   平常的房間兩個（deckbox、deckbox2），機關房一個。放在離牠近的地方（不貼著牠）；走得到、不佔別的東西、這週那樣東西和機關會用到的格子、
//   箱子彼此不相鄰；擺不下就少一個。同壹天全館壹樣
export const SCENE_DECK = ["deckbox", "deckbox2"];
function scRoomWords(sc, b, t) { // 機關房的兩個箱子寫這間的話：大的接在原本那句前面
  const l = b.machine && BD_TEXT.chestRoom[sc.title], line = l && (t.id === "chest" ? l[0] : t.deck ? l[1] : "");
  return line ? Object.assign(t, { text: t.deck ? line /* 小寶箱只留這間那句：原本那句說的是同壹件事 */ : line + (t.text || "") }, t.dim ? { dim: line + t.dim } : {}) : t;
}
export function scWithSmall(sc, day, thing = null) {
  const big = sc && (sc.put || []).find(p => p.id === "chest"); if (!big || (sc.put || []).some(p => p.id === "deckbox")) return sc;
  const b = scBase(sc), foes = sc.put.filter(p => p.foe), s = scOpen(sc, { players: [{ id: "x", san: 50, skills: {} }], crew: [], seed: 1 });
  const taken = new Set([b.start.join(), ((thing && thing.at) || []).join()].concat((b.decor || []).flatMap(d => [`${d[1]},${d[2]}`, `${d[1]},${d[2] - 1}`]), b.machine ? machFull(b.machine, b).concat(machLanes(b.machine, b)).map(String) : []));
  const near = p => Math.min(99, ...foes.map(f => Math.abs(f.at[0] - p.x) + Math.abs(f.at[1] - p.y))), from = p => Math.abs(p.x - b.start[0]) + Math.abs(p.y - b.start[1]);
  const open = bdReach(Object.assign({}, s, { units: s.units }), s.units[0]).filter(p => !taken.has(p.x + "," + p.y) && bdTile(s, p.x, p.y) !== "~" && near(p) >= 2 && from(p) >= 2);
  return SCENE_DECK.slice(0, b.machine ? 1 : SCENE_DECK.length).reduce((cur, id) => {
    const used = new Set(cur.put.flatMap(p => [p.at.join(), [p.at[0], p.at[1] + 1].join()])), boxes /* 別的東西正下方也不放：小寶箱的名牌會蓋到它 */ = cur.put.filter(p => p.id === "chest" || p.deck), mix = p => hashStr(`${id}:${day}:${sc.id}:${p.x},${p.y}`);
    const at = open.filter(p => !used.has(p.x + "," + p.y) && boxes.every(q => Math.max(Math.abs(p.x - q.at[0]), Math.abs(p.y - q.at[1])) > 1)).sort((p, q) => near(p) - near(q) || mix(p) - mix(q))[0];
    return at ? Object.assign({}, cur, { put: cur.put.concat({ id, look: "小寶箱", at: [at.x, at.y], art: "chest", deck: day, text: "小寶箱裡塞著壹個束口袋，走完再打開來看。" }) }) : cur;
  }, sc);
}
// 當天的劇情場景也放一個寶箱（決定 0253）：場景寫 chest: false 的、劇情的房間不放；機關房放大小兩個（決定 0296）。網頁（scene_day.js）和伺服器（scTogether）都用這支
// 劇情場景的箱子好的機率比較低（NUM.cellarMap.dayChestOdds）：一天多一個箱子，帽扣一週最多多兩成
export function scDayChest(sc, day) {
  if (!sc || sc.chest === false || sc.room) return sc; const w = scStoryChest(scWithChest(sc, day));
  return scBase(sc).machine ? scWithSmall(w, day) : w;
}
// 每層固定不輪的地方
export const scFixed = floor => Object.keys(SCENE_MAPS).filter(k => SCENE_MAPS[k].floor === floor && SCENE_MAPS[k].fixed);
// ---------- 每週怎麼接劇情（劇情 12-22 定的） ----------
// 週包（week.json）的 cellarWeek：{ rooms: { "1": "b1-shelf" } 主場那層開哪間（最多兩層，沒寫的照順序輪）,
//   thing: { floor, look 那樣東西叫什麼, box 木箱上擺哪壹件, at 放在常設房的哪壹格（沒寫就放第壹個 puts）, days: { "1": "…", "3": "…" } } } 第幾天換成哪壹句，沒寫的日子跟前壹天壹樣
export const SCENE_WEEK = { rooms: 2, changes: 4, links: 2 };
export function scWeekThing(week, dayNo) { // 今天那樣東西看到哪壹句；since ＝哪壹天開始是這個樣子
  const t = week && week.cellarWeek && week.cellarWeek.thing; if (!t || !t.days) return null;
  const since = Object.keys(t.days).map(Number).filter(d => d <= dayNo).sort((a, b) => b - a)[0]; return since ? { floor: t.floor, look: t.look, box: t.box || null, at: t.at || null, text: t.days[since], since, changed: since === dayNo } : null;
}
// 把這週那樣東西擺進壹個場景（同壹層才擺；沒寫放哪就找壹個空的、燈照得到的格子）
export function scWithThing(sc, t) {
  if (!sc || !t || t.floor !== (sc.floor || 1) || (sc.put || []).some(p => p.id === "thing")) return sc; const b = scBase(sc), used = new Set((sc.put || []).map(p => p.at.join()).concat([b.start.join()], b.machine ? machFull(b.machine, b).map(String) : [])), s = scOpen(Object.assign({}, sc, { put: [] }), { players: [{ id: "x", san: 50, skills: {} }], crew: [], seed: 1 }), foes = (sc.put || []).filter(p => p.foe);
  const ok = bdReach(s, s.units[0]).filter(p => !used.has(p.x + "," + p.y) && bdTile(s, p.x, p.y) !== "~" && bdLit(Object.assign({}, s, { units: [] }), p.x, p.y) && !foes.some(f => Math.abs(f.at[0] - p.x) + Math.abs(f.at[1] - p.y) <= 2)).sort((a, c) => a.y - c.y || a.x - c.x)[0], at = t.at && !used.has(t.at.join()) ? t.at : ok ? [ok.x, ok.y] : null;
  return at ? Object.assign({}, sc, { put: (sc.put || []).concat({ id: "thing", look: t.look, text: t.text, at, art: t.art || "note" }) }) : sc;
}
// 壹起下去：隊長選的那個 id 是哪壹場。伺服器用這個找，跟網頁打開的要壹樣（不壹樣就會兩個人看到不同的地圖）。
//   o：{ data 每天的資料（copy_shared.cjs 打包的 CELLAR_DATA）, today, more 示範的今天, bases 每層的常設場景 }。只找得到今天的；別天的、不認得的回 null
//   每日檔的編號，網頁那邊前面多了週名（story/core.js 的 storyWeekAt：2026-W52/s-…），打包的這份沒有：兩種都認，回去的壹律是有週名的，每場只用壹種編號（12-25：12-24 第壹次有每日場景，不能壹起去、也沒有海底撈）
export function scTogether(id, o) {
  const D = (o.data && o.data.days && o.data.days[o.today]) || null, week = D && o.data.weeks[D.week], thing = week ? scWeekThing({ cellarWeek: week }, D.n) : null, own = (o.more || []).find(x => x && x.id === id); if (own) return own;
  for (const x of D ? [D.scene, D.mach] : []) { const full = x ? `${D.week}/${x.id}` : ""; if (full && (id === x.id || id === full)) return Object.assign({}, scDayChest(x, o.today), { id: full }); }
  const base = Object.values(o.bases || {}).find(x => x.id === id); return base ? scWithThing(base, thing) : null;
}
// 同壹天只能有壹樣東西有新變化（這週那樣東西、書裡講過的東西都算）。第壹次出現不算變化。days：這週的 dN.json（第 1 天在最前面）
export function scWeekClash(week, days = []) {
  const seen = {}, out = [];
  days.forEach((d, i) => { const t = scWeekThing(week, i + 1), ch = t && t.changed && i > 0 ? [t.look] : []; ((d.cellarScene && d.cellarScene.put) || []).filter(p => p.from).forEach(p => { if (seen[p.from] != null && seen[p.from] !== p.text) ch.push(p.look || p.id); seen[p.from] = p.text; }); if (ch.length > 1) out.push(`第 ${i + 1} 天有 ${ch.length} 樣東西同時變（${ch.join("、")}），壹天只能變壹樣`); });
  return out;
}
export function scWeekCheck(week) {
  const c = week && week.cellarWeek, bad = [], L = SCENE_LIMIT; if (!c) return bad; const rooms = c.rooms || {}, t = c.thing;
  if (Object.keys(rooms).length > SCENE_WEEK.rooms) bad.push(`cellarWeek.rooms 最多指定 ${SCENE_WEEK.rooms} 層，其他的照順序輪`);
  Object.entries(rooms).forEach(([f, b]) => { if (!SCENE_MAPS[b]) bad.push(`cellarWeek.rooms：沒有「${b}」這間`); else if (SCENE_MAPS[b].floor !== +f) bad.push(`cellarWeek.rooms：「${b}」在 B${SCENE_MAPS[b].floor}，不在 B${f}`); });
  if (t) {
    if (!(t.floor >= 1 && t.floor <= 5) || !cnStr(t.look)) bad.push("cellarWeek.thing 要寫 floor、look"); const days = Object.keys(t.days || {});
    if (!days.includes("1")) bad.push("cellarWeek.thing.days 要從第 1 天寫起"); if (days.some(d => !/^[1-7]$/.test(d))) bad.push("cellarWeek.thing.days 的鍵是 1～7");
    if (days.length - 1 > SCENE_WEEK.changes) bad.push(`同壹樣東西壹週最多變 ${SCENE_WEEK.changes} 次（現在 ${days.length - 1} 次），至少三天不變`);
    days.forEach(d => { if (!cnStr(t.days[d]) || cnLen(t.days[d]) > L.line) bad.push(`第 ${d} 天那壹句要有字、${L.line} 字以內`); else if (SC_BAD.test(t.days[d])) bad.push(`第 ${d} 天那壹句有不能用的字（${SC_BAD.exec(t.days[d])[0]}）`); });
  }
  return bad;
}
// 這週有幾樣東西跟書對得上（場景的東西寫 from: "3a"＝哪壹本書）。days：這週的 dN.json。回傳 { n, need, wrong 指到不存在的書 }
export function scWeekLinks(days) {
  const books = new Set(days.flatMap(d => (d.books || []).map(b => b.id))), from = days.flatMap(d => ((d.cellarScene && d.cellarScene.put) || []).map(p => p.from).filter(Boolean));
  return { n: new Set(from.filter(x => books.has(x))).size, need: SCENE_WEEK.links, wrong: from.filter(x => !books.has(x)) };
}
// 木箱最上面那塊擺什麼：top ＝[{ from, to?, look }]（日期 "YYYY-MM-DD"，含頭尾），最後開始的那條算；都不在就回 null（平常的樣子）
export const scTop = (top, day) => (top || []).filter(x => x.from <= day && (!x.to || day <= x.to)).sort((a, b) => (a.from < b.from ? 1 : -1))[0] || null;
// 木箱上這壹層能去哪。o：{ today: [房間或場景], week: [還沒找到的], base: 常設場景 }。最多三個，順序固定；這週的只列壹個
// 今天的可以有兩個（劇情場景加機關房，決定 0296）：多的那個、守門都另外多壹格，不擠掉別的
export function scPlaces(o) {
  const out = [], seen = new Set(), most = SCENE_LIMIT.places + Math.max(0, (o.today || []).length - 1), add = (x, when) => { if (x && !seen.has(x.id)) { seen.add(x.id); const w = x.when || when, p = { id: x.id, title: x.title, when: w, fresh: w !== "base" }; if (x.room) Object.assign(p, { room: x.room, say: x.say || "" }); out.push(p); } };
  (o.today || []).forEach(x => add(x, "today")); add((o.week || []).find(x => !seen.has(x.id)), "week");
  (o.rooms || []).slice(0, Math.max(0, most - out.length - (o.base ? 1 : 0))).forEach(x => add(x, "week")); add(o.gate, "gate"); add(o.base, "base"); // rooms：每週多出來的房間、異狀、試煉（{ id, title, when, room, say }），留壹格給常設場景
  return out.slice(0, most + (o.gate ? 1 : 0));
}
