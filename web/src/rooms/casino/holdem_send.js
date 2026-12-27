// ================================================================
//  德州送動作的帳（12-25）：同壹時間只有壹筆在送，回答可能很晚才到、也可能壹直不到。純函式：只改傳進來的 st（ui_casino_holdem.js 的 H），不碰畫面、不叫伺服器。
//    startSend(st, at)      開始送：鈕先鎖著。at 是「第幾手.第幾個動作」，坐下、開桌的沒有。回傳這筆的憑據 job
//    sendPassed(st, v)      伺服器推來的新畫面已經往下打了：不等那個回答，可以解鎖（重複的動作伺服器會擋：shared/casino/holdem.js 的 casHAct）
//    sendBack(st, job)      回答到了，要怎麼處理："" 照常；"late" 已經不等它了，只收畫面，不能動到新的那筆；"gone" 離桌或換桌了，整個不理
//    unsentOf(v, at, a, 在哪頁, r)   沒做成、還是同壹次輪到我：留在原地的那句話。沒有回答才寫「沒送出去」，伺服器不准的寫原因
//  測試 test/web/holdem_send.test.cjs。
// ================================================================
import { notSent, turnSpot } from "./holdem_hints.js";

// 做記號：真的做成了才說。拒絕、桌子收了、桌上往下打了、重複送的都不說
export const inkSetSay = (r, hands) => (r && r.ok !== false && !r.gone && !r.stale && !r.again ? `做好了。${hands} 手內別人拿到這張，你看得出來。` : "");

export function startSend(st, at) { st.busy = true; st.sending = at ? "yes" : ""; st.job = { pid: st.pid, at: at || "" }; return st.job; }
export function endSend(st) { st.busy = false; st.sending = ""; st.job = null; }
export function sendPassed(st, v) {
  if (!st.job) return false;
  const spot = turnSpot(v);
  return spot ? spot !== st.job.at : !!st.job.at && !!v.at && v.at !== st.job.at;
}
export function sendBack(st, job) {
  if (st.pid !== job.pid) return "gone";
  if (st.job !== job) return "late";
  endSend(st); return "";
}
export function unsentOf(v, at, a, mode, r) {
  if ((r && r.ok !== false) || !at || turnSpot(v) !== at) return null;
  return { at, text: r ? r.reason || "這個動作現在不能做。" : notSent(v, a, mode) };
}
