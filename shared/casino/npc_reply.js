// 旅客接話（21 點、德州共用）：聽到某某那句裡有那幾個字，挑得出誰能接、回什麼。台詞在 content/npc/<id>.json 的 casino.reply: [{ who, hear, say }]。
// 只看說出來的那句話和旅客自己寫的台詞，不看牌。要不要接（機率、一局幾次）由各桌自己擲。
// cands：同桌可能接話的座位（旅客）；who：說那句的旅客 id；回 [[座位, [他可以回的話]]]
// 台詞裡的「｜」：泡泡放不下的長句分兩個泡泡接著講（字照原文，只是分開冒）
export const casCut = text => String(text).split("｜");
export function npcReplyCands(cands, who, text, npcList) {
  const out = [];
  for (const x of cands) {
    const n = (Array.isArray(npcList) ? npcList : []).find(y => y && y.id === x.npc.id), list = n && n.casino && Array.isArray(n.casino.reply) ? n.casino.reply : [];
    const a = list.find(y => y && y.who === who && y.hear && text.includes(y.hear));
    const say = a && Array.isArray(a.say) ? a.say.filter(s => typeof s === "string" && s.trim()) : [];
    if (say.length) out.push([x, say]);
  }
  return out;
}
