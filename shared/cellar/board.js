// ================================================================
//  地下重造（決定 0207，規劃 docs/規劃/玩法/地下收藏庫重造規劃.md）：小地圖上的規則
//  純函式、同步：只改傳進來的 s（壹場的狀態，可以存成 JSON、可以傳），不碰 P、不碰畫面、不用全域的骰子。
//  亂數從 s.rng（壹個整數）算，每用壹次就往前：伺服器和每個人的畫面照同樣的動作跑，結果壹定壹樣。
//  從第壹天就是多人的寫法：每個隊員有主人（owner），可以有好幾盞燈，大家同時動；現在先上壹個人的。
//
//  壹場：bdNew(...) → 先逛（mode "walk"，走路不限步、不算回合）→ 驚動牠或動手才變回合制（mode "turn"）→ s.over
//    bdAct(s, 誰, 隊員 id, 動作)  回傳 { ok, why, ev }；ok 是 false 就什麼都沒動，why 是給玩家看的原因
//    bdOptions(s, 誰, 隊員 id)    固定位置的動作清單：能不能按、為什麼不能、按了會怎樣（先在複本上試過，跟真的壹定壹樣）
//    bdEnd(s, 誰)                 我這回合做完了；大家都按了才輪到牠們
//  動作 { k, to?, x?, y? }：walk 走、push 推、shove 撞開、look 看懂、talk 說話、calm 安撫、cheer 鼓舞、help 扶起、give 遞、use 還給牠、see 看東西、rally 鼓勁、big 大力推、cap 擋壹下、lamp 放燈、encore 再來壹次、seeds 丟瓜子、ask 問牠「真的嗎」（牠重想下壹招）、machine 拉拉桿（x、y 是拉桿那格）
//  s.over：null、"win"（how ＝哪壹種過法）、"down"（都蹲著不動了）、"away"（回合用完，牠退到燈照不到的地方）、"zero"（理智用完）、"left"（自己上樓）
//  事件 ev 給畫面演：{ t: "hurt"|"move"|"slide"|"wet"|"fall"|"calm"|"down"|"up"|"roll"|"known"|"san"|"spawn"|"got"|"text"|"mode"|"trick"|"over"|"lure" 牠看著影子|"shade" 影子不見了|"drape" 白布蓋住了|"frame" 被撞到空畫框前面，那壹招沒了（off：牠還沒亮招，沒有效果）|"machine" 大機關（k：pull 誰（by）拉了哪支（at）、drop 框掉下來了）|…, … }
// ================================================================
import { MOOD_BEATS, NUM } from "../core/config.js";
import { BD_FOES } from "./board_foes.js";
import { BD_TEXT } from "./board_text.js";
import { CREW_HAT, HAT_ACTS, HAT_TRICKS, SLOW_ROUNDS, crewHat, crewWear, crewWore, hatOut } from "./crew.js";
import { CELLAR_ITEMS, pocketFew } from "./items.js";
import { MACH_TIMES, machBy, machCells, machIn, machLeft, machNew, machOn, machRoll, machTip } from "./machine.js";

export const BD_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const bdB = () => NUM.cellarBoard;
export const bdDist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const bdTile = (s, x, y) => (s.map[y] || "")[x] || "#";
export const bdCut = (s, x, y) => (s.cut || []).some(c => c[0] === x && c[1] === y); // 外形挖掉的格子：map 裡也是 #，畫面不畫
export const bdHigh = (s, x, y) => +((s.high[y] || "")[x] || 0);
export const bdAt = (s, x, y) => { for (const u of s.units) if (!u.gone && u.x === x && u.y === y) return u; return null; };
export const bdGet = (s, id) => s.units.find(u => u.id === id) || null;
export const bdUs = s => s.units.filter(u => u.side === "us" && !u.gone);
export const bdFoes = s => s.units.filter(u => u.side === "foe" && !u.gone);
export const bdThing = (s, id) => s.things.find(t => t.id === id) || null;
const bdUp = s => bdUs(s).filter(u => !u.down);
const bdPlayer = (s, who) => s.players.find(p => p.id === who) || null;
// 下壹個亂數（0～1，不含 1）
export function bdRnd(s) {
  s.rng = (s.rng + 0x6D2B79F5) | 0;
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const bdDie = (s, n) => 1 + Math.floor(bdRnd(s) * n);
// 複製壹場（試算用）：只有兩層的資料，比整份 JSON 來回快
export function bdCopy(s) {
  const flat = o => { const c = { ...o }; if (o.left) c.left = { ...o.left }; if (o.intent) c.intent = { ...o.intent }; if (o.mark) c.mark = { ...o.mark }; return c; }; // 用展開寫法：比 Object.assign 快很多
  const c = { ...s, map: s.map.slice(), units: s.units.map(flat), things: s.things.map(flat), players: s.players.map(p => ({ ...p, bag: p.bag.slice(), used: p.used.slice(), found: (p.found || []).slice() })), lamps: s.lamps.slice(), ways: s.ways.map(flat), shut: { ...s.shut }, marks: s.marks.slice() }; // ways 也要複製：說壞了會把那條路關上，試算不能關到真的
  if (s.machine) { c.machine = { ...s.machine }; if (s.machine.now) c.machine.now = s.machine.now.slice(); if (s.machine.fell) { c.machine.fell = s.machine.fell.slice(); c.high = s.high.slice(); } } return c; // 試算拉壹下、推倒書架，不能動到真的（書倒了地板會墊高，只有這間要複製 high）
}

// ---------- 開壹場 ----------
// o：{ id, floor, map, high, lamps, things, foes: [{ id, foe, hard, x, y, name }], start, goalAt, ways, rounds, players: [{ id, name, san, skills }], crew: [{ owner, … crewUnit 的資料 }], seed }
export function bdNew(o) {
  const B = bdB(), s = { v: 1, id: o.id || "", floor: o.floor || 1, map: o.map.slice(), high: (o.high || o.map.map(r => r.replace(/./g, "0"))).slice(), lamps: (o.lamps || []).slice(), decor: o.decor || [], round: 0, max: o.rounds || B.rounds, mode: "walk", over: null, how: null, way: null,
    rng: (o.seed || 1) | 0, units: [], things: [], ways: o.ways || [], goalAt: o.goalAt || null, shut: {}, marks: [], players: o.players.map(p => ({ id: p.id, name: p.name || "", san: p.san, san0: p.san, skills: Object.assign({}, p.skills), done: false, bag: pocketFew(p.bag || []).slice(0, B.item.carry), pocket: (p.pocket || []).filter(k => CELLAR_ITEMS[k]), rack: (p.rack || []).filter(k => CREW_HAT[k]), wear: null, /* 帽盒：今天能戴的、現在戴的（bdCanHat） */ used: [], /* 這場才有的：{ id, home 帶不帶得回去 }。寶箱開到的帶得走，廚師帽帶的不行 */ found: o.crew.some(c => c.owner === p.id && c.hat && c.hat.treat) ? [{ id: "cocoa", home: false }] : [], crib: 0 })) };
  if ((o.cut || []).length) s.cut = o.cut.map(c => c.slice()); // 長方形的場景不多這壹欄
  if (o.machine) s.machine = machNew(o.machine);
  if (s.machine && s.machine.now && o.start) s.machine.keep = [o.start].concat(BD_DIRS.map(([x, y]) => [o.start[0] + x, o.start[1] + y])); // 樓梯口：推車不停在這幾格
  s.things = (o.things || []).map(t => Object.assign({ held: null, seen: false }, t));
  const front = bdFronts(s); if (front.length) s.front = front; // 沒有空畫框的場景不多這壹欄
  const spots = bdSpots(s, o.start, o.players.length + o.crew.length);
  o.players.forEach((p, i) => s.units.push({ id: "you" + (i ? i + 1 : ""), kind: "you", side: "us", owner: p.id, name: p.name || BD_TEXT.you, hp: B.youHp, hpMax: B.youHp, mv: B.walk, pw: 0, light: B.light, left: {}, hat: {}, x: spots[i][0], y: spots[i][1] }));
  o.crew.forEach((c, i) => { const [x, y] = spots[o.players.length + i]; s.units.push(Object.assign({}, c, { id: c.id || "p" + (i + 1), side: "us", x, y, left: Object.assign({}, c.left) })); });
  (o.foes || []).forEach((f, i) => s.units.push(bdFoeUnit(f.id || "f" + (i + 1), f.foe, f.hard || 1, f.x, f.y, { name: f.name || "", mood: f.mood || null, hot: !!f.hot, extra: !!f.extra })));
  s.units.forEach(u => { u.down = false; u.moved = u.acted = u.bumped = false; });
  return s;
}
export function bdFoeUnit(id, foe, hard, x, y, more = {}) {
  const d = BD_FOES[foe], hp = d.hp[Math.max(0, Math.min(2, hard - 1))];
  return Object.assign({ id, kind: "foe", foe, side: "foe", hp, hpMax: hp, mv: d.mv, big: !!d.big, wild: !!d.big || hard >= 3, paper: !!d.paper, x, y, known: false, intent: null, mark: null, tries: 0, left: {}, hat: {} }, more);
}
// 樓梯口附近的空格，從近到遠
function bdSpots(s, start, n) {
  const out = [], seen = new Set([start.join()]), q = [start];
  while (q.length && out.length < n) { const [x, y] = q.shift(); if (!bdBlocked(s, x, y)) out.push([x, y]); for (const [dx, dy] of [[1, 0], [-1, 0], [0, -1], [0, 1]]) { const k = [x + dx, y + dy]; if (!seen.has(k.join()) && bdTile(s, k[0], k[1]) !== "#" && Math.abs(bdHigh(s, k[0], k[1]) - bdHigh(s, x, y)) < 2) { seen.add(k.join()); q.push(k); } } }
  for (let y = 0; y < s.map.length && out.length < n; y++) for (let x = 0; x < s.map[y].length && out.length < n; x++) if (!bdBlocked(s, x, y) && !out.some(p => p[0] === x && p[1] === y)) out.push([x, y]); // 起點附近不夠站（scCheck 會先擋）：補別的空格，不要整場打不開
  return out;
}
// 走不進去的：牆、關上的門、擋路的東西
export function bdBlocked(s, x, y) { return bdTile(s, x, y) === "#" || machOn(s.machine, x, y) || !!s.shut[x + "," + y] || s.things.some(t => t.solid && !t.held && !t.gone && t.x === x && t.y === y); }

// 躲得住的地方：白布底下（"cloth"）、空畫框前面（"frame"），都不是回空字串。s.front ＝ 框前面的那幾格 [[x, y], …]，要多加就換壹份新的陣列，不要直接改（bdCopy 沒有複製它）
export const bdCover = (s, x, y) => (bdTile(s, x, y) === "%" ? "cloth" : (s.front || []).some(c => c[0] === x && c[1] === y) ? "frame" : "");
// 空畫框掛在柱子上，正下方那格走得進去，那格就是框前面。場景自己放了同壹張圖的東西：那壹種框這場只是擺著的，免得兩個長得壹樣、壹個有用壹個沒有
const BD_FRAMES = ["tall", "oval", "wide"];
const bdFronts = s => s.decor.filter(([k, x, y]) => BD_FRAMES.includes(k) && bdTile(s, x, y) === "#" && !bdBlocked(s, x, y + 1) && !s.things.some(t => t.art === k)).map(d => [d[1], d[2] + 1]);
// 這壹樣擺設這場有沒有作用（畫面的說明用）
export const bdFrameOn = (s, k, x, y) => BD_FRAMES.includes(k) && bdTile(s, x, y) === "#" && bdCover(s, x, y + 1) === "frame";

// ---------- 大機關（位置在 machine.js） ----------
// 站在這裡拉得到的那幾支。拉完了就沒有
const bdSpare = s => !!s.machine && !s.settled && machLeft(s.machine); // 還拉得動。牠安靜了就不用拉了
export const bdLevers = (s, u) => (bdSpare(s) ? machBy(s.machine, u) : []);
export const bdLeverId = p => "@" + p.join(); // 點了哪支拉桿：bdOptions 的 focus 用，跟點了哪隻壹樣
const bdArmed = s => (s.machine && s.machine.armed ? s.machine : null);
// 拉了、還沒掉：牠們動手以前，框會先壓到這壹格
export const bdUnder = (s, x, y) => !!bdArmed(s) && machIn(s.machine, x, y);
// 框掉下來：裡面的牠不安少幾點、那壹招沒了、下回合走不動；我們在裡面也會疼。不算白布那壹次（不碰 draped）。掉完，那幾格跟空畫框前面壹樣，也不擋路
//   掛得越久，掉下來越重：早點拉是擋這壹招，等下去壓得重，但是牠不壹定還在影子裡（好不好玩審查 12-25：不然看到就拉，沒得想）
export const bdMachHit = s => { const N = bdB().machine; return Math.min(N.hangMax, N.hang + N.hangUp * Math.max(0, s.round - N.from)); };
// ---------- 轉台 ----------
// 木台上的人、牠、地上的東西和提燈順時針轉壹格；地形不轉，招記的是相對方向，所以自然不變。轉進白布的牠算撞進去，轉到水上的算泡到水
const bdDeck = m => { const [x, y] = m.at; return [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]]; }; // 順時針
function bdSpin(s, ev) {
  const ring = bdDeck(s.machine), next = (x, y) => { const i = ring.findIndex(p => p[0] === x && p[1] === y); return i < 0 ? null : ring[(i + 1) % 4]; }, who = [];
  const units = s.units.filter(u => !u.gone && next(u.x, u.y)).map(u => [u, next(u.x, u.y)]), things = s.things.filter(t => !t.held && !t.gone && next(t.x, t.y)).map(t => [t, next(t.x, t.y)]);
  units.concat(things).forEach(([o, to]) => { who.push({ id: o.id, from: [o.x, o.y], to }); [o.x, o.y] = to; });
  s.lamps = s.lamps.map((l, i) => { const to = next(l[0], l[1]); if (!to) return l; who.push({ lamp: i, from: [l[0], l[1]], to }); return [to[0], to[1]].concat(l.slice(2)); });
  return { who, moved: units.map(([u]) => u), ev };
}
function bdTurnDo(s, by, ev) {
  const m = s.machine, turned = bdSpin(s, ev); ev.push({ t: "machine", k: "turn", by, who: turned.who, last: m.used >= MACH_TIMES.deck });
  turned.moved.forEach(f => { if (f.side !== "foe" || f.quiet) return; f.dizzy = true; ev.push({ t: "dizzy", id: f.id }); const hide = bdCover(s, f.x, f.y); if (hide === "cloth") bdDrape(s, f, ev); else if (hide) bdFramed(s, f, ev); if (bdTile(s, f.x, f.y) === "~") bdSoak(s, f, ev); });
  return turned;
}
// 轉之前的預告，只算、不改 s。moves 每壹樣從哪到哪（into：cloth 被布蓋住、wet 泡到水）、red 轉完會打到哪幾格（跟 bdDanger 壹樣）、hit 轉完會被打到的每壹隻（自己人和牠都算，畫亮邊用）、safe 轉了就沒事的自己人、hurt 轉了才會被打到的、gain 最值得先講的那件（own 打到牠的同伴、safe 打不到你們、cloth 蓋住牠、null）
export function bdTurnLook(s, puller = null) {
  const c = bdCopy(s), ev = [], turned = bdTurnDo(c, "", ev), before = bdDanger(s), red = bdDanger(c);
  const into = o => (o.id && ev.some(e => e.id === o.id && e.t === "drape") ? "cloth" : o.id && ev.some(e => e.id === o.id && e.t === "wet") ? "wet" : null);
  const hit = (q, l) => { const set = new Set(); l.forEach(d => { const o = bdAt(q, d.x, d.y); if (o && o.id !== d.by && (o.side === "us" ? d.n == null || d.n > 0 || d.san > 0 : d.n > 0)) set.add(o.id); }); return set; }, was = hit(s, before), now = hit(c, red);
  const ours = bdUs(s).filter(u => !u.down), safe = ours.filter(u => was.has(u.id) && !now.has(u.id)).map(u => u.id), hurt = ours.filter(u => !was.has(u.id) && now.has(u.id)).map(u => u.id);
  const friendly = bdFoes(c).some(f => !f.gone && !f.quiet && now.has(f.id) && !was.has(f.id)), cloth = ev.some(e => e.t === "drape");
  const gain = friendly ? "own" : safe.length && !ours.some(u => now.has(u.id)) ? "safe" : safe.length > hurt.length ? "fewer" : cloth ? "cloth" : null;
  const spun = turned.moved.filter(f => f.side === "foe" && !f.quiet && !f.gone); // 轉暈只有這回合：拉的那隻以外，要有還沒做事的佩佩轉完推得到牠才算好處
  const dizzy = spun.some(f => bdUs(c).some(v => v.kind === "pepe" && v.id !== puller && !v.acted && !v.down && (bdDist(v, f) === 1 || (!v.moved && bdReach(c, v).some(p => bdDist(p, f) === 1)))));
  return { moves: turned.who.map(o => Object.assign({}, o, { into: into(o) })), red, hit: [...now], safe, hurt, gain, dizzy };
}

