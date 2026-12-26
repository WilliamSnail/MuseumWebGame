// 旅客的話什麼時候冒（決定 0265）。at：null 現在就說；數字＝跑到第幾拍才說（早講會先破了滑倒、領先）。
export const SAY_LATE_MS = 6000; // 中途才進來：那一拍過去這麼久就不補了

// 看馬那一步：旅客的話一次全到，平均散在剩下的時間裡講，不要全擠在前面。同一個人被切成兩顆的照原本的間隔
export const SAY_SPREAD = { tail: 5000, most: 7000 }; // tail 最後幾毫秒不排、most 兩句最多隔多久
export const sayWait = (queue, said, msLeft, base) => (!queue.length || queue[0].uid === said ? base : Math.max(base, Math.min(SAY_SPREAD.most, (msLeft - SAY_SPREAD.tail) / queue.length)));

// 從排隊裡拿出現在該說的那壹句（拿走）；太舊的丟掉；還沒到的留著
export function nextSay(queue, run, now) {
  for (let i = 0; i < queue.length; i++) {
    const s = queue[i];
    if (s.at == null) return queue.splice(i, 1)[0];
    if (!run) continue;
    const due = run.start + s.at * run.beatMs;
    if (now < due) continue;
    queue.splice(i--, 1);
    if (now - due <= SAY_LATE_MS) return s;
  }
  return null;
}
