// ================================================================
//  幕（12-18 翊文「都照建議」：連三天的三幕，照順序演、補演、演完收進圖書館）
//  規則給網頁用，不碰 DOM、不看時鐘（today 由呼叫的人給）。畫面在 web/src/panels/ui_scene.js。
//  內容寫在每日檔 dN.json 的 "scene"（格式見 content/README.md「幕」），那壹週才放進 repo：
//    { "id": "s-xxx", "title": "…", "until": "YYYY-MM-DD",
//      "beats": [ { "text": "…" }, { "text": "…", "show": "glass" },
//                 { "ask": [ { "label": "…", "again": "…", "max": 3 }, { "label": "…" } ], "record": true } ],
//      "plate": "blank" | "back", "duty": true, "dream": true }
//  - 那天起進館就演；前面的還沒演完，後面的不會先演（補演照順序）。until 以後不自己跳，收在圖書館，自己點開看。
//  - ask 的選項寫了 again：按了只出 again 那句、再問壹次；按到第 max 次，等於按了最後壹個選項。
//  - ask 的選項寫了 after：按完先多出這壹句，再往下（12-22）。
//  - record：記下按了哪壹個（P.scenes[id].pick）；沒寫就不記。
//  - plate：演完名牌變空（blank）或回來（back）；duty：演完值班欄寫上名字。都只在自己的畫面。
//  - dream：夢的樣子（全黑、字大、慢慢淡入），不寫就是平常的卡。
//  - text 裡的 {name} 由畫面換成館友名。
//  存檔：P.scenes[id] = { day, at, pick?, plate?, duty? }（at ＝這壹幕的日期，算名牌用；只記在自己存檔）
// ================================================================
import { NUM } from "../core/config.js";
import { addDays, isFree } from "../core/logic_base.js";
import { isoMonday } from "./core.js";

const scObj = v => !!v && typeof v === "object" && !Array.isArray(v);
const scStr = v => (typeof v === "string" ? v : "");
const scDate = v => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
export const SCENE_ID_RE = /^s-[a-z0-9]+(-[a-z0-9]+)*$/;
export const SCENE_SHOWS = ["glass", "pencil", "lift", "hat", "hatin"]; // 美術做的畫面（beat 的 show）：glass＝抬頭看到的玻璃（有人蹲著）、pencil＝空玻璃上鉛筆寫名字、lift＝畫面往上抬壹下、hat＝帽子的影子落下來、hatin＝四周變成毛線的暗邊（在帽子裡）
export const SCENE_PLATES = ["blank", "back"];

// 壹個 beat 整理成 { text, show } 或 { ask: [{ label, again, max }], record }；壞的回 null
function scBeat(b) {
  if (!scObj(b)) return null;
  if (Array.isArray(b.ask)) {
    const ask = b.ask.filter(o => scObj(o) && scStr(o.label)).map(o => {
      const again = scStr(o.again), max = Math.floor(+o.max || 0);
      return Object.assign({ label: o.label, again, max: again && max >= 2 ? max : 0 }, scStr(o.after) ? { after: o.after } : {});
    });
    return ask.length >= 2 && !ask[ask.length - 1].again ? { ask, record: b.record === true } : null; // 最後壹個選項不能寫 again（不然走不出去）
  }
  return scStr(b.text) ? { text: b.text, show: SCENE_SHOWS.includes(b.show) ? b.show : "" } : null;
}

