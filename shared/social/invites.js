// ================================================================
//  邀請的表（翊文 12-27：「以後邀請玩家寫在一起有辦法嗎? 才不會漏掉」）
//  每一種邀請一筆。畫面的字和判斷（ui_party.js）、伺服器認得哪幾種（functions/coop/party.js）都讀這張表。
//    text   接在「某某 邀請你」後面的話
//    sub    邀請卡的小字（可以空著）
//    casino 賭場的：不用挑戰模式，只要登入
//    party  開隊伍（接受以後兩個人在同一隊）
//    game   不開隊伍的：接受以後打開賭場的哪一個遊戲
//    card   館友小卡上的鈕叫什麼；noCard 小卡上不放的原因（兩個一定要有一個）
//  新的多人玩法要登記在這裡；真的不給邀的寫進下面的 NO_INVITE。test/coop/invites.test.cjs 沒登記就擋
// ================================================================
export const INVITES = {
  fusion: { text: "壹起融合", card: "邀請壹起融合", party: true, sub: "兩個人各放壹隻佩佩，做出來的那隻兩個人都拿到；各扣各的靈感和融合次數。" },
  table: { text: "壹起玩 21 點", card: "邀請同桌打 21 點", casino: true, party: true, sub: "Hamachi 賭場：同壹張桌、同壹副牌，各下各的注，輪流要牌。" },
  holdem: { text: "壹起打德州", noCard: "要先開桌、帶籌碼入座，從德州桌的「＋邀人」邀", casino: true, party: true, sub: "" },
  board: { text: "壹起下地下收藏庫", card: "邀請壹起打地下收藏庫", party: true, sub: "同壹張地圖，各動各的燈和佩佩。理智各扣各的。" },
  race: { text: "壹起看賽馬", noCard: "從跑道邊的「＋邀人」邀", casino: true, game: "race", sub: "全館同壹場，看看也可以，不壹定要押。" },
};
export const INVITE_KINDS = Object.keys(INVITES);
// 賭場裡不給邀館友的遊戲（ADDONS.casinoGame 的 id）和原因
export const NO_INVITE = { wheel: "壹個人轉，沒有同桌", miscount: "退役的差壹畫，壹個人玩" };
// 可以邀的館友：在線（含暫離）、不是自己、還沒在那裡的（present 是已經在場的帳號）
export function inviteFriends(roster, present) {
  const at = new Set(present || []);
  return (roster || []).filter(p => p && !p.me && (p.status === "online" || p.status === "away") && !at.has(p.id));
}
