// PR 量哪些畫面（決定 0304）：順著 import 認得出是哪幾間房；認不出來的要量全部，不能漏量
"use strict";
const assert = require("assert"), C = require("../../tools/check/changed_screens.cjs"), cloud = require("../../tools/check/cloud_check.cjs");

assert.deepStrictEqual(C.pick(["tools/dev/box.cjs", "docs/現況.md"]), { rooms: [] });
for (const f of ["web/src/css/core/base.css", "shared/core/config.js", "content/a.json", "web/src/core/ui_core.js", "web/src/panels/ui_tasks.js", "web/src/css/rooms/funday.css", "package-lock.json", "web/src/rooms/bank/沒有這支.js"])
  assert.deepStrictEqual(C.pick(["web/src/rooms/bank/ui_bank.js", f]), { all: true }, f);
assert.deepStrictEqual(C.pick(["web/src/css/rooms/crate_hat.css"]), { rooms: ["crate", "cellarlock", "bundle"] });
assert.deepStrictEqual(C.pick(["web/src/css/rooms/casino/x.css", "web/src/rooms/bank/bank_fx.js"]), { rooms: ["casino", "bank", "lobby"] }); // 大廳的快訊用得到銀行

// 順著 import：房間裡的程式只認那一間；好幾間在用的都要量；伺服器專用的不量
const g = C.graph();
assert.deepStrictEqual(C.pick(["web/src/rooms/cellar/board_ui.js"], g), { rooms: ["crate", "cellarlock", "bundle"] });
const act = C.pick(["web/src/rooms/casino/holdem_act_3d.js"], g).rooms; assert(act.includes("casino") && act.includes("crate"), act);
assert.deepStrictEqual(C.pick(["shared/casino/holdem_join.js", "content/schedule/steps.md", "content/story/帳本.json"], g), { rooms: [] });
// 大小：平常四種；改到平板、窄視窗、大螢幕的樣式才加
const css = ".a { x: 1 }\n@media (max-width: 760px) {\n  .a { x: 2 }\n}\n@media (min-width: 761px) and (max-width: 1100px) {\n  .a { x: 3 }\n}\n.b { x: 4 }";
assert.deepStrictEqual([C.mediaWidths(css, [1, 8]), C.mediaWidths(css, [3]), C.mediaWidths(css, [6]).sort()], [[], [760], [1100, 761]]);
assert.deepStrictEqual([C.sizesFor([]), C.sizesFor([760])], [C.BASE, C.BASE]);
assert(C.sizesFor([1100]).includes("t820") && C.sizesFor([1500]).includes("d1920"));
assert(C.sizesFor([1100, 1500]).every(z => require("../../tools/check/ui_reach.cjs").SIZES[z]));
// 立體動畫：只跑改到的；認不出的立體檔全部；沒改到就不跑。每一條都要對得到現在的動畫名字
const cases = Object.keys(require("../../tools/check/fx_shot.cjs").CASES);
assert.deepStrictEqual(C.fxCases(["web/src/rooms/bank/ui_bank.js"], cases), []);
assert.deepStrictEqual(C.fxCases(["web/src/fx/gl_stage.js"], cases), cases);
const race = C.fxCases(["web/src/rooms/casino/race_3d.js"], cases); assert(race.length && race.length < cases.length && race.every(n => /^(賽馬|立體佩佩)/.test(n)));
for (const [, want] of C.FX) assert(want.source === "^$" || cases.some(n => want.test(n)), want.source);
// 指名的動畫併成幾份，不是一種開一台
const jobs = cloud.plan("ui", C.lists(["web/src/fx/gl_stage.js"]).ui.list), fxJobs = jobs.filter(j => j.name.startsWith("立體動畫"));
assert(fxJobs.length >= 1 && fxJobs.length <= 9 && fxJobs.flatMap(j => j.cmd[j.cmd.indexOf("--only") + 1].split(",")).length === cases.length);
// 每天那次只佔後面幾個位子；它在跑時 PR 不排那幾個
const some6 = Array.from({ length: 14 }, () => ({}));
const slots = (...a) => cloud.slotted(some6, 7, ...a).map(j => j.slot);
assert(Math.min(...slots(true)) >= 15 - cloud.DAILY && Math.max(...slots(false, true)) < 15 - cloud.DAILY && new Set(slots()).size === 14);

// 版面全部畫面要分夠多台（一台約 14 個），幾個畫面的不要一個開一台
const uiJobs = l => cloud.plan("ui", l).filter(j => j.cmd[0].endsWith("ui_check.cjs"));
assert(uiJobs(C.lists(["web/src/core/main.js"]).ui.list).length === 10 && uiJobs("lobby,gallery,hall").length === 1);

