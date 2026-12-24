// 每日內容放玩家自己打的一個短字（shared/story/pet_name.js；檢查在 tools/content/day/choice_check.cjs）。例子都是假的內容
"use strict";
const assert = require("assert"), fs = require("fs"), path = require("path");
const G = require("../load_shared.cjs").load(), C = require("../../tools/content/day/choice_check.cjs"), { scriptIssues } = require("../../tools/content/day/day_check.cjs");
const R = path.join(__dirname, "..", ".."), rd = f => fs.readFileSync(path.join(R, f), "utf8"), J = x => JSON.parse(JSON.stringify(x));
let pass = 0, fail = 0;
const T = (n, f) => { try { f(); pass++; } catch (e) { fail++; console.log("FAIL", n, "\n   ", e.stack.split("\n").slice(0, 3).join("\n    ")); } };
const OPEN = { btn: "寫上去", note: "只有你看得到", ok: "就這個", back: "等壹下", after: ["{petName}抬起頭。"] };
const files = (d3 = {}, d1 = { petName: OPEN }) => ({ "2027-W30/week.json": { start: "2027-07-26", title: "t" }, "2027-W30/d1.json": Object.assign({ date: "2027-07-26" }, d1), "2027-W30/d3.json": Object.assign({ date: "2027-07-28" }, d3) });
const BY = { text: "牠看著你。", byChoice: { from: "petName", named: "{petName}看著你。" } };