// lib 裡今天以前的幕，照日期排。壞資料略過
let scCache = { lib: null, today: null, list: null };
export function sceneCatalog(lib, today) {
  if (scCache.lib === lib && scCache.today === today && scCache.list) return scCache.list;
  const list = [], weeks = lib && scObj(lib.weeks) ? lib.weeks : {};
  if (scDate(today)) Object.keys(weeks).sort().forEach(label => {
    const monday = isoMonday(label), pack = weeks[label];
    if (!monday || !scObj(pack) || !scObj(pack.days) || label < NUM.story.startWeek) return;
    for (let n = 1; n <= 7; n++) {
      const d = pack.days[n], date = addDays(monday, n - 1), s = scObj(d) ? d.scene : null;
      if (!scObj(s) || date > today || !SCENE_ID_RE.test(scStr(s.id)) || list.some(x => x.id === s.id)) continue;
      const beats = (Array.isArray(s.beats) ? s.beats : []).map(scBeat).filter(Boolean);
      if (!beats.length) continue;
      list.push({ id: s.id, title: scStr(s.title), date, week: label, day: n, until: scDate(s.until) && s.until >= date ? s.until : date, beats,
        plate: SCENE_PLATES.includes(s.plate) ? s.plate : "", duty: s.duty === true, dream: s.dream === true });
    }
  });
  scCache = { lib, today, list };
  return list;
}
const scRec = (P, id) => (scObj(P.scenes) && scObj(P.scenes[id]) ? P.scenes[id] : null);
// 下壹幕要演的：還沒演的裡面最早的那壹幕；過了它的 until 就不自己跳（回 null，到圖書館看）
export function sceneNext(P, lib, today) {
  if (!scObj(P) || isFree(P)) return null;
  const s = sceneCatalog(lib, today).find(x => !scRec(P, x.id));
  return s && today <= s.until ? s : null;
}
// 圖書館要列的：今天以前的幕。open ＝現在可以點開（演過的重看；沒演過的要前面都演完）
export function sceneShelf(P, lib, today) {
  if (!scObj(P) || isFree(P)) return [];
  let gate = true;
  return sceneCatalog(lib, today).map(s => {
    const r = scRec(P, s.id), open = !!r || gate;
    if (!r) gate = false;
    return { id: s.id, title: s.title, date: s.date, done: !!r, pick: r ? scStr(r.pick) : "", open };
  });
}
export function sceneById(lib, today, id) { return sceneCatalog(lib, today).find(x => x.id === id) || null; }
// 演完（畫面演到最後叫）。pick ＝ record 那個問題按了哪個選項（label）。演過的再演壹次不改存檔
export function finishScene(P, lib, id, pick, today) {
  if (!scObj(P) || isFree(P)) return { ok: false, reason: "這壹幕現在不能演" };
  const list = sceneCatalog(lib, today), i = list.findIndex(x => x.id === id);
  if (i < 0) return { ok: false, reason: "沒有這壹幕" };
  if (scRec(P, id)) return { ok: true, replay: true };
  if (list.slice(0, i).some(x => !scRec(P, x.id))) return { ok: false, reason: "前面那壹幕還沒演" };
  const s = list[i], rec = s.beats.find(b => b.ask && b.record);
  if (rec && !rec.ask.some(o => o.label === pick)) return { ok: false, reason: "要先選壹個" };
  if (!scObj(P.scenes)) P.scenes = {};
  P.scenes[id] = Object.assign({ day: today, at: s.date }, rec ? { pick } : {}, s.plate ? { plate: s.plate } : {}, s.duty ? { duty: true } : {});
  return { ok: true, replay: false, plate: s.plate, duty: s.duty };
}
// 自己的名牌、值班欄（只看自己的存檔）：blank ＝名牌現在是空的（最後壹個有 plate 的幕是 blank）；duty ＝值班欄有自己的名字
export function sceneMarks(P) {
  const out = { blank: false, duty: false };
  if (!scObj(P) || !scObj(P.scenes)) return out;
  const recs = Object.keys(P.scenes).map(k => P.scenes[k]).filter(scObj).sort((a, b) => (scStr(a.at) < scStr(b.at) ? -1 : scStr(a.at) > scStr(b.at) ? 1 : 0));
  recs.forEach(r => { if (SCENE_PLATES.includes(r.plate)) out.blank = r.plate === "blank"; if (r.duty) out.duty = true; });
  return out;
}
// 名牌上要寫的名字：空的時候回 ""
export function plateName(P, nick) { return sceneMarks(P).blank ? "" : nick; }
// 按了 ask 的某個選項以後：{ next: "go"（往下）｜"again"（出 again 那句、再問）, label（算數的那壹個）, line（要多出的那句：again，或往下時算數那個選項的 after）}。n ＝這個選項這是第幾次按（1 起）
export function sceneAskStep(ask, idx, n) {
  const o = ask && ask[idx];
  if (!o) return { next: "again", label: "", line: "" };
  const go = x => ({ next: "go", label: x.label, line: scStr(x.after) });
  if (!o.again) return go(o);
  if (o.max && n >= o.max) return go(ask[ask.length - 1]);
  return { next: "again", label: "", line: o.again };
}