const none = C.lists(["docs/a.md"]); assert(!none.ui.run && !none.reach.run);
const all = C.lists(["web/src/core/main.js"]); assert(all.ui.run && all.reach.run && all.reach.list === "" && all.reach.sizes === C.BASE.join(","));
assert(all.ui.list.split(",").includes("lobby") && !all.ui.list.includes("立體動畫"), "沒改到立體的：全部畫面，不跑立體動畫");
assert(cloud.plan("ui", all.ui.list).length >= 5 && cloud.plan("reach", "", all.reach.sizes).every(j => j.cmd.includes("--sizes")));
// 縮小的清單要能直接交給分工（名字都認得、字元過得了）
const some = C.lists(["web/src/css/rooms/casino/casino.css"]);
assert(some.ui.list.split(",").includes("大標誌") && some.reach.list.split(",").every(x => x.startsWith("casino")));
for (const k of ["ui", "reach"]) assert(cloud.plan(k, some[k].list).length >= 1, k);
for (const room of ["bank", "crate", "lobby", "gallery"]) {
  const l = C.lists([`web/src/css/rooms/${room}.css`]);
  for (const k of ["ui", "reach"]) if (l[k].run) assert(cloud.plan(k, l[k].list).length >= 1, room + k);
}
// shared/ 照改到的函式、資料找（01-02：只改 21 點拆牌，量了全部、48 分鐘）
const N = require("../../tools/check/changed_names.cjs");
const src = 'import { a } from "./a.js";\n// 註解\nexport const T = {\n  one: "x",\n  two: {\n    deep: 1,\n  },\n};\nexport function f(x) {\n  return x;\n}\nf(1);\n';
assert.deepStrictEqual(N.namesAt(src, [1, 2]), [], "只改 import、註解");
assert.deepStrictEqual(N.namesAt(src, [4]), ["T.one"]);
assert.deepStrictEqual(N.namesAt(src, [6]), ["T.two"], "裡面還有一層的算外面那個鍵");
assert.deepStrictEqual(N.namesAt(src, [10]), ["f"]);
assert.strictEqual(N.namesAt(src, [12]), null, "改到直接執行的那行：整支算");
assert.deepStrictEqual([...N.keysOf(src, "T")], ["one", "two"]);
const names = (f, l) => C.pick([f], g, { [f]: l });
assert.deepStrictEqual(names("shared/casino/core.js", ["casPlay"]), { rooms: ["casino"] }, "拆牌的函式只有賭場在用");
assert.deepStrictEqual(names("shared/casino/core.js", ["casNum"]), { all: true }, "到處在用的函式照舊全部");
assert.deepStrictEqual(names("shared/casino/core.js", []), { rooms: ["casino"] }, "那一區的房間一定量");
assert.deepStrictEqual(C.pick(["web/src/core/mock/table_mock.js", "content/notices/2027-01/x.json"], g), { rooms: ["casino", "lobby"] });
assert.deepStrictEqual(C.pick(["web/src/core/mock/mail_mock.js"], g), { all: true });
// 看動畫的那幾支：改到有關的才跑（決定 0310）
assert.deepStrictEqual(C.playsFor(["web/src/rooms/bank/ui_bank.js", "shared/casino/core.js"]), []);
assert.deepStrictEqual(C.playsFor(["web/src/core/ui_swap.js"]), ["畫面交換", "換頁卡不卡"]);
assert.deepStrictEqual(C.playsFor(["tools/check/motion_walk.cjs"]), ["減少動態"], "那支檢查自己改了也跑");
assert.deepStrictEqual(C.playsFor(["web/src/css/rooms/hall.css"], "+ .x { animation: a 1s infinite; }"), ["放著不動"]);
for (const [name] of C.PLAY_WHEN) assert(cloud.PLAYS[name], name + " 要是分工認得的名字");
for (const k of Object.keys(cloud.PLAYS).filter(k => !k.includes(":") && k !== "立體動畫")) assert(C.PLAY_WHEN.some(x => x[0] === k), k + " 沒寫改到什麼才跑（PLAY_WHEN）");
// 最近真的抓到過的三件，量得到那一格（01-02 決定 0310）
const picks = files => C.lists(files).reach.list.split(",");
assert(picks(["web/src/css/rooms/casino/casino.css"]).includes("casino:德州"), "2639 名字鈕被蓋");
assert(["lobby", "gallery", "casino"].every(x => { const l = picks(["web/src/fx/fx_misc.js", "web/src/css/fx/fx.css"]); return !l[0] || l.includes(x); }), "2664 通知蓋住鈕");
{ const l = picks(["web/src/css/rooms/hallnow.css", "web/src/css/rooms/gallery_plate.css"]); assert(!l[0] || l.includes("gallery"), "2632 名牌（清單空的＝全部畫面）"); }
console.log("changed_screens：過");
