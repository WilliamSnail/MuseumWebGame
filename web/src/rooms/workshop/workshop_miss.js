// ================================================================
//  手作坊：還沒拿到的限定帽子（決定 0284）。只寫遊戲別處已經寫出來的拿法，沒寫的只寫是哪壹種，不多說。
//    鴨舌帽：跟館友證「背包」同壹句（shared/social/caps.js 的 capHow）。簽到：原本就寫的那句。兌換所、地下守門：只有「…限定」
//    主題展、每週特展的配件不列（回 null），帽子頁最下面那行會說
//    missOf(name)     { word 格子上的短字, how 怎麼拿（沒寫的是空字串）, note 現在的情況, n, need 做到幾次, now 這週拿得到 }；已經有的、不是限定的回 null
//    missSort(names)  挑出還沒拿到的，這週有的在前面，再來是鴨舌帽
// ================================================================
import { LIMITED_ITEMS } from "../../../../shared/core/config.js";
import { LIMITED_WORD } from "../../../../shared/core/systems_text.js";
import { optOf, todayStr, unlockState, weekIndex } from "../../../../shared/core/logic.js";
import { shopOnSale } from "../../../../shared/core/shop.js";
import { capProgress } from "../../../../shared/social/caps.js";
import { weeklyItem } from "../../../../shared/social/signin.js";
import { P } from "../../core/ui_core.js";
import { capsContext } from "../../panels/ui_caps.js";
import { curWeek } from "../../panels/ui_story.js";

export function missOf(name) {
  const kind = (optOf("帽子", name) || {}).limited, it = kind && LIMITED_ITEMS.find(x => x.cat === "帽子" && x.opt === name);
  if (!it || kind === "show" || kind === "week") return null;
  const st = unlockState(P, "帽子", name);
  if (st.state === "open") return null;
  const out = { word: LIMITED_WORD[kind].replace("拿到的", ""), how: "", note: "", n: null, need: 0, now: false }, today = todayStr();
  if (kind === "deed") { const c = capProgress(P, it.id, capsContext()); return Object.assign(out, { how: c.how, note: c.note, n: c.n, need: c.need }); }
  if (kind === "signin") { out.how = st.text + "。"; if ((weeklyItem(weekIndex(today)) || {}).id === it.id) Object.assign(out, { now: true, note: "這週全簽到就是這頂。" }); }
  if (kind === "shop" && shopOnSale(curWeek(), today).includes(it.id)) Object.assign(out, { now: true, note: "這週兌換所有賣。" });
  return out;
}
export function missSort(names) {
  const rank = x => (x.now ? 0 : x.how ? 1 : 2);
  return names.map(n => [n, missOf(n)]).filter(x => x[1]).sort((a, b) => rank(a[1]) - rank(b[1])).map(x => x[0]);
}
