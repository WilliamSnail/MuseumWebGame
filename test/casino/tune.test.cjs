// 德州賭神版的出場曲（shared/casino/tune.js，決定 0274）：node test/casino/tune.test.cjs（npm test 也會跑）
// 預設不放、只認那幾首、傳統版和開關關著什麼都不加、賭神版的桌子看得到誰選了什麼。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load({ __realMoney: true }); try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 6).join("\n    ")); } finally { G.setRng(null); } };
const DAY = "2026-12-27", NOW = 1_000_000;
const wallet = G => { const w = G.casWalletFix(G.casWalletNew(), DAY); w.chips = 1e7; return w; };
function table(G, ed) {
  const house = G.casHouseFix(G.casHouseNew(), DAY).house, ctx = { wallets: {}, house, day: DAY, hlog: [] }, t = G.casHNew({ pid: "p1", lv: 0, now: NOW });
  if (ed) t.ed = ed;
  for (const u of ["A", "B"]) { ctx.wallets[u] = wallet(G); assert.ok(G.casHBuyin(t, u, u, 100000, ctx.wallets[u], ctx).ok); }
  return { t, ctx };
}
T("預設不放；選、重選、取消；不認得的不收", G => {
  const w = wallet(G);
  assert.ok(!(w.hdi && w.hdi.tune));
  assert.deepStrictEqual([G.casTuneSet(w, "b").write, w.hdi.tune], [true, "b"]);
  assert.strictEqual(G.casTuneSet(w, "b").write, false);
  for (const bad of ["zz", "toString"]) assert.ok(!G.casTuneSet(w, bad).ok);
  assert.ok(G.casTuneSet(w, "").write); assert.ok(!("tune" in w.hdi));
});
T("賭神版：全桌看得到誰選了什麼；沒選的沒有那一欄", G => {
  const { t, ctx } = table(G, "god"); G.casTuneSet(ctx.wallets.A, "c");
  const v = G.casHView(t, "B", NOW, ctx), by = u => v.seats.find(s => s.uid === u);
  assert.strictEqual(by("A").tune, "c"); assert.ok(!("tune" in by("B"))); assert.strictEqual(v.tune, "");
  assert.strictEqual(G.casHView(t, "A", NOW, ctx).tune, "c");
});
T("傳統版、道具總開關關著：畫面沒有任何出場曲的欄位", G => {
  for (const ed of [null, "god"]) {
    G.NUM.casino.holdem.items.on = ed === null;
    const { t, ctx } = table(G, ed); ctx.wallets.A.hdi = { tune: "a" };
    const v = G.casHView(t, "B", NOW, ctx);
    assert.ok(!("tune" in v) && v.seats.every(s => !("tune" in s)), String(ed));
  }
  G.NUM.casino.holdem.items.on = false; assert.ok(!G.casTuneSet(wallet(G), "a").ok);
});
T("每一首都有聲音檔，單檔 150 KB 以內", G => {
  const fs = require("fs"), path = require("path");
  for (const x of G.HD_TUNES) assert.ok(fs.statSync(path.join(__dirname, "../../web/public/sfx", x.file + ".mp3")).size <= 150 * 1024, x.name);
  for (const id of ["a", "b", "c", "d"]) assert.ok(G.HD_TUNES.some(x => x.id === id), "原本的 id 存在錢包裡，不能拿掉：" + id);
});
const playing = (G, ed = "god") => { const x = table(G, ed); G.hiGift(x.ctx.wallets.A); assert.ok(G.casHStart(x.t, x.ctx, NOW).ok); return x; };
const press = (G, x, uid, more = {}, now = NOW) => G.casHItem(x.t, uid, Object.assign({ item: "radio", hand: x.t.hand }, more), x.ctx, now);
T("收音機：關著什麼都不加、按不動", G => {
  G.NUM.casino.holdem.items.radio = false;
  const x = playing(G);
  assert.ok(!("radio" in G.casHView(x.t, "A", NOW, x.ctx)));
  assert.ok(!press(G, x, "A", { tune: "a" }).ok); assert.ok(!x.t.hiRadio);
});
T("收音機：開打才能按、先選一首、一人一手一次、前一首放完才輪下一首、蓋牌也能按", G => {
  G.NUM.casino.holdem.items.radio = true;
  const w = table(G, "god"); assert.strictEqual(press(G, w, "A", { tune: "a" }).reason, "開局以後才能放。");
  const x = playing(G), ms = G.HD_TUNES.find(t => t.id === "e").sec * 1000;
  assert.strictEqual(press(G, x, "A").reason, "先選一首。");
  assert.ok(!press(G, x, "A", { tune: "zz" }).ok);
  assert.ok(press(G, x, "A", { tune: "e" }).ok); assert.strictEqual(x.ctx.wallets.A.hdi.radio, "e"); assert.ok(!x.ctx.wallets.A.hdi.tune, "跟出場曲分開");
  assert.ok(press(G, x, "A", { tune: "e" }).again); assert.strictEqual(press(G, x, "A", { tune: "a" }).reason, "這手放過了。");
  assert.strictEqual(press(G, x, "B", { tune: "a" }).reason, "等這首放完。");
  const v = G.casHView(x.t, "B", NOW + 1, x.ctx);
  assert.deepStrictEqual([v.radio.why, v.radio.until], ["等這首放完。", NOW + ms]); assert.strictEqual(v.hi.pub.filter(e => e.k === "radio")[0].tune, "e");
  G.casTuneSet(x.ctx.wallets.B, "c"); x.t.seats.B.st = "fold";
  assert.strictEqual(press(G, x, "B", {}, NOW + ms).tune, "c", "沒選過收音機的先跟出場曲一樣");
  assert.strictEqual(press(G, x, "A", { hand: x.t.hand - 1 }).stale, true);
});
T("收音機：結算時也能放；同一手第二次被擋、跨到下一手鎖還在、晚到的重送不會再放（翊文 12-27）", G => {
  G.NUM.casino.holdem.items.radio = true;
  const x = playing(G), sec = id => G.HD_TUNES.find(t => t.id === id).sec * 1000;
  x.t.phase = "over";
  assert.strictEqual(G.casHView(x.t, "A", NOW, x.ctx).radio.why, "");
  assert.ok(press(G, x, "A", { tune: "g" }).ok); assert.strictEqual(x.t.hiRadio.until, NOW + sec("g"), "照那首的長度鎖");
  assert.ok(press(G, x, "A", { tune: "g" }).again); assert.strictEqual(press(G, x, "A", { tune: "a" }).reason, "這手放過了。");
  const hand = x.t.hand;
  assert.ok(G.casHStart(x.t, x.ctx, NOW + 1000).ok); assert.strictEqual(x.t.hand, hand + 1);
  assert.strictEqual(press(G, x, "A", { hand, tune: "g" }, NOW + 1500).stale, true, "上一手的重送不在這手再放一次");
  assert.ok(!x.t.seats.A.hi || !x.t.seats.A.hi.radio);
  assert.strictEqual(press(G, x, "A", { tune: "a" }, NOW + 2000).reason, "等這首放完。", "跨到下一手，鎖還在");
  assert.ok(press(G, x, "A", { tune: "a" }, NOW + sec("g")).ok); assert.strictEqual(x.t.hiRadio.until, NOW + sec("g") + sec("a"));
  x.t.phase = "wait"; assert.strictEqual(press(G, x, "B", { tune: "a" }, NOW + 60000).reason, "開局以後才能放。");
});
T("收音機：歌跨到下一手還知道誰在放；放完就沒有；放的人離桌也不壞", G => {
  G.NUM.casino.holdem.items.radio = true;
  const x = playing(G), ms = G.HD_TUNES.find(t => t.id === "g").sec * 1000, by = (u, at) => { const r = G.casHView(x.t, u, at, x.ctx).radio; return r && r.by ? JSON.parse(JSON.stringify(r.by)) : null; };
  assert.strictEqual(by("B", NOW), null, "沒人放的時候沒有");
  x.t.phase = "over"; assert.ok(press(G, x, "A", { tune: "g" }).ok);
  const want = { uid: "A", nick: "A", tune: "g" };
  assert.deepStrictEqual(by("B", NOW + 1), want);
  assert.ok(G.casHStart(x.t, x.ctx, NOW + 1000).ok);
  assert.deepStrictEqual(by("B", NOW + 1500), want, "換手還在");
  G.casHLeave(x.t, "A", x.ctx, NOW + 1800);
  assert.deepStrictEqual(by("B", NOW + 2000), want, "放的人離桌了，名字照樣在");
  assert.strictEqual(by("B", NOW + ms), null, "放完就沒有");
});
T("收音機：傳統版沒有", G => {
  G.NUM.casino.holdem.items.radio = true;
  const x = playing(G, null);
  assert.ok(!press(G, x, "A", { tune: "a" }).ok); assert.ok(!("radio" in G.casHView(x.t, "A", NOW, x.ctx)));
});
// mp3 有幾秒：一格一格數 MPEG-1 Layer III 的框
const mp3Sec = b => {
  const BR = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], SR = [44100, 48000, 32000];
  let i = b.slice(0, 3).toString() === "ID3" ? 10 + ((b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9]) : 0, sec = 0;
  while (i + 4 <= b.length) {
    const br = BR[b[i + 2] >> 4], sr = SR[(b[i + 2] >> 2) & 3];
    if (b[i] !== 0xff || (b[i + 1] & 0xfe) !== 0xfa || !br || !sr) { i++; continue; }
    sec += 1152 / sr; i += Math.floor(144000 * br / sr) + ((b[i + 2] >> 1) & 1);
  }
  return sec;
};
T("每首都放得完：長度不超過 tuneMs，寫的秒數跟聲音檔對得上", G => {
  const fs = require("fs"), path = require("path");
  for (const x of G.HD_TUNES) { const s = mp3Sec(fs.readFileSync(path.join(__dirname, "../../web/public/sfx", x.file + ".mp3"))); assert.ok(s > 1 && s <= G.NUM.casino.holdem.items.tuneMs / 1000, x.name + " " + s.toFixed(2) + " 秒"); assert.ok(x.sec >= s && x.sec - s < 0.3 && x.sec <= G.NUM.casino.holdem.items.tuneMs / 1000, x.name + "：寫 " + x.sec + "，實際 " + s.toFixed(2)); }
});
console.log(`tune: ${pass} 通過，${fail} 失敗`);
process.exit(fail ? 1 : 0);
