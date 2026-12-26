// ================================================================
//  21 點牌桌的旅客壹位壹位動作（翊文 12-27）。純函式，不碰畫面：node test/web/table_show.test.cjs
//    bjThinkPending(v, 演到第幾下)  還沒演的那幾下
//    bjThinkView(v, 演到第幾下)     下壹位旅客還在想的樣子：他手上退回那個時候，結果和莊家的底牌先不給；沒有要等的就回原樣
// ================================================================
//    bjSayHeld(那句話, v, 正在演嗎) 旅客這句要不要先留著（牌還沒演完，不能先聽到輸贏）；真人打的字不擋
//  話和畫面誰先到不一定：結算那一步的話帶 end（第幾局），畫面還沒到那局的結果就留著
export function bjSayHeld(line, v, busy) {
  if (!line.npc) return false;
  if (line.end == null) return !!v && v.phase === "result" && busy;
  return !v || v.round < line.end || (v.round === line.end && (v.phase !== "result" || busy));
}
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
