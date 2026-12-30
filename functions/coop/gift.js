// ================================================================
//  限時活動「壹起下去」的籌碼：伺服器自己查那壹隊的紀錄，不聽畫面說的（決定 0236）
//    giftEvent(誰, 場次編號)  這壹場是活動裡出發、兩個以上真人走完、而且有你：回那場活動；不是回 null。給不給過了看錢包（shared/casino/find.js 的 casCoopGift）
//    seaDay(誰, 場次編號, 場景, 今天)  昨天出發、過了早上五點才走完的：海底撈要照哪壹天找場景。查得到紀錄才回那壹天，不是回 null（照今天）
//    dropRun(隊伍)            收掉走完的那壹場。活動裡走完的，先把編號留在 /boardGift/{uid}，隊長先按「再下去」、隊伍散了，斷線的人回來也領得到
//  /boardGift/{uid} 只有這裡讀寫，資料庫規則沒有開（預設誰都不行）。壹個人壹筆，下壹場蓋掉
// ================================================================
import { bpDay, bpDone, bpEvent, bpSeaDay } from "../shared/cellar/board_party.js";
import { EVENT_WEEKS } from "../shared/events_data.js";
import { eventsFromWeeks } from "../shared/story/events.js";
import { rtdb } from "./party.js";
import { trialScene } from "./scenes.js";

export const runRef = pid => rtdb().ref(`boardRun/${pid}`);
const runOf = v => { try { return v && v.j ? JSON.parse(v.j) : null; } catch (e) { return null; } };
const eventOf = id => bpEvent(eventsFromWeeks(EVENT_WEEKS), String(id), ["coopBoost"]); // 看出發的時間，編號裡就有（伺服器寫的）
const doneOf = run => { const l = run && !trialScene(run.scene) ? bpDone(run) : []; return l.length > 1 ? l : []; }; // 試煉不算走完壹層

export async function dropRun(pid) {
  try {
    const run = runOf((await runRef(pid).get()).val()), l = run && eventOf(run.id) ? doneOf(run) : [];
    if (l.length) await rtdb().ref().update(Object.fromEntries(l.map(uid => [`boardGift/${uid}`, run.id])));
  } catch (e) { console.error("壹起下地下：活動的紀錄留不下來", pid, e); }
  await runRef(pid).remove().catch(() => {});
}
const okId = id => typeof id === "string" && /^[0-9A-Za-z]{8,40}:\d{13}$/.test(id);
export async function seaDay(uid, id, scene, today) {
  if (!okId(id) || bpDay(id) === today) return null; // 今天出發的不用查
  return bpSeaDay(runOf((await runRef(id.split(":")[0]).get()).val()), id, uid, scene, today);
}
export async function giftEvent(uid, id) {
  if (!okId(id)) return null; const ev = eventOf(id); if (!ev) return null;
  const run = runOf((await runRef(id.split(":")[0]).get()).val()); if (run && run.id === id) return doneOf(run).includes(uid) ? ev : null;
  return (await rtdb().ref(`boardGift/${uid}`).get()).val() === id ? ev : null;
}
