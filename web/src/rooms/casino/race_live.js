// ================================================================
//  賽馬跑的時候畫面上那壹行短字：換領先、上坡超車、彎道追上、過橋。字在 shared/casino/text.js 的 CAS_RACE_LIVE（文字由延伸劇情世界寫）。race_3d.js 用
//    makeCheers(賽道, 第幾場).say(第幾秒, 五隻各在第幾格)  回壹句或空的。壹句留 SHOW 秒，兩句至少隔 GAP 秒；開頭和最後 LAST 格不說（有「跑！」和衝線）
//    surgeLine(喊的人的名字, 哪壹隻, 最多幾個字)  有人喊到牠衝壹下的那句；名字放不下就不寫名字，不切成像別人的名字
//  只看已經演出來的位置，不會先說出還沒發生的事
// ================================================================
import { CAS_RACE_LIVE } from "../../../../shared/casino/text.js";

export const surgeLine = (names, horse, max = 99) => { const s = `${horse}衝了壹下！`, who = names.filter(Boolean); return [who.slice(0, 2).join("、") + (who.length > 2 ? `等 ${who.length} 人` : ""), who.length > 1 ? `${who[0]}等 ${who.length} 人` : ""].filter(Boolean).map(w => `${w}喊得好，${s}`).find(t => [...t].length <= max) || s; };

const SHOW = 1.8, GAP = 4, STEP = 0.5, LAST = 6;
export function makeCheers(track, race) {
  const { L, cells } = track, bridges = (track.crossings || []).map(c => c.over); let was = null, wasT = 0, text = "", at = -9, n = 0, lead = null; const told = new Set();
  const rank = xs => [0, 1, 2, 3, 4].sort((a, b) => xs[b] - xs[a] || a - b), cell = x => cells[Math.max(0, Math.min(L - 1, Math.floor(x)))];
  function look(xs) {
    const now = rank(xs), top = now[0], front = xs[top]; if (front > L - LAST || front < 4) { lead = top; return null; }
    if (lead == null) lead = top; if (top !== lead && xs[top] - xs[lead] >= 1) { lead = top; return "swap"; } // 真的超過壹格才算，不然兩隻並排會壹直說
    const old = rank(was), passed = now.find((p, i) => old.indexOf(p) > i && xs[p] > was[p]); if (passed != null && cell(xs[passed]) === "up") return "climb"; if (passed != null && cell(xs[passed]) === "turn") return "turn";
    const b = bridges.findIndex((d, i) => !told.has(i) && was[top] < d - 1 && front >= d - 1); if (b >= 0) { told.add(b); return "bridge"; } return null;
  }
  return { say(t, xs) {
    if (!was || t < wasT - 1 || t > wasT + 3) { was = [...xs]; wasT = t; lead = null; } // 剛開始、從中間接著看：先記住，不說
    else if (t - wasT >= STEP) { const kind = look(xs); was = [...xs]; wasT = t; if (kind && t - at >= GAP) { const list = CAS_RACE_LIVE[kind]; text = list[(race * 7 + n++ * 3) % list.length]; at = t; } }
    return t >= at && t - at < SHOW ? text : "";
  } };
}