// 有沒有哪壹撞能把牠撞進影子：看牠四邊能站人的格子。站不上去的邊（牆、地圖外、有人）不算
export function bdShoveIn(s, who, id) {
  const f = bdGet(s, id); if (!s.machine || !f) return false;
  return BD_DIRS.some(([dx, dy]) => { const x = f.x - dx, y = f.y - dy, c = bdCopy(s), u = bdUs(c).find(v => v.owner === who && v.kind === "pepe" && !v.down && !v.gone); if (!u || bdBlocked(c, x, y) || (bdAt(c, x, y) && bdAt(c, x, y).id !== u.id)) return false; u.x = x; u.y = y; u.moved = u.acted = u.bumped = false; const r = bdAct(c, who, u.id, { k: "shove", to: id }), z = bdGet(c, id); return r.ok && !!z && !z.gone && machIn(c.machine, z.x, z.y); });
}
function bdDrop(s, ev) {
  const m = bdArmed(s), N = bdB().machine; if (!m) return; m.armed = false; m.down = true; const cells = machCells(m); ev.push({ t: "machine", k: "drop" });
  for (const [x, y] of cells) { const o = bdAt(s, x, y); if (!o || o.quiet) continue; if (o.side === "us") bdHurt(s, o, N.us, "machine", ev); else { o.intent = null; o.mark = null; o.rooted = true; bdHurt(s, o, bdMachHit(s), "machine", ev); } }
  s.front = (s.front || []).concat(cells); bdSettle(s, ev);
}
// 書架往外倒：壓到的都疼。先倒的那座壓住牠：這回合大家推牠都多幾點，下回合走不動，招還在。連著倒的，後面那座更重，牠那壹招也沒了（走得動）。兩種各有用處：壓住了大家壹起推，還是壹隻就壓得重、又擋掉那壹招（好不好玩審查 12-25：不然壓得到就推，沒得想）。倒過的格子都墊高壹階，站在那裡的就站到書上（水、蠟、白布被書蓋住，變成普通的地板）。i 第幾座，dir 往哪邊
const bdFall = (s, i, dir) => machTip(s.machine, i, dir, (x, y) => bdBlocked(s, x, y), (x, y) => bdHigh(s, x, y));
// 站在 (ux, uy) 推 (x, y) 那座，能往哪幾邊倒（決定 0266）：往對面、左、右，不能往自己。回 BD_DIRS 的編號，至少倒得了一格的才列
export const bdTipWays = (s, i, ux, uy) => { const [x, y] = s.machine.at[i]; return BD_DIRS.map((d, k) => k).filter(k => { const [a, b] = BD_DIRS[k]; return !(a === ux - x && b === uy - y) && bdFall(s, i, BD_DIRS[k])[0].cells.length > 0; }); };
// 第 i 座推得倒的每壹邊：[{ at 書架在哪, dir, stand 站哪格推得出這壹邊, from 站得出的每壹格, cells: [[x, y, 第幾座倒的]] }]。倒過的、牠安靜了的沒有。stand 先挑對面那格
export function bdShelfWays(s, i) {
  const m = s.machine; if (!bdSpare(s) || m.kind !== "shelf" || m.fell[i]) return []; const [x, y] = m.at[i];
  return BD_DIRS.map(dir => { const back = [x - dir[0], y - dir[1]], from = BD_DIRS.map(([a, b]) => [x + a, y + b]).filter(([a, b]) => !(a - x === dir[0] && b - y === dir[1]) && !bdBlocked(s, a, b)).sort((p, q) => (q[0] === back[0] && q[1] === back[1]) - (p[0] === back[0] && p[1] === back[1])); // 往那邊倒，不能站在那邊
    return { at: [x, y], dir, from, stand: from[0], cells: bdFall(s, i, dir).flatMap((f, k) => f.cells.map(([a, b]) => [a, b, k])) }; }).filter(w => w.from.length && w.cells.length);
}
// 牠站在這些格子上，推壹座就會被連著倒的那座壓到（最重、招也沒了）：["x,y"]。程式怎麼玩看這壹份
export const bdRows = s => new Set(s.machine && s.machine.kind === "shelf" ? s.machine.at.flatMap((p, i) => bdShelfWays(s, i)).flatMap(w => w.cells.filter(c => c[2]).map(c => c[0] + "," + c[1])) : []);
// 牠在 (x, y)，接著真的有人推得到嗎：回合到了，有壹隻還能動、走得到要站的那格。撞開的鈕寫不寫「撞完能連著倒」看這個（好不好玩審查 12-25：沒人推得到還寫，會白撞）
//   bdRowWay 回那壹邊（{ at, dir, cells, mate }，畫腳印用），沒有是 null。傳了 who：先找他自己的佩佩站得到的，只有隊友站得到的 mate 是 true。按了結束的人不算，他這回合不會再推
export function bdRowWay(s, x, y, who = null) {
  if (s.round < bdB().machine.from || !s.machine || s.machine.kind !== "shelf") return null;
  const can = bdUs(s).filter(v => !v.down && !v.acted && !(bdPlayer(s, v.owner) || {}).done), ways = s.machine.at.flatMap((p, i) => bdShelfWays(s, i)).filter(w => w.cells.some(c => c[2] && c[0] === x && c[1] === y));
  const by = us => { const spots = new Set(us.flatMap(v => [v].concat(v.moved ? [] : bdReach(s, v))).map(q => q.x + "," + q.y)); for (const w of ways) { const p = w.from.find(q => spots.has(q.join())); if (p) return Object.assign({}, w, { stand: p }); } return null; };
  const own = ways.length ? by(can.filter(v => who === null || v.owner === who)) : null, w = own || (ways.length && who !== null ? by(can) : null); return w ? Object.assign({ mate: !own }, w) : null;
}
export const bdRowBy = (s, x, y) => !!bdRowWay(s, x, y);
function bdTopple(s, i, dir, by, ev) {
  const m = s.machine, N = bdB().machine, put = (rows, x, y, ch) => { rows[y] = rows[y].slice(0, x) + ch + rows[y].slice(x + 1); }, list = bdFall(s, i, dir), cells = list.flatMap((f, k) => f.cells.map(([x, y]) => [x, y, k]));
  ev.push({ t: "machine", k: "tip", by, dir, list: list.map(f => ({ at: f.at, cells: f.cells })) }); list.forEach(f => { m.fell[f.i] = { dir, cells: f.cells }; });
  cells.forEach(([x, y]) => { put(s.map, x, y, "."); put(s.high, x, y, bdHigh(s, x, y) + 1); });
  cells.forEach(([x, y, k]) => { const o = bdAt(s, x, y); if (!o || o.quiet) return; if (o.side === "us") { const mate = o.owner !== (bdGet(s, by) || {}).owner; bdHurt(s, o, mate ? Math.min(N.us, o.hp - 1) : N.us, "machine", ev); return; } /* 隊友的不會被壓到蹲下：馬上倒，他來不及躲 */ if (k) { o.intent = null; o.mark = null; } else { o.rooted = true; o.pinned = true; } bdHurt(s, o, N.shelf + k * N.row, "machine", ev); });
}

// ---------- 推車 ----------
// 路有幾塊不相通（牆、關上的、擋路的東西、推車都算過不去）。推車停下來不能讓塊數變多
function bdParts(s) {
  const seen = new Set(); let n = 0;
  s.map.forEach((row, y) => [...row].forEach((c, x) => { if (seen.has(x + "," + y) || bdBlocked(s, x, y)) return; n++; const q = [[x, y]]; seen.add(x + "," + y); while (q.length) { const [a, b] = q.pop(); BD_DIRS.forEach(([i, j]) => { const k = (a + i) + "," + (b + j); if (!seen.has(k) && !bdBlocked(s, a + i, b + j)) { seen.add(k); q.push([a + i, b + j]); } }); } }));
  return n;
}
export function bdCartWay(s, i, dir) {
  const m = s.machine, wall = (x, y) => bdTile(s, x, y) === "#";
  return machRoll(m, i, dir, {
    block: (x, y, a, b) => bdBlocked(s, x, y) || bdHigh(s, x, y) !== bdHigh(s, a, b),
    item: (x, y) => s.lamps.some(l => l[0] === x && l[1] === y) || bdDecorAt(s, x, y) || s.things.some(t => !t.held && !t.gone && t.x === x && t.y === y),
    unit: (x, y) => bdAt(s, x, y),
    stop: (x, y) => { if ((wall(x - 1, y) || wall(x + 1, y)) && (wall(x, y - 1) || wall(x, y + 1))) return false; if ((m.keep || []).some(p => p[0] === x && p[1] === y)) return false; const was = bdParts(s), c = { ...s, machine: { ...m, now: m.now.map((p, k) => (k === i ? [x, y] : p)) } }; return bdParts(c) <= was; },
  });
}
// 撞到誰：疼 cart 點；牠亮出來的那一招也沒了（每隻一場一次，不然車可以一直鎖住牠）；往前推一格，車停在他本來那格前面；大隻的只疼不動；隊友的不會被撞到蹲下
function bdCartGo(s, i, dir, way, by, ev) {
  const m = s.machine, N = bdB().machine, from = m.now[i], o = way.hit;
  m.now = m.now.map((p, k) => (k === i ? way.to : p)); ev.push({ t: "machine", k: "roll", by, from, to: way.to, dir, bump: !!o });
  if (!o || o.quiet) return;
  const mate = o.side === "us" && o.owner !== (bdGet(s, by) || {}).owner; bdHurt(s, o, mate ? Math.min(N.cart, o.hp - 1) : N.cart, "machine", ev);
  if (o.side === "foe" && !o.gone && !o.jammed && (o.intent || o.mark)) { o.jammed = true; o.intent = null; o.mark = null; ev.push({ t: "jam", id: o.id }); }
  const x = o.x + dir[0], y = o.y + dir[1];
  if (!o.gone && !o.down && !(o.side === "foe" && o.big) && !bdBlocked(s, x, y) && !bdAt(s, x, y) && bdHigh(s, x, y) <= bdHigh(s, o.x, o.y)) bdSlide(s, o, dir[0], dir[1], ev);
  bdSettle(s, ev);
}
// 牠安靜了：推車回原本的位置；那格有人、有東西、有燈或有車，停在最近的空格。原位被別台佔著的，那台開走以後再回補。
//   車沿著地板走，一段直的記一個 roll（畫面只會直直滑，斜著記會穿牆再跳回去）
const bdDecorAt = (s, x, y) => (s.decor || []).some(d => d[1] === x && d[2] === y);
const bdNext = c => BD_DIRS.map(([a, b]) => [c[0] + a, c[1] + b]);
function bdCartPath(s, from, to) {
  const came = new Map([[from.join(), null]]), q = [from];
  while (q.length) { const c = q.shift(); if (c[0] === to[0] && c[1] === to[1]) break; for (const n of bdNext(c)) if (!came.has(n.join()) && bdTile(s, ...n) !== "#" && (n.join() === to.join() || (!s.lamps.some(l => l[0] === n[0] && l[1] === n[1]) && !bdDecorAt(s, ...n)))) { came.set(n.join(), c); q.push(n); } }
  const path = []; for (let c = came.has(to.join()) ? to : null; c; c = came.get(c.join())) path.unshift(c); return path;
}
function bdHomeOne(s, i, ev) {
  const m = s.machine, home = m.at[i], from = m.now[i]; if (from[0] === home[0] && from[1] === home[1]) return false;
  const free = ([x, y]) => (x === from[0] && y === from[1]) || (!bdBlocked(s, x, y) && !bdAt(s, x, y) && !bdDecorAt(s, x, y) && !s.lamps.some(l => l[0] === x && l[1] === y) && !s.things.some(t => !t.held && !t.gone && t.x === x && t.y === y)), seen = new Set([home.join()]), q = [home];
  let to = null; while (q.length && !to) { const c = q.shift(); if (free(c)) { to = c; break; } for (const n of bdNext(c)) if (!seen.has(n.join()) && bdTile(s, ...n) !== "#") { seen.add(n.join()); q.push(n); } }
  if (!to || (to[0] === from[0] && to[1] === from[1])) return false;
  const path = bdCartPath(s, from, to); if (path.length < 2) return false;
  let a = path[0];
  for (let k = 1; k < path.length; k++) { const p = path[k - 1], c = path[k], d = [c[0] - p[0], c[1] - p[1]], n = path[k + 1]; if (n && n[0] - c[0] === d[0] && n[1] - c[1] === d[1]) continue; ev.push({ t: "machine", k: "roll", from: a.slice(), to: c.slice(), dir: d, bump: false }); a = c; }
  m.now = m.now.map((p, k) => (k === i ? to.slice() : p)); return true;
}
function bdHome(s, ev) {
  const m = s.machine; if (!m || !m.now) return;
  for (let pass = 0; pass < 3; pass++) if (!m.at.map((h, i) => bdHomeOne(s, i, ev)).some(Boolean)) break;
}

