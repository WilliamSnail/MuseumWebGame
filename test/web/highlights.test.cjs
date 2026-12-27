// 公告分四級、每週主打（決定 0286）
const assert = require("assert");
const { load } = require("../load_shared.cjs");
const H = require("../../tools/content/notice/highlights.cjs");
const G = load();
let n = 0;
const t = (name, fn) => { fn(); n++; };
const card = o => Object.assign({ title: "新玩法：賽馬", what: "押哪隻佩佩跑第壹", go: { label: "去看賽馬", room: "casino" }, from: ["a"] }, o);
const week = o => Object.assign({ week: "2026-12-28", cards: [card()] }, o);
const env = Object.assign({ noticeIds: ["a"], hasImg: p => p === "/week/a.webp" }, H.places());
const bad = h => H.check(h, "2026-12-28.json", env).join("\n");

t("去得了的地方讀得到：房間和視窗", () => { assert.ok(env.rooms.includes("casino") && env.rooms.includes("bank")); assert.ok(env.panels.includes("shop") && env.panels.includes("pass")); });
t("對的過得了；風味、圖、搬家可以沒有", () => {
  assert.strictEqual(bad(week()), "");
  assert.strictEqual(bad(week({ cards: [card({ flavor: "佩佩不知道自己在比賽", img: "/week/a.webp", go: { label: "去看看", panel: "shop" } })], moved: [{ text: "兌換所搬到館友證那邊" }] })), "");
});
t("張數", () => { assert.match(bad(week({ cards: [] })), /1～3/); assert.match(bad(week({ cards: [1, 2, 3, 4].map(() => card()) })), /1～3/); assert.match(bad(week({ moved: [1, 2, 3, 4].map(() => ({ text: "搬了" })) })), /最多 3 行/); });
t("字數", () => {
  assert.match(bad(week({ cards: [card({ title: "一二三四五六七八九十一二三" })] })), /title 最多 12 字/);
  assert.match(bad(week({ cards: [card({ what: "字".repeat(41) })] })), /what 最多 40 字/);
  assert.match(bad(week({ cards: [card({ flavor: "字".repeat(25) })] })), /flavor/);
  assert.match(bad(week({ moved: [{ text: "字".repeat(31) }] })), /最多 30 字/);
});
t("去處、圖、來源要真的有", () => {
  assert.match(bad(week({ cards: [card({ go: { label: "去", room: "沒這間" } })] })), /沒有這個地方/);
  assert.match(bad(week({ cards: [card({ go: { label: "去", panel: "nope" } })] })), /沒有這個地方/);
  assert.match(bad(week({ cards: [card({ img: "/week/no.webp" })] })), /圖不在/);
  assert.match(bad(week({ cards: [card({ from: ["zzz"] })] })), /沒有這則公告/);
});
t("要是星期一、檔名對得上", () => { assert.match(bad(week({ week: "2026-12-29" })), /星期一/); });
t("repo 裡的每週主打檔都過得了檢查", () => assert.deepStrictEqual(H.load(H.DIR, { noticeIds: require("../../tools/content/notice/notices_build.cjs").ids() }).errors, []));
t("這週的那一份：整週都是它，下週沒有檔就是 null", () => {
  const list = [week()];
  assert.strictEqual(G.weekCards(list, "2026-12-28"), list[0]); assert.strictEqual(G.weekCards(list, "2027-01-03"), list[0]);
  assert.strictEqual(G.weekCards(list, "2027-01-04"), null); assert.strictEqual(G.weekCards(list, "2026-12-27"), null);
});
t("一週跳一次；開關關著就不跳", () => {
  const st = G.noticeState({}), pick = week();
  assert.strictEqual(G.cardsDue(st, pick), false, "畫面做好以前是關的");
  assert.strictEqual(G.cardsDue(st, pick, true), true);
  G.markCardsSeen(st, pick); assert.strictEqual(G.cardsDue(st, pick, true), false);
  assert.strictEqual(G.cardsDue(st, week({ week: "2027-01-04" }), true), true);
  assert.strictEqual(G.cardsDue(st, null, true), false);
});
t("舊公告沒寫 level 當一般；Discord 的重點主打排前面", () => {
  assert.strictEqual(G.noticeLevel({}), "一般"); assert.strictEqual(G.noticeLevel({ level: "主打" }), "主打");
  const mk = (title, extra) => Object.assign({ id: title, title, publish: "2026-12-28", cat: "館方公告", importance: "important", sections: [["x", ["y。"]]] }, extra);
  const l = [mk("甲甲甲"), mk("乙乙乙"), mk("丙丙丙"), mk("丁丁丁", { level: "主打", importance: "low" })];
  const out = G.dcDigestText(l, "2026-12-28", () => "其他", ["其他"]);
  assert.ok(out.indexOf("**丁丁丁**") >= 0 && out.indexOf("**丁丁丁**") < out.indexOf("**甲甲甲**"), out);
});
console.log(`${n} passed, 0 failed（公告分級、每週主打）`);
