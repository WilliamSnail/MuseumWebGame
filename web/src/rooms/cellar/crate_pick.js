// ================================================================
//  地下重造（決定 0207）：選隊員和道具（翊文 12-22：「選腳色的介面也要重新完整規畫壹次」）
//    openPick(host, o)  o：{ slots 帶幾隻（壹起下去的時候會變少）, all 收藏, team 現在帶的 key, bag 帶的道具, items 有的道具, carry, scene 要去的那場, hats 帽子的吊牌（crate_hats.js；沒打開是 null）, auto() 幫我挑, onDone(team, bag) }
//  壹句話：點上面選要換哪壹隻，點下面看牠會什麼，再點壹次（或按「換上去」）才換。
//    翊文 12-22：「這樣選的時候，是不是反而沒有這個介面的敘述了」→ 小圖下面寫兩個詞、點壹下是看不是換、跟現在那隻比多了什麼少了什麼；電腦的卡片直接寫完整說明
//    上面三個位子：大大的站著，寫角色和力氣。亮著的那個就是等壹下要換的
//    中間說明：平常寫三隻合起來有什麼、缺什麼、這場要注意什麼；點了某壹隻，換成牠會的，壹樣壹塊
//    下面收藏：四格壹排的小圖，只放臉、力氣、角色；適合這場的有星星。不用讀字就能比
//    篩選：參考收藏抽屜（core/ui_strip.js）改的——攤開來選、照「會什麼」分、可以選好幾個、每個先寫有幾隻；選過的這次玩都記得
//    道具另外壹頁，六樣壹次看完。電腦沒有分頁：左邊隊伍和道具，右邊收藏
// ================================================================
import { BD_TEXT } from "../../../../shared/cellar/board_text.js";
import { CREW_TAGS, crewCall, crewCounts, crewCover, crewDiff, crewFit, crewMatch, crewRole, crewTraits, crewUnit, crewWords } from "../../../../shared/cellar/crew.js";
import { scNeeds } from "../../../../shared/cellar/scene.js";
import { NUM } from "../../../../shared/core/config.js";
import { itemHTML, itemTitle } from "../../core/ui_core.js";
import { UI, h, snd } from "../../core/ui_dom.js";
import { pocketTap } from "../../../../shared/cellar/items.js";
import { bagCard, bagLists, bagWhy } from "./board_bag.js";
import { crateIcon, hatMark } from "./board_icons.js";

