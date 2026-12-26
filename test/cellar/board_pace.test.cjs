// 地下播放節奏（12-26）：停在哪裡、同壹件事不拆開
"use strict";
const assert = require("assert"), path = require("path"), { pathToFileURL } = require("url");
(async () => {
  const P = await import(pathToFileURL(path.join(__dirname, "../../web/src/rooms/cellar/board_pace.js")).href);
  const a = [{ t: "move", id: "u1" }, { t: "push", id: "u1", to: "f" }, { t: "slide", id: "f" }, { t: "hurt", id: "f" }, { t: "move", id: "u2" }], b = [{ t: "trick", k: "blurt", id: "u3" }, { t: "roll" }, { t: "known", id: "f" }];
  const foes = [{ t: "hit", id: "f" }, { t: "hurt", id: "u1" }], list = P.paceList([{ id: "npc:a", ev: a }, { id: "npc:b", ev: b }], foes, true);
  assert.deepStrictEqual(list.filter(e => e.t === "who").map(e => e.id), ["u1", "u3"]);
  assert.strictEqual(list.length, 2 + a.length + b.length + 1 + foes.length, "事件不能漏");
  assert.strictEqual(list[list.length - foes.length - 1].t, "foes");
  const s = P.paceSteps(list);
  assert.deepStrictEqual([...s], [a[1], a[4]], "同壹位的下壹件事前面停；換人、同壹件事裡、牠們的回合不加");
  assert.deepStrictEqual(P.paceList([], foes, true), foes, "沒有旅客就照舊");
  console.log("board_pace：過");
})().catch(e => { console.error(e); process.exitCode = 1; });
