// 地下重造的試玩場景（決定 0207）：每層壹場（SCENE_FLOORS），先逛再處理。愈下面愈難（12-22 用程式試走定的：B2 多壹回合、B3 東西放遠、B5 放守門）。程式試走（tools/content/scene/scene_play.cjs）和試玩都用這壹份。
// 只是試玩用的，跟劇情無關（這個 repo 是公開的，還沒播的事不能寫在這裡）。字是草稿，Yuga 可以改。
export const SCENE_TRY = {
  id: "demo-stack", title: "多出壹箱的那疊", floor: 1, base: "b1-shelf", open: "那疊紙箱正在數自己。數完，又從頭數。", end: "架子上的東西都在。你也數了壹遍。",
  put: [
    { id: "boss", foe: "f1g", hard: 2, at: [4, 1], name: "多出壹箱的那疊", hot: true }, { id: "crate", foe: "f1a", hard: 1, at: [2, 2], name: "發抖的紙箱", extra: true },
    { id: "tag", look: "掉下來的名牌", text: "上面寫著「共幾箱」，數字磨掉了。", at: [0, 0], art: "tag" },
    { id: "lamp", look: "還熱的燈", text: "燈是熱的。有人剛走。", at: [6, 4], art: "lantern" },
    { id: "list", look: "清點表", text: "最後壹行寫「少壹箱」，又被人劃掉。", at: [0, 5], art: "note" },
  ],
  ways: [
    { kind: "push", to: "boss", do: "把牠推回架子邊", ok: "壹箱壹箱放好。數過了，沒有多。", no: "你們被請出來了。醒來時在樓梯口，燈放在旁邊。", then: "stairs" },
    { kind: "find", need: "tag", to: "boss", do: "把名牌掛回去", ok: "牠數了數自己，剛好。" },
    { kind: "talk", to: "boss", skill: "說服", do: "問牠是第幾箱", ok: "最上面那箱自己打開，讓你看了壹眼。", no: "牠聽錯了，更不安了。", then: "san 0/1D3" },
  ],
};
// 試玩時木箱上的「今天」：示範每日場景和「去地下找東西」的任務長什麼樣（跟劇情無關；真的每天由 content/weeks 的 cellarScene 寫）
export const SCENE_DAY = {
  id: "demo-glove", title: "少壹隻的手套", floor: 1, base: "b1-aisle", hint: "去 B1 招領走道找手套", open: "壹整排手套掛著，中間空了壹格。", end: "空的那格補上了。整排手套輕輕晃了壹下。",
  put: [
    { id: "box", foe: "f1a", hard: 1, at: [3, 1], name: "抱著手套的紙箱" },
    { id: "glove", look: "左手的手套", text: "毛線的，大拇指補過。還有壹點溫溫的。", at: [5, 4], art: "tag", want: true },
    { id: "tape", look: "壹捲膠帶", text: "快用完了，剛好夠貼壹個箱子。", at: [1, 4], art: "scroll" },
    { id: "row", look: "掛手套的那排", text: "每壹隻底下都有名字，空的那格沒有。", at: [2, 6], art: "note" },
  ],
  ways: [
    { kind: "push", to: "box", do: "把紙箱推回牆邊", ok: "箱子自己把蓋子闔上了。", no: "箱子把你擠回樓梯口。", then: "stairs" },
    { kind: "find", need: "tape", to: "box", do: "幫牠把裂開的地方貼好", ok: "牠抖了壹下，不漏了。" },
    { kind: "talk", to: "box", skill: "說服", do: "問牠在幫誰留", ok: "牠把蓋子打開壹點，讓你放進去。", no: "牠抱得更緊了。", then: "san 0/1D2" },
  ],
};
const SCENE_B2 = {
  id: "demo-cloth", title: "沒有名牌的那尊", floor: 2, base: "b2-rows", rounds: 9, open: "每壹尊都有名牌，只有牠沒有。布正在往下滑。", end: "兩排雕像都看著同壹邊。",
  put: [
    { id: "statue", foe: "f2g", hard: 2, at: [3, 2], name: "沒有名牌的那壹尊" }, { id: "cover", foe: "f2a", hard: 1, at: [1, 2], name: "白布底下的", extra: true },
    { id: "plate", look: "掉下來的說明牌", text: "只寫了姿勢：站著，看左邊。", at: [0, 0], art: "tag" },
    { id: "pin", look: "彎掉的別針", text: "固定白布用的。有人用力拉過。", at: [6, 1], art: "key" },
    { id: "round", look: "巡房表", text: "每壹尊都打壹個勾，只有這尊打了兩個。", at: [0, 4], art: "note" },
  ],
  ways: [
    { kind: "push", to: "statue", do: "把牠推回台座旁邊", ok: "布垂下來，剛好蓋住腳。", no: "你們被請出來了。醒來時坐在樓梯口，燈蓋著白布。", then: "stairs" },
    { kind: "find", need: "plate", to: "statue", do: "把說明牌放回牠腳邊", ok: "牠看了看牌子，轉向左邊站好。" },
    { kind: "talk", to: "statue", skill: "說服", do: "問牠站著累不累", ok: "布底下的肩膀慢慢放下來。", no: "布鼓起來，比剛才近。", then: "san 0/1D3" },
  ],
};
const SCENE_B3 = {
  id: "demo-shadow", title: "不肯回框的那幅", floor: 3, base: "b3-long", open: "框是空的。畫站在走廊中間，沒有要回去的意思。", end: "作品卡上的字，跟畫對得起來了。",
  put: [
    { id: "pic", foe: "f3g", hard: 2, at: [3, 1], name: "不肯回框的那壹幅" }, { id: "shadow", foe: "f3a", hard: 1, at: [5, 2], name: "走下來的影子", extra: true },
    { id: "cord", look: "掛畫的繩子", text: "剛好是那幅畫的長度。", at: [6, 6], art: "key" },
    { id: "rag", look: "打蠟的布", text: "地板是剛剛才打的，布還是溫的。", at: [6, 0], art: "scroll" },
    { id: "card", look: "作品卡", text: "寫著「走路的人」。畫上沒有人。", at: [0, 4], art: "note" },
  ],
  ways: [
    { kind: "push", to: "pic", do: "把畫推回牆邊", ok: "畫靠著牆，自己滑進框裡。", no: "你們被請出來了。醒來時在樓梯口，鞋底都是蠟。", then: "stairs" },
    { kind: "find", need: "cord", to: "pic", do: "把繩子接回去", ok: "牠試了試繩子，自己掛回牆上。" },
    { kind: "talk", to: "pic", skill: "說服", do: "問牠為什麼不回去", ok: "牠翻過來，讓你看背面鬆掉的釘子。", no: "牠停下來，比剛才近了壹步。", then: "san 0/1D3" },
  ],
};
const SCENE_B4 = {
  id: "demo-page", title: "還在寫的帳本", floor: 4, base: "b4-files", open: "帳本自己翻著頁。最後壹行還沒乾。", end: "水退了壹點，剛好露出第壹階。",
  put: [
    { id: "ledger", foe: "f4g", hard: 2, at: [4, 3], name: "還在寫的帳本" }, { id: "page", foe: "f4a", hard: 1, at: [6, 2], name: "泡爛的帳頁", extra: true },
    { id: "clip", look: "曬衣夾", text: "夾子是乾的，放在最高那層。", at: [0, 0], art: "key" },
    { id: "pen", look: "褪色的筆", text: "寫得出來，但是看不見。", at: [6, 0], art: "scroll" },
    { id: "list", look: "缺壹頁的清單", text: "第八頁和第十頁中間有水痕。", at: [0, 4], art: "note" },
  ],
  ways: [
    { kind: "push", to: "ledger", do: "把牠推到乾的地方", ok: "書闔起來，水從縫裡流出來。", no: "你們被請出來了。醒來時在樓梯口，袖子是濕的。", then: "stairs" },
    { kind: "find", need: "clip", to: "ledger", do: "夾住寫到壹半的那頁", ok: "牠翻不過去，就停在那壹頁。" },
    { kind: "talk", to: "ledger", skill: "說服", do: "問牠寫到哪壹行", ok: "字停下來，排成壹行給你看。", no: "字散開來，順著水漂到你腳邊。", then: "san 0/1D3" },
  ],
};
const SCENE_B5 = {
  id: "demo-line", title: "排在最前面的", floor: 5, base: "b5-queue", open: "椅子都空著，還是有人在排隊。", end: "椅子排得很直。最後壹張是熱的。",
  put: [
    { id: "first", foe: "f5g", hard: 3, at: [3, 2], name: "排隊的" }, { id: "second", foe: "f5b", hard: 1, at: [2, 4], name: "差壹點的", extra: true },
    { id: "ticket", look: "號碼牌", text: "上面是下壹號。", at: [0, 0], art: "tag" },
    { id: "rope", look: "收起來的繩子", text: "繩子還在晃，剛剛才有人收。", at: [6, 0], art: "scroll" },
    { id: "mark", look: "地上的線", text: "線畫到這裡就沒有了。", at: [0, 4], art: "note" },
  ],
  ways: [
    { kind: "push", to: "first", do: "把牠推回線後面", ok: "牠退回線後面，站好了。", no: "你們被請出來了。醒來時在樓梯口，前面沒有人。", then: "stairs" },
    { kind: "find", need: "ticket", to: "first", do: "把號碼牌給牠", ok: "牠看了看號碼，坐到椅子上等。" },
    { kind: "talk", to: "first", skill: "說服", do: "問牠排的是哪壹隊", ok: "牠往旁邊讓了壹格，把位子留出來。", no: "牠沒有動，可是比剛才近。", then: "san 0/1D4" },
  ],
};
export const SCENE_FLOORS = { 1: SCENE_TRY, 2: SCENE_B2, 3: SCENE_B3, 4: SCENE_B4, 5: SCENE_B5 };
