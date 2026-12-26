// ================================================================
//  地下重造（決定 0207）：程式怎麼動壹隻隊員。純函式，只看不改（要做的事由叫的人去做）。
//  同壹份腦袋三個地方用：場景試走（tools/content/scene/scene_play.cjs）、多人模擬、旅客自己動（board_party.js）。改好壹次，三邊壹起變。
// ================================================================
import { NUM } from "../core/config.js";
import { isFind } from "./items.js";
import { bdAct, bdAt, bdBulk, bdCopy, bdCover, bdDanger, bdDist, bdEnd, bdFoes, bdGet, bdItems, bdLevers, bdLit, bdMachHit, bdReach, bdRows, bdSan, bdSlots, bdTalkChance, bdThing, bdTurnLook, bdUnder, bdUs } from "./board.js";
import { machIn } from "./machine.js";

// 現在這樣有多好：牠越不安穩越好、自己人不要站在會被打的地方；plan 另外加分
export function aiScore(s, plan, who) {
  const me = s.players.find(p => p.id === who) || s.players[0], you = s.units.find(u => u.kind === "you" && u.owner === me.id) || s.units[0];
  if (s.over === "win") return 1e4; if (s.over) return -1e4; if (s.settled) return 5e3;
  let v = 0; const foes = bdFoes(s), boss = foes.find(f => !f.minion && !f.extra) || foes[0], us = bdUs(s), dg = new Map(); bdDanger(s).forEach(d => { const k = d.x + "," + d.y; const o = dg.get(k) || [0, 0]; o[0] += d.n == null ? 1.5 : d.n; o[1] += d.san || 0; dg.set(k, o); });
  foes.forEach(f => { v -= f.hp * (f.minion ? 1.2 : 2.6) + 2; if (f.still) v += 6; });
  if (s.machine && !s.machine.used && s.mode === "turn" && s.round >= NUM.cellarBoard.machine.from) foes.forEach(f => { if (machIn(s.machine, f.x, f.y)) v += 3; }); // 機關還能用：牠在影子裡就有機會
  if (s.machine && s.machine.kind === "shelf" && s.mode === "turn") { const R = bdRows(s); foes.forEach(f => { if (R.has(f.x + "," + f.y)) v += 2.5; if (f.rooted) v += 2; }); } // 書架：牠站在會被連著壓到的地方
  foes.forEach(f => { if (bdUnder(s, f.x, f.y)) v += Math.min(f.hp, bdMachHit(s)) * (f.minion ? 1.2 : 2.6) + 3; }); // 拉了：等壹下會壓到牠，下回合也走不動
  if (s.mode === "turn") for (const u of us) if (!u.down && (me.npc ? ["cloth"] : ["cloth", "frame"]).includes(bdCover(s, u.x, u.y)) && foes.every(f => bdDist(u, f) > 1)) v += 2;
  for (const u of us) { if (u.down) { v -= 24; continue; } v += u.hp * 5; const d = dg.get(u.x + "," + u.y); if (d) { const n = u.guard ? 0 : Math.min(d[0], u.hp); v -= n * 6 + (n >= u.hp ? 16 : 0) + d[1] * 2; } if (s.mode === "turn" && u.color !== "dark" && !bdLit(s, u.x, u.y)) v -= 1.6; if (boss) v -= bdDist(u, boss) * (u.kind === "you" ? (plan === "talk" ? 2.2 : 0.2) : 0.5); }
  bdDanger(s).forEach(d => { const o = bdAt(s, d.x, d.y); if (o && o.side === "foe" && o.id !== d.by && !d.machine) v += 3 * (d.n || 1); });
  if (plan === "find" || plan === "mix") { const w = s.ways.find(x => x.kind === "find" && !x.shut), t = w && bdThing(s, w.need); if (t && !t.gone && boss) { const h = t.held && bdGet(s, t.held); v += h ? (h.down ? -20 : 34 - bdDist(h, boss) * 4) : -Math.min(...us.filter(u => !u.down).map(u => bdDist(u, t)).concat([9])) * 3; } }
  if ((plan === "talk" || plan === "mix") && boss && s.ways.some(w => w.kind === "talk" && !w.shut)) v += (boss.known ? 14 : 0) + (boss.heard || 0) * 40;
  if (me.crib && (plan === "talk" || plan === "mix") && boss && bdDist(you, boss) <= NUM.cellarBoard.talkRange) v += 8;
  return v + me.san * 0.8;
}
// 有兩樣道具按下去當場看不出好壞，要往後想壹步：
//   影子：假裝大家都按了結束，看牠們挑完招以後，跟沒有影子差多少（換幾種骰子取平均，不偷看真的那壹種）
//   多走幾步的：大家再走幾步，可以站得比現在好多少
function laterGain(s0, s1, plan, who) {
  let v = 0; for (let i = 1; i <= 3; i++) { const [a, b] = [s0, s1].map(z => { const d = bdCopy(z); d.rng = (d.rng + i * 7919) | 0; d.players.forEach(p => { p.done = p.id !== who; }); bdEnd(d, who); return aiScore(d, plan, who); }); v += b - a; } return v / 3;
}
function walkGain(s, plan, who) {
  let c = bdCopy(s), v = aiScore(c, plan, who); const v0 = v;
  for (const u of bdUs(s).filter(x => x.owner === who && !x.down)) { let top = null; const cu = bdGet(c, u.id); if (cu.moved) continue; for (const p of bdReach(c, cu)) { const d = bdCopy(c); if (!bdAct(d, who, u.id, { k: "walk", x: p.x, y: p.y }).ok) continue; const n = aiScore(d, plan, who); if (n > v) { v = n; top = d; } } if (top) c = top; }
  return v - v0;
}
// 最值得做的壹件事：[[隊員 id, 動作]…]（走過去＋做事）；沒有值得做的回 null。
//   o：{ who 誰的隊員, plan push｜find｜talk｜mix, noise 亂數多少（像普通玩家）, rnd, helper 旅客：不搶著收尾、不碰牠缺的東西, nopush 這場他反對推：推、撞都不做, nobag 不用他包包裡的道具, like 有人叫他做的事 { 動作: 多給幾分 } }
export function aiStep(s, o) {
  const { who, plan, noise = 0, rnd = () => 0.5, helper = false, nopush = false, nobag = false, like = null } = o, mine = u => u.owner === who, me = s.units.find(u => u.kind === "you" && mine(u)), pl = s.players.find(p => p.id === who);
  const b0 = aiScore(s, plan, who), jitter = () => (noise ? (rnd() - 0.5) * noise : 0); let best = null;
  const keep = (c, seq, bonus = 0) => { if (helper && (c.over || c.settled)) return; const v = aiScore(c, plan, who) + bonus + jitter(); if (!best || v > best.v) best = { v, seq }; };
  for (const u of bdUs(s).filter(mine)) {
    if (u.down) continue; const foes = bdFoes(s), pos = [null].concat(s.mode === "turn" && u.moved ? [] : bdReach(s, u));
    for (const p of pos) {
      if (helper && p && s.things.some(t => t.take && !t.held && !t.gone && t.x === p.x && t.y === p.y)) continue; // 牠缺的東西留給玩家撿
      let c = s; const seq = []; if (p) { c = bdCopy(s); const a = { k: "walk", x: p.x, y: p.y }; if (!bdAct(c, who, u.id, a).ok) continue; seq.push([u.id, a]); keep(c, seq); }
      const cu = bdGet(c, u.id); if (!cu || c.over) continue; const touch = foes.some(f => bdDist(cu, f) === 1), aid = !!(like && like.help) && c.units.some(v => v.side === "us" && v.down && !v.gone && bdDist(cu, v) === 1); // 走到牠旁邊才試近的動作，遠的動作只在原地和牠旁邊試（不然太慢）；有人叫他扶，才會走去蹲著的那隻旁邊試
      if (!helper && c.machine && (c.machine.kind !== "hang" || foes.some(f => machIn(c.machine, f.x, f.y)))) for (const [x, y, way] of bdLevers(c, cu).flatMap(p => (c.machine.kind === "shelf" ? [0, 1, 2, 3].map(k => [p[0], p[1], k]) : [p]))) { const a = { k: "machine", x, y, way }, d = bdCopy(c), r = bdAct(d, who, u.id, a); if (r.ok && (c.machine.kind === "hang" || (c.machine.kind === "deck" ? !!(bdTurnLook(c, u.id).gain || bdTurnLook(c, u.id).dizzy) : false) || r.ev.some(e => e.t === "hurt" && foes.some(f => f.id === e.id)))) keep(d, seq.concat([[u.id, a]])); } // 機關：影子裡有牠才拉、壓得到牠才推書架（真人看得到，不會用空的）；旅客不去用，留給玩家
      for (const k of bdSlots(cu).flatMap(x => (x === "hold" ? ["use", "give"] : x === "aid" ? ["help", "use", "give"] : x === "see" || x === "trait" ? [] : [x]))) {
        if (nopush && (k === "push" || k === "big" || k === "shove")) continue; if (p && !touch && !(k === "talk" && foes.some(f => bdDist(cu, f) === 2)) && !(k === "help" && aid)) continue; if ((k === "talk" || k === "look") && (plan === "push" || plan === "find")) continue; if (helper && (k === "talk" || k === "use")) continue; if (k === "use" && (plan === "push" || plan === "talk")) continue; if (k === "give" && plan !== "find" && plan !== "mix") continue;
        const tos = k === "use" || k === "rally" || k === "lamp" ? [undefined] : c.units.filter(v => !v.gone && (["give", "help", "cheer", "encore", "cap"].includes(k) ? v.side === "us" : v.side === "foe")).map(v => v.id);
        for (const to of tos) {
          const a = { k, to };
          if (k === "talk") { const f = bdGet(c, to), w = c.ways.find(x => x.kind === "talk"), ch = w ? bdTalkChance(c, who, f, w.skill) / 100 : 0, t = bdCopy(c); if (!w || !bdAct(t, who, u.id, a).ok) continue; const bad = bdCopy(c); bdSan(bad, who, 2, [], ""); const good = (f.heard || 0) + 1 >= 2 ? 400 : 44; const v = ch * good + (1 - ch) * (-14 - (f.bad || 0) * 16) + aiScore(c, plan, who) + jitter(); if (!best || v > best.v) best = { v, seq: seq.concat([[u.id, a]]) }; continue; }
          if (k === "ask") { let v = 0, n = 0; for (let i = 1; i <= 4; i++) { const d = bdCopy(c); d.rng = (d.rng + i * 7919) | 0; if (!bdAct(d, who, u.id, a).ok) break; v += aiScore(d, plan, who); n++; } if (n === 4 && (!best || v / 4 + jitter() > best.v)) best = { v: v / 4, seq: seq.concat([[u.id, a]]) }; continue; } // 不知道牠會改成什麼：換幾種骰子取平均，不偷看真的那壹種
          const d = bdCopy(c); if (!bdAct(d, who, u.id, a).ok) continue; keep(d, seq.concat([[u.id, a]]), (like && like[k] || 0) + (k === "cheer" || k === "encore" ? 7 : k === "rally" ? 5 : k === "seeds" ? 2 : 0));
        }
      }
    }
  }
  const bag = pl && !nobag ? pl.bag : []; // 道具（決定 0208）：只有你能用。水桶只丟在怪物腳下，小夜燈只放在暗處的隊友腳下
  if (me && bag.length && !me.down && !(s.mode === "turn" && me.acted && !bdBulk(s, who))) for (const p of [null].concat(s.mode === "turn" && me.moved ? [] : bdReach(s, me))) {
    let c = s; const seq = []; if (p) { c = bdCopy(s); const a = { k: "walk", x: p.x, y: p.y }; if (!bdAct(c, who, me.id, a).ok) continue; seq.push([me.id, a]); } if (c.over) continue;
    for (const item of bag) {
      if (isFind(item)) { // 收著的：影子只試牠們附近的格子，拉人的每壹隻、每壹格都試
        const q = bdItems(c, who, me.id).find(z => z.item === item); if (!q || !q.ok || s.mode !== "turn" && item !== "glove") continue; const foes = bdFoes(c), near = z => Math.min(...foes.map(f => bdDist(f, { x: z[0], y: z[1] })));
        const at = item === "glove" ? q.tos.flatMap(to => q.land.map(([x, y]) => ({ to, x, y }))) : item === "torch" ? q.cells.slice().sort((a, b) => near(a) - near(b)).slice(0, 5).map(([x, y]) => ({ x, y })) : [{}];
        for (const x of at) { const a = Object.assign({ k: "item", item }, x), d = bdCopy(c); if (!bdAct(d, who, me.id, a).ok) continue; keep(d, seq.concat([[me.id, a]]), item === "torch" ? laterGain(c, d, plan, who) : item === "bell" ? walkGain(d, plan, who) - walkGain(c, plan, who) : 0); }
        continue;
      }
      const at = item === "bucket" ? bdFoes(c).map(f => ({ x: f.x, y: f.y })) : item === "nightlight" ? bdUs(c).filter(v => !bdLit(c, v.x, v.y)).map(v => ({ x: v.x, y: v.y })) : item === "crib" ? [{}] : bdUs(c).map(v => ({ to: v.id }));
      for (const x of at) { const a = Object.assign({ k: "item", item }, x), d = bdCopy(c); if (bdAct(d, who, me.id, a).ok) keep(d, seq.concat([[me.id, a]])); }
    }
  }
  if (!best || best.v <= b0 + 0.01 + noise / 4) return null;
  return best.seq;
}
