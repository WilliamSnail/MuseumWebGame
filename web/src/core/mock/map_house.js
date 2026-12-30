// #origin:map:in 用的假名單：每個地方的第二位都在館裡，輪流放在幾個房間（只有開發版）
import { MAP_PEOPLE } from "../../../../shared/world/map_data.js";
export function fakeHouse() {
  const seen = {}, rooms = { hall: { ids: [] }, casino: { ids: [] }, origin: { ids: [] } }, keys = Object.keys(rooms); let n = 0;
  for (const p of MAP_PEOPLE) { seen[p.at] = (seen[p.at] || 0) + 1; if (seen[p.at] === 2 && p.at !== "m-hall") rooms[keys[n++ % keys.length]].ids.push(p.id); }
  return rooms;
}
