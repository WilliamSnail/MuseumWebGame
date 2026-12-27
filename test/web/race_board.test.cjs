// 看馬的賽道圖、高低圖：每壹條賽道、每種畫面大小，字牌都不能疊、不能出框、不能放不下。
const assert = require("node:assert");

(async () => {
  const { casTrackMake } = await import("../../shared/casino/race_track.js");
  const { boardMap, boardRoute, boardFacts } = await import("../../web/src/rooms/casino/race_board.js");
  // [名字, 圖的寬, 賽道圖高, 高低圖高, 最小的字]。照手機 360×640、375×740 和電腦 1366×650、1707×850 量到的框
  const SIZES = [["p360", 306, 122, 84, 12], ["p375", 321, 250, 106, 12], ["p412", 360, 330, 130, 12], ["d1366", 398, 260, 92, 13], ["d1707", 500, 420, 125, 14]];
  const bad = [], HID = Number(process.env.HID || 0.2);
  let worst = 0, low = 1;
  for (let seed = 1; seed <= Number(process.env.SEEDS || 200); seed++) {
    const t = casTrackMake(seed, { ver: 1 }), F = boardFacts(t);
    for (const [name, W, mapH, routeH, fs] of SIZES) {
      for (const [kind, H, draw] of [["賽道圖", mapH, boardMap], ["高低圖", routeH, boardRoute]]) {
        const { boxes, lost, road } = draw(t, W, H, fs), where = `種子 ${seed}（${F.corners.length} 彎）${name} ${kind}`;
        if (lost.length) bad.push(`${where}：放不下 ${lost.join("、")}`);
        // 號碼圈蓋住的路（字沒疊到、路看不出形狀也不行）
        if (road) {
          const nums = boxes.filter(b => b.name.startsWith("彎"));
          const hid = road.filter(p => nums.some(b => p[0] > b.x0 && p[0] < b.x1 && p[1] > b.y0 && p[1] < b.y1)).length / road.length;
          worst = Math.max(worst, hid);
          // 路分成 20 段，每壹段至少要有壹半看得到（任何字牌都算蓋住）
          for (let k = 0; k < 20; k++) {
            const part = road.slice(Math.floor(road.length * k / 20), Math.floor(road.length * (k + 1) / 20));
            const seen = part.filter(p => !boxes.some(b => !b.name.endsWith("旗") && p[0] > b.x0 + 1 && p[0] < b.x1 - 1 && p[1] > b.y0 + 1 && p[1] < b.y1 - 1)).length / part.length;
            low = Math.min(low, seen);
            if (seen < 0.5) bad.push(`${where}：第 ${k + 1} 段路只看得到 ${Math.round(seen * 100)}%`);
          }
          if (hid > HID) bad.push(`${where}：號碼圈蓋住 ${Math.round(hid * 100)}% 的路`);
        }
        boxes.forEach((a, i) => {
          if (a.x0 < 0 || a.y0 < 0 || a.x1 > W || a.y1 > H) bad.push(`${where}：${a.name} 出框`);
          for (const b of boxes.slice(i + 1)) if (a.x0 < b.x1 - 0.5 && a.x1 > b.x0 + 0.5 && a.y0 < b.y1 - 0.5 && a.y1 > b.y0 + 0.5) bad.push(`${where}：${a.name} 疊到 ${b.name}`);
        });
        assert.strictEqual(boxes.filter(b => b.name.startsWith("彎")).length + lost.filter(n => n.startsWith("彎")).length, F.corners.length, `${where}：彎的號碼少了`);
      }
    }
  }
  assert.strictEqual(bad.length, 0, `${bad.length} 處：\n${bad.slice(0, 20).join("\n")}`);
  console.log(`✓ 看馬的兩張圖：很多條賽道、5 種大小，字沒有疊到，號碼圈最多蓋住 ${Math.round(worst * 100)}% 的路、每段路至少看得到 ${Math.round(low * 100)}%`);
})().catch(e => { console.error(e); process.exit(1); });