const SORTS = [["power", "力氣大的先"], ["fit", "適合的先"], ["new", "最近做的先"]], STEP = 48; // 小圖壹次畫幾隻，滑到底再畫
const ROLES = [["", "全部"], ["heavy", "推手"], ["calm", "安撫"], ["cheer", "鼓舞"], ["more", "其他"]];
export function openPick(host, o) {
  const needs = o.scene ? scNeeds(o.scene) : [], list = o.all.map(it => { const u = crewUnit(it); return { it, u, key: it.key, call: crewCall(itemTitle(it), o.nick && o.nick(it.key)), role: crewRole(u), fit: crewFit(u, needs), last: o.team.includes(it.key), age: (o.when && o.when(it.key)) || 0 }; }).sort((a, b) => b.u.pw - a.u.pw || (b.fit ? 1 : 0) - (a.fit ? 1 : 0) || b.u.hp - a.u.hp); list.filter(x => x.fit).slice(6).forEach(x => { x.fit = ""; }); // 星星只給最適合的六隻：每隻都有就等於沒說
  const of = k => list.find(x => x.key === k), slots = Array.from({ length: o.slots || 3 }, (_, i) => i);
  let tip = "", team = slots.map(i => (of(o.team[i]) ? o.team[i] : null)), bag = o.bag.slice(), slot = Math.max(0, team.indexOf(null)), look = null, tab = "crew", scroll = 0, sheet = false, limit = STEP; const H = o.hats || null, F = UI.crateFilt || (UI.crateFilt = { role: "", picks: [], sort: "power" }), cache = new Map();
  const veil = h("div", { class: "crate-veil crate-pickv" }), n = () => team.filter(Boolean).length, pips = v => h("span", { class: "crate-pips", "aria-label": "力氣 " + v }, Array.from({ length: NUM.cellarBoard.powerMax }, (_, i) => h("i", { class: i < v ? "" : "off" })));
  const face = x => h("span", { class: "crate-pf", html: itemHTML(x.it, { noBg: true }) }), done = () => { if (!n()) return; document.removeEventListener("keydown", key); veil.remove(); o.onDone(team.filter(Boolean), bag); }, key = e => { if (e.key === "Escape") done(); };
  const mended = () => list.filter(x => x.it.out && H.of(x.key).d > 0).forEach(x => { x.it = Object.assign({}, x.it, { out: false }); x.u = crewUnit(x.it); x.role = crewRole(x.u); }); // 修好了：本事回來。清單是打開的時候拿的，要自己換掉
  function put(x) { // 點收藏：第壹下是看，同壹隻再點壹下才換上去
    const at = team.indexOf(x.key); if (at >= 0) { slot = at; look = x.key; snd("click"); draw(); return; } if (look === x.key) wear(x); else { look = x.key; snd("click"); draw(); }
  }
  function wear(x) { team[slot] = x.key; look = null; const free = team.indexOf(null); if (free >= 0) slot = free; snd("submit"); draw(); }
  function stand(i) {
    const x = of(team[i]), on = slot === i; return h("div", { class: "crate-stand" + (on ? " on" : "") + (x ? "" : " empty") },
      h("button", { type: "button", class: "crate-stand-b", "aria-pressed": String(on), "aria-label": x ? `第 ${i + 1} 位：${itemTitle(x.it)}，${x.role.name}，力氣 ${x.u.pw}` : `第 ${i + 1} 位：空的`, onClick: () => { slot = i; look = x ? x.key : null; snd("click"); draw(); } }, x ? [face(x), h("i", { class: "crate-ped", "aria-hidden": "true" }), h("span", { class: "crate-plate crate-stand-t" }, h("b", null, x.call, h("small", null, x.role.name)), pips(x.u.pw)), H && H.say(x.key)] : [h("span", { class: "crate-pf none" }, "＋"), h("i", { class: "crate-ped", "aria-hidden": "true" }), h("span", { class: "crate-plate crate-stand-t" }, h("b", null, "空位"))]),
      x && H ? H.tag(x.key) : null,
      x ? h("button", { type: "button", class: "crate-stand-x", "aria-label": "換下來", onClick: () => { team[i] = null; slot = i; if (look === x.key) look = null; snd("click"); draw(); } }, "✕") : null);
  }
  // 會什麼：名字壹欄、效果壹欄，用幾次的在後面加小標
  const traits = it => h("span", { class: "crate-tr" }, crewTraits(it).flatMap(t => [h("b", { class: t.from === "帽子" ? "byhat" : null }, t.from === "帽子" ? hatMark() : null, t.name), h("span", { class: t.cost ? "cost" : null }, t.say, t.n ? h("i", null, t.n + " 次") : null)]));
  // 中間：點了誰就說誰；沒點就說三隻合起來
  let told = false; // 道具的說明是不是寫在這塊了。這塊在講別的（看著哪壹隻、帽子壞了），就要寫在道具那排下面
  function about() {
    told = false; const x = of(look); if (x) {
      const at = team.indexOf(x.key), old = at < 0 ? of(team[slot]) : null, d = at < 0 && old ? crewDiff(old.it, x.it) : null;
      return h("div", { class: "crate-about look" + (crewTraits(x.it).length > 4 ? " many" : "") }, h("div", { class: "crate-about-h" }, h("div", null, h("b", null, itemTitle(x.it)), h("span", { class: "crate-about-s" }, pips(x.u.pw), x.fit ? h("em", null, "★ " + x.fit) : null)), h("button", { type: "button", class: "crate-wear" + (at >= 0 ? " off" : ""), onClick: () => { if (at >= 0) { team[at] = null; slot = at; look = null; snd("click"); draw(); } else wear(x); } }, at >= 0 ? "換下來" : old ? "換上去" : "帶牠")),
        traits(x.it),
        d ? h("p", { class: "crate-diff" }, h("b", null, `換掉${old.call}`), d.power ? h("i", { class: d.power > 0 ? "more" : "less" }, `力氣 ${d.power > 0 ? "＋" : "−"}${Math.abs(d.power)}`) : null, d.minus.length ? h("i", { class: "less" }, "少了" + d.minus.join("、")) : h("i", { class: "more" }, "什麼都沒少")) : null);
    }
   
    const fix = H && H.fix(team.filter(Boolean), k => of(k).call, () => { mended(); cache.clear(); draw(); }); told = tab === "bag" && !needs.length && !fix; const c = crewCover(team.filter(Boolean).map(k => of(k).u)), one = (ok, icon, t) => h("span", { class: ok ? "" : "no" }, crateIcon(icon), t); return h("div", { class: "crate-about" }, fix, h("div", { class: "crate-cover" }, one(c.power > 0, "push", "力氣 " + c.power), one(c.big, "shove", c.big ? "撞得動大的" : "撞不動大的"), one(c.calm, "calm", c.calm ? "會安撫" : "沒人安撫"), one(c.cheer, "cheer", c.cheer ? "會鼓舞" : "沒人鼓舞")),
      h("p", { class: "crate-need" }, needs.length ? ["這壹場：", ...needs.map(q => h("i", null, q.t))] : told ? BD_TEXT.ui.bagTip : "點小圖看牠會什麼，再點壹次就換上去"));
  }
  const inRole = x => !F.role || (F.role === "more" ? !["heavy", "calm", "cheer"].includes(x.u.gift) : x.u.gift === F.role), order = { power: () => 0, fit: (a, b) => (b.fit ? 1 : 0) - (a.fit ? 1 : 0), new: (a, b) => b.age - a.age };
  const shown = () => list.filter(x => inRole(x) && crewMatch(x, F.picks)).sort(order[F.sort] || order.power);
  // 小圖留著重用：收藏幾百隻的時候，點壹隻不用整排重畫
  const tile = x => { let e = cache.get(x.key); if (!e) { e = makeTile(x); cache.set(x.key, e); } const at = team.indexOf(x.key); e.className = "crate-tile" + (at >= 0 ? " on" : "") + (look === x.key ? " look" : ""); e.setAttribute("aria-pressed", String(at >= 0)); return e; };
  const makeTile = x => h("button", { type: "button", class: "crate-tile", "aria-label": `${itemTitle(x.it)}，${x.role.name}，力氣 ${x.u.pw}${x.fit ? "，適合這場：" + x.fit : ""}`, onClick: () => put(x) }, face(x), H && H.tag(x.key), h("b", null, String(x.u.pw)), crateIcon(x.role.icon), h("span", { class: "crate-words" }, crewWords(x.it).map(t => h("span", null, t))), h("span", { class: "crate-full" }, h("strong", null, itemTitle(x.it)), traits(x.it)), x.fit ? h("em", null, "★") : null);
  const bagOne = x => { const r = pocketTap(bag, x.id, o.carry); return bagCard(x, { on: bag.includes(x.id), full: !!r.why, tap: () => { if (r.why) { snd("error"); tip = bagWhy(r.why); draw(); tip = ""; return; } bag = r.bag; snd("click"); draw(); } }); };
  const top = () => { scroll = 0; limit = STEP; const g = veil.querySelector(".crate-tiles"); if (g) g.scrollTop = 0; };
  // 篩選那壹頁：全部攤開，每個先寫有幾隻
  function filterSheet() {
    const base = list.filter(inRole), c = crewCounts(base, F.picks), groups = [...new Set(CREW_TAGS.map(t => t.group))], n1 = shown().length;
    return h("div", { class: "crate-sheet", onClick: e => { if (e.target.classList.contains("crate-sheet")) { sheet = false; draw(); } } }, h("div", { class: "crate-sheet-in", role: "dialog", "aria-label": "篩選" },
      groups.map(g => { const l = CREW_TAGS.filter(t => t.group === g && (c[t.id] || F.picks.includes(t.id) || base.some(x => t.on(x)))); return l.length ? h("section", null, h("b", null, l[0].hat ? hatMark() : null, g), h("div", null, l.map(t => { const on = F.picks.includes(t.id); return h("button", { type: "button", class: on ? "on" : "", disabled: !on && !c[t.id], "aria-pressed": String(on), onClick: () => { F.picks = on ? F.picks.filter(p => p !== t.id) : F.picks.concat(t.id); top(); snd("click"); draw(); } }, t.name, h("small", null, String(c[t.id]))); }))) : null; }),
      h("section", null, h("b", null, "排序"), h("div", null, SORTS.map(([k, t]) => h("button", { type: "button", class: F.sort === k ? "on" : "", "aria-pressed": String(F.sort === k), onClick: () => { F.sort = k; top(); snd("click"); draw(); } }, t)))),
      h("div", { class: "crate-sheet-go" }, h("button", { type: "button", class: "crate-swap", onClick: () => { F.picks = []; top(); snd("click"); draw(); } }, "清掉"), h("button", { type: "button", class: "crate-go", onClick: () => { sheet = false; snd("submit"); draw(); } }, n1 ? `看這 ${n1} 隻` : "沒有這樣的佩佩"))));
  }
  function draw() {
    const old = veil.querySelector(".crate-tiles"); if (old) scroll = old.scrollTop; const show = shown(), mid = about(), tabs = [["crew", `佩佩 ${n()}/${slots.length}`]].concat(o.items.length ? [["bag", `道具 ${bag.length}/${o.carry}`]] : []);
    veil.replaceChildren(h("div", { class: "crate-pick t-" + tab + (F.role && F.role !== "more" ? " oneRole" : "") + (look && !team.includes(look) ? " looking" : ""), role: "dialog", "aria-modal": "true", "aria-label": "帶誰下去" },
      h("div", { class: "crate-pick-l" }, h("div", { class: "crate-pick-top" }, h("h2", { class: "crate-plate" }, "帶誰下去"), h("button", { type: "button", class: "crate-swap", onClick: () => { const l = o.auto(); team = slots.map(i => l[i] || null); slot = Math.max(0, team.indexOf(null)); look = null; snd("submit"); draw(); } }, "幫我挑")),
        h("div", { class: "crate-stands", style: { "--n": slots.length } }, slots.map(stand)), mid),
      h("div", { class: "crate-pick-tabs", role: "tablist" }, tabs.map(([k, t]) => h("button", { type: "button", role: "tab", "aria-selected": String(tab === k), class: tab === k ? "on" : "", onClick: () => { tab = k; snd("click"); draw(); } }, t))),
      h("div", { class: "crate-pick-crew" }, h("div", { class: "crate-roles" }, ROLES.filter(([k]) => !k || list.some(x => (k === "more" ? !["heavy", "calm", "cheer"].includes(x.u.gift) : x.u.gift === k))).map(([k, t]) => h("button", { type: "button", class: F.role === k ? "on" : "", "aria-pressed": String(F.role === k), onClick: () => { F.role = k; top(); snd("click"); draw(); } }, t)),
          h("button", { type: "button", class: "crate-filtb" + (F.picks.length ? " on" : ""), "aria-expanded": String(sheet), onClick: () => { sheet = true; snd("flip"); draw(); } }, F.picks.length ? `篩選 ${F.picks.length}` : "篩選")),
        F.picks.length || !show.length ? h("p", { class: "crate-found" }, show.length ? `符合 ${show.length} 隻` : "沒有這樣的佩佩", h("button", { type: "button", onClick: () => { F.picks = []; F.role = ""; top(); snd("click"); draw(); } }, "清掉篩選")) : null,
        h("div", { class: "crate-tiles", onScroll: e => { const g = e.target; if (limit < show.length && g.scrollTop + g.clientHeight > g.scrollHeight - 260) { const from = limit; limit += STEP; const end = g.querySelector(".crate-resting"); shown().slice(from, limit).forEach(x => g.insertBefore(tile(x), end)); } } }, show.slice(0, limit).map(tile), o.resting ? h("p", { class: "crate-resting" }, `${o.resting} 隻受傷了，在休息`) : null)),
      h("div", { class: "crate-pick-bag" }, h("b", { class: "crate-bag-h" }, `帶的道具 ${bag.length}／${o.carry}`), bagLists(o.items, bagOne), h("p", { class: tip ? "tip" : "" }, tip || (told ? "" : BD_TEXT.ui.bagTip))),
      h("button", { type: "button", class: "crate-go crate-pick-go" + (n() ? "" : " lock"), onClick: done }, n() ? "就帶這幾隻" : "至少帶壹隻"), sheet ? filterSheet() : null));
    const g = veil.querySelector(".crate-tiles"); if (g) g.scrollTop = scroll;
  }
  document.addEventListener("keydown", key); draw(); host.append(veil); return { close() { document.removeEventListener("keydown", key); veil.remove(); } };
}
