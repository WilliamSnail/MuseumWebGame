// 新的地下收藏庫：伺服器認得的場景。一起下去（board.js）和海底打撈（casino/core.js）共用同一份
//   今天的場景（每日檔的 cellarScene）、每層這週的常設場景（這週那樣東西擺在裡面）、試玩示範的今天。別天的開不了，認不得回 null
import { CELLAR_DATA } from "../shared/cellar_day_data.js";
import { scBases, scTogether } from "../shared/cellar/scene.js";
import { SCENE_POOL } from "../shared/cellar/scene_pool.js";
import { SCENE_DAY, SCENE_FLOORS } from "../shared/cellar/scene_try.js";
import { isoMonday, isoWeek } from "../shared/story/core.js";

export function sceneOf(id, today) {
  const D = CELLAR_DATA.days[today], wk = D && CELLAR_DATA.weeks[D.week];
  return scTogether(id, { data: CELLAR_DATA, today, more: [SCENE_DAY], bases: scBases(isoMonday(isoWeek(today)), wk ? { cellarWeek: wk } : null, SCENE_POOL, SCENE_FLOORS, today) });
}
