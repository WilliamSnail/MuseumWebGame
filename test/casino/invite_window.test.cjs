// 邀旅客的小視窗（12-26：灰色原因列從來沒出現過，因為伺服器算好了沒回傳；拒絕的那一列整個消失）
"use strict";
const fs = require("fs"), path = require("path"), assert = require("assert");
const read = f => fs.readFileSync(path.join(__dirname, "../..", f), "utf8");
let pass = 0; const T = (name, fn) => { fn(); pass++; };
T("npcWho 算好的每一格，answer() 都要帶出去", () => {
  for (const f of ["functions/casino/holdem.js", "functions/casino/table.js"]) {
    const src = read(f), line = src.split("\n").find(l => l.includes('case "npcWho"')), ans = src.split("\n").find(l => l.startsWith("const answer = "));
    const keys = [...line.slice(line.indexOf("write: false,") + 13).matchAll(/(?:^|[ ,{])(\w+): (?:cas|true|false)/g)].map(m => m[1]);
    if (/\.\.\.cas[TH]NpcList\(/.test(line)) keys.push("who", "off"); // 名單和灰色的人由同一支回（決定 0278）
    assert.ok(keys.includes("who") && keys.includes("off") && keys.includes("ask"), f + " " + keys);
    for (const k of keys) assert.ok(new RegExp("r\\." + k + "\\b").test(ans), `${f}：npcWho 算了 ${k}，answer() 沒帶出去`);
  }
});
T("拒絕不能直接把那一列拿掉：答應才拿掉，拒絕重新問伺服器", () => {
  for (const f of ["web/src/rooms/casino/ui_casino_holdem_npc.js", "web/src/rooms/casino/ui_casino_table.js", "web/src/rooms/cellar/crate_people.js"])
    for (const l of read(f).split("\n").filter(x => /who = .*filter\(w => w\.id !== x\.id\)/.test(x))) assert.ok(/if \(r\.(invite\.)?accepted\)/.test(l), f + "：" + l.trim().slice(0, 80));
});
console.log(`invite_window：${pass} 項過`);
