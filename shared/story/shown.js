// 展出過的畫（佩佩賽跑的走廊牆上用，決定 0265）：純函式。weeks 照舊到新（ui_story.js 的 allWeeks()），最後壹個是今天這週。
// 先放這週到今天為止的，今天的在前；不夠用以前幾週的補，越近的越前面。還沒展出的、看了會擲理智的不放
export function shownWorks(weeks, n) {
  const out = [], seen = new Set();
  for (const W of weeks.slice().reverse()) for (const w of (W.works || []).slice().sort((a, b) => b.day - a.day)) {
    if (out.length >= n) return out; if (w.san || seen.has(w.id) || (!W.past && !(w.day <= W.dayNo))) continue; seen.add(w.id); out.push(w);
  }
  return out;
}