// ---------- 光 ----------
export function bdLit(s, x, y) {
  const p = { x, y };
  const far = bdB().lampLight;
  for (const l of s.lamps) if (Math.abs(l[0] - x) + Math.abs(l[1] - y) <= far) return true;
  for (const u of s.units) if (u.side === "us" && !u.gone && u.light > 0 && bdDist(u, p) <= Math.max(0, u.light + (u.kind === "you" ? s.dim || 0 : 0))) return true;
  return false;
}
const bdByLamp = (s, u) => s.lamps.some(l => bdDist({ x: l[0], y: l[1] }, u) <= 1) || bdUs(s).some(v => v.kind === "you" && v !== u && bdDist(u, v) <= 1);

// 這回合走幾步：躺平眼罩前兩回合慢。u.step：用了多走幾步的，這次走幾步（走完、回合結束就沒了）
export const bdMv = (s, u) => u.step || Math.max(1, u.mv - (s.round <= SLOW_ROUNDS && u.hat && u.hat.slow || 0));
// ---------- 走路 ----------
// 走得到的格子：[{ x, y, c 走幾步 }]。上壹階多壹步、水多壹步、不能壹次爬兩階（倒立的可以）；可以穿過自己人
export function bdReach(s, u) {
  const free = s.mode === "walk", stick = !free && u.side === "us" && s.units.some(v => v.side === "foe" && !v.gone && !v.quiet && bdDist(u, v) === 1) ? bdB().stick || 0 : 0, best = new Map([[u.y * 100 + u.x, 0]]), q = [[u.x, u.y]], out = []; // 格子用整數當鍵：這支被試走叫非常多次
  for (let h = 0; h < q.length; h++) {
    const [x, y] = q[h], c = best.get(y * 100 + x);
    for (const [dx, dy] of BD_DIRS) {
      const nx = x + dx, ny = y + dy, k = ny * 100 + nx; if (bdBlocked(s, nx, ny)) continue;
      const dh = bdHigh(s, nx, ny) - bdHigh(s, x, y); if (dh > (u.pose === "climb" ? bdB().fx.climb : bdB().climb)) continue;
      const o = bdAt(s, nx, ny); if (o && o.side !== u.side && !o.quiet) continue; // 安靜了的可以從旁邊過，不然站在走廊上就卡死
      const nc = free ? 0 : c + 1 + (dh > 0 && u.pose !== "climb" ? 1 : 0) + (bdTile(s, nx, ny) === "~" && u.color !== "swim" && !u.hat.swim ? 1 : 0) + (x === u.x && y === u.y ? stick : 0); // 黏住：回合開始時站在牠旁邊，走開多花幾步
      if (!free && nc > bdMv(s, u)) continue; if (best.has(k) && best.get(k) <= nc) continue;
      best.set(k, nc); q.push([nx, ny]);
    }
  }
  best.forEach((c, k) => { const x = k % 100, y = (k - x) / 100; if (!bdAt(s, x, y) && !(x === u.x && y === u.y)) out.push({ x, y, c }); });
  return out;
}

// ---------- 體力、理智 ----------
// 牠安靜的那壹刻還在場的真人：限時活動算幾個人看這個（後來先上去的也算走完了）
const bdThere = s => { if (!s.there) s.there = s.players.filter(p => !p.npc && !p.away).map(p => p.id); };
function bdOver(s, over, how, ev, way = null) { if (s.over) return; if (over === "win") bdThere(s); s.over = over; s.how = how; if (way != null) s.way = way; ev.push({ t: "over", over, how, way: s.way }); }
// 這個人的佩佩裡，某樣帽子本事最好的那頂（蹲著的也算，除非 up）
const bdBest = (s, who, k, up = false) => Math.max(0, ...bdUs(s).filter(u => u.owner === who && !(up && u.down)).map(u => (u.hat && u.hat[k]) || 0));
export function bdSan(s, who, n, ev, why) {
  const p = bdPlayer(s, who); if (!p || n <= 0 || s.over) return;
  const best = k => bdBest(s, who, k), hill = bdUp(s).find(v => v.hat && v.hat.peak), peak = hill ? hill.hat.peak : 0, lose = Math.max(0, (n > 1 ? Math.max(1, n - Math.max(best("sanCut"), peak)) : n) - (why === "stare" ? best("stareCut") : 0)); if (!lose) return;
  if (hill && n > 1 && peak > best("sanCut") && !s.hill) { s.hill = true; ev.push({ t: "trick", k: "peak", id: hill.id }); } // 神山帽擋到了，壹場說壹次
  p.san = Math.max(0, p.san - lose); ev.push({ t: "san", who, n: lose, why });
  if (p.san <= 0) bdOver(s, "zero", "zero", ev);
}
function bdHurt(s, u, n, why, ev) {
  if (u.gone || u.down || n <= 0) return 0;
  if (u.side === "us") {
    if (u.guard) { u.guard = false; ev.push({ t: "block", id: u.id }); return 0; }
    if (!u.thumbed && bdUp(s).some(v => v !== u && v.pose === "thumb" && bdDist(u, v) === 1)) { u.thumbed = true; n -= bdB().fx.thumbGuard; } // 比讚：旁邊的隊友每回合第一下少痛
    if (u.gift === "steady" && !u.softed) { u.softed = true; n -= bdB().fx.steady; }
    if (u.pose === "sit" && !u.moved && !u.went && s.mode === "turn") n -= bdB().fx.sit;
    if (n <= 0) { ev.push({ t: "block", id: u.id }); return 0; }
    if (n >= u.hp && u.left.squat > 0) { u.left.squat--; if (u.hat && u.left.squat < u.hat.squat) crewWore(u, "squat"); /* 先用姿勢的，再來才是帽子的 */ n = u.hp - 1; ev.push({ t: "squat", id: u.id }); if (n <= 0) return 0; }
  }
  n = Math.min(n, u.hp); u.hp -= n; ev.push({ t: "hurt", id: u.id, n, why });
  if (u.hp <= 0) { if (u.side === "foe") { u.gone = true; u.intent = null; u.mark = null; ev.push({ t: "calm", id: u.id }); } else { u.down = true; ev.push({ t: "down", id: u.id }); s.things.filter(t => t.held === u.id).forEach(t => { t.held = null; t.x = u.x; t.y = u.y; ev.push({ t: "drop", id: u.id, thing: t.id }); }); if (u.hat && u.hat.quake && !s.quaked) { s.quaked = true; ev.push({ t: "trick", k: "quake", id: u.id }); bdPay(s, () => u.hat.quake, "quake", ev); } } }
  return n;
}
// 帽子的代價：直接扣理智，不吃「少扣」，也不會因為這樣熄燈。cost(這個人) ＝ 扣幾點
function bdPay(s, cost, why, ev) { s.players.forEach(p => { const n = p.away ? 0 : Math.min(p.san - 1, cost(p)); if (n > 0) { p.san -= n; ev.push({ t: "san", who: p.id, n, why }); } }); }
// 推會讓牠少多少不安
// 高低差太多就搆不到：往上最多一階；倒立的站得上幾階，就能從幾階高往下推
const bdTooHigh = (s, u, f) => { const d = bdHigh(s, u.x, u.y) - bdHigh(s, f.x, f.y); return d < -1 || d > (u.pose === "climb" ? bdB().fx.climb : 1); };
// 帽子讓這壹推多幾點（粉紅隊長、明年壹定帽；還沒做好是負的）
const bdHatPush = (s, u) => (u.pink ? Math.max(0, ...bdUp(s).map(v => (v.hat && v.hat.pinkN) || 0)) : 0) + (!u.hat ? 0 : s.round < (u.hat.ready || 0) ? -u.hat.early : u.hat.later || 0);
export function bdPushDmg(s, u, f, big = false) {
  const B = bdB(), d = BD_FOES[f.foe], tr = d.trait || {};
  let n = u.pw + (u.gift === "heavy" ? B.fx.heavy : 0) + (MOOD_BEATS[u.mood] && MOOD_BEATS[u.mood] === f.mood ? B.moodBonus : 0) + (bdHigh(s, u.x, u.y) > bdHigh(s, f.x, f.y) ? B.highBonus * (u.pose === "climb" ? B.fx.climbPush : 1) : 0) + (f.wet ? 1 : 0) + (f.known ? B.knownBonus : 0) + (f.pinned ? B.machine.pin : 0) /* 剛被書架壓住，這回合推得比較重 */ + (f.dizzy ? B.machine.dizzy : 0) /* 剛被轉台轉暈 */ + (u.color === "warm" && bdByLamp(s, u) ? B.fx.warm : 0) + (s.rallyN || 0) + (bdFlank(s, u, f) ? B.party.flank : 0);
  const near = bdUp(s).filter(v => v !== u && bdDist(u, v) === 1); n += Math.min(B.thumbMax, near.filter(v => v.pose === "thumb").length * B.fx.thumb); n += bdHatPush(s, u);
  const soon = !!u.hat && s.round < (u.hat.ready || 0); // 明年壹定帽：前幾回合還沒做好，推得到 0
  if (big) n *= 2;
  if (tr.kind === "shell" && !f.known && !f.wet) n = Math.ceil(n / 2);
  if (tr.kind === "thick" && !f.thinned && !f.wet) n -= tr.n;
  return Math.max(soon ? 0 : 1, n);
}
// 不同人的隊員也站在牠旁邊（壹起下去才有）：推得多壹點，大的也撞得動
export const bdFlank = (s, u, f) => s.players.length > 1 && bdUp(s).some(v => v.owner !== u.owner && bdDist(v, f) === 1);
const bdCanBump = (s, u, f) => u.kind !== "you" ? !f.big || u.gift === "heavy" || u.pw >= bdB().bumpBig || f.wet || bdFlank(s, u, f) : !f.big;
// 往壹個方向滑壹格：撞到東西兩邊都疼，掉下去更疼，掉進水裡泡軟。回傳有沒有發生什麼
function bdSlide(s, f, dx, dy, ev) {
  const B = bdB(), nx = f.x + dx, ny = f.y + dy, o = bdAt(s, nx, ny), dh = bdHigh(s, nx, ny) - bdHigh(s, f.x, f.y);
  if (bdBlocked(s, nx, ny) || dh > 0) { bdHurt(s, f, 1, "wall", ev); return; }
  if (o) { bdHurt(s, f, 1, "bump", ev); bdHurt(s, o, 1, "bump", ev); return; }
  const inside = !!s.machine && s.machine.down && machIn(s.machine, f.x, f.y) && machIn(s.machine, nx, ny); // 本來就在掉下來的框裡，換壹格不算又撞進去
  f.x = nx; f.y = ny; ev.push({ t: "slide", id: f.id, x: nx, y: ny });
  if (dh < 0) { ev.push({ t: "fall", id: f.id }); bdHurt(s, f, B.fall * -dh, "fall", ev); }
  if (bdTile(s, nx, ny) === "~") bdSoak(s, f, ev);
  const hide = bdCover(s, nx, ny); if (hide === "cloth") bdDrape(s, f, ev); else if (hide && !inside) bdFramed(s, f, ev);
  if (bdTile(s, nx, ny) === "=" && !f.gone) bdSlide(s, f, dx, dy, ev); // 打過蠟的地板：壹路滑到底，最後撞到東西照樣疼
}
// 被撞進白布底下：布蓋住頭，這回合的招就沒了（還沒亮招的，下壹回合不動）。每隻只會被蓋住壹次，不然可以壹直蓋
function bdDrape(s, f, ev) { if (f.draped || f.side !== "foe" || f.gone) return; f.draped = true; if (f.intent || f.mark) { f.intent = null; f.mark = null; } else f.still = true; ev.push({ t: "drape", id: f.id }); }
// 被撞到空畫框前面：牠正要動手的那壹招沒了。跟白布算同壹次（draped，每隻壹場壹次）。還沒亮招就沒有效果，也不用掉；不會像白布那樣讓牠下壹回合不動
function bdFramed(s, f, ev) { if (f.draped || f.side !== "foe" || f.gone) return; const off = !f.intent && !f.mark; if (!off) { f.draped = true; f.intent = null; f.mark = null; } ev.push(Object.assign({ t: "frame", id: f.id, at: [f.x, f.y] }, off ? { off } : {})); }
// 撞開的預告：frame ＝ on 這招會沒了（at 是哪壹格，畫面把那格的框印點亮）、off 牠還沒亮招、used 這隻用過了
const bdShade = s => (bdSpare(s) && s.round >= bdB().machine.from) || !!bdArmed(s); // 影子還有用：這回合拉得動，或拉了還沒掉
const bdSnag = (s, v, n, e) => (e ? (e.off ? { frame: "off" } : { frame: "on", at: e.at }) : { frame: v.draped && !n.gone && (n.x !== v.x || n.y !== v.y) && bdCover(s, n.x, n.y) === "frame" ? "used" : "" });
// 躲在白布底下、空畫框前面的人，離兩格以上的牠找不到
export const bdHid = (s, u, at) => bdDist(u, at) > 1 && !!bdCover(s, u.x, u.y);
// 泡到水：只有第壹次會更不安地掉，紙做的掉更多
function bdSoak(s, f, ev) { const B = bdB(); if (f.wet || f.side !== "foe" || f.gone) return; f.wet = true; ev.push({ t: "wet", id: f.id }); bdHurt(s, f, f.paper ? B.wetPaper : B.wet, "wet", ev); }

