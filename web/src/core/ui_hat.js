// ================================================================
//  帽子的共用零件（12-24 翊文選「丙 掛吊牌」，決定 0231）：手作坊、選隊員、地下首頁、結算、換帽子都用這份，不要各畫各的。
//  這裡只管樣子：給數字就畫出來，不讀存檔、不改存檔。規則在 shared/，按了做什麼由叫的人傳進來。
//   hatTag(45)                    吊牌：平常米色、30% 以下黃色「快壞了」、0% 紅色「壞了」（有字，不只靠顏色）
//   hatTag(0, { last: true })     九頂鴨舌帽再做過最後壹隻的：深色、撕掉壹截，寫「剩最後壹次」，不寫 %
//   hatOnce({ pct, cost, cloth }) 手作坊選到不夠做的鴨舌帽：先寫清楚要帽布、做完只能再用壹次
//   hatFix({ n, cost, cloth, button, onClick })  修好的鈕：寫用哪壹種、幾個；都不夠就按不下去
//   hatMats({ cloth, button })、hatCost(2, 1)   手上有幾塊、這件事要幾塊
//   hatRows([{ name, pct, who, … }], { cloth, button, make })  同壹種有三頂就是三列（翊文：「每一頂」都要看得到）
//   hatFromTo(85, 35)             做新的、走完壹場：85% → 35%
//   hatWorn([{ name, from, to }]) 結算的「磨到的帽子」
//   openHatSwap({ … })            換帽子的視窗（換帽子不收東西，所以不寫花費）
//  看樣子：#hats（假資料）。
// ================================================================
import { NUM } from "../../../shared/core/config.js";
import { HAT_MATS } from "../../../shared/social/hatcraft.js";
import { ART } from "./art.js";
import { HAT_FIT } from "./hat_fit.js";
import { $$, btn, cicon, h, snd } from "./ui_dom.js";

export const HAT_LOW = NUM.hats.low; // 這個以下寫「快壞了」
export const HAT_FROM = "簽到、每日任務、地下收藏庫走贏、開寶箱"; // 帽布去哪裡拿
export const hatState = pct => (pct <= 0 ? "out" : pct <= HAT_LOW ? "low" : "ok");
export const hatSay = pct => (pct <= 0 ? "壞了" : `${pct}%${pct <= HAT_LOW ? "，快壞了" : ""}`);

export const HAT_LAST = "剩最後壹次";
// o.last：只能再用壹次（不看 pct）。o.tiny：格子小，只寫「剩壹次」（地下的隊員：寫完整的會壓到隔壁的吊牌、遮住帽子）。o.right：洞在右邊（掛在帽子左邊用，選隊員的 ✕ 才不會被蓋住）；o.short：只寫數字，「快壞了」寫在旁邊的時候用；o.stack：兩個字疊兩排，窄的格子用
export function hatTag(pct, o = {}) {
  if (o.last) return h("span", { class: `hattag last${o.right ? " right" : ""}${o.stack ? " stack" : ""}`, role: "img", "aria-label": HAT_LAST }, h("span", { class: "hattag-in" }, o.tiny ? h("b", null, "剩壹次") : o.stack ? [h("b", null, HAT_LAST.slice(0, 3)), h("b", null, HAT_LAST.slice(3))] : h("b", null, HAT_LAST)));
  const st = hatState(pct);
  return h("span", { class: `hattag ${st}${o.right ? " right" : ""}${o.stack ? " stack" : ""}`, role: "img", "aria-label": `耐久度 ${hatSay(pct)}` },
    h("span", { class: "hattag-in" }, h("b", null, st === "out" ? "壞了" : `${pct}%`), st === "low" && !o.short ? h("small", null, "快壞了") : null));
}
// 只有帽子的小圖（給名字就畫）。帽子有寬有高（皇冠矮、巫師帽尖），實際多大寫在 hat_fit.js
//   hatSvg(name, w, h, { area, mid })  放進 w×h 的框，底邊貼著框底、左右置中；area：圍起來的面積最多多大（壹排帽子給壹樣的，看起來就壹樣大）；mid：上下也置中
//   hatPic(name)   正方形的小圖。HAT_EVEN：手作坊格子的大小（美術統籌 12-24：最寬 64、最高 54，面積差在 15% 以內）
const n1 = v => Math.round(v * 100) / 100;
export function hatSvg(name, w, H, o = {}) {
  const [x0, y0, x1, y1, area, light] = HAT_FIT[name] || [-50, -66, 50, 10, 5000, 0], s = Math.min(w / (x1 - x0), H / (y1 - y0), Math.sqrt((o.area || 1e9) / area)), low = o.mid ? (H + (y1 - y0) * s) / 2 : H;
  return `<svg viewBox="0 0 ${w} ${H}" class="${light ? "light" : ""}" aria-hidden="true"><g transform="translate(${n1(w / 2)} ${n1(low)}) scale(${n1(s)}) translate(${n1(-(x0 + x1) / 2)} ${n1(-y1)}) translate(-100 0)">${ART.hatOnly(name, 0)}</g></svg>`;
}
export const HAT_EVEN = { w: 64, h: 54, area: 1280 };
export const hatPic = (name, cls = "") => h("span", { class: "hatpic " + cls, "aria-hidden": "true", html: hatSvg(name, 44, 44, { mid: true }) });
export const hatMats = m => h("span", { class: "hatmats" }, h("span", null, cicon("hatCloth"), `帽布 ${m.cloth}`), m.button == null ? null : h("span", null, cicon("hatButton"), `帽扣 ${m.button}`));
export const hatCost = (cloth, button) => hatMats({ cloth, button: button || null });
// o.last："to" 做完變成剩最後壹次；"from" 剩最後壹次的用掉了
export function hatFromTo(from, to, o = {}) {
  const a = o.last === "from" ? HAT_LAST : `${from}%`, b = o.last === "to" ? HAT_LAST : hatSay(to);
  return h("span", { class: "hatfromto", role: "img", "aria-label": `耐久度 ${a} 變成 ${b}` }, h(o.last === "from" ? "span" : "s", null, a), h("i", null, "→"), hatTag(to, { short: true, last: o.last === "to" }));
}
// 手作坊：這頂不夠做壹隻了，還能花帽布再做最後壹隻。按下去以前就要看到。o：{ pct, cost 要幾塊帽布, cloth 手上幾塊 }
export const hatOnce = o => h("div", { class: "hatonce" }, h("p", null, hatFromTo(o.pct, 0, { last: "to" }), hatCost(o.cost)), h("p", null, "這頂還能做最後壹隻，", h("b", null, `要帽布 ${o.cost}`), "。做完", h("b", null, "只能再用壹次"), "：在地下用出壹招就壞。"), o.cloth < o.cost ? hatNoCloth() : null);

