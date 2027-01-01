// ================================================================
//  德州右欄的「怎麼玩」（12-25）：四塊，用圖講。怎麼贏、壹手的順序、輪到你選壹個、想知道更多（五條，點了才開）。
//    howtoEl(cache, open, ranks)   整塊（details.bj-how）。cache 是桌子留著的壹個空物件：同壹張桌子回同壹個節點，
//                                  重畫的時候點開的那條不會收起來、捲到哪也不會跳。open 換了（坐下、第壹次）才重做。
//                                  open（自己打開的那種）在手機把標題藏起來；自己點開的要留著標題才收得回去
//  數字壹律讀 NUM，不要寫死。小牌的樣子用牌型表那套（holdem_ranks.js 的 rankCardEl）。樣式在 holdem.css（前綴 hd-how）。
//  五個選擇的顏色跟桌上的按鍵是同壹份（holdem.css、blackjack.css 的 --key）。
// ================================================================
import { CAS_RANKS, CAS_SUITS, casNum } from "../../../../shared/casino/core.js";
import { NUM } from "../../../../shared/core/config.js";
import { btn, h, icon } from "../../core/ui_dom.js";
import { holdemIcon } from "./holdem_icons.js";
import { isPhone } from "./holdem_phone.js";
import { rankCardEl } from "./holdem_ranks.js";
import { RUSH } from "./holdem_squeeze.js";

const card = x => CAS_RANKS.indexOf(x.slice(0, -1)) + 13 * CAS_SUITS.indexOf(x.slice(-1));
// 例子：你的兩張、桌上五張。淡的那兩張沒用到
export const EXAMPLE = { mine: ["K♠", "K♥"].map(card), board: ["7♣", "K♦", "2♠", "9♥", "9♣"].map(card), unused: [0, 2] };
const cards = (list, unused = []) => h("span", { class: "hd-rk-ex", "aria-hidden": "true" }, list.map((c, i) => rankCardEl(c, unused.includes(i))));
const sec = (title, ...kids) => h("section", null, title ? h("h4", null, title) : null, kids);

const goal = ranks => h("section", { class: "hd-how-goal" }, h("h3", null, "五張牌最大的人，贏走底池"),
  h("div", { class: "hd-how-seven", role: "img", "aria-label": "例子：你的兩張 K，加桌上的 7、K、2、9、9" },
    h("div", { class: "hd-how-mine" }, cards(EXAMPLE.mine), h("small", null, "你的 2 張")), h("em", null, "＋"),
    h("div", null, cards(EXAMPLE.board, EXAMPLE.unused), h("small", null, "桌上 5 張，大家共用"))),
  h("p", { class: "hd-how-hit" }, h("b", null, "葫蘆"), "三張 K ＋ 壹對 9"),
  h("p", null, "七張裡自動挑最好的五張。"),
  btn([h("span", null, "哪種牌大？看牌型表 ›"), h("small", null, "也會標出你現在是哪壹種")], ranks, "hd-how-go"));

const STEPS = [["發牌", 0, 2, "你 2 張"], ["翻牌", 0, 3, "桌上 3 張"], ["轉牌", 3, 1, "多 1 張"], ["河牌", 4, 1, "多 1 張"], ["比牌", 0, 0, "看誰大"]]; // 名字、舊的幾張、新的幾張、說明
const steps = () => sec("壹手的順序",
  h("ol", { class: "hd-how-steps" }, STEPS.map(([name, old, neu, say]) => h("li", null, h("b", null, name),
    h("u", { "aria-hidden": "true" }, old + neu ? [...Array(old)].map(() => h("i")).concat([...Array(neu)].map(() => h("i", { class: "n" }))) : h("em", null, "★")),
    h("span", null, say)))),
  h("p", null, "2～6 個人壹桌，每壹步都輪流決定。"), h("p", null, "別人都蓋牌，不用比就是你贏。"),
  h("p", null, "有人開著桌的時候，也可以按「要求入桌」，問他們能不能坐。"));

const ACTS = [["stand", "fold", "蓋牌", "放棄這手"], ["", "check", "過牌", "不放籌碼，沒人加注才能選"], ["", "call", "跟注", "放到跟別人壹樣多"], ["hd-up", "raise", "加注", "放更多，別人要跟"], ["hd-all", "all", "全下", "剩的全部放進去"]]; // 按鍵顏色、圖示、名字、說明
const acts = () => {
  const C = NUM.casino.holdem, late = (ic, head, ...rest) => h("div", null, holdemIcon(ic), h("p", null, h("b", null, head), rest));
  return sec("輪到你，選壹個",
    h("ul", { class: "hd-how-acts" }, ACTS.map(([cls, ic, name, say]) => h("li", null, h("i", { class: cls || null }, holdemIcon(ic)), h("div", null, h("b", null, name), h("span", null, say))))),
    isPhone() ? h("p", null, "手機上：能加注的時候，「全下」收在「加注」裡面。按「全下」，再按「確定全下」才送出。加注那頁的籌碼可以點，也可以拖到桌上；按「加注」才送出。") : null,
    h("div", { class: "hd-how-late" },
      late("clock", `${C.turnMs / 1000} 秒`, "沒選", h("br"), "自動過牌或蓋牌"),
      late("leave", `連續 ${C.maxTimeouts} 次`, "沒選", h("br"), "自動離座")));
};

