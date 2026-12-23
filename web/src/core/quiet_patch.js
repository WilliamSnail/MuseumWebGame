// 背景資料回來時，只換有變的地方（12-23，翊文同意；為什麼、怎麼用在 docs/規則/介面開發問題筆記.md 第三節和 docs/規則/架構.md 4.2.1）。
// 以前整頁丟掉重做：捲到壹半停住、鍵盤焦點掉了、剛好按著的鈕被換掉。
//   shell(元素, 名字)：標成「外框」。外框自己留著不動，只換裡面有變的；會捲的框都要標。外框上不能掛 onClick 這種監聽（它不會被換新）。
//   stamp(東西)：把按鈕會用到的資料全部寫成壹個字串（指紋）。畫面看不出來的也要放：上限、手上的錢、第幾支、單號。
//   seal(根, 指紋)：放進頁面以前，記下外框裡每壹塊的樣子。之後別的程式往元素上加 class、改字，不影響比對。
//   patch(舊的根, 新的根)：回 { same, kept, swapped }；最外面就對不上（換了頁籤）回 null，呼叫的人整頁換。
// 規則只有壹條：指紋不壹樣，外框裡的東西全部換新的；指紋壹樣，才留下長得壹樣的。
//   不能只看長相：清單的鈕記的是「第幾支」，前面多壹支，長得壹樣的那列按下去就是別支。寧可多換，不可少換。
//   quietDraw(房間, { pressing, again, build, mount })：背景重畫一次。先不畫（按著、打字中）回 null；畫了回 { patched }，patched 是 null 表示整頁換。
// 不 import ui_core（它用這支）；測試在 test/web/quiet_patch.test.cjs，真的按每壹顆鈕比對用 npm run bank:same。
import { scrollBack, scrollMarks } from "./quiet_render.js";

let odd = 0;
export function stamp(x) {
  const one = (k, v) => (v instanceof Set ? ["Set", ...v] : v instanceof Map ? ["Map", ...v] : typeof v === "function" ? "f()" : v === undefined ? "無" : typeof v === "number" && !Number.isFinite(v) ? String(v) : v);
  try { return JSON.stringify(x, one); } catch (e) { return "寫不出來" + (++odd); } // 資料繞圈：每次都當成有變
}
export function shell(el, name) { el.__shell = String(name); return el; }
const attrs = el => { let s = ""; for (const a of el.attributes) { const v = a.name === "class" ? a.value.split(/\s+/).filter(c => c && c !== "enter").join(" ") : a.value; s += " " + a.name + "=" + JSON.stringify(v); } return s; }; // enter 是進場動畫，播完就拿掉
const html = n => { if (n.nodeType !== 1) return JSON.stringify(n.nodeValue); let s = "<" + n.tagName + attrs(n) + ">"; for (const k of n.childNodes) s += html(k); return s + "</>"; };
export function seal(el, data) {
  el.__data = data; el.__sig = el.__shell + attrs(el);
  for (const k of el.childNodes) { if (k.__shell) seal(k, data); else k.__sig = html(k); }
  return el;
}