// 修好的鈕。n：幾頂壹起修（預設 1）；cost：每頂幾個；cloth、button：手上幾塊帽布、幾個帽扣；pay："cloth"（預設）或 "button"
// 平常用帽布。帽扣造帽子也要用，所以不會自己換成帽扣：帽布不夠、帽扣夠的時候，鈕上清楚寫「用帽扣修好」，按下去才是玩家自己選的
// o.small：列表裡的短鈕（用哪壹種由上面的開關決定，手上幾個寫在開關上）。onClick(pay)
export function hatFix(o) {
  const n = o.n || 1, need = n * (o.cost || 1), have = { cloth: o.cloth || 0, button: o.button || 0 };
  const pay = o.pay || (have.cloth < need && have.button >= need ? "button" : "cloth"), ok = have[pay] >= need, [nm, ic] = PAY[pay];
  const label = n > 1 ? `修好 ${n} 頂` : "修好", at = { type: "button", disabled: !ok, onClick: () => o.onClick && o.onClick(pay) };
  if (o.small) return h("button", { ...at, class: "hatfix small " + pay, "aria-label": ok ? `${label}，用${nm} ${need}` : `${nm}不夠，現在不能修` }, h("b", null, label), cicon(ic), h("b", null, String(need)));
  return h("button", { ...at, class: "hatfix " + pay, "aria-label": ok ? `${label}，用${nm} ${need}，你有 ${have[pay]}` : `${nm}不夠：要 ${need}，你有 ${have[pay]}` },
    h("b", null, pay === "button" ? "用帽扣" + label : label), h("small", null, have[pay] ? `${nm} ${need}，你有 ${have[pay]}` : `${nm} ${need}，你沒有`));
}
// 背包裡的帽布、帽扣（id 是 shared/social/hatcraft.js 的 HAT_MATS）：簽到、走完的結算都用這張圖
export const hatMatIcon = (id, cls) => cicon(id === HAT_MATS.clasp ? "hatButton" : "hatCloth", cls);
const PAY = { cloth: ["帽布", "hatCloth"], button: ["帽扣", "hatButton"] };
export const HAT_USE_CLASP = "帽布不夠，可以改用帽扣修"; // 手作坊、背包都讀這句，不要另外寫壹種說法
export const hatNoCloth = () => h("p", { class: "hatnote" }, `帽布不夠。去哪裡拿：${HAT_FROM}。`);

