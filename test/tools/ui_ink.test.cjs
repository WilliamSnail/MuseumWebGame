// 字看不看得見（tools/check/ui_ink.cjs）的測試：自己做小張的圖，不開瀏覽器。
const assert = require("assert"), zlib = require("zlib");
const { decodePng, judge, clashes, chunks, need, ratio, lum } = require("../../tools/check/ui_ink.cjs");

// 做一張 PNG（每一列用不同的壓法，五種都走到）
function png(w, h, at) {
  const rows = []; let prev = Buffer.alloc(w * 3);
  for (let y = 0; y < h; y++) {
    const line = Buffer.alloc(w * 3); for (let x = 0; x < w; x++) at(x, y).forEach((v, j) => { line[x * 3 + j] = v; });
    const f = y % 5, out = Buffer.alloc(w * 3 + 1); out[0] = f;
    for (let i = 0; i < line.length; i++) {
      const a = i >= 3 ? line[i - 3] : 0, b = prev[i], c = i >= 3 ? prev[i - 3] : 0, q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c);
      out[i + 1] = line[i] - [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f];
    }
    rows.push(out); prev = line;
  }
  const part = (t, d) => { const n = Buffer.alloc(8); n.writeUInt32BE(d.length); n.write(t, 4, "latin1"); return Buffer.concat([n, d, Buffer.alloc(4)]); }, head = Buffer.alloc(13);
  head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.alloc(8), part("IHDR", head), part("IDAT", zlib.deflateSync(Buffer.concat(rows))), part("IEND", Buffer.alloc(0))]);
}
{ const at = (x, y) => [x * 7 % 256, y * 13 % 256, (x * y) % 256], p = decodePng(png(9, 11, at)); assert.deepStrictEqual([p.w, p.h, p.n], [9, 11, 3]); for (let y = 0; y < 11; y++) for (let x = 0; x < 9; x++) assert.deepStrictEqual([...p.d.subarray((y * 9 + x) * 3, (y * 9 + x) * 3 + 3)], at(x, y), `讀錯 ${x},${y}`); }

// 四個字、每個字 20px。ink：哪幾個字真的畫得出來；fg 字色、bg 底色
const W = 80, H = 20, pic = f => decodePng(png(W, H, f)), glyph = (x, y) => x % 20 > 4 && x % 20 < 15 && y > 3 && y < 16 && (x + y) % 3 === 0;
const line = (fg, a = 1) => ({ x: 0, y: 0, w: W, h: H, fs: 20, c: [...fg, a] });
const run = (fg, bg, show = () => true) => { const B = pic(() => bg), A = pic((x, y) => (glyph(x, y) && show(Math.floor(x / 20)) ? fg : bg)); return judge(line(fg), A, B, A); };
{ const r = run([0, 0, 0], [255, 255, 255]); assert.strictEqual(r.seen, 1); assert.ok(Math.abs(r.con - 21) < 0.1, "黑字白底是 21"); }
{ const r = run([0, 0, 0], [255, 255, 255], i => i < 2); assert.strictEqual(r.seen, 0.5, "後面兩個字被蓋住"); assert.ok(r.at[0] > 40, "蓋住的地方在後半"); }
assert.strictEqual(run([0, 0, 0], [255, 255, 255], () => false).seen, 0, "整行都被蓋住");
{ const r = run([120, 90, 40], [130, 100, 50]); assert.strictEqual(r.seen, 1, "太淡不是被蓋住"); assert.ok(r.con < 1.3, "對比很低要量得出來"); }
{ const bg = [255, 255, 255], B = pic(() => bg), A = pic((x, y) => (glyph(x, y) ? [0, 0, 0] : bg)), A2 = pic((x, y) => [(x * 40) % 255, (y * 40) % 255, 9]); assert.strictEqual(judge(line([0, 0, 0]), A, B, A2).seen, null, "一直在動的地方不下結論"); }
{ const B = pic(() => [255, 255, 255]), A = pic((x, y) => (glyph(x, y) ? [128, 128, 128] : [255, 255, 255])), r = judge(line([0, 0, 0], 0.5), A, B, A); assert.ok(r.con < 4.1 && r.con > 3.8, "半透明的黑字照混出來的灰算"); }
{ const bg = [250, 240, 210], B = pic(() => bg), A = pic((x, y) => (glyph(x, y) ? [40, 20, 10] : bg)); assert.ok(judge(line([245, 235, 200]), A, B, A).con > 10, "樣式說很淡、圖上明明很清楚：信圖"); }
assert.ok(Math.abs(ratio(lum(119, 119, 119), lum(255, 255, 255)) - 4.48) < 0.01, "WCAG 的公式");
assert.strictEqual(need({ fs: 24 }), 3); assert.strictEqual(need({ fs: 19, bold: true }), 3); assert.strictEqual(need({ fs: 19 }), 4.5);

