// 星盤鎖和銅門的文字（規劃 docs/規劃/玩法/星盤鎖和銅門規劃.md）。純資料，不 import 別的檔；規則在 ring_lock.js、copper_door.js，數字在 config.js 的 NUM.lockDoor。
// 都是草稿，Yuga 可以改。每週的題目和門後的東西寫在 DOOR_WEEKS：那壹週才放進來，不要先整包放。

export const RING_NAMES = ["外圈", "中圈", "內圈"];
export const RING_SIDES = ["上面", "右邊", "下面", "左邊"]; // 位置 0～3，順時針

// 壹條線索變成壹句話。線索的種類見 ring_lock.js 的 clueOk
export function clueText(c) {
  const who = i => `${RING_NAMES[i]}那隻`;
  if (c.k === "line") return c.a === 0 ? `${who(c.r)}不是看上面，就是看下面。` : `${who(c.r)}不是看左邊，就是看右邊。`;
  if (c.k === "not") return `${who(c.r)}不肯看${RING_SIDES[c.p]}。`;
  if (c.d === 0) return `${who(c.r)}和${who(c.s)}看同壹邊。`;
  if (c.d === 2) return `${who(c.r)}和${who(c.s)}背對背。`;
  // 「單獨」：盤上轉外圈，中圈會跟著動；線索說的是只有牠自己轉
  return `${who(c.r)}單獨${c.d === 1 ? "順" : "逆"}時針轉壹格，就跟${RING_NAMES[c.s]}同壹邊。`;
}

// 某壹天固定的答案（沒寫的照骰的）：{ "YYYY-MM-DD": [外, 中, 內] }
export const LOCK_DAYS = {};

// 某壹週的門：{ "2027-W01": { qs: ["floors", { id: "party", text: "那壹週的說法" }, …三題], item: { name, lines: [...], leave: ["…", "…"] } } }
//   qs 可以不寫（照那壹週抽三題）；leave 是開門之後能留在門裡的兩樣，選壹樣
export const DOOR_WEEKS = {};

// 那壹週沒有寫的時候，門後輪流放這些
export const DOOR_POOL = [
  { name: "鉛筆", lines: ["跟櫃台那枝壹樣，尾巴也有咬痕。", "咬的是另外壹頭。", "筆盒裡還留著第二枝的位子。"], leave: ["放壹枝自己的鉛筆", "把它削尖，放回去"] },
  { name: "拖鞋", lines: ["跟地下收藏庫那雙同壹個尺寸。", "左腳那隻磨的是右邊。", "鞋櫃旁邊空著壹格，擦得很乾淨。"], leave: ["把兩隻擺整齊", "留壹雙自己的"] },
  { name: "說明牌", lines: ["大小、邊框、字，都跟館裡的壹模壹樣。", "館裡寫「請勿觸摸」。這張寫「請摸壹下」。", "最下面空了壹行，像在等人簽名。"], leave: ["摸壹下", "在空的那行畫壹條線"] },
  { name: "杯墊", lines: ["餐車用的也是這種。", "杯子的圈印在左邊。館裡的都印在右邊。", "底下還黏著另壹張，沒有用過。"], leave: ["把兩張分開擺好", "放壹杯水"] },
];
