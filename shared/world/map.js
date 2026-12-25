// ================================================================
//  館外地圖（圖書館的「地圖」頁籤，11-16；規格 docs/規劃/劇情/主線拓展規劃稿.md 第伍節，決定 0174）
//  純函式：哪些點現在看得到、亮到什麼程度。網頁（web/src/rooms/ui_map.js）和測試共用，不碰畫面、不碰存檔。
//  兩階亮度：日期到了（from <= 今天）＝亮輪廓（看得到「這裡有東西」）；再拿到對應線索（need，壹個線索 id 在 P.clues 裡）＝亮字（名字、壹句話、住的人）。
//  點會變：館外發生事情，那個點就換壹句新的（more: [{ from, line }]，日期到了才換）；以前的句子留在 old（新的在前），changed＝最近壹次換的日期。
//  每日任務「去地圖上找哪裡變了」（12-24，決定 0228）：任務寫 { kind: "map", at: 點的 id }，那天那個點要剛好換句子。點對了記在 P.story.spots，鍵 mapMarkKey(點, 日期)；找到過的點沒有線索也看得清。
//  沒寫 need 的點，日期到了就全亮。只看日期和 P.clues，不看哪天打開過：晚進來的玩家，日期都到、線索補讀到就全亮。
// ================================================================
import { npcArcNow, npcById } from "../npc/core.js";
import { MAP_BEND, MAP_HIDE, MAP_PEOPLE, MAP_SPOTS } from "./map_data.js";

export const MAP_LAYER_NAME = { L1: "城鎮", L3: "已知世界", L2: "別的館", L4: "總帳" };
export const MAP_LAYER_ORDER = ["L1", "L3", "L2", "L4"]; // 四片透明片疊起來的順序（規劃稿 5.2 的表）
const mapHeld = (P, id) => !!(P && P.clues && typeof P.clues === "object" && !Array.isArray(P.clues) && P.clues[id]);
export const mapMarkKey = (id, date) => `m:${id}/${date}`;
const mapFound = (P, id) => { const s = P && P.story && P.story.spots; return !!s && typeof s === "object" && Object.keys(s).some(k => k.startsWith(`m:${id}/`)); };
// 這個點在這壹天有沒有換句子（新的點出現也算）：任務只能指有變的
export const mapChangedOn = (id, date, spots) => (Array.isArray(spots) ? spots : MAP_SPOTS).some(s => s && s.id === id && [s].concat(Array.isArray(s.more) ? s.more : []).some(m => m && m.from === date));
function mapLineNow(s, today) {
  const said = [{ from: s.from, line: s.line, read: s.read }].concat((Array.isArray(s.more) ? s.more : []).filter(m => m && typeof m.from === "string" && m.from <= today && m.line)).sort((a, b) => (a.from < b.from ? 1 : a.from > b.from ? -1 : 0));
  return { line: said[0].line, read: said[0].read || [], changed: said[0].from, old: said.slice(1) };
}
// 現在看得到的點：[{ ...點, lit, line, old, changed }]，lit＝線索也拿到了；read＝現在這句在哪裡讀到的 [{ kind: book／room／show／market, id, title, date }]；short＝圖上的短名字；place＝"clip" 的不是地方，收進夾頁。spots 不給就用打包好的 MAP_SPOTS
export function mapSpots(today, P, spots) {
  return (Array.isArray(spots) ? spots : MAP_SPOTS).filter(s => s && typeof s.from === "string" && s.from <= today).map(s => { const r = Object.assign({}, s, { lit: !s.need || mapHeld(P, s.need) || mapFound(P, s.id) }, mapLineNow(s, today)); delete r.more; return r; });
}
// 平常在這個地方的旅客（content/map/旅客.json）：[{ id, line, at }]。at＝他平常的地方（晚上換地方的人跟現在這裡不同）。line＝現在那句：next 的 step 要他的故事走到那壹段、from 要日期到了，最後面到了的那句算數
// hour：台北現在幾點（taipeiHour）。有 night 的人，那個鐘點到清晨五點換日之前改在 night.at；沒給 hour 就當白天
const mapLate = (p, hour) => !!p.night && Number.isInteger(hour) && (hour >= p.night.from || hour < 5);
export function mapPeople(spot, today, counters, hour = null, people = MAP_PEOPLE) {
  return people.filter(p => (mapLate(p, hour) ? p.night.at : p.at) === spot).map(p => {
    if (mapLate(p, hour)) return { id: p.id, line: p.night.line, at: p.at };
    const n = npcById(p.id), a = n ? npcArcNow(n, today, counters) : null;
    const now = (p.next || []).filter(x => (x.step ? !!a && a.step >= x.step : x.from <= today)).pop();
    return { id: p.id, line: (now || p).line, at: p.at };
  });
}
// 館那壹格分兩塊：work＝平常就在館裡做事的；inn＝現在來館裡的（晚上固定會來的有自己那句 line；從大廳名單知道的有 room）。here＝mapPeople("m-hall", …)，house＝mapInHouse(…)
export function mapHallSplit(here, house) {
  const ids = new Set(here.map(p => p.id));
  return { work: here.filter(p => p.at === "m-hall"), inn: here.filter(p => p.at !== "m-hall").concat(Object.entries(house || {}).filter(([id]) => !ids.has(id)).map(([id, room]) => ({ id, room }))) };
}
// 現在在館裡的旅客：rooms 是大廳那份名單（npcPresence 的 rooms：{ 房間: { ids } }）。回傳 { id: 房間 }；沒有人見過的那位不列。打開地圖時看壹次就好，不要自己更新
export function mapInHouse(rooms, hide = MAP_HIDE) {
  const out = {};
  for (const [room, r] of Object.entries(rooms || {})) for (const id of (r && r.ids) || []) if (!hide.includes(id)) out[id] = room;
  return out;
}
// 地圖今天畫到第幾步（0～1，MAP_BEND：[{ from, to }]；還沒開始是 0）
export function mapBend(today, bends) {
  return (Array.isArray(bends) ? bends : MAP_BEND).reduce((n, b) => (b && b.from <= today && b.to > n ? b.to : n), 0);
}
// 頁籤上的數字：[看得到幾個, 還沒亮字幾個, 新的幾個]（新的由畫面用 P.fresh 算，這裡不管）
export function mapCounts(today, P, spots) {
  const v = mapSpots(today, P, spots);
  return [v.length, v.filter(s => !s.lit).length];
}
// 哪幾片透明片已經有東西（沒東西的不畫）
export function mapLayersOn(list) {
  return MAP_LAYER_ORDER.filter(l => (list || []).some(s => s.layer === l));
}
