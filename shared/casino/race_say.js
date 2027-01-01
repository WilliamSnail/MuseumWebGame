// ================================================================
//  佩佩賽跑的旅客什麼時候說話、說哪一句（決定 0265）。純函式：只改傳進來的 state（race_room.js 的那一份），規則和錢都不碰。
//  台詞：旅客自己的 casino.race，沒寫用 race_lines.js（照打法）。接話：casino.reply。機率和句數：NUM.casino.race.say。
//  一場：開跑前最多 pre 句（押的時間留 betKeep 句）、跑的時候最多 run 句、全部最多 cap 句；同一句一場只說一次。亂數用祕密種子，不動到決定結果的那一串。
//  四位常客在的時候先輪到他們（機率乘 boost、跑的時候排前面）。跑的時候每壹段最多挑壹句閒話，沒事可說就有人喊加油，才不會冷場。
//  跑的時候的話只照抽出來的那幾拍寫（分段抽，決定 0268），還沒抽的看不出來；at 是第幾拍才冒。
// ================================================================
import { casRaceDate, casRaceHorses } from "./race.js";
import { NUM } from "../core/config.js";
import { mulberry32, secretSeed } from "../core/logic_base.js";
import { casCatchOk, npcCasFresh, npcCasStyle } from "./npc.js";
import { npcReplyCands } from "./npc_reply.js";
import { RACE_LINES } from "./race_lines.js";
import { casRaceLand, casRaceLane } from "./race_odds.js";