T("打字：前後空白、看不見的字拿掉；空的、全是空白不收；最多 6 個字，表情符號算壹個", () => {
  assert.deepStrictEqual(J(G.petNameCheck("  小綠 ")), { ok: true, name: "小綠", reason: "" });
  for (const x of ["", "   ", "　　", "\u200b\u200b", "\u3164", "\u2800", "\u115f", "{}", "\n\t", null, undefined]) assert.strictEqual(G.petNameCheck(x).reason, "empty", JSON.stringify(x));
  assert.strictEqual(G.petNameCheck("壹二三四五六").ok, true); assert.strictEqual(G.petNameCheck("壹二三四五六七").reason, "long"); assert.strictEqual(G.petNameCheck("🐸🐸🐸🐸🐸🐸").ok, true);
  assert.strictEqual(G.petNameCheck("<b>").name, "<b>"); assert.strictEqual(G.petNameCheck("小\n綠").name, "小綠"); assert.strictEqual(G.petNameCheck("\u202e小綠").name, "小綠"); assert.strictEqual(G.petNameCheck("{name}").name, "name");
});
T("只能打壹次；打壞的不會記；舊存檔沒有這壹欄也能打", () => {
  const P = {}; assert.strictEqual(G.petNameOf(P), ""); assert.strictEqual(G.petNameSet(P, "  ").ok, false); assert.ok(!("petName" in P));
  assert.strictEqual(G.petNameSet(P, " 小綠 ").ok, true); assert.strictEqual(P.petName, "小綠"); const again = G.petNameSet(P, "小藍"); assert.strictEqual(again.reason, "done"); assert.strictEqual(P.petName, "小綠");
  for (const k of ["empty", "long", "once", "will", "close", "sign"]) assert.ok(G.PET_UI[k], "畫面要有字：" + k); assert.ok(G.PET_UI.long.includes(String(G.PET_MAX)) && G.PET_UI.will.includes("{t}"));
  assert.strictEqual(G.petNameSet(null, "小綠").ok, false); assert.strictEqual(G.petNameOf({ petName: { a: 1 } }), ""); assert.strictEqual(G.newProfile("challenge").petName, "");
});
T("句子：讀進來是沒打的人看到的；自己的畫面才換成打的字；原來的檔不動", () => {
  const f = files({ recap: "{petName}坐著，{petName}沒動。", books: [{ pages: ["第壹頁", BY] }] }), before = JSON.stringify(f), lib = G.storyLibrary(f), d = lib.weeks["2027-W30"].days[3], show = (p, s) => G.pickText(p, s, lib.choice);
  assert.strictEqual(JSON.stringify(f), before); assert.ok(!JSON.stringify(lib.weeks).includes("{petName}"), "館史、快取都不該看到記號");
  assert.strictEqual(d.recap, "你的那隻坐著，你的那隻沒動。"); for (const p of [{}, null, { petName: "" }, { petName: 3 }]) { assert.strictEqual(show(p, d.recap), d.recap); assert.strictEqual(show(p, d.books[0].pages[1]), BY.text); }
  assert.strictEqual(show({ petName: "小綠" }, d.recap), "小綠坐著，小綠沒動。"); assert.strictEqual(show({ petName: "小綠" }, d.books[0].pages[1]), "小綠看著你。"); assert.strictEqual(show({ petName: "$&" }, d.recap), "$&坐著，$&沒動。");
  assert.strictEqual(show({ petName: "小綠" }, "第壹頁"), "第壹頁");
});
T("跟以前選過的壹起用：兩樣都換", () => {
  const s = { text: "{petName}沒有來。", byChoice: { from: "u-pen", yes: "{petName}拿著筆。", no: "筆在桌上。" } }, book = {}, t = G.choiceFlat(s, book), say = o => G.pickText(Object.assign({ choices: {} }, o), t, book);
  assert.strictEqual(t, "你的那隻沒有來。"); assert.strictEqual(say({}), t); assert.strictEqual(say({ petName: "小綠" }), "小綠沒有來。"); assert.strictEqual(say({ choices: { "u-pen": { pick: "yes" } } }), "你的那隻拿著筆。"); assert.strictEqual(say({ petName: "小綠", choices: { "u-pen": { pick: "yes" } } }), "小綠拿著筆。"); assert.strictEqual(say({ petName: "小綠", choices: { "u-pen": { pick: "no" } } }), "筆在桌上。");
});
T("哪天開始看內容：還沒到是 null，到了以後壹直都在", () => {
  const lib = G.storyLibrary(files()); assert.strictEqual(G.petNameOpen(lib, "2027-07-25"), null); for (const day of ["2027-07-26", "2028-01-01"]) { const o = G.petNameOpen(lib, day); assert.strictEqual(o.btn, "寫上去"); assert.strictEqual(o.date, "2027-07-26"); assert.deepStrictEqual(J(o.after), ["你的那隻抬起頭。"]); }
  assert.strictEqual(G.pickText({ petName: "小綠" }, G.petNameOpen(lib, "2027-08-01").after[0], lib.choice), "小綠抬起頭。"); assert.strictEqual(G.petNameOpen(G.storyLibrary(files({}, {})), "2028-01-01"), null); assert.strictEqual(G.petNameOpen(null, "2028-01-01"), null);
});
T("檢查：寫對的過，每個版本都攤得開，字數照最長的算；同壹天就能用", () => {
  const f = files({ recap: BY, show: { intro: "{petName}在門口。" } }); assert.deepStrictEqual(J(C.choiceShape(f, G)), { has: true, errors: [] }); const r = C.choiceRuns(f, G); assert.strictEqual(r.length, 2);
  assert.deepStrictEqual(r.map(x => x["2027-W30/d3.json"].show.intro.length), ["你的那隻在門口。".length, 6 + "在門口。".length]); assert.ok(!JSON.stringify(r).includes("{petName}")); assert.strictEqual(C.choiceShape(r[1], G).has, false, "攤開以後不能再攤壹次（會繞圈）");
  assert.deepStrictEqual(C.choiceShape(files({}, { petName: OPEN, recap: BY }), G).errors, []); assert.strictEqual(C.choiceShape(files({}, {}), G).has, false);
});
T("檢查擋得住：太早、沒有開始那天、大家壹起看的地方、週的設定、備用內容、少了句子", () => {
  const err = f => C.choiceShape(f, G).errors.join("｜"), early = { "2027-W29/d7.json": { date: "2027-07-25", recap: "{petName}。" } };
  assert.match(err(Object.assign(files(), early)), /要到 2027-07-26 才能用/); assert.match(err(files({ recap: "{petName}。" }, {})), /還沒有哪壹?一?天寫 petName/); assert.match(err(files({ board: "{petName}。" })), /公佈欄/); assert.match(err(Object.assign(files(), { "2027-W30/week.json": { start: "2027-07-26", title: "t", question: "{petName}？" } })), /週的設定/);
  assert.match(err(Object.assign(files(), { "備用/常青1/d1.json": { recap: "{petName}。" } })), /備用/); assert.match(err(files({ recap: { text: "牠。", byChoice: { from: "petName" } } })), /少了「named」/); assert.match(err(files({ recap: { text: "牠。", byChoice: { from: "petName", yes: "a", named: "b" } } })), /「yes」不是/);
});
T("Discord 會原樣發出去的句子（usTalk、任務的 says）兩種寫法都擋", () => {
  const err = f => C.choiceShape(f, G).errors.join("｜"); for (const s of ["{petName}。", BY]) { assert.match(err(files({ usTalk: s })), /usTalk：這裡不能.*Discord/); assert.match(err(files({ daily: [{ id: "x", giver: "yuga", says: s }] })), /says：這裡不能.*Discord/); }
});
T("別的地方本來就寫了壹模壹樣的「你的那隻…」：擋下來，不然那句也會被換", () => {
  assert.match(C.choiceShape(files({ recap: "{petName}在門口。", books: [{ pages: ["你的那隻在門口。"] }] }), G).errors.join("｜"), /recap：.*壹?一?模一樣/); assert.deepStrictEqual(C.choiceShape(files({ recap: "{petName}在門口。", books: [{ pages: ["{petName}在門口。"] }] }), G).errors, []);
});
T("只能寫在真的會換字的地方：按鈕、任務、標題、線索從哪來都擋，兩種寫法壹樣", () => {
  const err = f => C.choiceShape(f, G).errors.join("｜"), M = "{petName}在這裡。", scene = o => ({ scene: { id: "s-x", beats: [{ text: "門開了。" }, { ask: [Object.assign({ label: "點頭" }, o), { label: "搖頭" }], record: true }] } });
  for (const bad of [scene({ label: "摸{petName}" }), { daily: [{ done: M }] }, { books: [{ title: M }] }, { understand: [{ from: M }] }, { adds: [{ hint: M }] }]) assert.match(err(files(bad)), /這裡不能寫 \{petName\}/, JSON.stringify(bad));
  for (const ok of [scene({ again: M }), scene({ after: M }), { recap: M }, { show: { intro: M, works: [{ lines: [M] }] } }, { adds: [{ intro: M, lines: [M], choices: [{ success: { text: M }, fail: { text: M } }] }] }, { understand: [{ text: M, hint: M, keep: { text: M }, choice: { ask: M, yes: { after: M } } }] }]) assert.strictEqual(err(files(ok)), "", JSON.stringify(ok));
  assert.match(err(files({ daily: [{ done: BY }] })), /不能照選過的換字/); assert.strictEqual(C.choiceShape(Object.assign(files(), { "2027-W30/week.json": { start: "2027-07-26", title: M } }), G).errors.length, 1);
  assert.match(rd("web/src/rooms/cellar/crate_room.js"), /pickText\(P, room\.intro\)/);
});
T("只寫 from、忘了寫句子：說少了哪壹句，不會繞圈", () => {
  const f = files({ recap: { text: "門開著。", byChoice: { from: "petName" } } }); assert.match(C.choiceShape(f, G).errors.join("｜"), /少了「named」/); for (const r of C.choiceRuns(f, G)) assert.strictEqual(C.choiceShape(r, G).has, false);
});
T("開始那天的欄位：字數、多的欄位、寫兩次、備用週", () => {
  const run = (p, spare, seen = {}) => { const out = []; C.petDay({ petName: p }, "d1", (w, m) => out.push(w + "：" + m), (w, s, max) => { if (typeof s !== "string" || !s.trim()) out.push(w + "：要有字"); else if ([...s].length > max) out.push(w + "：太長了"); }, spare, seen); return out.join("｜"); };
  assert.strictEqual(run(OPEN), ""); assert.strictEqual(run(undefined), ""); assert.match(run(Object.assign({}, OPEN, { btn: "" })), /btn：要有字/); assert.match(run(Object.assign({}, OPEN, { ok: "太長太長太長太長太長" })), /ok：太長/); assert.match(run(Object.assign({}, OPEN, { date: "x" })), /不認得「date」/);
  assert.match(run(Object.assign({}, OPEN, { after: [] })), /1～3 句/); assert.match(run(OPEN, true), /備用週/); assert.match(run("x"), /要是/); assert.match(run(OPEN, false, { petName: "2027-W01/d1" }), /只能有一天/);
});
T("必寫句：劇本寫「你的那隻」、每日檔寫記號，算同壹句", () => {
  const ledger = { extend: { weeks: { "2027-W30": { script: { d3: { must: [{ where: "前情", text: "你的那隻也坐著。" }] } } } } } }, p = { week: "2027-W30", weekday: 3, dayFile: "x" };
  assert.deepStrictEqual(scriptIssues({ p, ledger, day: { recap: "{petName}也坐著。" } }), []); assert.strictEqual(scriptIssues({ p, ledger, day: { recap: "牠也坐著。" } }).length, 1);
});
T("只有自己看得到：館友證、伺服器都不讀", () => {
  const walk = d => fs.readdirSync(path.join(R, d), { withFileTypes: true }).flatMap(e => (e.name === "node_modules" || d + "/" + e.name === "functions/shared" ? [] : e.isDirectory() ? walk(d + "/" + e.name) : e.name.endsWith(".js") ? [d + "/" + e.name] : []));
  for (const f of walk("functions").concat(walk("shared/social"))) assert.ok(!/petName/.test(rd(f)), f);
});
console.log(`玩家自己打的短字：${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
