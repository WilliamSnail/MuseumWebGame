// 掃很多條隨機賽道：真的跑 race_3d.js，看鏡頭有沒有穿進橋、路面有沒有翻面、第一名在不在畫面裡、五隻同時被橋擋住多久。
//   scan(種子, 格數, 手機？) 回量到的。race_3d.test.cjs 用幾條固定的；要掃幾百條：node test/web/race_scan.cjs 200 [phone]
const { El, F, breathe, doc, stage } = require("./fake_gl.cjs"); globalThis.document = doc;
const step = async sec => { F.now += sec; for (const j of [...F.jobs]) { j.t = Math.min(1, j.t + sec / j.sec); j.fn(j.t, j.t); if (j.t >= 1) { F.jobs = F.jobs.filter(x => x !== j); j.done(); } } await breathe(); };
let M; const load = async () => (M = M || { X: await import("../../web/src/rooms/casino/race_3d.js"), C: await import("../../web/src/rooms/casino/race_course.js"), R: await import("../../shared/casino/race.js"), K: await import("../../shared/casino/race_track.js"), G: await import("../../shared/core/logic.js"), V: (await import("three")).Vector3, T: await import("../../web/src/rooms/casino/race_time.js") });
const GAP = 0.75, SIDE = 2.72 * GAP;
async function scan(seed, L, phone, sec = 0.1) {
  const { X, C, R, K, G, T, V } = await load(), v = { race: seed, L, track: seed, ver: K.CAS_TRACK_VER, wax: false, up: null, who: [], things: [], fav: [], form: [1, 1, 1, 1, 1], pepe: [1, 1, 1, 1, 1].map(form => ({ form })), runSec: R.casRaceRunSec(L) }, [w, h] = phone ? [310, 344] : [1234, 306];
  globalThis.innerWidth = phone ? 375 : 1366; F.still = false; F.gpu = true; F.pictures = true; doc.hidden = false; F.jobs = [];
  const it = await X.makeRace({ host: new El("div", w, h), now: () => F.now * 1000 }), start = (F.now + 3) * 1000, run = R.casRaceRun(v, G.mulberry32(seed * 7 + 1)), race = { ...v, step: "run", run: { ...run, start }, until: start + (v.runSec - 3) * 1000 }, t = T.raceTime(race), { HIGH } = C, out = { seed, L, flip: 0, dive: 0, lost: 0, hidden: 0, mine: 0, off: 0, spin: 0, blind: 0, jump: 0, small: 99, some: 0, sec: t.end };
  // 路面：左右兩邊都要一直往前，往回走就是打折翻面（1 公分以內看不出來）
  const track = C.courseTrack(v), on = C.placeOn(track), edge = (d, i) => { const q = on(d, i); return { x: q.x, y: q.z }; }, pts = []; for (let d = 0; d <= L; d += 0.1) pts.push([edge(d, -0.72), edge(d, 4.72), track.lane(d, 2)]);
  for (let i = 1; i < pts.length; i++) { const a = track.lane(i * 0.1 - 0.05, 2).方向角; [0, 1].forEach(k => { const p = pts[i - 1][k], q = pts[i][k]; if ((q.x - p.x) * Math.cos(a) + (q.y - p.y) * Math.sin(a) < -0.01) out.flip++; }); }
  const decks = pts.filter(q => q[2].h > 0.4).map(q => q[2]), bet = { bets: [{ k: "win", p: seed % 5 }] };
  it.set({ ...race, step: "bet", run: null }, bet); it.play(race, bet); let hid = 0, own = 0, faced = []; let was = null;
  while (F.now - start / 1000 < t.end) {
    await step(sec); const at = F.now - start / 1000; if (at < 0.5) continue; stage.view.draw(stage.ren); const cam = stage.ren.cam, body = it.peek().body, me = [0, 1, 2, 3, 4].map(p => ({ x: body[p * 4], y: body[p * 4 + 1] + 0.45, d: it.peek().at[p] }));
    // 五隻的 z 沒有在 peek 裡，用跑道算
    me.forEach((m, p) => { m.z = track.lane(m.d, p).y; }); const c = cam.position;
    if (decks.some(q => Math.hypot(q.x - c.x, q.h * HIGH - c.y, q.y - c.z) < cam.near + 1) || c.y < 3) out.dive++;
    const under = m => decks.some(q => { const y = q.h * HIGH; if (y < m.y + 0.1) return false; const k = (y - m.y) / (c.y - m.y), x = m.x + (c.x - m.x) * k - q.x, z = m.z + (c.z - m.z) * k - q.y, a = q.方向角; return Math.abs(x * Math.cos(a) + z * Math.sin(a)) < 0.1 && Math.abs(-x * Math.sin(a) + z * Math.cos(a)) < SIDE; });
    if (me.some(under)) out.some += sec; hid = me.every(under) ? hid + sec : 0; out.hidden = Math.max(out.hidden, hid); out.blind += me.filter((m, p) => under(m) && it.peek().open[p] < 0.5).length * sec; own = under(me[seed % 5]) ? own + sec : 0; out.mine = Math.max(out.mine, own); // 你押的那隻
    // 身體跟路差幾度、壹秒轉幾度。滑倒、絆倒不算
    const yaw = it.peek().yaw, deg = x => Math.abs(Math.atan2(Math.sin(x), Math.cos(x))) * 180 / Math.PI; yaw.forEach((y, p) => { if (y == null) return; out.off = Math.max(out.off, deg(y - Math.PI / 2 + track.lane(me[p].d, p).方向角)); if (faced[p] != null) out.spin = Math.max(out.spin, deg(y - faced[p]) / sec); }); faced = yaw;
    const lead = it.standing().order[0], [x, y] = it.spot(lead); if (at < t.win && (x < 8 || x > w - 8 || y < 4 || y > h - 24)) out.lost += sec;
    const see = q => { const o = new V(q.x, q.y, q.z).project(cam); return [(o.x + 1) / 2 * w, (1 - o.y) / 2 * h]; }, m = { ...me[lead] }; if (was) { const [a, b] = see(was.m), far = Math.hypot(a - was.at[0], b - was.at[1]) / sec; if (at < t.end && far > out.jump) { out.jump = far; out.when = at; } } was = { m, at: see(m) }; if (process.argv[4]) console.log(at.toFixed(1), lead, Math.round(x), Math.round(y), it.peek().high.toFixed(0), m.d.toFixed(1), Math.round(out.jump)); out.small = Math.min(out.small, it.peek().high);
  }
  it.free(); return out;
}
module.exports = { scan };
if (require.main === module) (async () => {
  for (const k of ["setInterval", "setTimeout"]) { const real = globalThis[k]; globalThis[k] = (...a) => real(...a).unref(); }
  const n = +process.argv[2] || 200, phone = process.argv[3] === "phone", all = []; if (process.argv[4]) { console.log(await scan(+process.argv[4], 50 + (process.argv[4] * 17) % 56, phone, 0.2)); process.exit(0); } for (let i = 1; i <= n; i++) all.push(await scan(i, 50 + (i * 17) % 56, phone, 0.2));
  const top = (k, m = 5) => all.slice().sort((a, b) => b[k] - a[k]).slice(0, m).map(r => `${r.seed} 號 ${r.L} 格 ${r[k].toFixed(1)}`).join("、");
  console.log(`${n} 條（${phone ? "手機" : "電腦"}）：翻面的 ${all.filter(r => r.flip).length} 條、鏡頭碰到橋的 ${all.filter(r => r.dive).length} 條、第一名不在畫面裡超過 0.5 秒的 ${all.filter(r => r.lost > 0.5).length} 條、五隻同時被擋超過 2 秒的 ${all.filter(r => r.hidden > 2).length} 條`);
  console.log("翻面最多：" + top("flip") + "\n看不到第一名最久：" + top("lost") + "\n同時被擋最久：" + top("hidden") + "\n押的那隻被橋蓋住最久：" + top("mine") + "；超過半秒的 " + all.filter(r => r.mine > 0.5).length + " 條\n被蓋住而橋面沒開洞（五隻加起來幾秒）：" + top("blind") + "\n身體跟路差最多幾度：" + top("off") + "；一秒最多轉幾度：" + top("spin") + "\n有哪隻被擋（共幾秒）：" + top("some") + "\n地板在畫面上動得最快（每秒幾點）：" + top("jump") + "\n佩佩最小：" + Math.min(...all.map(r => r.small)).toFixed(0) + " 點"); process.exit(0);
})();
