// 每週圖卡的示範內容（只有開發版用：網址加 ?weekcard 看三張；?weekcard=1、=2 看一張、兩張；&noimg 看沒有圖的樣子）
const CARDS = [
  { title: "德州多了隱形藥水", what: "在自己的底牌做記號，之後別人拿到那張牌，你看得出來。", flavor: "別人只看得到你在笑。", go: { label: "去德州", panel: "casino", params: { game: "holdem" } }, img: "/week/ink.webp" },
  { title: "賽馬可以押兩隻", what: "連贏：兩隻都進前二就中。照順序：第壹、第二都要對。", flavor: "佩佩不知道自己在比賽。", go: { label: "去賽馬", panel: "casino", params: { game: "race" } }, img: "/week/race.webp" },
  { title: "手作坊能換帽子", what: "挑壹隻收藏裡的佩佩，當場幫牠換壹頂。", flavor: "牠說這頂比較顯瘦。", go: { label: "去手作坊", room: "workshop" }, img: "/week/hat.webp" },
];

export function demoWeek(search) {
  const m = /[?&]weekcard(?:=(\d*))?(?=&|$)/.exec(search);
  if (!m) return null;
  const noimg = /[?&]noimg\b/.test(search);
  return { week: "demo" + (m[1] || 3), cards: CARDS.slice(0, +(m[1] || 3)).map(c => (noimg ? { ...c, img: undefined } : c)), moved: [{ text: "兌換所在選單的「館友證」那組，本週榜單在「館友」那組。" }] };
}
