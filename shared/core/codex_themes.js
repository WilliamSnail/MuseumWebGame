// ================================================================
//  圖鑑主題頁（乙，翊文 12-24「甲加乙」；清單見 docs/規劃/玩法/圖鑑主題頁規劃.md）。
//    一頁＝ 8 種指定的長相，做過就亮；湊滿一頁按鈕領一次（靈感、帽布）。舊收藏直接算。
//    亮不亮跟牆同一套（madeLooks）：換帽子換來的不算。頁名是草稿，Yuga 可以改。
//  領過的記在 P.codexThemes（頁 id → 哪天）。十頁全領的稱號「策展助理」在賭場那邊（shared/casino/wallet.js 的 casThemeAch）。
//  自由模式什麼都開了：不領、不給稱號。
// ================================================================
import { NUM } from "./config.js";
import { isFree, todayStr } from "./logic_base.js";
import { STARS, lookKey, madeLooks } from "./codex.js";
import { hatCloth } from "../social/hatcraft.js";

const MOODS = ["開心", "傷心", "生氣", "俄國8+9"], COLORS = ["紅", "綠", "黃", "黑"];
const look = (心情, 顏色, 帽子, 姿勢) => ({ 心情, 顏色, 帽子, 姿勢 });
const cross = (moods, colors, hats, poses) => moods.flatMap(m => colors.flatMap(c => hats.flatMap(h => poses.map(p => look(m, c, h, p)))));
// rare：要稀有以上（只有普通的不算）
export const CODEX_THEMES = [
  { id: "open", name: "剛開館", looks: cross(["開心", "傷心"], ["紅", "綠"], ["沒有"], ["站著", "坐著"]) },
  { id: "team", name: "球隊合照", looks: cross(["開心", "傷心"], ["紅", "綠"], ["棒球帽"], ["站著", "坐著"]) },
  { id: "cry", name: "四種顏色都在哭", looks: cross(["傷心"], COLORS, ["沒有"], ["站著", "坐著"]) },
  { id: "flat", name: "躺平的壹天", looks: cross(["開心", "傷心"], COLORS, ["沒有"], ["躺平"]) },
  { id: "thumb", name: "全員比讚", looks: cross(MOODS, ["紅", "綠"], ["沒有"], ["比讚"]) },
  { id: "angry", name: "氣到發抖", looks: cross(["生氣"], COLORS, ["沒有", "棒球帽"], ["站著"]) },
  { id: "magic", name: "魔法課", looks: cross(MOODS, ["綠"], ["巫師帽"], ["站著", "坐著"]) },
  { id: "royal", name: "王室合照", looks: cross(["開心"], COLORS, ["皇冠"], ["站著", "比讚"]) },
  { id: "squat", name: "街角蹲壹排", looks: cross(["俄國8+9"], COLORS, ["沒有", "棒球帽"], ["斯拉夫蹲"]) },
  { id: "shine", name: "會發光的", rare: true, looks: cross(["開心", "傷心"], COLORS, ["沒有"], ["站著"]) },
];

// 一頁的樣子：[{ id, name, rare, looks: [{ pick, done, plain }], n, full, claimed }]。plain：做過但只有普通的（要稀有的頁）。ready：可以按「領獎」
export function themePages(P) {
  const made = madeLooks(P);
  return CODEX_THEMES.map(t => {
    const looks = t.looks.map(pick => {
      const e = made.get(lookKey(pick)), done = !!e && (!t.rare || [...e.stars].some(s => s !== STARS[0]));
      return { pick, done, plain: !!e && !done };
    });
    const n = looks.filter(l => l.done).length;
    const full = n === looks.length, claimed = !!(P.codexThemes && P.codexThemes[t.id]);
    return { id: t.id, name: t.name, rare: !!t.rare, looks, n, full, claimed, ready: full && !claimed && !isFree(P) };
  });
}
export const themeDone = P => CODEX_THEMES.filter(t => P && P.codexThemes && P.codexThemes[t.id]).length;
// 領壹頁。回傳 { ok, events }
export function themeClaim(P, id) {
  const page = !isFree(P) && themePages(P).find(p => p.id === id);
  if (!page || !page.full || page.claimed) return { ok: false, events: [] };
  if (!P.codexThemes) P.codexThemes = {};
  P.codexThemes[id] = todayStr();
  P.insp += NUM.codexTheme.insp;
  return { ok: true, events: [{ type: "codexTheme", id, name: page.name, insp: NUM.codexTheme.insp, cloth: hatCloth(P, NUM.codexTheme.cloth), done: themeDone(P), of: CODEX_THEMES.length }] };
}

// 進圖鑑先給哪一種：帶著「要看某一格」（《圖鑑之外》的 beyond、換完帽子回來的 at）一律給牆，不然停在主題頁看不到那一格
export const codexViewOf = (last, params) => (params.beyond || params.at || last !== "theme" ? "all" : "theme");