assert.deepStrictEqual(chunks("　莊家"), [[1, 3]], "前面的全形空白不算字"); assert.deepStrictEqual(chunks("起始籌碼）　"), [[0, 5]]); assert.deepStrictEqual(chunks("a b\n  c"), [[0, 7]], "一般的空白不切");
// 字疊字：上下兩行的行高碰到不算，同一段字的兩行不算
const T = (id, x, y, w, h, fs) => ({ id, x, y, w, h, fs });
assert.strictEqual(clashes([T("1.0", 0, 0, 40, 16, 12), T("2.0", 20, 2, 40, 16, 12)]).length, 1, "可補簽疊到冬至");
assert.strictEqual(clashes([T("1.0", 0, 0, 40, 24, 12), T("2.0", 0, 18, 40, 24, 12)]).length, 0, "只是行高碰到");
assert.strictEqual(clashes([T("1.0", 0, 0, 40, 16, 12), T("1.1", 10, 2, 40, 16, 12)]).length, 0, "同一段字");
assert.strictEqual(clashes([Object.assign(T("1.0", 0, 0, 40, 16, 12), { bar: 9 }), T("2.0", 20, 2, 40, 16, 12)]).length, 0, "內容捲到固定的列底下");
// 手機滑不滑得動：哪些擋（ui_swipe.cjs 檔頭的標準）
{ const S = require("../../tools/check/ui_swipe.cjs"), w = o => Object.assign({ need: true, n: 36, tap: [], under: [], blocked: [], small: [] }, o), of = n => Array(n).fill("div");
  assert.deepStrictEqual(S.fails(w({ blocked: of(8), stuck: 60 })), [], "四分之一以下、黏住多高都不擋"); assert.strictEqual(S.fails(w({ blocked: of(5), small: of(4) })).length, 1, "推不動＋卡小框到四分之一");
  assert.strictEqual(S.fails(w({ tap: ["button「買」"], under: ["p「字」 ← div.bar"] })).length, 2); assert.deepStrictEqual(S.fails({ need: false }), []); }
// 舊問題清單（ui_reach_known.json）：舊的不擋、新的擋、全部大小都量過又沒再出現才說可以刪
{ const R = require("../../tools/check/ui_reach.cjs"), z = Object.keys(R.SIZES), old = { "bank:股票｜突出去｜button「買 N 股」": "誰在修" };
  const j = R.judgeRows([{ id: "bank:股票", size: "p375", cut: ["button「買 10 股」 只露出 8 成"], faint: [{ el: "b「37」", con: 1.2 }, { el: "p「說明」", con: 2.8 }] }], old);
  assert.deepStrictEqual(j.old.map(x => x.key), Object.keys(old), "數字不同也認得是同一件"); assert.deepStrictEqual(j.fresh.map(x => x.key), ["bank:股票｜字太淡｜b「N」"], "對比 2 以上只印出來");
  { const k = "origin:weekly｜突出去｜button.og-bk.og-c-week「書名」", b = kind => R.judgeRows([{ id: "origin:weekly", size: "p360", [Object.entries(R.STOP).find(x => x[1] === kind)[0]]: ["button.og-bk.og-c-week「新 的 一 本」 只露出 9 成"] }], { [k]: "不用修" }); assert.strictEqual(b("突出去").fresh.length, 0, "書名每週換，書架上的書算同一件"); assert.strictEqual(b("點不到").fresh.length, 1, "書點不到還是要擋"); }
  assert.deepStrictEqual(R.judgeRows([{ id: "bank:股票", size: "p375" }], old).gone, [], "只量一種大小，不能說修好了"); assert.deepStrictEqual(R.judgeRows(z.map(s => ({ id: "bank:股票", size: s })), old).gone, Object.keys(old));
  for (const [k, v] of Object.entries(JSON.parse(require("fs").existsSync(R.KNOWN) ? require("fs").readFileSync(R.KNOWN, "utf8") : "{}").known || {})) assert.ok(v && Object.values(R.STOP).includes(k.split("｜")[1]) && R.SCREENS.some(s => (s.as || s.id + (s.q ? "?" + s.q : "")) === k.split("｜")[0]), "舊問題清單這條不對：" + k);
  { const k = "codex｜點不到｜button「買」", g = (...z) => R.judgeRows(z.map(size => ({ id: "codex", size, hit: ["button「買」 ← 圖"] })), { [k]: "只有 d820：下一支修" }).fresh.length; assert.deepStrictEqual([g("d820"), g("d820", "p360")], [0, 1], "只有那種大小算舊的，手機也出現就要擋"); }
  for (const b of [[900, 100, 80, 30], [-300, -300, 50, 50], [100, 2000, 80, 30], [100, 100, 80, 30]]) { const c = R.clipOf([...b, 820, 850]); assert.ok(c.width >= 200 && c.height >= 200 && c.x >= 0 && c.y >= 0 && c.x + c.width <= 820 && c.y + c.height <= 850, "在畫面外面也要裁得到：" + b); }
  R.soon(new Promise(() => {}), 20, "d820").then(() => assert.fail("卡住要報錯"), e => assert.ok(/沒有回應/.test(e.message)));
  // 誰在修：取最長的那一行；每一件不是有人在修，就要寫不用修的原因
  assert.strictEqual(R.whoFix("bank:股票:sell｜突出去｜x", { bank: "甲", "bank:股票": "乙" }), "乙"); assert.strictEqual(R.whoFix("hall｜突出去｜x", { bank: "甲" }), "");
  const J = JSON.parse(require("fs").readFileSync(R.KNOWN, "utf8")); for (const [k, v] of Object.entries(J.known)) assert.ok(/^不用修|^舊的地下/.test(v) || R.whoFix(k, J.誰在修), "沒寫誰在修：" + k);
  for (const k of Object.keys(J.誰在修)) assert.ok(Object.keys(J.known).some(x => x.startsWith(k)), "這個地方修完了，把「誰在修」那一行刪掉：" + k); }
console.log("ui_ink：讀圖、被蓋住、太淡、會動的跳過、字疊字 ✓");