// ---------- 檢定 ----------
const bdPlus = (s, who) => (bdPlayer(s, who).crib || 0) + bdBest(s, who, "skill", true);
export function bdTalkChance(s, who, f, skill = "說服") {
  const B = bdB(), p = bdPlayer(s, who), tr = (BD_FOES[f.foe] || {}).trait || {};
  return Math.max(5, Math.min(95, (p.skills[skill] || 0) + bdPlus(s, who) + (f.hp <= f.hpMax / 2 ? B.talkHalf : 0) + (f.calmed ? B.talkCalm : 0) + (p.sorry || 0) - (f.known ? 0 : bdBest(s, who, "blurt", true)) - (tr.kind === "stubborn" ? tr.mod : 0)));
}
// 看懂牠以後多了什麼：[哪壹種, 數字]。小卡、怪物那排都讀這份，數字不另外抄（翊文 12-24：「看懂後的效果也不太懂」）
export function bdKnowGain(s, who, f) {
  const tr = BD_FOES[f.foe].trait || {}, out = [["push", bdB().knownBonus]], i = bdMain(s).includes(f) ? bdWay(s, "talk", f.id) : -1;
  if (tr.kind === "shell") out.push(["shell"]); if (tr.kind === "veil") out.push(["veil"]); if (tr.kind === "blur" && s.round <= tr.n) out.push(["blur"]);
  if (i >= 0) out.push(["talk", bdTalkChance(s, who, Object.assign({}, f, { known: true }), s.ways[i].skill)]); return out;
}
// 這隻身上現在還有效的（牠腳邊、隊員小卡、鈕上的 ＋ 都讀這份；過了就自己不見）
export const bdLasting = u => (u.quiet || u.gone || u.down ? [] : u.side === "foe" ? [u.known && "known", u.calmed && "calm", u.pinned ? "pinned" : u.rooted && "rooted", u.dizzy && "dizzy"] : [u.guard && "guard"]).filter(Boolean);
export const bdLookChance = (s, who) => { const p = bdPlayer(s, who); return Math.max(5, Math.min(95, Math.max(p.skills.偵查 || 0, p.skills.神秘學 || 0) + bdB().lookMod + bdPlus(s, who))); };
export const bdUseChance = (s, who, w) => { const p = bdPlayer(s, who); return w.skill ? Math.max(5, Math.min(95, (p.skills[w.skill] || 0) + (w.mod || 0) + bdPlus(s, who))) : 100; };
function bdRoll(s, who, skill, chance, ev) {
  let roll = bdDie(s, 100), ok = roll <= chance, again = null;
  if (!ok) { const u = bdUs(s).find(v => v.owner === who && !v.down && v.left.reroll > 0); if (u) { u.left.reroll--; crewWore(u, "reroll"); again = roll; roll = bdDie(s, 100); ok = roll <= chance; } }
  const p = bdPlayer(s, who); p.crib = 0; ev.push({ t: "roll", who, skill, chance, roll, ok, again }); return ok; // 小抄只管這壹次
}

// ---------- 過法 ----------
const bdWay = (s, kind, to) => s.ways.findIndex(w => w.kind === kind && !w.shut && (!w.to || !to || w.to === to)); // to 沒給＝整場（推完了、回合用完）
// 這場的「還東西」：手上（或看過、不用拿的）有那樣東西
export const bdUseWays = (s, u) => s.ways.map((w, i) => ({ w, i })).filter(({ w }) => w.kind === "find" && !w.shut && (() => { const t = bdThing(s, w.need); return !!t && (t.held === u.id || (w.hide && t.seen && !t.gone)); })());
// 過了這場歇一下（帽子、躺平）：理智回一點，不超過下去時的。自己的幾頂加起來，別人的淚滴耳環也算；最多 restMax
function bdRest(s, ev) {
  for (const p of s.players) { const us = bdUs(s).filter(u => u.owner === p.id), n = Math.min(p.san0 - p.san, Math.min(bdB().restMax, (us.some(u => u.pose === "rest") ? bdB().restSan : 0) + us.reduce((n, u) => n + ((u.hat && u.hat.rest) || 0), 0) + Math.max(0, ...bdUs(s).map(u => (u.hat && u.hat.restAll) || 0)))); if (n > 0) { p.san += n; p.rested = n; ev.push({ t: "rest", who: p.id, n }); } }
}
function bdWin(s, i, ev) {
  const w = s.ways[i]; (w && w.okMark || []).forEach(m => s.marks.push(m)); if (w && w.ok) ev.push({ t: "text", k: "ok", way: i });
  s.way = i < 0 ? null : i; s.how = w ? w.kind : "push"; s.shade = null; if (s.machine) s.machine.armed = false; // 牠安靜了：框就不掉了
  bdFoes(s).forEach(f => { f.intent = null; f.mark = null; f.quiet = true; });
  bdHome(s, ev); bdRest(s, ev); bdThere(s);
  if (!s.goalAt) { bdOver(s, "win", s.how, ev, s.way); return; }
  s.mode = "walk"; s.settled = true; s.units.forEach(u => { u.moved = u.acted = u.bumped = false; }); ev.push({ t: "mode", mode: "walk" });
}
// 沒過：照這壹種過法的 then。stairs、follow 這場結束；san、dark、shut 繼續，但是這壹條路關上
function bdFail(s, i, who, ev, over = "fail") {
  const w = s.ways[i]; if (!w) { bdOver(s, over, "none", ev); return; }
  (w.noMark || []).forEach(m => s.marks.push(m)); if (w.no) ev.push({ t: "text", k: "no", way: i });
  const [then, arg] = String(w.then || "stairs").split(" ");
  if (then === "san") { const [a, b] = String(arg || "0/1").split("/"), p = bdPlayer(s, who), ok = bdDie(s, 100) <= p.san, x = ok ? a : b, m = /^(\d+)D(\d+)$/.exec(x); w.shut = true; bdSan(s, who, m ? Array.from({ length: +m[1] }, () => bdDie(s, +m[2])).reduce((n, v) => n + v, 0) : +x || 0, ev, "then"); }
  else if (then === "dark") { w.shut = true; s.dim = (s.dim || 0) - 1; ev.push({ t: "dark" }); }
  else if (then === "shut") { w.shut = true; ev.push({ t: "shut" }); }
  else { bdOver(s, over, then, ev, i); return; }
  if (over !== "fail") bdOver(s, over, then, ev, i);
}
// 這場要處理的是哪幾隻：順便多出來的（extra）、牠生出來的（minion）不算；整場都是 extra 才全部算
export const bdMain = s => { const l = s.units.filter(u => u.side === "foe" && !u.minion), m = l.filter(u => !u.extra); return m.length ? m : l; };
function bdSettle(s, ev) { if (s.over || s.settled) return; const m = bdMain(s); if (m.length && m.every(f => f.gone)) { bdFoes(s).filter(f => f.minion).forEach(f => { f.gone = true; }); bdWin(s, bdWay(s, "push"), ev); } }

// 牠走到這壹格，推得到哪壹隻（沒有就 null）：只看站得近不近、高低差，不看會不會撞得動
export const bdTouch = (s, u, x, y) => (u.kind === "you" ? null : bdFoes(s).find(f => !f.quiet && Math.abs(f.x - x) + Math.abs(f.y - y) === 1 && !bdTooHigh(s, { x, y, pose: u.pose }, f)) || null);
// 逛的時候你走，隊友自己跟上：回傳 [{ id, x, y }]，畫面照順序叫 bdAct(…walk)。離你兩格內的不用動；不會自己踩到要撿的東西、不會自己走近很兇的
export function bdFollow(s, who, lead = "you") {
  const L = bdGet(s, lead), out = []; if (s.mode !== "walk" || !L) return out; const c = bdCopy(s), hot = bdFoes(c).filter(f => f.hot && !f.quiet);
  for (const u of bdUs(c).filter(v => v.owner === who && v !== L && v.id !== lead && !v.down)) {
    if (bdDist(u, L) <= 2) continue;
    const p = bdReach(c, u).filter(q => bdTile(c, q.x, q.y) !== "~" && bdDist(q, L) <= 3 && !c.things.some(t => t.take && !t.held && !t.gone && t.x === q.x && t.y === q.y) && !hot.some(f => bdDist(f, q) <= bdB().near)).sort((a, b) => bdDist(a, L) - bdDist(b, L) || (bdLit(c, b.x, b.y) ? 1 : 0) - (bdLit(c, a.x, a.y) ? 1 : 0) || a.y - b.y || a.x - b.x)[0];
    if (p) { u.x = p.x; u.y = p.y; out.push({ id: u.id, x: p.x, y: p.y }); }
  }
  return out;
}
// 現在有多緊張（1 還在逛、2 被發現、3 打到一半、4 最後關頭）：配樂照這個換段。只看狀態、不改任何東西
export function bdTension(s) {
  if (s.over || s.mode !== "turn") return 1;
  const m = bdMain(s), hp = m.reduce((n, f) => n + (f.gone ? 0 : f.hp), 0) / Math.max(1, m.reduce((n, f) => n + f.hpMax, 0)), us = bdUs(s), down = us.filter(u => u.down).length, left = s.max - s.round, low = s.players.some(p => p.san <= 5) || us.some(u => u.kind === "you" && (u.down || u.hp === 1));
  if (hp <= 0.25 || left <= 1 || down * 2 >= us.length || low) return 4;
  return hp <= 0.6 || s.round * 2 > s.max || down || m.some(f => f.heard || f.bad) ? 3 : 2;
}

// ---------- 開始變回合制 ----------
// byUs：我們先動手，那壹回合牠們還沒反應過來（沒有下壹招）；被牠們發現、說話說壞了，牠們馬上亮招
export function bdAlarm(s, ev, byUs = false) {
  if (s.mode === "turn" || s.over || s.settled || !bdFoes(s).length) return;
  s.mode = "turn"; s.round = 1; s.units.forEach(u => { u.moved = u.acted = u.bumped = false; }); s.players.forEach(p => { p.done = false; });
  ev.push({ t: "mode", mode: "turn", byUs });
  s.players.forEach(p => { if (p.wear) p.worn = true; if (!p.away) p.fought = true; /* 開打的時候還在：壹直有的本事算用過（帽子的磨損，pay.js 的 crateMine） */ });
  bdPay(s, p => bdBest(s, p.id, "burn"), "burn", ev); // 有代價的帽子（火氣頭帶）：壹個人壹場扣壹次
  if (!byUs) bdPlan(s, ev);
}

