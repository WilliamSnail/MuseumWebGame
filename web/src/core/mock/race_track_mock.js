// 開發用：照真的規則在隨機賽道上跑壹場（決定 0270）。race3d_mock.js（只看跑道）和 race_mock.js（真的賽馬頁，&track=第幾格）共用
//   網址：&seed=種子、&len=幾格（沒加是 2、105，有三處交叉）、&run=哪壹串亂數、&wax 打蠟、&sky=day／night 白天或晚上
import { CAS_TRACK_VER } from "../../../../shared/casino/race_track.js";
import { casRaceAboutSec, casRaceRun, casRaceRunSec } from "../../../../shared/casino/race.js";
import { casRaceFit } from "../../../../shared/casino/race_odds.js";
import { mulberry32 } from "../../../../shared/core/logic.js";
import { raceTime } from "../../rooms/casino/race_time.js";

export function trackMock() {
  const q = new URLSearchParams(location.search), L = Number(q.get("len") || 105), base = { L, track: Number(q.get("seed") || 2), ver: CAS_TRACK_VER, wax: q.has("wax"), runSec: casRaceRunSec(L), aboutSec: casRaceAboutSec(L), fav: [], things: [{ p: 1, at: 24, d: 1, by: "u-mi" }, { p: 3, at: 44, d: -1, by: "u-mi" }] };
  if (q.get("sky")) base.sky = q.get("sky");
  Object.assign(base, casRaceFit(base));
  const run = casRaceRun({ ...base, form: [1, 1, 1, 1, 1], up: null }, mulberry32(Number(q.get("run") || 5))), t = raceTime({ ...base, step: "run", up: null, run: { start: 0, ...run } });
  // 第三名什麼時候跑到第 at 格
  const when = at => { let sec = 0; while (sec < 80 && [0, 1, 2, 3, 4].filter(p => t.x(p, sec) >= at).length < 3) sec += 0.05; return sec; };
  return { base, run, when };
}