// 五條：[標題, 內容]
export const moreRows = () => {
  const C = NUM.casino.holdem;
  return [
    ["大盲、小盲：先放的籌碼", "每手有兩位要先放：大盲放桌上寫的那個數，小盲放壹半，位子輪流換。三個人以上，是 D（莊家牌）左邊的兩位；只有兩個人，D 那位放小盲。"],
    ["牌型壹樣時怎麼比", "比點數，A 最大，A 2 3 4 5 也算順子，花色不分大小。牌型表上淡的牌是湊滿五張用的，這時候也會拿來比。五張都壹樣大，就平分底池。"],
    ["有人全下時", "超過他放的那些另外算成邊池，由其他人比。"],
    ["賭場抽多少", `底池超過 2 個大盲才抽 ${C.rakePct}%，最多 ${C.rakeCapBB} 個大盲，進莊家。`],
    ["輸贏上限和離桌", `壹天對同壹人淨輸最多 ${casNum(C.pairDay)}，到了那壹手你先不玩。離桌時剩的籌碼都回錢包。`],
  ];
};
// ---------- 怎麼玩裡的那一段 ----------
// 餐車有在賣的那幾樣：名字、價錢、壹天幾個都讀 NUM
function truckRow() {
  const g = NUM.casino.truck.goods, say = [["choco", "朱古力", "塊"], ["ink", "隱形藥水", "瓶"]].filter(([k]) => g[k].on).map(([k, n, u]) => `${n} ${casNum(g[k].price)}（壹天 ${g[k].perDay} ${u}）`);
  return say.length ? `賭場的精品部也賣：${say.join("、")}。` : "";
}
const howtoRows = () => (!(NUM.casino.holdem.items || {}).on ? [] : [
  ["賭神版多了什麼", `桌邊有幾樣道具${isPhone() ? "（手機按右下的「道具」打開）" : ""}，輪到你的時候按${NUM.casino.holdem.items.radio ? "（口袋收音機例外：蓋牌、還沒輪到都能按）" : ""}。眼鏡和變牌：每手只能選壹樣。兩種眼鏡算壹起，打 ${(NUM.casino.holdem.items || {}).every || 10} 手才能再戴；變牌另外算。有人全下就不能用。`],
  ["自己的牌怎麼翻", `賭神版每手發給你的兩張先蓋著。點壹下兩張都翻開；往上拖，牌會放大，從角落慢慢看。翻公共牌、或輪到你只剩 ${RUSH} 秒，會自己翻開。別人看不出你翻了沒。不想翻：按倒數旁邊的「直接看牌」，發下來就看得到。`],
  ...((NUM.casino.holdem.items || {}).ink.on ? [["隱形藥水", `在自己的壹張底牌做記號。之後 ${NUM.casino.holdem.items.ink.hands} 手，別人拿到那張牌，你看得出來，到期告訴你亮過幾次。別人看不到你做的記號；旅客拿到也會亮；離桌記號就沒了。打完會說有人用過藥水，不說是誰。壹個人最多 ${NUM.casino.holdem.items.ink.each} 個亮著，再做新的，最舊的那個就換掉。`]] : []),
  ...(((NUM.casino.holdem.items || {}).ink.on && NUM.casino.holdem.items.ink.edit) ? [["寫假牌", "用壹瓶藥水在自己的底牌寫另壹張，這手戴眼鏡看它的人看到你寫的。打完沒有人用漂亮國過時款看過那張，退你壹瓶。打完會說有人寫過假牌，不說是誰。"]] : []),
  ...(NUM.casino.rings.on ? [["戒指、手錶", "精品部有賣，買壹次永久，不能賣回也不能送。戒指和手錶各戴壹只，別人看得到；打到壹半換款下壹手才算。有的旅客比較相信某幾款戒指；手錶讓你輪到自己的時候多幾秒，可以跟朱古力加在壹起，手錶拿得下來。"]] : []),
  ...(NUM.casino.holdem.items.radio ? [["口袋收音機", "人人都有、不會用完。開打到這手結束都能按，蓋牌以後也可以，壹手壹次；前壹首放完才能放下壹首。不想聽別人的，把出場曲那裡的「聽別人的」關掉。"]] : []),
  ["道具怎麼拿", "打牌打滿手數會拿到（傳統版也算，翻牌前就蓋掉的不算）；地下的寶箱有時候也有（每個箱子壹天試壹次，壹天最多試 " + NUM.casino.holdem.items.chest.perDay + " 個）。" + truckRow()],
  ["有人搓牌", "桌上寫「搓牌換了牌」，就是他換掉了壹張底牌。"],
  ["兩種眼鏡", "有框的全桌看得到你戴了；隱形的只有你知道，這手打完才說有人戴過。"],
  ["看得到的不壹定是真的", "戴有框眼鏡看到的牌、別人轉的戒指，都可能是假的。"],
]);
const more = () => sec("想知道更多", moreRows().concat(howtoRows()).map(([title, say]) => h("details", { class: "hd-how-more" }, h("summary", null, title), h("p", null, say))));

export function howtoEl(cache, open, ranks) {
  if (!cache.el || cache.open !== !!open) {
    cache.open = !!open;
    cache.el = h("details", { class: open ? "bj-how hd-how hd-how-auto" : "bj-how hd-how", open: open ? true : null }, h("summary", null, icon("scroll"), " 怎麼玩"), goal(ranks), steps(), acts(), more());
  }
  return cache.el;
}