// ---------- 玩家的動作 ----------
// 買越多省越多帽：這場已經用過壹樣道具，後面的都不花動作
export const bdBulk = (s, who) => { const p = bdPlayer(s, who); return !!p && p.used.length + (p.ate || 0) > 0 && bdBest(s, who, "bulk", true) > 0; };
// 安撫過的招變輕：少打壹點、少扣壹點，已經是最輕的就沒了
const bdHush = f => { const it = f.intent; if (!it) return; if (it.cells && it.n > 1) it.n--; else if (it.cells && it.san > 1) it.san--; else f.intent = null; };
// 鼓勁幾點：彩虹圍巾看隊裡有幾種顏色，歡笑花環看自己開不開心
export function bdRallyN(s, u) { const h = u.hat, n = h.colors ? new Set(bdUp(s).filter(v => v.kind === "pepe").map(v => (v.look || {}).顏色)).size : h.rallyN + (u.gift === "cheer" ? h.glad || 0 : 0); return Math.min(bdB().rallyMax, n); }
// 現在能不能換帶的道具：走進去看過場地、牠還沒動以前都可以（翊文 12-23）。pocket ＝ 出發的時候記下來、這個人今天能用的
export const bdCanSwap = (s, who) => { const p = bdPlayer(s, who); return !!p && !p.away && s.mode === "walk" && !s.over && !s.settled && !s.roam && (p.pocket || []).length > 0 && bdFoes(s).length > 0; };
// 帽盒（hatbox.js）：跟換道具同壹段時間。rack ＝ 出發的時候記下來、這個人今天能戴的。壹趟壹頂；關不掉帽拿不下來，借來的佩佩不能換
const bdOwnHat = u => (u.out ? "" : u.own ? u.own.hat : u.look.帽子); // 牠自己有本事的那頂：壞了的不算，可以從盒子拿同壹種來戴
export const bdHatPals = (s, who) => bdUs(s).filter(u => u.kind === "pepe" && u.owner === who && !u.lent && !(u.own ? crewHat(u.out ? "" : u.own.hat) : u.hat).auto);
export const bdCanHat = (s, who) => { const p = bdPlayer(s, who); return !!p && !p.away && s.mode === "walk" && !s.over && !s.settled && !s.roam && (p.rack || []).length > 0 && bdFoes(s).length > 0 && bdHatPals(s, who).some(u => p.rack.some(k => k !== bdOwnHat(u))); };
// 盒子拿的那頂用到了（p.worn）：開打了，或逛的時候就靠它看懂、說話、還東西、放燈、喝它的熱可可。用到就算戴過，不能再換，不然不開打就過關的，壹趟用得到好幾頂、還不算戴過
export const bdHatStuck = (s, who) => { const p = bdPlayer(s, who); return !!p && !!p.wear && !!p.worn; };
const HAT_COUNTS = ["look", "talk", "use"].concat(HAT_TRICKS);
// 廚師帽的熱可可跟著帽子走：戴上就有，拿下來就沒了；喝掉的不補
function bdTreat(s, who) { const p = bdPlayer(s, who), i = p.found.findIndex(x => x.id === "cocoa" && !x.home), has = bdBest(s, who, "treat") > 0; if (has && i < 0 && !p.sip) p.found.push({ id: "cocoa", home: false }); else if (!has && i >= 0) p.found.splice(i, 1); }
export function bdWhy(s, who, id, a) { return bdAct(bdCopy(s), who, id, a).why || ""; }
export function bdAct(s, who, id, a) {
  const ev = [], no = why => ({ ok: false, why, ev: [] }), W = BD_TEXT.why, u = bdGet(s, id), B = bdB(), f = a.to ? bdGet(s, a.to) : null, turn = s.mode === "turn";
  if (s.over) return no(W.over); if (!u || u.side !== "us" || u.gone) return no(W.none); if (u.owner !== who) return no(W.owner); if ((bdPlayer(s, who) || {}).away) return no(W.over); if (u.down) return no(W.down); if (s.roam && !["walk", "see", "give"].includes(a.k)) return no(W.over);
  const yes = () => { const me = bdPlayer(s, who); if (me && me.wear && (HAT_COUNTS.includes(a.k) || me.sip)) me.worn = true; bdSettle(s, ev); return { ok: true, why: "", ev }; }, main = () => { if (turn) u.acted = true; };
  if (a.k === "bag") { // 換帶的道具：整份換成 a.list。用掉的那幾樣還佔位置，也換不回來
    const p = bdPlayer(s, who), list = [...new Set(Array.isArray(a.list) ? a.list : [])]; if (u.kind !== "you") return no(W.you); if (!bdCanSwap(s, who)) return no(W.locked);
    if (list.some(k => !p.pocket.includes(k) || p.used.includes(k))) return no(W.empty); if (list.length > B.item.carry - p.used.length) return no(W.toomany); if (pocketFew(p.used.concat(list)).length < p.used.length + list.length) return no(W.onefind); p.bag = list; ev.push({ t: "bag", id: u.id }); return yes();
  }
  if (a.k === "hat") { // 帽盒：id ＝ 給誰戴，a.hat ＝ 哪壹頂（空的＝大家都戴回自己的）
    const p = bdPlayer(s, who), hat = a.hat || ""; if (!bdCanHat(s, who)) return no(W.locked); if (bdHatStuck(s, who)) return no(W.hatused);
    if (hat && !p.rack.includes(hat)) return no(W.empty); if (hat && !bdHatPals(s, who).includes(u)) return no(u.kind === "pepe" && !u.lent ? W.stuckhat : W.none); if (hat && bdOwnHat(u) === hat) return no(W.samehat);
    bdUs(s).filter(v => v.owner === who && v.own).forEach(v => crewWear(v, "")); if (hat) crewWear(u, hat); p.wear = hat || null; bdTreat(s, who); ev.push({ t: "hat", id: u.id, hat }); return yes();
  }
  if (a.k === "walk") {
    if (turn && u.moved) return no(W.moved); if (!bdReach(s, u).some(p => p.x === a.x && p.y === a.y)) return no(W.far);
    u.x = a.x; u.y = a.y; if (turn) u.moved = true; if (u.step) u.step = 0; ev.push({ t: "move", id: u.id, x: a.x, y: a.y });
    s.things.filter(t => t.take && !t.held && !t.gone && t.x === u.x && t.y === u.y).forEach(t => { t.held = u.id; t.seen = true; t.since = Math.max(1, s.round); ev.push({ t: "got", id: u.id, thing: t.id }); });
    if (!turn && !s.settled && ev.some(e => e.t === "got")) bdAlarm(s, ev); // 拿走牠缺的東西，牠就發現了
    if (!turn && !s.settled && bdFoes(s).some(v => v.hot && !v.quiet && bdDist(u, v) <= B.near)) bdAlarm(s, ev);
    return yes();
  }
  if (a.k === "see") { // 看東西：不花動作
    const t = bdThing(s, a.to); if (!t || t.gone || t.held) return no(W.none); if (t.low && !a.low) return no(W.none); if (bdDist(u, t) > 1) return no(W.near); if (s.goalAt === t.id && turn) return no(W.busy);
    t.seen = true; if (t.deck) t.opened = true; /* 小寶箱：裡面有沒有道具，走完伺服器才說 */ if (t.chest && !t.opened) { t.opened = true; if (t.dim && bdPlayer(s, who).san <= NUM.cellarMap.chestLow) t.text = t.dim; if (t.item) { const p = bdPlayer(s, who); (p.found = p.found || []).push({ id: t.item, home: true }); ev.push({ t: "found", item: t.item, who }); } if (t.san) { bdSan(s, who, Math.min(t.san, bdPlayer(s, who).san - 1), ev, "chest"); bdAlarm(s, ev); } const m = t.chest === "odd" && s.units.find(v => v.side === "foe" && !v.minion && !v.extra && !v.gone && !v.quiet && !v.known); if (m) { m.known = true; ev.push({ t: "known", id: m.id, by: u.id }); } } ev.unshift({ t: "see", thing: t.id, text: t.text || "" }); // 寶箱（chest.js）：壞的扣開的人壹次，不會扣到熄燈，還會驚動牠；怪的先看懂牠
    if (s.goalAt === t.id) { if (!s.settled) s.how = "slip"; bdOver(s, "win", s.how, ev, s.way); }
    return { ok: true, why: "", ev };
  }
  if (a.k === "give") {
    const t = s.things.find(x => x.held === u.id); if (!t) return no(W.empty); if (!f || f.side !== "us" || f === u || f.down) return no(W.none); if (bdDist(u, f) > B.giveRange) return no(W.far3); if (turn && t.since >= s.round) return no(W.wait);
    t.held = f.id; t.since = s.round; ev.push({ t: "give", id: u.id, to: f.id, thing: t.id }); return yes();
  }
  if (a.k === "shove") {
    if (turn && u.bumped) return no(W.used); if (!f || f.side !== "foe" || f.quiet) return no(W.none); if (bdDist(u, f) !== 1) return no(W.near); if (bdTooHigh(s, u, f)) return no(W.high); if (!bdCanBump(s, u, f)) return no(W.heavy);
    bdAlarm(s, ev, true); u.bumped = true; ev.push({ t: "shove", id: u.id, to: f.id }); bdSlide(s, f, Math.sign(f.x - u.x), Math.sign(f.y - u.y), ev); return yes();
  }
  if (a.k === "rally") { if (!(u.left.rally > 0)) return no(W.trick); if (!turn) return no(W.later); u.left.rally--; crewWore(u, "rally"); const n = bdRallyN(s, u); s.rallyN = Math.min(B.rallyMax * B.rallyStack, (s.rallyN || 0) + n); if (B.fx.rallyRounds > 1) s.rallyHold = Math.min(B.rallyMax * B.rallyStack, (s.rallyHold || 0) + n); ev.push({ t: "trick", k: "rally", id: u.id, n }); return yes(); }
  if (a.k === "cap") { if (!(u.left.cap > 0)) return no(W.trick); if (!turn) return no(W.later); const v = f || u; if (v.side !== "us" || v.down || bdDist(u, v) > B.giveRange) return no(W.far3); if (v.guard) return no(W.guarded); u.left.cap--; crewWore(u, "cap"); v.guard = u.hat.knock ? "knock" : true; ev.push({ t: "trick", k: "cap", id: u.id, to: v.id }); return yes(); }
  if (a.k === "lamp") { if (!(u.left.lamp > 0)) return no(W.trick); if (s.lamps.some(l => l[0] === u.x && l[1] === u.y)) return no(W.lit); u.left.lamp--; crewWore(u, "lamp"); s.lamps.push([u.x, u.y, "night"]); ev.push({ t: "trick", k: "lamp", id: u.id, x: u.x, y: u.y }); return yes(); } // 逛的時候也能先放
  if (a.k === "encore") { if (!(u.left.encore > 0)) return no(W.trick); if (!turn) return no(W.later); if (!f || f.side !== "us" || f === u || f.down) return no(W.none); if (bdDist(u, f) > B.cheerRange) return no(W.far3); if (!f.acted) return no(W.fresh); if (f.cheered) return no(W.cheered); u.left.encore--; crewWore(u, "encore"); f.cheered = true; f.acted = false; ev.push({ t: "cheer", id: u.id, to: f.id }); return yes(); } // 跟開心的鼓舞差在：不用花自己的動作，但是扶不起蹲著的
  if (a.k === "seeds") { if (!(u.left.seeds > 0)) return no(W.trick); if (!turn) return no(W.later); if (!f || f.side !== "foe" || f.quiet) return no(W.none); if (bdDist(u, f) > B.calmRange) return no(W.far3); if (f.fed) return no(W.fed); u.left.seeds--; crewWore(u, "seeds"); f.fed = true; if (f.big) f.rooted = true; else if (f.intent || f.mark) { f.intent = null; f.mark = null; } else f.still = true; ev.push({ t: "trick", k: "seeds", id: u.id, to: f.id }); return yes(); } // 小的停下來吃；大的邊吃邊鬧，下回合不走路
  if (a.k === "ask") { if (!(u.left.ask > 0)) return no(W.trick); if (!turn) return no(W.later); if (!f || f.side !== "foe" || f.quiet) return no(W.none); if (bdDist(u, f) > B.calmRange) return no(W.far3); if (!f.intent || !f.intent.cells) return no(W.still); bdUs(s).forEach(v => { if (v.owner === u.owner) v.left.ask = 0; }); crewWore(u, "ask"); ev.push({ t: "trick", k: "ask", id: u.id, to: f.id }); bdRethink(s, f, ev); return yes(); } // 這是真的嗎帽：可能變好，也可能更糟
  const bulk = a.k === "item" && bdBulk(s, who); if (turn && u.acted && !bulk) return no(W.used);
  if (a.k === "item") { // 道具（決定 0208）：只有你能用，算做壹件事；逛的時候也能先佈置
    const p = bdPlayer(s, who), it = CELLAR_ITEMS[a.item], I = B.item, F = p.found || [], own = p.bag.indexOf(a.item), got = a.got || own < 0 ? F.findIndex(x => x.id === a.item) : -1, i = a.got ? got : own; if (u.kind !== "you") return no(W.you); if (!it || i < 0 && got < 0) return no(W.empty);
    const spend = more => { if (got >= 0) { if (!F[got].home) p.sip = true; F.splice(got, 1); p.ate = (p.ate || 0) + 1; } else { p.bag.splice(i, 1); p.used.push(a.item); } /* 這場才有的用掉，不扣自己存的 */ if (bulk) ev.push({ t: "trick", k: "bulk", id: u.id }); else main(); ev.push(Object.assign({ t: "item", item: a.item, id: u.id }, more)); };
    if (a.item === "bell") { if (!turn) return no(W.later); if (s.rung === s.round) return no(W.rung); s.rung = s.round; spend({ n: I.bell, all: bdUp(s).map(v => v.id) }); bdUp(s).forEach(v => { v.step = v.moved ? I.bell : bdMv(s, v) + I.bell; if (v.moved) v.went = true; v.moved = false; }); s.players.forEach(x => { x.done = false; }); /* 已經按結束的隊友也拿到步數：算還沒結束，不然牠們馬上就動了 */ return yes(); } // 還沒走的多走幾步，走過的再走幾步；蹲著的沒有。壹回合只能搖壹次（好幾個人都帶，不會疊上去）。went：這回合其實走過了，坐著的不會又算「沒走」
    if (it.aim === "self") { if (p.crib) return no(W.guarded); spend({}); p.crib = I.crib; return yes(); }
    if (it.aim === "cell") { const c = { x: a.x, y: a.y }; if (!Number.isInteger(a.x) || !Number.isInteger(a.y)) return no(W.none); if (bdDist(u, c) > I.range) return no(W.far3); if (bdBlocked(s, a.x, a.y)) return no(W.none);
      if (a.item === "torch") { if (s.settled || !bdFoes(s).length) return no(W.later); if (s.shade) return no(W.shaded); if (bdAt(s, a.x, a.y)) return no(W.none); spend(c); s.shade = c; return yes(); } // 地上畫好的這壹招不變，牠們下次挑招才先找影子（bdPlan）
      if (a.item === "nightlight") { if (s.lamps.some(l => l[0] === a.x && l[1] === a.y)) return no(W.none); spend(c); s.lamps.push([a.x, a.y, "night"]); return yes(); }
      if (bdTile(s, a.x, a.y) === "~") return no(W.none); spend(c); s.map[a.y] = s.map[a.y].slice(0, a.x) + "~" + s.map[a.y].slice(a.x + 1); const o = bdAt(s, a.x, a.y); if (o && o.side === "foe" && !o.quiet) { bdAlarm(s, ev, true); if (!o.big) bdSoak(s, o, ev); else if (!o.doused) { o.doused = true; ev.push({ t: "wet", id: o.id }); bdHurt(s, o, o.paper ? B.wetPaper : B.wet, "wet", ev); } } return yes(); } // 水桶潑大的只掉血、不算泡軟：泡軟（推多 1、撞得動）要靠自己撞下水
    const v = f; if (!v || v.side !== "us" || v.gone) return no(W.none); if (bdDist(u, v) > I.range) return no(W.far3);
    if (it.aim === "pull") { // 拉到「你」旁邊的空格：蹲著的也拉得動，不會站起來；走過沒有、手上的東西都不變
      const to = bdPull(s, u); if (v === u) return no(W.none); if (!to.length) return no(W.noroom); if (!to.some(q => q[0] === a.x && q[1] === a.y)) return no(W.none);
      spend({ to: v.id }); v.x = a.x; v.y = a.y; ev.push({ t: "slide", id: v.id, x: v.x, y: v.y, by: u.id }); const o = bdPlayer(s, v.owner); if (o) o.done = false; /* 拉到按了結束的隊友：讓他再看壹眼 */ if (!turn && !s.settled && bdFoes(s).some(z => z.hot && !z.quiet && bdDist(v, z) <= B.near)) bdAlarm(s, ev); return yes();
    }
    if (it.aim === "down") { if (!v.down) return no(W.fine); spend({ to: v.id }); v.down = false; v.hp = Math.min(v.hpMax, I.sewing); ev.push({ t: "up", id: v.id, by: u.id }); return yes(); }
    if (v.down) return no(W.down);
    if (a.item === "cocoa") { if (v.hp >= v.hpMax) return no(W.fine); const n = Math.min(I.cocoa, v.hpMax - v.hp); spend({ to: v.id, n }); v.hp += n; return yes(); }
    if (!turn) return no(W.later); if (v.guard) return no(W.guarded); spend({ to: v.id }); v.guard = true; return yes();
  }
  if (a.k === "machine") { // 拉拉桿：算這隻這回合做的事。第壹回合還不行，不然開打前先站好，每場都是同壹個開頭
    const m = s.machine, N = B.machine, i = m ? (m.now || m.levers || m.at).findIndex(p => p[0] === a.x && p[1] === a.y) : -1; if (i < 0) return no(W.none); if (bdDist(u, a) !== 1) return no(W.near);
    if (m.kind === "shelf") { // 推倒書架：馬上倒，往你的反方向
      if (m.fell[i]) return no(W.toppled); if (!bdSpare(s) || !turn) return no(W.later); if (s.round < N.from) return no(W.nextRound); const dir = a.way === undefined ? [a.x - u.x, a.y - u.y] : [0, 1, 2, 3].includes(a.way) ? BD_DIRS[a.way] : null; /* 沒帶方向的舊畫面：照舊往對面 */ if (!dir || (dir[0] === u.x - a.x && dir[1] === u.y - a.y) || !bdFall(s, i, dir)[0].cells.length) return no(W.notip);
      main(); m.used++; bdTopple(s, i, dir, u.id, ev);
      if (bdMain(s).some(v => v.pinned)) bdUp(s).forEach(v => { const o = v.kind === "pepe" && !v.acted && v.owner !== who && bdPlayer(s, v.owner); if (o) o.done = false; }); /* 壓住只有這回合：隊友按過結束、還有佩佩能推的，也算還沒（跟拉桿、搖鈴壹樣） */ return yes();
    }
    if (m.kind === "cart") { // 推推車：往你的反方向滑到底，不限次數
      const dir = [a.x - u.x, a.y - u.y]; if (!bdSpare(s) || !turn) return no(W.later); if (s.round < N.from) return no(W.nextRound); const way = bdCartWay(s, i, dir); if (!way.moved && !way.hit) return no(W.noroll);
      main(); m.used++; bdCartGo(s, i, dir, way, u.id, ev); return yes();
    }
    if (!machLeft(m)) return no(W.pulled); if (!turn) return no(W.later); if (s.round < N.from) return no(W.nextRound);
    if (m.kind === "deck") { // 轉台：拉了馬上轉。隊友本來沒事、轉完會被打到的，按過結束也算還沒、走過的可以再走壹次（跟拉桿壹樣）
      main(); m.used++; ev.push({ t: "machine", k: "pull", by: u.id, at: [a.x, a.y] }); const look = bdTurnLook(s, u.id), spun = bdTurnDo(s, u.id, ev); if (spun.moved.some(v => v.side === "foe" && !v.quiet)) bdUp(s).forEach(v => { const o = v.kind === "pepe" && !v.acted && v.owner !== who && bdPlayer(s, v.owner); if (o) o.done = false; }); /* 轉暈只有這回合：按過結束、還有佩佩能推的也算還沒 */
      s.units.forEach(v => { const o = v.side === "us" && v.owner !== who && !v.gone && !v.down && look.hurt.includes(v.id) && bdPlayer(s, v.owner); if (!o) return; o.done = false; if (v.moved) { v.went = true; v.moved = false; } }); return yes();
    }
    main(); m.used++; m.armed = true; ev.push({ t: "machine", k: "pull", by: u.id, at: [a.x, a.y] });
    s.units.forEach(v => { const o = v.side === "us" && v.owner !== who && !v.gone && !v.down && machIn(m, v.x, v.y) && bdPlayer(s, v.owner); if (!o) return; o.done = false; if (v.moved) { v.went = true; v.moved = false; } }); /* 影子裡有隊友的：按過結束也算還沒，走過的可以再走壹次，不然別人壹拉他就走不開（總 session 12-25）。拉桿只能拉壹次，所以也只給壹次；自己的不給：自己拉的自己先想好。went：這回合其實走過了，坐著的不會又算「沒走」（跟搖鈴壹樣） */ return yes();
  }
  if (a.k === "push" || a.k === "big") {
    if (u.kind === "you") return no(W.pepe); if (a.k === "big" && !(u.left.tentacle > 0)) return no(W.trick); if (!f || f.side !== "foe" || f.quiet) return no(W.none); if (bdDist(u, f) !== 1) return no(W.near); if (bdTooHigh(s, u, f)) return no(W.high);
    bdAlarm(s, ev, true); const n = bdPushDmg(s, u, f, a.k === "big"); f.thinned = true; u.acted = true; ev.push({ t: "push", id: u.id, to: f.id, big: a.k === "big" }); if (!n) ev.push({ t: "trick", k: "notyet", id: u.id });
    if (a.k === "big") { u.left.tentacle--; crewWore(u, "tentacle"); if (u.hat.tentacleSan) bdSan(s, who, bdDie(s, 3), ev, "tentacle"); }
    bdHurt(s, f, n, "push", ev); if (a.k === "big" && B.fx.knock && !f.gone && !f.quiet && !s.over) bdSlide(s, f, Math.sign(f.x - u.x), Math.sign(f.y - u.y), ev); return yes(); // 大力推順便撞退一格，大的也退
  }
  if (a.k === "calm") {
    if (u.gift !== "calm") return no(W.calm); if (!turn) return no(W.later); if (!f || f.side !== "foe" || f.quiet) return no(W.none); if (bdDist(u, f) > B.calmRange) return no(W.far3); if (!f.intent && !f.mark) return no(W.still);
    main(); f.calmed = true; f.mark = null; bdHush(f); ev.push({ t: "hush", id: u.id, to: f.id }); return yes();
  }
  if (a.k === "cheer") {
    if (u.gift !== "cheer") return no(W.cheer); if (!turn) return no(W.later); if (!f || f.side !== "us" || f === u) return no(W.none); if (bdDist(u, f) > B.cheerRange) return no(W.far3); if (!f.down && !f.acted) return no(W.fresh); if (f.cheered) return no(W.cheered);
    main(); f.cheered = true; if (f.down) { f.down = false; f.hp = 1; ev.push({ t: "up", id: f.id }); } f.acted = false; ev.push({ t: "cheer", id: u.id, to: f.id }); return yes();
  }
  if (a.k === "help") { if (!f || f.side !== "us" || !f.down) return no(W.fine); if (bdDist(u, f) !== 1) return no(W.near); main(); f.down = false; f.hp = 1; ev.push({ t: "up", id: f.id, by: u.id }); return yes(); }
  if (u.kind !== "you" && (a.k === "look" || a.k === "talk")) return no(W.you);
  if (a.k === "look") { // 看懂：壹定看得懂；沒過的話牠也看到你了
    if (!f || f.side !== "foe" || f.quiet) return no(W.none); if (f.known) return no(W.known); const far = ((BD_FOES[f.foe].trait || {}).kind === "slippery" ? 2 : B.lookRange) + bdBest(s, who, "look", true); if (bdDist(u, f) > far) return no(W.closer);
    main(); const ok = bdRoll(s, who, "偵查", bdLookChance(s, who), ev); f.known = true; ev.push({ t: "known", id: f.id, by: u.id, mad: !ok }); if (!ok) { f.angry = true; bdAlarm(s, ev); } return yes();
  }
  if (a.k === "talk") {
    const i = bdWay(s, "talk", a.to); if (!f || f.side !== "foe" || f.quiet) return no(W.none); if (!bdMain(s).includes(f) || (i < 0 && s.ways.some(w => w.kind === "talk" && !w.shut))) return no(W.mute); if (i < 0) return no(W.deaf); if (!f.known && !bdBest(s, who, "blurt", true)) return no(W.look); if (bdDist(u, f) > B.talkRange) return no(W.far2);
    main(); f.tries++; const p = bdPlayer(s, who), chance = bdTalkChance(s, who, f, s.ways[i].skill); p.sorry = 0; if (!f.known) ev.push({ t: "trick", k: "blurt", id: bdUp(s).find(v => v.owner === who && v.hat && v.hat.blurt).id }); const ok = bdRoll(s, who, s.ways[i].skill || "說服", chance, ev), sorry = ok ? 0 : bdBest(s, who, "sorry", true);
    if (ok) { f.heard = (f.heard || 0) + 1; if (f.heard >= (f.big ? B.talkBig : 1)) bdWin(s, i, ev); else { f.intent = null; ev.push({ t: "heard", id: f.id }); bdHurt(s, f, B.talkSoft, "talk", ev); } }
    else { if (sorry) { p.sorry = sorry; ev.push({ t: "trick", k: "sorry", id: bdUp(s).find(v => v.owner === who && v.hat && v.hat.sorry).id }); } else f.angry = true; f.bad = (f.bad || 0) + 1; ev.push({ t: "deaf", id: f.id }); if (!bdBest(s, who, "soft", true)) bdSan(s, who, B.talkSan, ev, "talk"); if (f.bad >= B.talkTries) bdFail(s, i, who, ev); bdAlarm(s, ev); }
    return yes();
  }
  if (a.k === "use") {
    const c = bdUseWays(s, u).find(x => a.way == null || x.i === a.way); if (!c) return no(W.empty); const t = c.w.to ? bdGet(s, c.w.to) : bdMain(s).find(v => !v.gone && !v.quiet); if (!t || t.gone || t.quiet) return no(W.none); if (bdDist(u, t) !== 1) return no(W.near); if (turn && bdThing(s, c.w.need).since >= s.round) return no(W.wait); // 剛拿到、剛接過來的那回合還來不及還
    if (turn && (t.big || t.wild) && t.intent && !t.calmed && t.hp > t.hpMax * B.useCalm) return no(W.wild.replace("{n}", Math.floor(t.hpMax * B.useCalm))); // 大的、難度 3 的（wild）動得太兇，掛不上去：先安撫，或先讓牠不安少壹點
    main(); const ok = !c.w.skill || bdRoll(s, who, c.w.skill, bdUseChance(s, who, c.w), ev), th = bdThing(s, c.w.need); if (ok) { th.held = null; th.gone = true; ev.push({ t: "used", id: u.id, to: t.id, thing: th.id }); bdWin(s, c.i, ev); } else { if (th.held === u.id) ev.push({ t: "refuse", id: u.id, to: t.id, thing: th.id }); bdFail(s, c.i, who, ev); if (!s.over) { t.angry = true; bdAlarm(s, ev); } }
    return yes();
  }
  return no(W.none);
}
// 固定位置的動作（畫面的六格）：1 推／看懂　2 心情的本事／說話　3 撞開　4 帽子的招（沒有就是看看）　5 手上的東西（還給牠；還不能還就遞給隊友）　6 扶起。
// 每隻會的都看得到，不會被藏起來：會三招的那隻第 5 格給招，第 6 格「扶起、手上的東西」合成壹格（aid）。沒有主動本事的第 2 格是 trait（只寫牠壹直有的本事，不是按鈕）
// 帽子壞了：招的鈕留在原位不能按，寫「帽子壞了」，不要直接不見（bdOptions 的 broke）
export function bdSlots(u) {
  if (u.kind === "you") return ["look", "talk", "shove", "see", "hold", "help"];
  const own = [u.gift === "calm" ? "calm" : u.gift === "cheer" ? "cheer" : null].filter(Boolean).concat(Object.keys(HAT_ACTS).filter(k => (hatOut(u) ? crewHat(u.look.帽子) : u.hat)[HAT_ACTS[k][0]]));
  return ["push", own[0] || "trait", "shove", own[1] || "see", own[2] || "hold", own[2] ? "aid" : "help"];
}
// 把隊友拉過來，可以放在哪幾格：你的上下左右。水裡、有人、有東西可撿、高低差兩階的不行；白布可以
const bdPull = (s, u) => BD_DIRS.map(d => [u.x + d[0], u.y + d[1]]).filter(([x, y]) => !bdBlocked(s, x, y) && !bdAt(s, x, y) && bdTile(s, x, y) !== "~" && Math.abs(bdHigh(s, x, y) - bdHigh(s, u.x, u.y)) < 2 && !s.things.some(t => t.take && !t.held && !t.gone && t.x === x && t.y === y));
// 背包裡、這場才有的，每壹樣現在能不能用、能用在誰身上、哪幾格：[{ item, got 哪來的（box 寶箱、hat 廚師帽、空的是自己帶的）, ok, why, tos: [隊員 id], cells: [[x, y]], land: 選好誰以後再點的那幾格 }]
export function bdItems(s, who, id = "you") {
  const p = bdPlayer(s, who), u = bdGet(s, id); if (!p || !u) return [];
  return (p.found || []).map(x => ({ item: x.id, got: x.home ? "box" : "hat" })).concat(p.bag.map(item => ({ item }))).map(({ item, got }) => { const it = CELLAR_ITEMS[item], go = a => bdAct(bdCopy(s), who, id, Object.assign({ k: "item", item, got: !!got }, a)), out = { item, got: got || "", ok: false, why: "", tos: [], cells: [], land: it.aim === "pull" ? bdPull(s, u) : [] }, [lx, ly] = out.land[0] || [];
    if (it.aim === "self") { const r = go({}); out.ok = r.ok; out.why = r.why; return out; }
    if (it.aim === "cell") { for (let y = 0; y < s.map.length; y++) for (let x = 0; x < s.map[y].length; x++) if (bdDist(u, { x, y }) <= bdB().item.range) { const r = go({ x, y }); if (r.ok) out.cells.push([x, y]); else if (!out.why) out.why = r.why; } out.ok = out.cells.length > 0; return out; }
    for (const v of bdUs(s)) { const r = go({ to: v.id, x: lx, y: ly }); if (r.ok) out.tos.push(v.id); else if (!out.why || out.why === BD_TEXT.why.none) out.why = r.why; } out.ok = out.tos.length > 0; return out; });
}
// 不是帽子的招，但是帽子有幫忙：p 成功率加幾 %、n 推多幾點、re 沒過會重擲。都沒有就是 null
function bdHatAid(s, who, u, o) {
  const f = o.to ? bdGet(s, o.to) : null, a = {}; if (!o.ok) return null;
  if (o.k === "push") a.n = bdHatPush(s, u);
  if (["look", "talk", "use"].includes(o.k) && o.chance < 100) { a.p = bdBest(s, who, "skill", true) + (o.k === "talk" ? (bdPlayer(s, who).sorry || 0) - (f && f.known ? 0 : bdBest(s, who, "blurt", true)) : 0); a.re = bdUs(s).some(v => v.owner === who && !v.down && v.left.reroll > 0); }
  return a.n || a.p || a.re ? a : null;
}
// 回傳 [{ k, ok, why, to, many 還有別的對象, dmg… 結果, tip 還有什麼沒說, hat 這是帽子給的招, broke 帽子壞了, aid 帽子幫了多少 }]，順序永遠壹樣
export function bdOptions(s, who, id, focus = null) {
  const u = bdGet(s, id); if (!u) return [];
  const T = u.side === "us" ? s.units.filter(v => !v.gone && v !== u) : [];
  const one = k => {
    if (k === "see") { const l = s.things.filter(t => !t.held && !t.gone && !t.low).sort((a, b) => (a.seen ? 1 : 0) - (b.seen ? 1 : 0) || bdDist(u, a) - bdDist(u, b)), rs = l.map(t => ({ t, r: bdAct(bdCopy(s), who, id, { k, to: t.id }) })), hit = rs.find(x => x.r.ok); return hit ? { k, ok: true, why: "", to: hit.t.id, thing: true, many: rs.filter(x => x.r.ok).length > 1 } : { k, ok: false, why: rs.length ? rs.slice().sort((a, b) => bdDist(u, a.t) - bdDist(u, b.t))[0].r.why : BD_TEXT.why.none }; }
    const tos = k === "rally" || k === "use" || k === "lamp" ? [null] : k === "cap" ? [u].concat(T.filter(v => v.side === "us")) : T.filter(v => (["give", "help", "cheer", "encore"].includes(k) ? v.side === "us" : v.side === "foe" && (k !== "talk" || bdMain(s).includes(v))));
    const hits = [], whys = []; let near = 99;
    for (const v of tos) { const c = bdCopy(s), r = bdAct(c, who, id, { k, to: v ? v.id : undefined }); if (r.ok) hits.push({ v, c, ev: r.ev }); else { const d = v ? bdDist(u, v) : 0; if (d <= near) { near = d; whys.unshift(r.why); } else whys.push(r.why); } }
    if (!hits.length) { const c = bdAct(bdCopy(s), who, id, { k }); return { k, ok: false, why: k === "cap" || !tos.length ? c.why : whys[0] || c.why }; }
    hits.sort((a, b) => (b.v && b.v.id === focus) - (a.v && a.v.id === focus) || (k === "help" || k === "cheer" || k === "encore" ? (b.v.pw || 0) - (a.v.pw || 0) : ((a.v && a.v.minion) ? 1 : 0) - ((b.v && b.v.minion) ? 1 : 0)));
    const { v, c, ev } = hits[0], n = v && c.units.find(x => x.id === v.id), o = { k, ok: true, why: "", to: v ? v.id : null, many: hits.length > 1 };
    if (v && v.side === "foe" && ["push", "big", "shove"].includes(k)) Object.assign(o, { dmg: v.hp - (n.gone ? 0 : n.hp), wet: !!n.wet && !v.wet, draped: !!n.draped && !v.draped, ...bdSnag(s, v, n, ev.find(e => e.t === "frame" && e.id === v.id)), moved: n.x !== v.x || n.y !== v.y, done: !!n.gone, shade: !n.gone && s.machine && s.machine.kind === "shelf" ? (bdRowBy(c, n.x, n.y) && !bdRowBy(s, v.x, v.y) ? "in" : "") : n.gone || !bdShade(s) || machIn(s.machine, v.x, v.y) === machIn(s.machine, n.x, n.y) ? "" : machIn(s.machine, n.x, n.y) ? "in" : "out" });
    if (k === "shove" && v) o.mates = s.units.filter(q => q.side === "us" && (c.units.find(x => x.id === q.id) || q).hp < q.hp).length; // 撞出去會連自己人一起疼：鈕上先寫
    if (k === "talk") o.chance = bdTalkChance(s, who, v, (s.ways[bdWay(s, "talk", v.id)] || {}).skill); if (k === "look") o.chance = bdLookChance(s, who); if (k === "use") { const w = bdUseWays(s, u)[0]; o.way = w.i; o.chance = bdUseChance(s, who, w.w); }
    return o;
  };
  // 「撞開」那壹格也管機關：站在拉桿旁邊就換成拉。旁邊也有牠的時候，點了誰就對誰；沒點，撞得動就先給牠
  const mach = p => { const m = s.machine;
    if (m.kind === "deck") { // 轉台：照預告說話。hits 有好處、ours 會多挨打的自己人
      const r = bdAct(bdCopy(s), who, id, { k: "machine", x: p[0], y: p[1] }), look = bdTurnLook(s, id), f = bdMain(s).find(v => !v.gone) || null;
      return { k: "machine", deck: true, gain: look.gain, dizzy: look.dizzy, used: m.used, ok: r.ok, why: r.why, to: null, x: p[0], y: p[1], many: false, hits: look.gain || look.dizzy ? 1 : 0, ours: look.hurt.length, foe: f ? f.id : null, small: false, dmg: 0 };
    }
    if (m.kind === "cart") { // 推車：試算一次，看停哪格、撞到誰
      const c = bdCopy(s), r = bdAct(c, who, id, { k: "machine", x: p[0], y: p[1] }), roll = r.ev.find(e => e.k === "roll"), hurt = s.units.filter(v => !v.gone && !v.down && r.ev.some(e => e.t === "hurt" && e.id === v.id)), foes = hurt.filter(v => v.side === "foe"), us = hurt.filter(v => v.side === "us"), f = foes[0];
      return { k: "machine", cart: true, ok: r.ok, why: r.why, to: null, x: p[0], y: p[1], many: false, stop: roll ? roll.to : null, hits: foes.length, foe: f ? f.id : null, small: !!f && !bdMain(s).includes(f), dmg: f ? r.ev.find(e => e.t === "hurt" && e.id === f.id).n : 0, stops: !!f && r.ev.some(e => e.t === "jam" && e.id === f.id), done: !!f && !!bdGet(c, f.id).gone, ours: us.length, mates: us.filter(v => v.owner !== who).length, squash: us.map(v => v.id), dir: [p[0] - u.x, p[1] - u.y] };
    }
    if (m.kind !== "shelf") return machOne(p);
    const i = m.at.findIndex(q => q[0] === p[0] && q[1] === p[1]), away = BD_DIRS.findIndex(([a, b]) => a === p[0] - u.x && b === p[1] - u.y), ways = i < 0 || m.fell[i] ? [] : bdTipWays(s, i, u.x, u.y).map(k => machOne(p, k)).filter(o => o.ok); if (!ways.length) return machOne(p);
    const best = ways.slice().sort((a, b) => b.hits - a.hits || a.ours - b.ours || b.dmg - a.dmg || (b.way === away) - (a.way === away))[0]; return Object.assign({}, best, { ways });
  };
  const machOne = (p, way) => { // 拉這支、推這座會怎樣：壓到牠幾隻、自己人幾隻（mates 別人的）。書架看試算倒到哪幾格（cells：[x, y, 第幾座倒的]），吊桿看影子。幾點、會不會安靜、那壹招還在不在，都說 foe 那隻：先說主要的那隻
    const m = s.machine, shelf = m.kind === "shelf", c = bdCopy(s), r = bdAct(c, who, id, { k: "machine", x: p[0], y: p[1], way }), tip = r.ev.find(e => e.k === "tip") || { list: [] }, cells = shelf ? tip.list.flatMap((f, k) => f.cells.map(([x, y]) => [x, y, k])) : machCells(m);
    const on = side => s.units.filter(v => v.side === side && !v.gone && !v.down && !v.quiet && cells.some(c => c[0] === v.x && c[1] === v.y)), us = on("us").filter(v => !shelf || bdGet(c, v.id).hp < v.hp), foes = on("foe").sort((a, b) => (a.minion ? 1 : 0) - (b.minion ? 1 : 0)), f = foes[0], z = f && bdGet(c, f.id), small = !!f && !bdMain(s).includes(f), n = f && r.ev.find(e => e.t === "hurt" && e.id === f.id), dmg = shelf ? (n ? n.n : 0) : bdMachHit(s);
    return Object.assign({ k: "machine", ok: r.ok, why: r.why, to: null, x: p[0], y: p[1], many: false, hits: foes.length, foe: f ? f.id : null, small, dmg, stops: shelf ? !!f && !!(f.intent || f.mark) && !z.intent && !z.mark : foes.some(v => v.intent), done: shelf ? !!z && z.gone : foes.some(v => v.hp <= dmg), ours: us.length, mates: us.filter(v => v.owner !== who).length, squash: us.map(v => v.id) }, shelf ? { shelf: true, root: !!z && !z.gone && !z.quiet && !!z.rooted && !f.rooted, now: f && !small ? bdRowWay(s, f.x, f.y, who) : null, /* 這回合從別的地方推，就會被連著倒的壓到：是哪壹邊 */ heavy: !!f && cells.some(q => q[2] && q[0] === f.x && q[1] === f.y), /* 壓到牠的是被撞倒的那座 */ drop: us.filter(v => bdGet(c, v.id).down).map(v => v.id), /* 誰會被壓到蹲下 */ way, cells, row: tip.list.length, cuts: !(f && !small && cells.some(q => q[2] && q[0] === f.x && q[1] === f.y)) && s.round < s.max && bdRows(s).size > bdRows(c).size && !z?.gone, /* 主要的那隻沒有被連著倒的壓到，本來連得起來的卻少了：單獨推，或兩座壹起倒卻壓不重、只壓到小的 */ dir: way === undefined ? [p[0] - u.x, p[1] - u.y] : BD_DIRS[way] } : {});
  };
  const shove = () => {
    const a = one("shove"), l = u.side === "us" ? bdLevers(s, u) : []; if (!l.length) return a; const on = l.find(p => bdLeverId(p) === focus), o = on ? mach(on) : l.map(mach).sort((a, b) => b.ok - a.ok || b.hits - a.hits || a.ours - b.ours || b.dmg - a.dmg)[0]; // 兩座書架都在旁邊：先給壓得到牠的，再來是不會壓到你們的、壓得重的
    if (!on && (o.shelf || o.cart) && o.ok && u.bumped && !a.ok) return Object.assign(a, { many: true, alt: o }); // 剛撞完：書架馬上倒、不能復原，不自己換過去，免得連按兩下就倒了。點書架才換
    if (!on && (a.ok || (!o.ok && bdFoes(s).some(f => !f.quiet && bdDist(u, f) === 1)))) return a.ok && o.ok ? Object.assign(a, { many: true }, o.shelf || o.cart ? { alt: o } : {}) : a; // alt：點書架會換成的那個，先淡淡畫出會倒到哪
    o.many = a.ok || (!!(o.shelf || o.cart) && l.length > 1); return o;
  };
  const hold = () => { const use = one("use"); if (use.ok) return use; const give = one("give"); if (give.ok) return Object.assign(give, { tip: use.why }); const p = bdPlayer(s, who); // 手上沒有這場的東西：這壹格換成背包裡的道具
    if (u.kind === "you" && p && p.bag.length + (p.found || []).length && !s.things.some(t => t.held === u.id)) { const l = bdItems(s, who, id), hit = l.find(x => x.ok); return { k: "item", ok: !!hit, why: hit ? "" : s.mode === "turn" && u.acted ? BD_TEXT.why.used : BD_TEXT.why.later, n: l.length, to: null }; } return use; };
  const mark = x => { if (HAT_ACTS[x.k]) x.hat = true; if (x.hat && hatOut(u)) Object.assign(x, { ok: false, why: BD_TEXT.why.hatout, broke: true }); const aid = bdHatAid(s, who, u, x); if (aid) x.aid = aid; return x; };
  return bdSlots(u).map(k => { if (k === "trait") return { k, ok: false, why: "", info: true }; if (k === "hold") return hold(); if (k === "aid") { const a = one("help"); return a.ok || !s.things.some(t => t.held === u.id) ? a : hold(); } return k === "shove" ? shove() : one(k); }).map(mark);
}

