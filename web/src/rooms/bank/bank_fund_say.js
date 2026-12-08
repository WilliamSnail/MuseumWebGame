// 基金的「經理人的話」（翊文 12-07 第 7 件）：經理人寫壹句話（最多 40 字），顯示在基金明細小檔案的下面。
//  sayLine(x)：明細上那壹行（別人看的）；sayEditor(L, send)：「我管的基金」裡的輸入框（自己寫的）。
// 玩家寫的字，壹律當純文字畫（h() 的子節點是文字節點，不是 HTML，也不變成連結）；不過濾，這是安全底線。
// 規則在 shared/casino/say.js（字數、清掉換行、改動紀錄）；這裡只畫畫面。不 import bank_copy.js（send 由它傳進來）。
import { btn, h } from "../../core/ui_dom.js";
import { CAS_SAY } from "../../../../shared/casino/copy_text.js";
import { casSayClean, casSayLen, casSayMax } from "../../../../shared/casino/say.js";

const when = (ms, time) => { const d = new Date(+ms + 8 * 3600000).toISOString(); return d.slice(5, 10).split("-").join("/") + (time ? " " + d.slice(11, 16) : ""); }; // 台灣時間
const times = n => (n > 1 ? `，改過 ${n - 1} 次` : "");

// 明細上的壹行。沒寫就不畫（回 null）
export function sayLine(x) {
  const s = x && x.say;
  if (!s || !s.text) return null;
  return h("p", { class: "bank-fs-say" }, h("b", null, CAS_SAY.title), h("small", null, `${when(s.at)} 更新${times(s.n)}`), h("q", null, s.text));
}

let draft = null; // 打到壹半的字：畫面每 20 秒會重畫，不能把輸入洗掉
// 我管的基金：寫、改、拿掉。L.say 伺服器還沒給（舊版）就不畫
export function sayEditor(L, send) {
  const s = L && L.say;
  if (!s) return null;
  const max = s.max || casSayMax(), now = draft != null ? draft : s.text;
  const inp = h("input", { type: "text", class: "bank-fs-in", value: now, placeholder: CAS_SAY.place, autocomplete: "off", "aria-label": CAS_SAY.title, spellcheck: "false" });
  const count = h("small", { class: "bank-fs-count", "aria-live": "polite" });
  const save = btn("更新", async () => { const ok = await send({ op: "say", text: inp.value }); if (ok) draft = null; }, "bank-btn gold");
  const off = btn("拿掉", async () => { const ok = await send({ op: "say", text: "" }); if (ok) draft = null; }, "bank-btn", { disabled: s.text ? null : true });
  const sync = () => {
    const c = casSayClean(inp.value), len = casSayLen(c);
    draft = inp.value === s.text ? null : inp.value;
    count.textContent = `${len} / ${max}`; count.classList.toggle("over", len > max);
    save.disabled = len > max || c === s.text;
  };
  inp.addEventListener("input", sync);
  const wrap = h("div", { class: "bank-fs-edit" }, h("h3", null, CAS_SAY.title), h("p", { class: "bank-meta sm" }, CAS_SAY.hint),
    h("div", { class: "bank-fs-row" }, inp, count), h("div", { class: "bank-cp-acts" }, save, off),
    s.n ? h("p", { class: "bank-fs-log" }, `改過 ${s.n} 次。最近：`, (s.log || []).slice(-3).reverse().map(e => h("span", null, `${when(e.at, true)}・${e.x ? "館方清掉" : e.len ? `${e.len} 個字` : "拿掉"}`))) : null,
    h("p", { class: "bank-fs-note" }, CAS_SAY.note));
  sync();
  return wrap;
}
