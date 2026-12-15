// 只讀：外匯每分鐘的匯率文件（stocksFx/latest）有幾分鐘沒有新報價（12-07，翊文用籌碼買美股被「沒有新的匯率」擋）。
//   給 stock-status 用（tools/fb/fb_task.cjs）；純函式，測試在 test/tools/fx_status.test.cjs。
//   gap ＝ 那一分鐘的價不是新的（報價時間沒前進、沒抓到、換了來源），不拿來成交（shared/stock/fx.js 的 fxDocTick）。
//   12-07 以前：只要「這一分鐘」沒新報價，下單和排換匯就被擋；之後改成連續超過 NUM.casino.fx.staleMin 分鐘才擋。
const hourOf = idx => (5 + Math.floor(idx / 60)) % 24; // 遊戲日第 0 分鐘是台灣 05:00
// 遊戲日第幾分鐘 → 台灣時間 HH:MM
const hm = idx => String(hourOf(idx)).padStart(2, "0") + ":" + String(idx % 60).padStart(2, "0");
const LONG_RUN = 5; // 連續幾分鐘以上的段落列出時間（12-15 Yuga 晚上買美股被擋，要知道是哪幾分鐘）
// 一對、一天：{ n 總分鐘, miss 沒新報價幾分鐘, longest 最長連續幾分鐘, over 連續超過 max 的有幾段, overMin 那幾段裡被擋的分鐘（超過 max 之後的）, hours: { 小時: 幾分鐘 }, runs: [[開始的第幾分鐘, 連續幾分鐘]]（LONG_RUN 分鐘以上的） }
function gapStat(len, gap, max) {
  const g = [...new Set((gap || []).filter(i => Number.isInteger(i) && i >= 0 && i < len))].sort((a, b) => a - b), hours = {}, runs = [];
  let longest = 0, over = 0, overMin = 0, run = 0, prev = -2;
  const end = () => { if (run > longest) longest = run; if (run > max) { over++; overMin += run - max; } if (run >= LONG_RUN) runs.push([prev - run + 1, run]); };
  for (const i of g) { if (i === prev + 1) run++; else { end(); run = 1; } prev = i; hours[hourOf(i)] = (hours[hourOf(i)] || 0) + 1; }
  end();
  return { n: len, miss: g.length, longest, over, overMin, hours, runs };
}
// 整份文件 → 要印的那幾行。max ＝ NUM.casino.fx.staleMin
function fxStatusLines(doc, max) {
  if (!doc || typeof doc !== "object") return ["外匯：還沒有紀錄"];
  const L = [], at = doc.t ? new Date(+doc.t).toISOString() : "-", stale = Object.keys(doc.stale || {}).filter(id => doc.stale[id]);
  L.push(`外匯：遊戲日 ${doc.day || "-"}　第幾分鐘 ${doc.idx == null ? "-" : doc.idx}　最後更新 ${at}`);
  L.push("  現在沒新報價的：" + (stale.length ? stale.map(id => `${id}（${doc.lag && doc.lag[id] > 0 ? doc.lag[id] + " 分鐘" : "幾分鐘不知道"}）`).join("、") : "沒有"));
  L.push("  來源：" + (Object.keys(doc.src || {}).map(id => `${id} ${doc.src[id]}`).join("、") || "-"));
  const days = Object.keys(doc.days || {}).sort().slice(-2);
  for (const d of days) {
    const T = doc.days[d] || {}, ser = T.ser || {};
    for (const id of Object.keys(ser).sort()) {
      const s = gapStat((ser[id] || []).length, T.gap && T.gap[id], max), pct = s.n ? (s.miss / s.n * 100).toFixed(1) : "0.0";
      const hrs = Object.keys(s.hours).map(Number).sort((a, b) => a - b).map(h => `${h} 點 ${s.hours[h]}`).join("、");
      L.push(`  ${d} ${id}：${s.n} 分鐘裡 ${s.miss} 分鐘沒新報價（${pct}%），最長連續 ${s.longest} 分鐘；連續超過 ${max} 分鐘的 ${s.over} 段（之後還會被擋的共 ${s.overMin} 分鐘）` + (hrs ? `；哪幾個小時：${hrs}` : ""));
      if (s.runs.length) L.push(`    連續 ${LONG_RUN} 分鐘以上沒新報價（台灣時間）：` + s.runs.map(([a, n]) => `${hm(a)}～${hm(a + n - 1)}（${n} 分${n > max ? "，被擋 " + (n - max) + " 分" : ""}）`).join("、"));
    }
  }
  if (!days.length) L.push("  沒有每分鐘的價");
  return L;
}
module.exports = { gapStat, fxStatusLines, hourOf, hm };
