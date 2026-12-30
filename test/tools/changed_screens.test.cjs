// 貼 ui-check 要量哪些畫面：認不出來的要量全部，不能漏量
"use strict";
const assert = require("assert"), C = require("../../tools/check/changed_screens.cjs"), cloud = require("../../tools/check/cloud_check.cjs");

assert.deepStrictEqual(C.pick(["tools/dev/box.cjs", "docs/現況.md"]), { rooms: [] });
for (const f of ["web/src/css/core/base.css", "shared/core/config.js", "content/a.json", "web/src/rooms/ui_lobby.js", "web/src/panels/ui_pass.js", "web/src/css/rooms/funday.css", "package-lock.json"])
  assert.deepStrictEqual(C.pick(["web/src/rooms/bank/ui_bank.js", f]), { all: true }, f);
assert.deepStrictEqual(C.pick(["web/src/css/rooms/crate_hat.css"]), { rooms: ["crate", "cellarlock", "bundle"] });
assert.deepStrictEqual(C.pick(["web/src/css/rooms/casino/x.css", "web/src/rooms/bank/bank_fx.js"]), { rooms: ["casino", "bank"] });

const none = C.lists(["docs/a.md"]); assert(!none.ui.run && !none.reach.run);
const all = C.lists(["web/src/core/main.js"]); assert(all.ui.run && all.reach.run && all.ui.list === "" && all.reach.list === "");
// 縮小的清單要能直接交給分工（名字都認得、字元過得了）
const some = C.lists(["web/src/rooms/casino/ui_casino.js"]);
assert(some.ui.list.split(",").includes("大標誌") && some.reach.list.split(",").every(x => x.startsWith("casino")));
for (const k of ["ui", "reach"]) assert(cloud.plan(k, some[k].list).length >= 1, k);
for (const room of ["bank", "crate", "lobby", "gallery"]) {
  const l = C.lists([`web/src/css/rooms/${room}.css`]);
  for (const k of ["ui", "reach"]) if (l[k].run) assert(cloud.plan(k, l[k].list).length >= 1, room + k);
}
console.log("changed_screens：過");