export const RACE_SAY_KINDS = ["sit", "look", "cheer", "throw", "bet", "start", "lead", "back", "trip", "slip", "soft", "close", "win", "lose", "other", "leave"];
// 跑的時候丟東西的場合（決定 0268）：丟的旅客說的、自己挺的那隻被丟到時說的。可以不寫，沒寫就用右邊那一格
export const RACE_SAY_BACK = { tosspillow: "throw", tossbanana: "throw", gotpillow: "soft", gotbanana: "slip" };
export const RACE_SAY_LIVE = Object.keys(RACE_SAY_BACK);
// 押兩隻的那一場改說這幾格（只有四位常客有寫）：押的時候、中了、順序反了、只中一隻；沒寫的照後面那一格
export const RACE_SAY_TWO = { bet2: "bet", win2: "win", swap: "lose", half: "lose" };
const RACE_RUN_KINDS = ["start", "lead", "back", "trip", "slip", "soft", "close", ...RACE_SAY_LIVE], RACE_POST_KINDS = ["win", "lose", "other", "win2", "swap", "half"], RACE_RECENT = 80, RACE_TAGGED = 0.6;
// 台詞的格子可以加條件，寫成「格子@條件」：那個條件成立才挑得到。條件：
//   wax 剛打蠟｜dry 沒打蠟｜long 最長的跑道｜short 最短的跑道｜sleepy 有佩佩想睡｜mine-sleepy 我挺的那隻想睡｜mine-good 我挺的那隻狀態很好｜with:旅客id 那位也在跑道邊
export const RACE_SAY_TAG = /^(wax|dry|long|short|sleepy|mine-sleepy|mine-good|with:[a-z0-9-]+)$/;
export function casRaceSayTags(state, id) {
  const c = state.cond || {}, form = c.form || [], S = NUM.casino.race.see, uid = "npc:" + id;
  const mine = (state.bets || []).find(x => x.uid === uid) || (state.votes || {})[uid], horses = mine ? casRaceHorses(mine) : []; // 猜兩隻的注兩隻都算自己的
  return [c.wax ? "wax" : "dry", c.L >= S.longL && "long", c.L <= S.shortL && "short", form.includes(2) && "sleepy",
    horses.some(p => form[p] === 2) && "mine-sleepy", horses.some(p => form[p] === 0) && "mine-good", ...Object.keys(state.npcs || {}).filter(x => x !== id).map(x => "with:" + x)].filter(Boolean);
}
const raceSayPart = kind => (RACE_RUN_KINDS.includes(kind) ? "run" : RACE_POST_KINDS.includes(kind) ? "post" : "pre");
const raceSayWho = (ctx, id) => (ctx.npcList || []).find(n => n && n.id === id) || null;
const raceSayDice = (state, ctx, tag) => mulberry32(secretSeed(`${ctx.secret || ""}|${state.race}|${tag}`, casRaceDate(state.start)))();
const raceSayStr = a => (Array.isArray(a) ? a.filter(x => typeof x === "string" && x.trim()) : []);
// 四位常客
export const CAS_RACE_REGULARS = ["v-jie", "v-wei", "v-bin", "v-weima"];
// 跑的時候的名額裡，替「丟東西」和「很接近」各留一句；名次出來那一段，沒用到的才放給別的
const RACE_KEPT = [RACE_SAY_LIVE, ["close"]];
// 畫面每 3 秒才冒得出一句、遲到太久就丟掉：跑的時候兩句至少隔這麼多拍，擠不下的不說，才不會講到過去的事。
// 「很接近」和丟東西那幾句不受限（它們只有那一下能說）；別的句子要讓開它們
const RACE_GAP = 4, RACE_NOW = ["close", ...RACE_SAY_LIVE];
const raceSayBusy = (state, kind, at) => at !== null && !RACE_NOW.includes(kind) && state.say.some(y => y.part === "run" && Math.abs(y.at - at) < RACE_GAP);
// at 不是 null＝跑的時候冒的（跑的時候喊的加油也算跑的名額）
function raceSayRoom(state, kind, at = null) {
  const C = NUM.casino.race.say, part = at === null ? raceSayPart(kind) : "run", used = state.say.filter(y => y.part === part);
  const kept = part !== "run" || (state.run && state.run.order) ? 0 : RACE_KEPT.filter(g => !g.includes(kind) && !used.some(y => g.includes(y.kind))).length;
  const bet = part === "pre" && !state.frozen ? C.betKeep : 0; // 押的時間最安靜，先留給它
  return state.say.filter(y => y.part !== "yell").length < C.cap && (part === "post" || used.length < C[part] - kept - bet);
}
// 放一句進去。pool 裡這一場說過的不挑
// tagged：合現在場況的那幾句；有沒說過的就常常先挑它。最近說過什麼全場共用一份（照打法的通用句好幾位都會說）
function raceSayPut(state, ctx, id, kind, pool, at, tagged = []) {
  const said = state.say.filter(y => y.part !== "yell").map(y => y.text), recent = state.recent._all || (state.recent._all = []);
  const ok = x => !said.includes(x) && casCatchOk(x, said), hot = tagged.filter(x => ok(x) && !recent.includes(x));
  const list = hot.length && raceSayDice(state, ctx, `${id}|${kind}|tag`) < RACE_TAGGED ? hot : pool.concat(tagged).filter(ok);
  if (!list.length || !raceSayRoom(state, kind, at) || raceSayBusy(state, kind, at)) return null;
  const text = npcCasFresh(list, recent, raceSayDice(state, ctx, `${id}|${kind}|line`));
  state.say.push({ n: ++state.sayN, uid: "npc:" + id, text, at, part: at === null ? raceSayPart(kind) : "run", kind });
  recent.push(text); if (recent.length > RACE_RECENT) recent.splice(0, recent.length - RACE_RECENT);
  return text;
}
// 這位在這種時候想說一句（照機率）。說了以後，跑道邊聽得懂的人回一句
export function casRaceSay(state, ctx, id, kind, at = null) {
  const n = raceSayWho(ctx, id), C = NUM.casino.race.say;
  if (!n || !raceSayRoom(state, kind, at) || raceSayDice(state, ctx, `${id}|${kind}|p`) * 100 >= C.p[RACE_SAY_TWO[kind] || kind] * (CAS_RACE_REGULARS.includes(id) ? C.boost : 1)) return false;
  const mine = (n.casino && n.casino.race) || {}, style = RACE_LINES[npcCasStyle(n)] || RACE_LINES.basic;
  const key = raceSayStr(mine[kind]).length || raceSayStr(style[kind]).length ? kind : RACE_SAY_BACK[kind] || RACE_SAY_TWO[kind] || kind, from = raceSayStr(mine[key]).length ? mine : style;
  const tagged = casRaceSayTags(state, id).flatMap(tag => raceSayStr(from[`${key}@${tag}`]));
  const text = raceSayPut(state, ctx, id, kind, raceSayStr(from[key]), at, tagged);
  if (!text) return false;
  // 接話：最多接 C.depth 層（他講、你回、他再回）。排在下一個空拍；跑完了才排得到的就不接
  for (let d = 0, last = id, line = text, next = at; d < C.depth; d++) {
    const can = npcReplyCands(Object.keys(state.npcs).filter(x => x !== last).map(x => ({ npc: { id: x } })), last, line, ctx.npcList);
    next = next === null ? null : next + RACE_GAP;
    if (!can.length || (next !== null && state.run && next >= state.run.beats.length)) break;
    const [who, say] = can[Math.floor(raceSayDice(state, ctx, `${id}|${kind}|re${d}`) * can.length)];
    line = raceSayPut(state, ctx, who.npc.id, kind, say, next);
    if (!line) break;
    last = who.npc.id;
  }
  return true;
}
// 抽出一段以後：那一段（第 from 拍起）跑的時候的話。每位看自己挺的那一隻（押的，沒押看加油的）
export function casRaceSayRun(state, ctx, from = 0) {
  const run = state.run, L = state.cond.L, lanes = [0, 1, 2, 3, 4].map(p => casRaceLane(state.things, p)), used = [0, 0, 0, 0, 0], at = [];
  const pos = [0, 1, 2, 3, 4].map(p => (state.up === p ? NUM.casino.race.cheerPlus : 0));
  let finish = Infinity;
  run.beats.forEach((row, b) => {
    const hit = [0, 0, 0, 0, 0], got = [0, 0, 0, 0, 0]; // hit＝踩到擺好的；got＝跑的時候被丟到
    for (let p = 0; p < 5; p++) {
      if (pos[p] >= L) continue;
      for (const t of state.things) if (t.p === p && t.beat === b) { [pos[p], used[p]] = casRaceLand(pos[p], t.d, lanes[p], used[p]); got[p] = t.d; }
      const was = used[p];
      [pos[p], used[p]] = casRaceLand(pos[p], row[p], lanes[p], used[p]);
      lanes[p].forEach((t, i) => { if ((used[p] ^ was) >> i & 1) hit[p] = t.d; });
      if (pos[p] >= L && finish === Infinity) finish = b;
    }
    at.push({ pos: pos.slice(), hit, got, row });
  });
  const picks = []; // [優先順序, 第幾拍, 誰, 哪一格]
  for (const id of Object.keys(state.npcs)) {
    const uid = "npc:" + id, mine = state.bets.find(x => x.uid === uid) || state.votes[uid];
    if (!mine) continue;
    const horses = casRaceHorses(mine), any = fn => horses.some(fn), first = (pri, kind, fn) => { const b = at.findIndex((x, i) => i >= from && fn(x, i)); if (b >= 0) picks.push([pri, b, id, kind]); };
    const others = (x, p) => x.pos.filter((_, i) => i !== p);
    first(0, "gotbanana", x => any(p => x.got[p] < 0));
    first(1, "gotpillow", x => any(p => x.got[p] > 0));
    first(0, "slip", x => any(p => x.hit[p] < 0));
    first(1, "soft", x => any(p => x.hit[p] > 0));
    first(3, "lead", (x, b) => b < finish && any(p => x.pos[p] >= L / 2 && x.pos[p] > Math.max(...others(x, p))));
    first(3, "back", (x, b) => Math.max(...x.pos) >= L / 2 && b < finish && any(p => x.pos[p] < Math.min(...others(x, p))));
    first(4, "trip", x => any(p => x.row[p] === 0 && x.pos[p] < L));
    if (!from) picks.push([5, 0, id, "start"]);
    if (run.order && run.close) picks.push([2, Math.max(finish, from), id, "close"]); // 全部到了才知道很不很接近
  }
  // 要緊的（踩到、很接近）都說；別的壹段挑壹句，常客和這場講得少的排前面。挑完照拍子排（畫面照 n 的順序冒）
  const spoke = id => state.say.filter(y => y.uid === "npc:" + id).length - (CAS_RACE_REGULARS.includes(id) ? 2 : 0);
  const order = picks.map(x => [x, (x[0] <= 2 ? x[0] : 3 + spoke(x[2])) + raceSayDice(state, ctx, `${x[2]}|${x[3]}|${from}|order`)]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
  const before = state.say.length, seen = state.say.filter(y => y.part === "run").map(y => y.uid + "|" + y.kind);
  for (const [pri, b, id, kind] of order) if (!seen.includes("npc:" + id + "|" + kind) && (pri <= 2 || state.say.length === before) && casRaceSay(state, ctx, id, kind, b)) seen.push("npc:" + id + "|" + kind);
  // 這壹段沒人開口：自己那隻還在跑的人喊壹聲
  const mid = Math.min(from + 2, at.length - 1);
  if (state.say.length === before && mid >= from && mid < finish) {
    const idle = Object.keys(state.npcs).map(id => [id, spoke(id) + raceSayDice(state, ctx, `${id}|${from}|idle`)]).sort((a, b) => a[1] - b[1]);
    for (const [id] of idle) if (casRaceSay(state, ctx, id, "cheer", mid)) break;
  }
  const added = state.say.splice(before).sort((a, b) => a.at - b.at);
  added.forEach((y, i) => { y.n = state.sayN - added.length + 1 + i; });
  state.say.push(...added);
}
// 押兩隻的分開說：中了、兩隻都進前二但順序反了、只中一隻；都沒中跟平常一樣
function raceSayEndKind(row, net, order) {
  if (!row || row.q === undefined) return net > 0 ? "win" : "lose";
  if (net > 0) return "win2";
  const got = [row.p, row.q].filter(x => x === order[0] || x === order[1]).length;
  return got === 2 ? "swap" : got === 1 ? "half" : "lose";
}
// 結算以後：旅客自己押的輸贏；有館友贏很多，旁邊的人說一句
export function casRaceSayEnd(state, ctx, rows) {
  const net = {};
  for (const r of rows) net[r.uid] = (net[r.uid] || 0) + r.pay - r.amt;
  const big = rows.some(r => !r.npc && net[r.uid] >= NUM.casino.race.say.otherMin);
  for (const id of Object.keys(state.npcs)) {
    const n = net["npc:" + id];
    if (n !== undefined) casRaceSay(state, ctx, id, raceSayEndKind(rows.find(r => r.uid === "npc:" + id), n, state.run.order));
    if (big && !(n > 0)) casRaceSay(state, ctx, id, "other");
  }
}
