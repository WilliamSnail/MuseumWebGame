// ================================================================
//  賽馬的「好了」鈕（決定 0306）：大家都按好了就提早往下走。往下走由伺服器決定，這裡只管鈕長什麼樣、按下去算不算。
//  r＝{ stepAt 換到這一步的時間, locked 換步後還沒解開, tapAt 上一下點在什麼時候（沒算的也記）, sureAt 沒押的人按第一下的時間, want 送出去還沒回來的那一下, seen 伺服器說我按了沒, cut 提早開跑的那一場 }
// ================================================================
import { h } from "../../core/ui_dom.js";

export const SURE_MS = 3000, STILL_MS = 700, STEP_SKIP_MS = 1000, CUT_MS = 1500;
const keyOf = v => `${v.race} ${v.step}`;
export const readyNew = () => ({ key: null, stepAt: 0, locked: false, tapAt: -Infinity, sureAt: 0, want: null, seen: null, cut: null });
// 換步：第一下作廢，擋到「過了一秒而且停手 0.7 秒」（一路連點過來的，點多久都不算）。押那步離結束還早就變成開跑＝大家按好了
export function readyTake(r, was, v, mine, now) {
  if (v) {
    if (r.key !== keyOf(v)) { r.locked = r.key !== null; r.stepAt = now; r.key = keyOf(v); r.sureAt = 0; r.want = null; }
    if (was && was.race === v.race && was.step === "bet" && v.step === "run" && was.until - now > CUT_MS) r.cut = v.race;
  }
  if (mine && v) r.seen = { key: keyOf(v), on: !!mine.ready };
}
export const readyOn = (r, v) => (r.want !== null ? r.want : !!(r.seen && r.seen.key === keyOf(v) && r.seen.on && v.ready && v.ready.n > 0));
export const readySure = (r, v, betCount, now) => v.step === "bet" && !betCount && !!r.sureAt && now - r.sureAt < SURE_MS;
// 按下去該做什麼：ignore 不理、sure 先問一次、on 送「好了」、off 取消
export function readyPress(r, v, betCount, now) {
  const rested = now - r.tapAt >= STILL_MS;
  r.tapAt = now; // 被擋掉的那一下也算還在點
  if (r.locked) { if (now - r.stepAt < STEP_SKIP_MS || !rested) return "ignore"; r.locked = false; }
  if (readyOn(r, v)) return "off";
  if (v.step !== "bet" || betCount) return "on";
  if (!readySure(r, v, betCount, now)) return "sure";
  return rested ? "on" : "ignore";
}
// 只剩我還沒按
export const readyWaiting = (r, v) => !!v.ready && v.ready.of > 1 && v.ready.n === v.ready.of - 1 && !readyOn(r, v) && (v.step === "cheer" || (v.step === "bet" && !!v.odds));
// 標題那行要講的話。空字串＝照原本的
export function readySay(r, v, betCount, now) {
  if (readySure(r, v, betCount, now)) return "沒押，再按壹次才算";
  const c = v.ready;
  if (readyWaiting(r, v)) return "大家在等你";
  if (!c || !readyOn(r, v)) return "";
  const rest = r.want === true ? c.of - c.n - 1 : c.of - Math.max(c.n, 1); // 剛按下去、人數還沒把自己算進去
  return rest > 0 ? `還差 ${rest} 人，再按取消` : "";
}
const face = (cls, title, sub, press, more) => h("button", Object.assign({ type: "button", class: "race-ready" + (cls ? " " + cls : ""), onClick: press }, more), h("b", null, title), h("small", null, sub));
export function readyBtn(r, v, betCount, now, press) {
  if (readySure(r, v, betCount, now)) return face("sure", "沒押", "確定？", press);
  const c = v.ready || { n: 0, of: 1 }, on = readyOn(r, v);
  return face(on ? "on" : readyWaiting(r, v) ? "call" : "", "好了", c.of > 1 ? `${c.n}／${c.of}` : "不等了", press, { "aria-pressed": String(on) });
}
export const countBtn = sec => face("count", `${sec} 秒`, "開跑", null, { disabled: true });
// 頭像上的記號：按了打勾、還沒按的館友空心圈；旅客、只有自己一個人不放
export function readyMark(w, humans, on) {
  if (w.npc || humans < 2) return null;
  return on ? h("i", { class: "race-tick", role: "img", "aria-label": "好了" }, "✓") : h("i", { class: "race-ring", "aria-hidden": "true" });
}
