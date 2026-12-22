// ================================================================
//  每日任務「去地下找某樣東西」（翊文 12-22：「地圖上各種東西不是要可以跟每周或每天劇情有關嗎，比如每日任務中叫你去地下找什麼東西」）
//  任務寫 { kind: "fetch", at: "kit" }：at 是當天 cellarScene 的 put 裡某樣東西的 id；寫 "thing" 是這週那樣東西（week.json 的 cellarWeek.thing）。
//  撿到或看過就算完成。紀錄放在本來就有的 P.story.spots（找到的地方），鍵是 "f:場景/東西"，不加新欄位。
//    fetchOf(任務, 這週)   要找什麼：{ key, floor, look, scene, id }，找不到回 null
//    fetchMark(P, 鍵, 今天) 記下找到了；fetchKey(場景, 東西)
//  純函式。檢查（走得到、不用打贏、不在暗處）在 tools/content/scene/scene_day.cjs。
// ================================================================
import { storyState } from "./state.js";

export const FETCH_WEEK = "thing";
export const fetchKey = (scene, id) => `f:${scene}/${id}`;
export function fetchOf(t, W) {
  if (!t || !W) return null; const d = W.days.find(x => x.n === t.day), sc = d && d.cellarScene, w = W.cellarWeek && W.cellarWeek.thing;
  if (t.at === FETCH_WEEK) return w ? { key: fetchKey(W.label, FETCH_WEEK), floor: +w.floor || 1, look: w.look, scene: null, id: FETCH_WEEK } : null;
  const x = sc && (sc.put || []).find(p => p.id === t.at && !p.foe); return x ? { key: fetchKey(sc.id, x.id), floor: +sc.floor || 1, look: x.look, scene: sc.id, id: x.id } : null;
}
export function fetchMark(P, keys, today) { const S = storyState(P); let n = 0; for (const k of keys) if (!S.spots[k]) { S.spots[k] = today; n++; } return n; }
