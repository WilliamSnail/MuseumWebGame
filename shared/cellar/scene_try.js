// 地下重造的試玩場景（決定 0207，第二步）：B1 壹整場，先逛再處理。程式試走（tools/content/scene/scene_play.cjs）和試玩都用這壹份。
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
    { kind: "push", to: "boss", do: "把牠推回架子邊", ok: "壹箱壹箱放好。數過了，沒有多。", no: "你醒來時在樓梯口，燈放在旁邊。", then: "stairs" },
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
