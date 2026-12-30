// 地下的旅客立牌用自己的頭像（翊文 12-25），不要又變回提燈
const { test } = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const DIR = path.join(__dirname, "..", "..", "web/src/rooms/cellar"), read = f => fs.readFileSync(path.join(DIR, f), "utf8");
const mod = import("../../web/src/rooms/cellar/board_guest.js"), bust = import("../../web/src/panels/npc_bust_art.js");

test("認得出哪壹個是旅客：你、館友、旅客的佩佩、怪物都不是", async () => {
  const { bdGuestOf } = await mod, u = (kind, owner, side = "us") => ({ kind, owner, side });
  assert.equal(bdGuestOf(u("you", "npc:v-noodle")), "v-noodle");
  assert.deepEqual([u("you", "abc"), u("pepe", "npc:v-noodle"), u("you", "npc:沒畫過"), u("foe", "npc:v-noodle", "foe")].map(bdGuestOf), [null, null, null, null]);
});
test("立牌的圖：顏色都換成實際的色碼（單獨畫成圖的時候吃不到樣式表）", async () => {
  const { guestSvg } = await mod;
  for (const id of Object.keys((await bust).BUST)) assert.ok(!guestSvg(id).includes("var(--"), `${id} 的圖還有樣式表的顏色`);
});
test("棋盤、平面版、同伴那排都有問 bdGuestOf 或畫頭像", () => {
  assert.ok((read("board_art.js").match(/bdGuestOf\(u\)/g) || []).length >= 3, "board_art.js 的 face、tex 要分旅客");
  assert.ok(read("board_flat.js").includes("npcBust(bdGuestOf(u)"), "平面版要用頭像");
  assert.ok(read("board_ui.js").includes("crate-matef"), "同伴那排要有臉");
});