// 壹列壹頂。r：{ name, pct, last（只能再用壹次）, again（不夠做新的，但花幾塊帽布還能做最後壹隻）, who（誰戴著；沒有＝在手上）, noFix（鴨舌帽：怎麼再拿到）, onFix(pay), onOff }
// o：{ cloth、button 手上幾個, cost 修壹頂幾個, make 做新的要剩多少（讀 NUM）, named 寫不寫帽子名字, bag 背包用：標題寫過「手上幾頂」、上面寫過去哪裡拿，這裡就不再寫 }。plain 只看、不修。有帽扣才出現「用哪壹種修」的開關，每次打開都先停在帽布
export function hatRows(rows, o) {
  const cost = o.cost || 1, box = h("div", { class: "hatrows" }), fixable = !o.plain && rows.some(r => r.pct < 100 && !r.noFix); let pay = "cloth";
  const pays = () => h("div", { class: "hatpay", role: "group", "aria-label": "修壹頂用哪壹種" }, h("span", null, "修壹頂用"), ["cloth", "button"].map(k => h("button", { type: "button", class: pay === k ? "on" : "", "aria-pressed": String(pay === k), onClick: () => { pay = k; snd("click"); draw(); $$(".hatpay button", box)[k === "cloth" ? 0 : 1].focus({ preventScroll: true }); } },
    cicon(PAY[k][1]), h("b", null, `${PAY[k][0]} ${cost}`), h("small", null, `你有 ${o[k]}`))));
  const row = r => {
    const st = r.last ? "last" : hatState(r.pct), weak = r.last ? "在地下用出壹招就壞，不能拿來做新的" : st === "out" ? "沒有本事，也不能做新的" : r.again ? `花帽布 ${r.again}，還能做最後壹隻` : r.pct < (o.make || 0) ? `不到 ${o.make}%，不能拿來做新的` : null;
    const says = [r.who ? `${r.who}戴著` : o.bag ? null : "在手上", weak, r.noFix].filter(Boolean);
    return h("div", { class: `hatrow ${st}` }, hatPic(r.name), h("div", { class: "hatrow-t" }, o.named ? h("b", null, r.name) : null, hatTag(r.pct, { last: r.last })),
      h("div", { class: "hatrow-a" }, r.who && r.onOff ? h("button", { type: "button", class: "hatoff", onClick: r.onOff }, "拿下來") : null,
        r.noFix ? h("span", { class: "hatnofix" }, "不能修") : r.pct < 100 && !o.plain ? hatFix({ small: true, cost, pay, cloth: o.cloth, button: o.button, onClick: r.onFix }) : null),
      says.length ? h("small", null, says.join("。")) : null);
  };
  const short = () => (!fixable || pay !== "cloth" || o.cloth >= cost ? null : o.button >= cost ? h("p", { class: "hatnote" }, HAT_USE_CLASP + "。") : o.bag ? h("p", { class: "hatnote" }, "帽布不夠，現在不能修。") : hatNoCloth()); // 放在清單上面：手機不用捲到底才看到
  const draw = () => box.replaceChildren(...[fixable && o.button >= cost ? pays() : null, short(), ...rows.map(row)].filter(Boolean));
  draw(); return box;
}

// 走完壹場：只寫磨到的（沒磨到的不要傳進來）。w.last：剩最後壹次的用掉了；w.noFix：鴨舌帽。這兩種不能修，所以不寫「修好才有本事」
export const hatWorn = list => (!list.length ? null : h("section", { class: "hatworn" }, h("h3", null, "磨到的帽子"),
  list.map(w => h("div", { class: `hatworn-r ${hatState(w.to)}` }, hatPic(w.name), h("div", null, h("b", null, w.name), w.to <= 0 && (w.last || w.noFix) ? h("small", null, "不能修") : w.to <= 0 ? h("small", null, "壞了，修好才有本事") : null), hatFromTo(w.from, w.to, { last: w.last ? "from" : null })))));

