// ================================================================
//  地下的隊員戴的帽子（決定 0231，樣子是翊文選的掛吊牌）：選隊員、地下首頁都看得到剩幾 %，壞了當場能修。
//  總開關（NUM.hats.open）沒開、試玩：crateHats 回 null，兩個畫面跟以前一樣。規則在 shared/social/hatcraft.js，吊牌和鈕是 core/ui_hat.js。
//    const H = crateHats(o.trial)
//    H.tag(key, opt)          不是滿的才掛吊牌（滿的不掛，掛著的才是要注意的）
//    H.say(key)               快壞了、壞了：名牌下面的一句話；其他是 null
//    H.fix(keys, name, done)  隊裡有壞了的：哪一頂、少了什麼、修好的鈕（兩頂一起修）。沒有壞的是 null。name(key) 叫牠什麼
//  看樣子：#crate:hatpick（選隊員）、#crate:hathome（首頁）
// ================================================================
import { NUM } from "../../../../shared/core/config.js";
import { crewPartFx } from "../../../../shared/cellar/crew.js";
import { hatHave, hatOf, mendHats } from "../../../../shared/social/hatcraft.js";
import { P, persist } from "../../core/ui_core.js";
import { h, note, snd } from "../../core/ui_dom.js";
import { HAT_LAST, HAT_LOW, hatFix, hatTag } from "../../core/ui_hat.js";

export function crateHats(trial) {
  if (!NUM.hats.open || trial) return null;
  const of = key => (key && P.pepes[key] ? hatOf(P, key) : null);
  return {
    of,
    tag: (key, opt = {}) => { const r = of(key); return r && r.d < 100 ? h("span", { class: "crate-hat" }, hatTag(r.d, Object.assign({ short: true, last: r.last, stack: r.last }, opt))) : null; },
    say: key => { const r = of(key); return !r || r.d > HAT_LOW ? null : r.last ? h("small", { class: "crate-hatsay" }, "帽子" + HAT_LAST) : r.d > 0 ? h("small", { class: "crate-hatsay" }, "帽子快壞了") : h("small", { class: "crate-hatsay out" }, "帽子壞了"); },
    fix(keys, name, done) {
      const bad = keys.map(of).filter(r => r && r.d <= 0), can = bad.filter(r => !r.never), one = bad.length === 1 ? bad[0] : null;
      if (!bad.length) return null;
      const lost = one ? crewPartFx("帽子", one.hat).filter(t => !t.cost).map(t => t.name) : [], have = hatHave(P);
      const mend = pay => { const x = mendHats(P, can, pay === "button" ? "clasp" : "cloth"); if (!x.ok) { snd("error"); note(x.reason, "bad"); return; } snd("unlock"); note(x.n > 1 ? `修好 ${x.n} 頂帽子` : `「${x.fixed[0].hat}」修好了`, "good"); persist(); done(); };
      return h("div", { class: "crate-hatfix" }, h("p", null, one ? `${name(one.on)}的${one.hat}壞了` : `${bad.length} 頂帽子壞了`, h("small", null, lost.length ? `不能「${lost[0]}」` : "這趟沒有帽子的本事")),
        can.length ? hatFix({ n: can.length, cost: NUM.hats.mend, cloth: have.cloth, button: have.clasp, onClick: mend }) : null);
    },
  };
}
