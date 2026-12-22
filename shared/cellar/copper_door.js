// 銅門：一週開一次（規劃 docs/規劃/玩法/星盤鎖和銅門規劃.md）。純規則，只改傳進來的 P；存檔在 P.cellar.lock（ring_lock.js）。
// 三張紙片各一題，答案是 0～9，從遊戲資料算出來，所以數值改了答案會自己跟著變。同一週大家的題目一樣。
// 這週的門開過之後，再湊三張可以補開以前沒開的（從最早的開始，只算 DOOR_WEEKS 有寫的週）；補開只給東西，不給靈感。
import { CELLAR } from "./text.js";
import { DOOR_POOL, DOOR_WEEKS } from "./lock_text.js";
import { ensureLock } from "./ring_lock.js";
import { NUM, PEPE_PARTS, PILLOW_PARTS, SKILLS, UPGRADES } from "../core/config.js";
import { DAY_START_HOUR, hashStr, isFree, mulberry32, todayStr } from "../core/logic_base.js";
import { JOBS } from "../core/systems_text.js";
import { ROOM_BADGES } from "../social/room_badges.js";

const doorOpts = (parts, name) => parts.find(p => p.name === name).options.length;
// 12-22（決定 0207）：拿掉問「壹層幾間、壹隊幾人、試煉幾間」的四題，地下重造後那些數字會變、也數不到了。
// 題目是草稿。不問結局、隱藏的東西、禁書、理智歸零會怎樣（界線第一節第 6 條）；也不問心情、姿勢、顏色、帽子有幾種：有的要解鎖才看得到，數不到
export const DOOR_QS = [
  { id: "floors", text: "你們那邊，樓梯下面有幾層？", n: () => CELLAR.length },
  { id: "jobs", text: "來你們那邊的人，分成幾種職業？", n: () => JOBS.length },
  { id: "mini", text: "同壹個小遊戲，壹天做幾次就沒有靈感了？", n: () => NUM.miniPerDay },
  { id: "dawn", text: "你們幾點才算新的壹天？", n: () => DAY_START_HOUR },
  { id: "bg", text: "背景有幾種可以選？", n: () => doorOpts(PEPE_PARTS, "背景") },
  { id: "size", text: "抱枕有幾種大小？", n: () => doorOpts(PILLOW_PARTS, "尺寸") },
  { id: "pillow", text: "做壹個抱枕，要花幾點靈感？", n: () => NUM.costPillow },
  { id: "upgrades", text: "工坊升級壹共有幾種？", n: () => UPGRADES.length },
  { id: "badges", text: "廳徽章壹共有幾枚？", n: () => ROOM_BADGES.length },
  { id: "quirk", text: "壹個怪癖，放著不管幾天會好？", n: () => NUM.quirkDays },
  { id: "fusion", text: "融合室壹天能融幾次？", n: () => NUM.fusionPerDay },
  { id: "skills", text: "來你們那邊的人，會的技能有幾種？", n: () => SKILLS.length },
  { id: "dials", text: "樓梯口的星盤，壹天能試幾次？", n: () => NUM.lockDoor.tries },
  { id: "stuff", text: "抱枕的材質，比填充多幾種？", n: () => doorOpts(PILLOW_PARTS, "材質") - doorOpts(PILLOW_PARTS, "填充") },
  { id: "jobs_size", text: "職業比抱枕的大小多幾種？", n: () => JOBS.length - doorOpts(PILLOW_PARTS, "尺寸") },
  { id: "badge_jobs", text: "廳徽章比職業多幾枚？", n: () => ROOM_BADGES.length - JOBS.length },
  { id: "up_floor", text: "工坊升級的種類，比樓梯下面的層數多幾種？", n: () => UPGRADES.length - CELLAR.length },
];
// 那一週的三題。有寫就照寫的（只寫 id，或 { id, text } 換成那一週的說法）；沒有寫就照週抽，三題的答案不一樣
export function doorQuestions(week) {
  const set = DOOR_WEEKS[week] && DOOR_WEEKS[week].qs;
  if (set) return set.map(x => { const q = DOOR_QS.find(d => d.id === (x.id || x)); return x.text ? { id: q.id, text: x.text, n: q.n } : q; });
  const rng = mulberry32(hashStr(`door:${week}`)), left = DOOR_QS.slice(), out = [];
  while (out.length < 3 && left.length) {
    const q = left.splice(Math.floor(rng() * left.length), 1)[0];
    if (!out.some(o => o.n() === q.n())) out.push(q);
  }
  return out;
}
export function doorItem(week) {
  const set = DOOR_WEEKS[week] && DOOR_WEEKS[week].item;
  return set || DOOR_POOL[(+String(week).slice(-2) || 0) % DOOR_POOL.length];
}
// 現在可以開哪一扇：這週的；開過了就是最早一扇沒開的；都開了回 null
export function doorTarget(P, date = todayStr()) {
  const L = ensureLock(P, date);
  if (!L.doors[L.week]) return { week: L.week, makeup: false };
  const old = Object.keys(DOOR_WEEKS).filter(w => w < L.week && !L.doors[w]).sort()[0];
  return old ? { week: old, makeup: true } : null;
}
// 給畫面看的：只有拿到的紙片看得到題目，不含答案
export function doorView(P, date = todayStr()) {
  const L = ensureLock(P, date), t = doorTarget(P, date), need = NUM.lockDoor.papers, have = Math.min(need, L.papers - L.used);
  const left = Math.max(0, NUM.lockDoor.tries - (L.doorDate === date ? L.doorTries : 0));
  return { target: t, have, need, left, ready: !!t && have >= need && left > 0,
    notes: t ? doorQuestions(t.week).map((q, i) => i < have ? { dial: i, id: q.id, text: q.text } : { dial: i, id: null, text: null }) : [],
    opened: Object.keys(L.doors).sort().map(w => ({ week: w, item: doorItem(w), left: L.doors[w].left })) };
}
// 轉開：digits 是三個 0～9。錯了回 right：轉對幾個（不說是哪幾個）
export function tryDoor(P, digits, date = todayStr()) {
  const L = ensureLock(P, date), v = doorView(P, date);
  if (!v.target) return { ok: false, reason: "done" };
  if (v.have < v.need) return { ok: false, reason: "papers" };
  if (!v.left) return { ok: false, reason: "tries" };
  if (!Array.isArray(digits) || digits.length !== v.need || !digits.every(d => Number.isInteger(d) && d >= 0 && d <= 9)) return { ok: false, reason: "digits" };
  if (L.doorDate !== date) { L.doorDate = date; L.doorTries = 0; }
  const right = doorQuestions(v.target.week).filter((q, i) => q.n() === digits[i]).length;
  if (right < v.need) { L.doorTries++; return { ok: false, reason: "wrong", right, left: NUM.lockDoor.tries - L.doorTries }; }
  L.used += v.need; L.doorTries = 0;
  L.doors[v.target.week] = { left: null };
  const insp = v.target.makeup || isFree(P) ? 0 : NUM.lockDoor.door;
  P.insp += insp;
  return { ok: true, week: v.target.week, makeup: v.target.makeup, insp, item: doorItem(v.target.week) };
}
// 開門之後，選一樣留在門裡。一扇門只能選一次
export function leaveInDoor(P, week, i, date = todayStr()) {
  const d = ensureLock(P, date).doors[week], leave = doorItem(week).leave || [];
  if (!d || d.left != null || !leave[i]) return false;
  d.left = i;
  return true;
}
