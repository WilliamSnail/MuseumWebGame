// 掌聲門檻、整點鐘聲的判斷（11-16）
const assert = require("assert");
// mp3 幾秒：一格一格數（12-25：兩個檔放反、每 1.15 秒又疊一份，聽起來全糊在一起）
const seconds = id => {
  const b = require("fs").readFileSync(require("path").join(__dirname, "../../web/public/sfx", id + ".mp3"));
  let i = b.slice(0, 3).toString() === "ID3" ? 10 + ((b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9]) : 0, t = 0;
  while (i + 4 < b.length) {
    const v = (b[i + 1] >> 3) & 3, br = b[i + 2] >> 4, sr = (b[i + 2] >> 2) & 3;
    if (b[i] !== 0xff || (b[i + 1] & 0xe6) !== 0xe2 || !br || br === 15 || sr === 3) { i++; continue; }
    const full = v === 3, rate = [44100, 48000, 32000][sr] / (full ? 1 : v === 2 ? 2 : 4), bps = (full ? [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320] : [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160])[br] * 1000, n = full ? 1152 : 576;
    t += n / rate; i += Math.floor(n / 8 * bps / rate) + ((b[i + 2] >> 1) & 1);
  }
  return t;
};

(async () => {
  const A = await import("../../shared/social/applause.js");
  const T = (y, mo, d, h, mi, s = 0) => Date.UTC(y, mo - 1, d, h - 8, mi, s); // 台灣時間 → 毫秒
  assert.strictEqual(A.taipeiHour(T(2026, 11, 16, 0, 0)), 0);
  assert.strictEqual(A.taipeiHour(T(2026, 11, 16, 23, 59, 59)), 23);
  assert.strictEqual(A.taipeiHour(T(2026, 11, 16, 7, 30)), 7);
  // 12 小時制：0 和 12 都敲 12 下
  assert.deepStrictEqual([0, 1, 11, 12, 13, 23].map(A.chimeCount), [12, 1, 11, 12, 1, 11]);
  // 跨過整點才響
  assert.ok(A.chimeDue(T(2026, 11, 16, 9, 59, 50), T(2026, 11, 16, 10, 0, 5)));
  assert.ok(A.chimeDue(T(2026, 11, 16, 23, 59, 50), T(2026, 11, 17, 0, 0, 5)));
  assert.ok(!A.chimeDue(T(2026, 11, 16, 10, 0, 5), T(2026, 11, 16, 10, 0, 20)), "同壹個鐘點不敲");
  assert.ok(!A.chimeDue(null, T(2026, 11, 16, 10, 0, 5)), "剛開遊戲不補敲");
  assert.ok(!A.chimeDue(T(2026, 11, 16, 9, 0), T(2026, 11, 16, 10, 5)), "睡了很久醒來不補敲");
  // 展廳高分：只有「跨過」才響
  const t = A.APPLAUSE.hallScore;
  assert.ok(A.hallApplauseDue(t - 1, t) && A.hallApplauseDue(0, 100));
  assert.ok(!A.hallApplauseDue(t, t + 5) && !A.hallApplauseDue(t - 5, t - 1));
  // 拍賣成交
  assert.ok(A.aucDealDone(["「畫」賣出，100"]) && A.aucDealDone(["拍到「畫」，付 1"]));
  assert.ok(!A.aucDealDone(["「畫」沒有拍到，鎖住的籌碼退回。"]) && !A.aucDealDone([]));
  // 滴答敲之前放完，鐘聲最多疊到下一下（檔案放反、間隔太短都會擋下）
  const C = A.CHIME, tick = seconds(C.tick), gong = seconds(C.strike);
  assert.ok(tick > 1 && gong > 1, `讀不到長度 ${tick} ${gong}`);
  assert.ok(tick * 1000 <= C.strikeAfterMs, `滴答 ${tick.toFixed(1)} 秒，第一下 ${C.strikeAfterMs} 就敲了`);
  assert.ok(gong * 1000 < 2 * C.strikeGapMs, `鐘聲 ${gong.toFixed(1)} 秒，間隔 ${C.strikeGapMs} 會三下疊在一起`);
  console.log("1 passed, 0 failed（掌聲和整點鐘）");
})().catch(e => { console.error(e); process.exit(1); });
