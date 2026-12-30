// 公告分四級、每週主打（決定 0286）
const assert = require("assert");
const { load } = require("../load_shared.cjs");
const H = require("../../tools/content/notice/highlights.cjs");
const G = load();
let n = 0;
const t = (name, fn) => { fn(); n++; };
const card = o => Object.assign({ title: "新玩法：賽馬", what: "押哪隻佩佩跑第壹", go: { label: "去看賽馬", room: "casino" }, from: ["a"] }, o);
const week = o => Object.assign({ week: "2026-12-28", cards: [card()] }, o);
// 假的 webp 檔頭（VP8X）：寬高、有沒有透明、幾個位元組
const webp = (w = 960, h = 720, alpha = true, size = 40) => { const b = Buffer.alloc(size); b.write("RIFF", 0); b.write("WEBPVP8X", 8); b[20] = alpha ? 0x10 : 0; b.writeUIntLE(w - 1, 24, 3); b.writeUIntLE(h - 1, 27, 3); return b; };
const env = Object.assign({ noticeIds: ["a"], hasImg: p => p === "/week/a.webp" || p === "/casino/b.webp", readImg: () => webp() }, H.places());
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
t("去得到廳裡的哪一頁，那一頁要真的有", () => {
  const to = go => bad(week({ cards: [card({ go: Object.assign({ label: "去看看" }, go) })] }));
  assert.strictEqual(to({ panel: "casino", params: { game: "race" } }), ""); assert.strictEqual(to({ room: "bank", params: { tab: "stock" } }), "");
  assert.strictEqual(to({ room: "hall", params: { tab: "weekly" } }), "");
  assert.match(to({ panel: "casino", params: { game: "nope" } }), /沒有這一頁/); assert.match(to({ room: "bank", params: { tab: "nope" } }), /沒有這一頁/); assert.match(to({ room: "lobby", params: { tab: "x" } }), /沒有分頁/);
});
t("列出來的頁，那個房間的程式裡真的有", () => {
  const fs = require("fs"), path = require("path"), src = path.join(__dirname, "../../web/src");
  const all = fs.readdirSync(src, { recursive: true }).map(String).filter(f => f.endsWith(".js")).map(f => fs.readFileSync(path.join(src, f), "utf8")).join("\n");
  for (const [room, list] of Object.entries(H.PAGES)) for (const v of list) assert.ok(all.includes('"' + v + '"'), room + " 的 " + v);
  assert.ok(env.pages.casino.game.includes("race") && env.pages.casino.tab.includes("diner") && env.pages.bank.tab.includes("stock"));
});
t("沒圖的卡：畫面打開以後才擋", () => {
  assert.strictEqual(bad(week()), "");
  assert.match(H.check(week(), "2026-12-28.json", Object.assign({}, env, { needImg: true })).join(), /要有圖/);
});
t("專門畫的圖卡圖：格式不對會擋；現成的圖不管尺寸", () => {
  assert.strictEqual(H.artProblem(webp()), "");
  assert.match(H.artProblem(webp(800, 600)), /960×720，現在 800×600/); assert.match(H.artProblem(webp(960, 720, false)), /去背/);
  assert.match(H.artProblem(webp(960, 720, true, 121 * 1024)), /121 KB/); assert.match(H.artProblem(Buffer.from("PNG")), /webp/);
  const bad1 = { readImg: () => webp(10, 10) };
  assert.match(H.check(week({ cards: [card({ img: "/week/a.webp" })] }), "2026-12-28.json", Object.assign({}, env, bad1)).join(), /圖卡圖要/);
  assert.deepStrictEqual(H.check(week({ cards: [card({ img: "/casino/b.webp" })] }), "2026-12-28.json", Object.assign({}, env, bad1)), []);
});
t("要是星期一、檔名對得上", () => { assert.match(bad(week({ week: "2026-12-29" })), /星期一/); });
t("repo 裡的每週主打檔都過得了檢查", () => assert.deepStrictEqual(H.load(H.DIR, { noticeIds: require("../../tools/content/notice/notices_build.cjs").ids() }).errors, []));
t("這週的那一份：整週都是它，下週沒有檔就是 null", () => {
  const list = [week()];
  assert.strictEqual(G.weekCards(list, "2026-12-28"), list[0]); assert.strictEqual(G.weekCards(list, "2027-01-03"), list[0]);
  assert.strictEqual(G.weekCards(list, "2027-01-04"), null); assert.strictEqual(G.weekCards(list, "2026-12-27"), null);
});
t("地圖掛「本週主打」的房間：room、panel 都算，重複只掛壹次，地圖上沒有的不掛", () => {
  const pick = { cards: [{ go: { room: "workshop" } }, { go: { panel: "casino" } }, { go: { panel: "casino" } }, { go: { panel: "weekly" } }] };
  assert.strictEqual(G.weekRooms(pick, ["gallery", "casino", "workshop"]).join(), "casino,workshop");
  assert.strictEqual(G.weekRooms(null, ["casino"]).length, 0);
});
t("一週跳一次；開關關掉就不跳", () => {
  const st = G.noticeState({}), pick = week();
  assert.strictEqual(G.cardsDue(st, pick), true, "開關開著"); assert.strictEqual(G.cardsDue(st, pick, false), false, "關掉就不跳");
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
