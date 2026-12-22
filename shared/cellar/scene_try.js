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