// 換帽子。o：{ who, now（現在戴的，沒戴寫「沒有」）, note（還沒挑的時候多說壹句）, hats: [{ id, name, pct, last, free, names, n（壹樣的有幾頂）, why（不能換的原因：按了才說） }], draw(name)（畫出戴上去的樣子）, onSwap(id, 留的名字) }。壹頂壹格，同名的也分開
// names：[牠的名字, 另壹隻的名字]。換完會跟已經有的壹隻長得壹樣、兩隻都有名字的時候才給：要先挑留哪個，沒挑不能換
// kin：同壹個樣子有好幾種稀有度，先挑換哪壹隻 [{ label, on, why（那隻現在不能換的原因：按了寫在視窗裡）, go() }]；按了關掉這個視窗，開那壹隻的
export function openHatSwap(o) {
  const back = document.activeElement, back1 = o.now !== "沒有" ? `原本的${o.now}會回到手上。` : "";
  let pick = null, keep = null;
  const pic = h("div", { class: "hatswap-p", "aria-hidden": "true" }), say = h("p", null);
  const go = btn("換上去", () => { if (!pick || pick.why || (pick.names && keep == null)) return; const id = pick.id, nm = keep; snd("submit"); close(); o.onSwap(id, nm); }, "hatswap-go");
  const tiles = o.hats.map(x => {
    const bare = x.name === "沒有";
    return h("button", { type: "button", class: "hatswap-t" + (x.why ? " no" : ""), "aria-pressed": "false", onClick: () => { pick = x; keep = null; snd("click"); draw(); } },
      bare ? h("span", { class: "hatpic", "aria-hidden": "true", html: o.draw("沒有") }) : hatPic(x.name), h("span", null, bare ? "不戴帽子" : x.name),
      bare ? null : x.free ? h("small", null, "隨時都有") : x.pct >= 100 && !x.last ? h("small", null, "全新的" + (x.n > 1 ? `，${x.n} 頂` : "")) : hatTag(x.pct, { stack: true, last: x.last }));
  });
  const ask = h("div", { class: "hatswap-k", role: "group", "aria-label": "留哪個名字" });
  const nameBtn = (nm, i) => h("button", { type: "button", class: keep === nm ? "on" : "", "aria-pressed": String(keep === nm), onClick: () => { keep = nm; snd("click"); draw(); $$("button", ask)[i].focus({ preventScroll: true }); } }, nm);
  const draw = () => {
    ask.replaceChildren(...(pick && pick.names ? [h("p", null, "這樣換，會跟你的另壹隻長得壹樣，兩隻都有名字。留哪個名字？"), h("div", null, pick.names.map(nameBtn))] : []));
    tiles.forEach((t, i) => { const on = o.hats[i] === pick; t.classList.toggle("on", on); t.setAttribute("aria-pressed", String(on)); });
    const n = pick ? pick.name : o.now, bare = n === "沒有", out = pick && !bare && !pick.free && !pick.last && pick.pct <= 0;
    pic.innerHTML = o.draw(pick && pick.why ? o.now : n); const wait = !!pick && !!pick.names && keep == null;
    go.disabled = !pick || wait || !!pick.why; go.textContent = !pick ? "先挑壹頂" : pick.why ? "這頂不能換" : wait ? "先挑名字" : bare ? "拿下來" : `換上${n}`;
    const lines = !pick ? [bare ? "現在沒戴帽子。" : `現在戴著${n}。`, o.note] : pick.why ? [pick.why + "。"] : [bare ? "不戴帽子。" : `換上${n}。`, back1, pick.last ? "這頂在地下用出壹招就壞。" : out ? "這頂壞了，修好才有本事。" : "換帽子不會磨到。"];
    say.replaceChildren(...lines.filter(Boolean).map(t => h("span", null, t)));
  };
  const kin = o.kin ? h("div", { class: "hatswap-k kin", role: "group", "aria-label": "換哪壹隻" }, h("div", null, o.kin.map(x => h("button", { type: "button", class: x.on ? "on" : "", "aria-pressed": String(!!x.on), onClick: () => { if (x.on) return; if (x.why) { snd("error"); pick = null; draw(); say.replaceChildren(h("span", null, x.why)); return; } snd("click"); close(); x.go(); } }, x.label)))) : null;
  const box = h("div", { class: "hatswap enter", tabindex: "-1" }, h("h2", null, "幫牠換帽子"), kin, h("div", { class: "hatswap-n" }, pic, h("div", null, h("b", null, o.who), say)),
    h("div", { class: "hatswap-g" }, tiles), ask, h("div", { class: "hatswap-b" }, btn("先不換", () => close(), "hatswap-no"), go));
  const layer = h("div", { class: "mini-layer hatswap-l", role: "dialog", "aria-modal": "true", "aria-label": "幫牠換帽子", onClick: e => { if (e.target === layer) close(); } }, box);
  const onKey = e => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (e.key !== "Tab") return;
    const f = $$("button", layer).filter(b => !b.disabled), at = document.activeElement, last = f[f.length - 1];
    if (e.shiftKey ? at === f[0] || at === box || !layer.contains(at) : at === last || !layer.contains(at)) { e.preventDefault(); (e.shiftKey ? last : f[0]).focus(); }
  };
  const close = () => { layer.remove(); document.removeEventListener("keydown", onKey, true); if (back && back.isConnected) back.focus({ preventScroll: true }); };
  document.addEventListener("keydown", onKey, true); document.body.append(layer); draw(); box.focus({ preventScroll: true }); // 不先停在第壹格，不然看起來像已經挑了
  return { close };
}