// 換掉以前記下來、換好再還回去：捲到哪裡、哪些「點開」是開著的（carry，壹塊壹塊配）、鍵盤焦點在哪壹顆（keepFocus）。
// 焦點認「哪壹顆」，不認第幾個：清單前面多壹項，照位置還會還到別顆，按 Enter 就開錯。分不清楚就不還，寧可焦點掉了：
//   有 data-id 的照 data-id（「取消」「平倉」這種對某壹筆做事的鈕都要給，寫單號）。沒有的照字。旁邊的字變了就算分不清楚。
//   整頁有好幾顆同樣字的（側欄和頁內都有「經濟」）：顆數沒變、每壹顆旁邊的字連數字都沒變、彼此又不壹樣，才照順序還。
//   12-23 審查找到：兩筆排隊中的申購，停在 A 的「取消」時 A 成交，焦點跳到 B 的「取消」，再按 Enter 就取消錯單。
const attr = (n, k) => (n.getAttribute && n.getAttribute(k)) || "";
const words = t => String(t || "").replace(/[\d.,%▲▼－+−-]+/g, "").trim(); // 價錢會變，數字不算
const who = n => n.tagName + "|" + (attr(n, "data-id") ? "#" + attr(n, "data-id") : attr(n, "aria-label") || words(n.textContent));
const near = (n, f = words) => (attr(n, "data-id") || !n.parentNode || n.parentNode.__shell ? "" : [...n.parentNode.childNodes].filter(k => k !== n).map(k => f(k.textContent || k.nodeValue || "")).join("|")); // 旁邊的字
const twins = (root, tag, w) => [root, ...root.querySelectorAll("*")].filter(n => n.tagName === tag && who(n) === w);
// 換之前記下焦點在哪壹顆；回壹個「換好以後還回去」的函式。整頁只做壹次，不看哪塊配哪塊
function keepFocus(root) {
  const act = typeof document === "undefined" ? null : document.activeElement; if (!act || act === root || !root.contains(act)) return () => {};
  const w = who(act), all = () => twins(root, act.tagName, w), was = all(), at = was.indexOf(act), one = was.length === 1, side = l => l.map(n => (one ? near(n) : near(n, String))), by = side(was);
  if (new Set(by).size !== by.length) return () => {}; // 旁邊的字也壹樣：分不出來
  return () => { if (root.contains(act)) return; const now = all(); if (now.length === was.length && side(now).every((s, i) => s === by[i])) now[at].focus({ preventScroll: true }); };
}
function carry(old, neu) {
  if (old.nodeType !== 1 || neu.nodeType !== 1 || old.tagName !== neu.tagName) return () => {};
  const marks = scrollMarks(old), own = [old.scrollTop, old.scrollLeft], folds = [...old.querySelectorAll("details")].map(d => d.open);
  return () => {
    const now = [...neu.querySelectorAll("details")]; if (now.length === folds.length) now.forEach((d, i) => { if (d.open !== folds[i]) d.open = folds[i]; });
    if (own[0] || own[1]) { neu.scrollTop = own[0]; neu.scrollLeft = own[1]; }
    scrollBack(neu, marks);
  };
}
export function patch(old, neu) {
  if (!old.__shell || old.__shell !== neu.__shell || old.__sig == null || old.__sig !== neu.__sig) return null;
  // 分兩段：先把整棵樹看完（要換哪些、捲到哪裡），再壹次換掉。壹邊拆壹邊讀位置，瀏覽器每拆壹層就要重新排版（12-23 量到 90 毫秒，其中 56 花在這裡）
  const same = old.__data === neu.__data, r = { same, kept: 0, swapped: 0 }, focus = keepFocus(old), after = [], jobs = [];
  const look = (a, b) => {
    // 別的程式事後放進來的東西（沒有 __sig）不碰
    const A = [...a.childNodes].filter(n => n.__sig != null), B = [...b.childNodes], F = [], gone = new Set(A), hit = (x, y) => x.__shell === y.__shell && x.__sig === y.__sig;
    let p = 0;
    for (const y of B) {
      let q = -1;
      if (y.__shell) q = A.findIndex((x, i) => i >= p && x.__shell && hit(x, y));
      else if (same) for (let i = p; i < A.length && !A[i].__shell; i++) if (hit(A[i], y)) { q = i; break; }
      if (q >= 0) { gone.delete(A[q]); p = q + 1; F.push([A[q], y]); } else F.push([null, y]);
    }
    // 換掉的和補上的配成對，捲動位置和焦點才還得回去：外框照名字配，其他的照順序配
    const left = [...gone], fresh = F.filter(f => !f[0]).map(f => f[1]), plain = left.filter(x => !x.__shell);
    fresh.forEach(y => { const x = y.__shell ? left.find(k => k.__shell === y.__shell) : plain.shift(); if (x) after.push(carry(x, y)); });
    jobs.push([a, b, A, F, left]);
    F.forEach(([x, y]) => { if (x && x.__shell) look(x, y); });
  };
  const swap = ([a, b, A, F, left]) => {
    let ref = A.length ? A[A.length - 1].nextSibling : null;
    left.forEach(x => { if (x === ref) ref = x.nextSibling; x.remove(); });
    for (let i = F.length - 1; i >= 0; i--) { const [x, y] = F[i]; if (x) { r.kept++; ref = x; } else { r.swapped++; a.insertBefore(y, ref); ref = y; } }
    a.__data = b.__data;
  };
  look(old, neu);
  jobs.forEach(swap);
  after.forEach(f => f()); focus();
  return r;
}
export function quietDraw(room, { pressing, again, build, mount }) {
  const a = document.activeElement; if (!room) return null;
  if (pressing()) { setTimeout(again, 100); return null; } // 按著的時候先不換，不然那壹下會不算（quiet_render.js 的 pressWatch）
  if (a && room.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) { a.addEventListener("blur", () => again(), { once: true }); return null; }
  const old = room.firstElementChild, y = window.scrollY, neu = build(), patched = old && old.__shell ? patch(old, neu) : null; // 只換有變的；對不上（換了頁籤）是 null，照舊整頁換
  if (!patched) { const marks = scrollMarks(room); mount(neu); window.scrollTo(0, y); scrollBack(room, marks); }
  return { patched };
}