// ---------- 牠們的回合 ----------
// 會被打到的格子：[{ x, y, n, san, by }]。蓋著布（veil）n 是 null；看不清楚（blur）整個不給。看懂了就都看得到。拉了拉桿，框會掉的那幾格也算（machine: true，by 是 null）；站在裡面的牠先被壓到，牠的紅線就不給
export function bdDanger(s) {
  const out = [];
  for (const f of bdFoes(s)) { const it = f.intent, tr = (BD_FOES[f.foe].trait || {}); if (!it || !it.cells || bdUnder(s, f.x, f.y) || (tr.kind === "blur" && !f.known && s.round <= tr.n)) continue; const hide = tr.kind === "veil" && !f.known;
    for (const [dx, dy] of it.cells) if (!bdBlocked(s, f.x + dx, f.y + dy)) out.push({ x: f.x + dx, y: f.y + dy, n: hide ? null : it.n || 0, san: hide ? null : it.san || 0, by: f.id }); }
  if (bdArmed(s)) machCells(s.machine).forEach(([x, y]) => out.push({ x, y, n: bdB().machine.us, san: 0, by: null, machine: true })); return out;
}
const BD_RING = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const bdDiamond = r => { const o = []; for (let x = -r; x <= r; x++) for (let y = -r; y <= r; y++) if (Math.abs(x) + Math.abs(y) <= r) o.push([x, y]); return o; };
function bdHitCells(h, f, t) {
  const dx = t.x - f.x, dy = t.y - f.y, d = Math.abs(dx) + Math.abs(dy);
  if (h.k === "pounce") return d >= 1 && d <= (bdB().pounceR || 1) ? [[dx, dy]] : null;
  if (h.k === "topple") return d <= 3 ? bdDiamond(bdB().toppleR || 1).map(c => [dx + c[0], dy + c[1]]).filter(c => c[0] || c[1]) : null;
  if (h.k === "ring") return Math.max(Math.abs(dx), Math.abs(dy)) <= 1 ? BD_RING : null;
  if (h.k === "stare") return d <= 4 ? [[dx, dy]] : null;
  if (h.k === "line") { if (d > 3 || (dx && dy)) return null; const ux = Math.sign(dx), uy = Math.sign(dy); return [1, 2, 3].map(i => [ux * i, uy * i]); }
  return null;
}
const BD_WANT = { pounce: 1, topple: 2, ring: 1, stare: 3, line: 2 };
// 壹隻挑招、走近、亮出下壹招；回傳牠盯上誰。招記成「相對自己的方向」，所以把牠撞開，招也會跟著歪。soft 第壹次出招手下留情、stay 這次不走路。shade 有影子的話先找影子（被白布擋住就看不到）；盯上（mark）還是照原本的那隻，影子不能被盯上
function bdAim(s, f, { soft, stay, shade = null }, ev) {
  const B = bdB(), d = BD_FOES[f.foe], up = bdUp(s), holds = u => s.things.some(t => t.held === u.id); // 誰拿著牠的東西，牠先追誰
  const total = d.hits.reduce((n, h) => n + h.w, 0); let r = bdRnd(s) * total, h = d.hits[0]; for (const x of d.hits) { r -= x.w; if (r < 0) { h = x; break; } }
  const who = up.map(u => [bdDist(u, f) + bdRnd(s) * 1.5 + (u.unseen ? 3 : 0) + (bdHid(s, u, f) ? 4 : 0) - (holds(u) ? 3 : 0), u]).sort((a, b) => a[0] - b[0])[0][1], lure = shade && !bdHid(s, shade, f), t = lure ? shade : who; if (lure) ev.push({ t: "lure", id: f.id });
  const spots = (stay ? [] : bdReach(s, Object.assign({}, f, { pose: null, color: null }))).concat([{ x: f.x, y: f.y, c: 0 }]).map(p => { const at = { x: p.x, y: p.y }, cells = bdHid(s, t, at) ? null : bdHitCells(h, at, t); return [(cells ? 0 : 10) + Math.abs(bdDist(at, t) - BD_WANT[h.k]) + p.c * 0.05 + (bdTile(s, p.x, p.y) === "~" && d.paper ? 5 : 0), p, cells]; }).sort((a, b) => a[0] - b[0]);
  const go = spots[0][1]; if (go.x !== f.x || go.y !== f.y) { f.x = go.x; f.y = go.y; ev.push({ t: "move", id: f.id, x: f.x, y: f.y }); }
  const cells = bdHid(s, t, f) ? null : bdHitCells(h, f, t), late = s.round >= B.lateRound ? 1 : 0; // 拖太久會越來越重
  if (cells) f.intent = { k: h.k, cells, n: h.n ? Math.min(soft ? 1 : 9, h.n + (f.angry ? 1 : 0) + (f.minion ? 0 : late)) : 0, san: h.san ? h.san + (f.angry ? 1 : 0) : 0 };
  return who;
}
// 「真的嗎？」：牠把這壹招重想壹次。本來就有的不變：第壹次出招的手下留情、牠在氣頭上（mad）、安撫過、要生小的；這回合才惹牠生氣的，留到下回合
function bdRethink(s, f, ev) {
  const was = f.intent, angry = f.angry; f.intent = null; f.angry = !!f.mad; bdAim(s, f, { soft: s.planned === s.round, stay: !!(f.rooted || f.stay) }, ev); f.angry = angry; if (f.calmed) bdHush(f);
  if (was.spawn) f.intent = Object.assign(f.intent || { k: "spawn" }, { spawn: was.spawn });
}
// 牠們的下壹招。s.planned 記第壹次出招是哪壹回合
export function bdPlan(s, ev) {
  const B = bdB(), minions = () => bdFoes(s).filter(f => f.minion).length, first = !s.planned, shade = s.shade; if (first) s.planned = s.round || 1; if (shade) s.shade = null; // 影子只管壹次：這次挑完就不見
  for (const f of bdFoes(s)) {
    if (f.quiet) continue; f.calmed = false; f.thinned = false; f.intent = null; if (f.still) { f.still = false; continue; } const d = BD_FOES[f.foe], tr = d.trait || {}, up = bdUp(s); if (!up.length) return;
    const stay = f.stay = !!f.rooted; f.rooted = false; const t = bdAim(s, f, { soft: first, stay, shade }, ev), grow = tr.kind === "grow" && s.round % tr.every === 0;
    if (grow) { if (d.minion && minions() < B.minionMax) f.intent = Object.assign(f.intent || { k: "spawn" }, { spawn: d.minion }); else if (tr.n) { f.hp = Math.min(f.hpMax, f.hp + tr.n); ev.push({ t: "grow", id: f.id, n: tr.n }); } }
    if (tr.kind === "steal" && s.round % tr.every === 0) { const v = up.find(u => HAT_TRICKS.some(k => u.left[k] > 0)); if (v) { const k = HAT_TRICKS.find(x => v.left[x] > 0); v.left[k]--; ev.push({ t: "steal", id: f.id, from: v.id, k }); } }
    if (tr.kind === "mark" && !f.mark && s.round % tr.every === 1) { f.mark = { to: t.id, at: s.round + 2, san: tr.san }; ev.push({ t: "mark", id: f.id, to: t.id }); }
    f.mad = !!f.angry; f.angry = false;
  }
  if (shade) ev.push({ t: "shade", x: shade.x, y: shade.y, seen: ev.some(e => e.t === "lure") }); // seen：有沒有哪隻去看（牠愣住、被白布擋住就沒有），沒有也收掉，畫面會說壹聲
}
// 關不掉帽：回合結束，旁邊有要處理的那隻就自己推。壹個人的隊壹回合只推壹次，牠自己停不下來
function bdAuto(s, ev) {
  for (const p of s.players) for (const u of bdUp(s).filter(v => v.owner === p.id && v.hat && v.hat.auto)) { const f = bdMain(s).find(x => !x.gone && !x.quiet && bdDist(u, x) === 1 && !bdTooHigh(s, u, x)); if (!f) continue; ev.push({ t: "trick", k: "auto", id: u.id, to: f.id }); bdHurt(s, f, u.hat.auto, "auto", ev); break; }
}
// 我這回合做完了。大家（還在場的人）都按了才輪到牠們
export function bdEnd(s, who) {
  const p = bdPlayer(s, who), ev = []; if (!p || s.over || s.mode !== "turn") return { ok: false, why: BD_TEXT.why.later, ev };
  p.done = true; if (s.players.some(x => !x.done && !x.away)) return { ok: true, why: "", ev, wait: true };
  bdFoeTurn(s, ev); return { ok: true, why: "", ev };
}
function bdFoeTurn(s, ev) {
  const B = bdB(); bdDrop(s, ev);
  for (const f of bdFoes(s).slice()) {
    const it = f.intent; f.intent = null; if (f.gone || !it) { if (!f.gone && f.mark && f.mark.at <= s.round) bdMark(s, f, ev); continue; }
    if (it.cells) { ev.push({ t: "hit", id: f.id, k: it.k, cells: it.cells.map(c => [f.x + c[0], f.y + c[1]]) }); let back = null; for (const [dx, dy] of it.cells) { const o = bdAt(s, f.x + dx, f.y + dy); if (!o || o === f) continue; if (it.n) { const pan = o.guard === "knock"; bdHurt(s, o, it.n, it.k, ev); if (pan) back = o; } if (it.san && o.side === "us") bdSan(s, o.owner, it.san, ev, it.k); if (s.over) return; }
      if (back && !f.gone) { const dx = f.x - back.x, dy = f.y - back.y; ev.push({ t: "shove", id: back.id, to: f.id }); if (Math.abs(dx) >= Math.abs(dy)) bdSlide(s, f, Math.sign(dx), 0, ev); else bdSlide(s, f, 0, Math.sign(dy), ev); if (f.gone) continue; } } // 鐵鍋帽：打完整招才彈，不然招會跟著歪
    if (it.spawn) { const c = BD_DIRS.map(d => [f.x + d[0], f.y + d[1]]).find(([x, y]) => !bdBlocked(s, x, y) && !bdAt(s, x, y) && bdTile(s, x, y) !== "~" && Math.abs(bdHigh(s, x, y) - bdHigh(s, f.x, f.y)) < 2); if (c) { const id = "m" + s.round + f.id; s.units.push(bdFoeUnit(id, it.spawn, 1, c[0], c[1], { minion: true, hp: B.minionHp, hpMax: B.minionHp, mood: null })); ev.push({ t: "spawn", id, x: c[0], y: c[1] }); } }
    if (f.mark && f.mark.at <= s.round) bdMark(s, f, ev);
  }
  bdAuto(s, ev); bdSettle(s, ev); if (s.over || s.settled) return;
  for (const p of s.players) { const n = bdUp(s).filter(u => u.owner === p.id && u.color !== "dark" && !bdLit(s, u.x, u.y)).length; if (n) bdSan(s, p.id, Math.min(B.darkMax, n * B.darkSan), ev, "dark"); if (s.over) return; }
  if (!bdUp(s).length) { bdFail(s, bdWay(s, "push"), s.players[0].id, ev, "down"); return; }
  s.units.forEach(u => { u.moved = u.acted = u.bumped = u.softed = u.thumbed = u.guard = u.cheered = false; if (u.step) u.step = 0; if (u.went) u.went = false; if (u.pinned) u.pinned = false; if (u.dizzy) u.dizzy = false; }); s.rallyN = s.rallyHold || 0; s.rallyHold = 0; s.players.forEach(p => { p.done = false; });
  s.round++; if (s.round > s.max) { s.round = s.max; bdFail(s, bdWay(s, "push"), s.players[0].id, ev, "away"); return; }
  bdPlan(s, ev);
}
function bdMark(s, f, ev) { const t = bdGet(s, f.mark.to); if (t && !t.gone) { ev.push({ t: "ink", id: f.id, to: t.id }); bdSan(s, t.owner, f.mark.san, ev, "mark"); } f.mark = null; }
// 自己上樓：什麼時候都可以，東西照拿
export function bdLeave(s, who) { const ev = []; if (s.over) return { ok: false, why: BD_TEXT.why.over, ev }; const p = bdPlayer(s, who); if (!p || p.away) return { ok: false, why: BD_TEXT.why.none, ev }; p.away = true;
  if (s.players.every(x => x.away)) { bdOver(s, "left", "left", ev); return { ok: true, why: "", ev }; }
  s.units.filter(u => u.owner === who).forEach(u => { u.gone = true; s.things.filter(t => t.held === u.id).forEach(t => { t.held = null; t.x = u.x; t.y = u.y; ev.push({ t: "drop", id: u.id, thing: t.id }); }); ev.push({ t: "leave", id: u.id }); }); // 牠的佩佩壹起上樓，手上那樣留在地上
  if (s.mode === "turn" && s.players.every(x => x.away || x.done)) bdFoeTurn(s, ev); // 其他人早就按了結束：不用再等
  return { ok: true, why: "", ev };
}
// 走完以後再逛一下（翊文 12-23：「打完之前沒收集到的也能收集到」）：複製一份變回「牠安靜了、可以走」，原本那場不動（已經算好了）
//   只能走路、翻東西、傳東西：不能扶人（受傷的已經算了）、不能用道具。你蹲著也站起來，才走得動
export function bdRoam(s) {
  const c = bdCopy(s); c.over = null; c.mode = "walk"; c.settled = true; c.roam = true; c.goalAt = null; c.players.forEach(p => { p.bag = []; }); c.units.forEach(u => { u.moved = u.acted = u.bumped = false; if (u.side === "foe") { u.quiet = true; u.intent = null; } if (u.kind === "you") u.down = false; }); return c;
}
// 沒扶起來、打完還蹲著的佩佩（這幾隻才算受傷）
export const bdHurtKeys = s => s.units.filter(u => u.side === "us" && u.kind === "pepe" && u.down && !u.lent).map(u => ({ owner: u.owner, key: u.key }));
