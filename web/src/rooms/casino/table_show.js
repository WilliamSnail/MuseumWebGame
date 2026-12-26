// ================================================================
//  21 點牌桌的旅客壹位壹位動作（翊文 12-27）。純函式，不碰畫面：node test/web/table_show.test.cjs
//    bjThinkPending(v, 演到第幾下)  還沒演的那幾下
//    bjThinkView(v, 演到第幾下)     下壹位旅客還在想的樣子：他手上退回那個時候，結果和莊家的底牌先不給；沒有要等的就回原樣
// ================================================================
export const bjThinkPending = (v, shown) => (v.slow || []).filter(x => x.k > shown);
export function bjThinkView(v, shown) {
  const list = bjThinkPending(v, shown);
  if (!list.length) return v;
  const next = list[0], over = v.phase === "result";
  const seats = v.seats.map(s => {
    const p = list.find(x => x.uid === s.uid);
    return Object.assign({}, s, p ? { cards: s.cards.slice(0, p.n), total: p.total, st: "play" } : null, { out: null, ach: null, ticket: false });
  });
  const dealer = over ? { cards: [-1, v.dealer.cards[1]], total: null, up: v.dealer.up } : v.dealer;
  return Object.assign({}, v, { phase: "play", thinking: true, turn: next.uid, deadline: null, seats, dealer });
}
