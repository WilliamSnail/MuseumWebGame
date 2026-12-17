// ================================================================
//  星盤鎖和銅門的畫面（版面草稿，灰塊；規則在 shared/cellar/ring_lock.js、copper_door.js，規劃 docs/規劃/玩法/星盤鎖和銅門規劃.md）
//  - 地下收藏庫首頁側欄一張小卡（今天的鎖、紙片、銅門），點了才開大的畫面（miniLayer）。
//  - 星盤：三個環各蹲一隻佩佩，臉朝上右下左。外圈轉中圈跟著轉：被帶著動的環會亮、旁邊寫「跟著轉」。轉動用按鈕，不靠拖。
//  - 銅門：三張紙片拼成一條，各問一個數字；三個轉盤各自加減。打錯只說轉對幾個，不說是哪幾個。
//  - 圖還沒有：用 CSS 灰塊頂著（介面設計原則 六、2）。佩佩的樣子、門、紙片的圖之後換上去，版面不用動。
//  - 不叫 makeLock：那個有答案。畫面只用 lockView、doorView（不含答案）。
// ================================================================
import { clueText, RING_NAMES, RING_SIDES } from "../../../../shared/cellar/lock_text.js";
import { hintLock, lockView, pryLock, tryLock, turnRing } from "../../../../shared/cellar/ring_lock.js";
import { doorView, leaveInDoor, tryDoor } from "../../../../shared/cellar/copper_door.js";
import { NUM } from "../../../../shared/core/config.js";
import { ADDONS, P, miniLayer, persist, rerender, updateStatus } from "../../core/ui_core.js";
import { UI, btn, h, icon, snd } from "../../core/ui_dom.js";
import { todayStr } from "../../../../shared/core/logic_base.js";

// 箭頭永遠是 ▲（臉朝外），隨環壹起轉；位置 0～3＝上、右、下、左（順時針）
const FACE = ["看上面", "看右邊", "看下面", "看左邊"];
const RING_CLS = ["outer", "mid", "inner"];
// 轉哪一環，會一起動的環：外→中、中→內、內只有自己
const pulled = r => (r < 2 ? [r + 1] : []);

// ---------- 星盤 ----------
function dialNode(pos, sel, moved) {
  const rings = [0, 1, 2].map(r => h("div", { class: `rl-ring ${RING_CLS[r]}` + (sel === r ? " sel" : "") + (sel != null && pulled(sel).includes(r) ? " pull" : "") + (moved.includes(r) ? " moved" : ""), style: { "--p": pos[r] }, "aria-label": `${RING_NAMES[r]}那隻，${FACE[pos[r]]}` },
    h("span", { class: "rl-pepe", title: `${RING_NAMES[r]}那隻` }, h("i", { class: "rl-face" }, "▲"), h("b", null, RING_NAMES[r][0]))));
  return h("div", { class: "rl-dial", role: "img", "aria-label": "星盤：" + [0, 1, 2].map(r => `${RING_NAMES[r]}${FACE[pos[r]]}`).join("，") },
    ...rings, h("span", { class: "rl-hub", "aria-hidden": "true" }),
    h("span", { class: "rl-n", "aria-hidden": "true" }, "上"), h("span", { class: "rl-e", "aria-hidden": "true" }, "右"), h("span", { class: "rl-s", "aria-hidden": "true" }, "下"), h("span", { class: "rl-w", "aria-hidden": "true" }, "左"));
}
function openLock() {
  const v0 = lockView(P);
  const st = { pos: v0.start.slice(), sel: 0, moved: [], msg: null, badAt: null };
  const m = miniLayer("星盤鎖", "");
  m.card.classList.add("wide", "rl-modal");
  m.layer.addEventListener("click", e => { if (e.target === m.layer) done(); });
  const done = () => { m.close(); rerender(); };
  const draw = () => {
    const v = lockView(P), over = v.st !== "open";
    const clues = h("ol", { class: "rl-clues" }, v.clues.map((c, i) => h("li", { class: st.badAt === i ? "bad" : (v.st === "solved" ? "ok" : "") },
      h("span", { class: "rl-cn" }, String(i + 1)), h("span", null, clueText(c)), st.badAt === i ? h("em", null, "這條對不上") : v.st === "solved" ? h("em", { class: "g" }, "對") : null)));
    const sels = h("div", { class: "rl-sel", role: "radiogroup", "aria-label": "要轉哪壹圈" }, [0, 1, 2].map(r => h("button", { type: "button", role: "radio", "aria-checked": st.sel === r ? "true" : "false", class: "rl-selb" + (st.sel === r ? " on" : ""), disabled: over, onClick: () => { st.sel = r; st.moved = []; draw(); } },
      h("b", null, RING_NAMES[r]), h("small", null, pulled(r).length ? `連著${RING_NAMES[pulled(r)[0]]}` : "只有自己"))));
    const turn = dir => { if (over) return; st.pos = turnRing(st.pos, st.sel, dir); st.moved = [st.sel, ...pulled(st.sel)]; st.badAt = null; st.msg = { t: `${RING_NAMES[st.sel]}${dir > 0 ? "順時針" : "逆時針"}轉了壹格` + (pulled(st.sel).length ? `，${RING_NAMES[pulled(st.sel)[0]]}跟著轉` : "，其他不動") }; snd("click"); draw(); };
    const turns = h("div", { class: "rl-turns" }, btn(["↺ 逆時針"], () => turn(-1), "big", { disabled: over, "aria-label": `${RING_NAMES[st.sel]}逆時針轉壹格` }), btn(["順時針 ↻"], () => turn(1), "big", { disabled: over, "aria-label": `${RING_NAMES[st.sel]}順時針轉壹格` }));
    const tryIt = () => {
      const r = tryLock(P, st.pos); persist(); updateStatus();
      if (r.ok) { snd("submit"); st.badAt = null; st.msg = { t: `打開了。靈感 +${r.insp}，紙片 +1（這週 ${v.papers + 1} 張）`, good: true }; }
      else if (r.reason === "wrong") { snd("error"); st.badAt = r.bad; st.msg = { t: `還沒對上：第 ${r.bad + 1} 條線索不符。今天還剩 ${r.left} 次`, bad: true }; }
      else st.msg = { t: "今天不能再試了", bad: true };
      draw();
    };
    const hint = () => { const r = hintLock(P); persist(); if (r) st.msg = { t: `提示：${RING_NAMES[r.ring]}那隻${FACE[r.side]}（今天的靈感少壹點，紙片照拿）` }; draw(); };
    const pry = () => { const r = pryLock(P); persist(); updateStatus(); if (r.ok) st.msg = { t: `硬撬開了。靈感 +${r.insp}，沒有紙片`, good: true }; draw(); };
    const state = v.st === "solved" ? "今天打開了" : v.st === "pried" ? "今天是硬撬開的" : `今天還剩 ${v.left} 次`;
    const hintNode = v.hint ? h("p", { class: "rl-hint" }, `提示：${RING_NAMES[v.hint.ring]}那隻${FACE[v.hint.side]}`) : null;
    m.card.replaceChildren(
      h("div", { class: "rl-head" }, h("h2", null, "星盤鎖"), h("span", { class: "rl-chip" + (over ? " done" : "") }, state), h("span", { class: "rl-chip" }, `這週紙片 ${v.papers}／${NUM.lockDoor.papers}`),
        h("button", { type: "button", class: "icon-btn rl-x", "aria-label": "關起來", onClick: done }, icon("close"))),
      h("div", { class: "rl-body" },
        h("div", { class: "rl-left" }, dialNode(st.pos, over ? null : st.sel, st.moved),
          h("p", { class: "rl-link" }, "外圈轉，中圈跟著轉；中圈轉，內圈跟著轉；內圈只有自己動。")),
        h("div", { class: "rl-right" },
          h("h3", { class: "rl-hc" }, "四條線索"), h("div", { class: "rl-hc" }, clues, hintNode),
          h("h3", null, "轉哪壹圈"), sels, turns,
          h("p", { class: "rl-msg" + (st.msg ? (st.msg.bad ? " bad" : st.msg.good ? " good" : "") : " empty"), "aria-live": "polite" }, st.msg ? st.msg.t : (over ? "" : "轉到你覺得對的樣子，再按「試著打開」。轉幾下都不算次數。")))),
      h("div", { class: "rl-acts" },
        btn("回到起點", () => { st.pos = v.start.slice(); st.moved = []; st.badAt = null; st.msg = null; draw(); }, "ghost", { disabled: over }),
        v.hint == null && !over ? btn("給我提示", hint, "ghost") : null,
        v.canPry ? btn("硬撬", pry, "ghost") : null,
        btn(over ? "關起來" : "試著打開", over ? done : tryIt, "primary big")));
  };
  draw();
}

// ---------- 銅門 ----------
function openDoor() {
  const st = { digits: [0, 0, 0], msg: null, got: null };
  const m = miniLayer("銅門", "");
  m.card.classList.add("wide", "rl-modal", "rd-modal");
  m.layer.addEventListener("click", e => { if (e.target === m.layer) done(); });
  const done = () => { m.close(); rerender(); };
  const draw = () => {
    const v = doorView(P), t = v.target, dark = v.have === 0;
    const slips = h("div", { class: "rd-slips" }, v.notes.map((n, i) => h("div", { class: "rd-slip" + (n.text ? "" : " empty"), "aria-label": `第 ${i + 1} 張紙片` },
      h("small", null, `第 ${i + 1} 張・轉盤 ${i + 1}`), h("span", null, n.text || "還沒拿到"))));
    const dials = h("div", { class: "rd-dials" }, [0, 1, 2].map(i => h("div", { class: "rd-dial" },
      btn("＋", () => { st.digits[i] = (st.digits[i] + 1) % 10; snd("click"); draw(); }, "rd-up", { disabled: !v.ready, "aria-label": `轉盤 ${i + 1} 加一` }),
      h("b", { class: "rd-n" }, String(st.digits[i])),
      btn("－", () => { st.digits[i] = (st.digits[i] + 9) % 10; snd("click"); draw(); }, "rd-down", { disabled: !v.ready, "aria-label": `轉盤 ${i + 1} 減一` }))));
    const open = () => {
      const r = tryDoor(P, st.digits.slice()); persist(); updateStatus();
      if (r.ok) { snd("submit"); st.got = r; st.msg = { t: r.insp ? `開了。靈感 +${r.insp}` : (r.makeup ? "補開了。只給東西，不給靈感" : "開了"), good: true }; }
      else if (r.reason === "wrong") { snd("error"); st.msg = { t: `轉對 ${r.right} 個（不說是哪幾個）。今天還剩 ${r.left} 次`, bad: true }; }
      else st.msg = { t: ({ papers: "紙片還不夠", tries: "今天不能再轉了", done: "這週的門開過了" })[r.reason] || "轉不動", bad: true };
      draw();
    };
    const why = !t ? "每一扇門都開過了" : dark ? "門是暗的，轉不動。星盤鎖每解開壹次，拿壹張紙片" : v.have < v.need ? `還差 ${v.need - v.have} 張紙片，門才轉得動` : !v.left ? "今天轉不動了，明天再來" : `今天還剩 ${v.left} 次` + (t.makeup ? "（補開上壹次沒開的門）" : "");
    const leaveRow = (week, item) => {
      const left = ((P.cellar.lock.doors[week] || {}).left);
      return h("div", { class: "rd-leave" }, h("small", null, left == null ? "留壹樣在門裡（選了就收不回）：" : "你留下的："),
        (item.leave || []).map((x, i) => left == null ? btn(x, () => { leaveInDoor(P, week, i); persist(); st.msg = { t: "留下了", good: true }; draw(); }, "rd-leave-b")
          : left === i ? h("span", { class: "rd-left" }, x) : null));
    };
    const result = st.got ? h("div", { class: "rd-item" }, h("div", { class: "rd-thing", "aria-hidden": "true" }), h("div", null, h("h3", null, `門後：${st.got.item.name}`), h("ul", null, st.got.item.lines.map(l => h("li", null, l))),
      leaveRow(st.got.week, st.got.item))) : null;
    const opened = h("div", { class: "rd-opened" }, h("small", null, "開過的門"), v.opened.length ? v.opened.map(o => h("button", { type: "button", class: "rd-chip", onClick: () => { st.got = { week: o.week, item: o.item, insp: 0 }; st.msg = null; draw(); } }, o.item.name)) : h("span", { class: "rd-none" }, "還沒有"));
    m.card.replaceChildren(
      h("div", { class: "rl-head" }, h("h2", null, "銅門"), h("span", { class: "rl-chip" }, `紙片 ${v.have}／${v.need}`), h("button", { type: "button", class: "icon-btn rl-x", "aria-label": "關起來", onClick: done }, icon("close"))),
      h("div", { class: "rl-body rd-body" },
        h("div", { class: "rl-left" }, h("div", { class: "rd-door" + (dark ? " dark" : "") + (st.got ? " open" : ""), role: "img", "aria-label": dark ? "暗的銅門" : "銅門，這壹邊有門把" },
          h("span", { class: "rd-handle", "aria-hidden": "true" }), h("span", { class: "rd-plate" }, st.got ? "開了" : dark ? "暗的" : "鎖著"))),
        h("div", { class: "rl-right" }, h("h3", null, "三張紙片"), slips, h("h3", null, "三個轉盤"), dials, h("p", { class: "rl-msg" + (st.msg ? (st.msg.bad ? " bad" : " good") : " empty"), "aria-live": "polite" }, st.msg ? st.msg.t : why))),
      result, opened,
      h("div", { class: "rl-acts" }, btn("關起來", done, "ghost"), btn("轉開", open, "primary big", { disabled: !v.ready })));
  };
  draw();
}

// ---------- 地下收藏庫首頁側欄的小卡 ----------
// 1/4 才放給玩家（12-18 版面草稿先進去、不顯示）；開發時網址 #cellarlock 會設 UI.lockPreview
export const LOCK_OPEN_DATE = "2027-01-04";
export function lockBox() {
  if (!UI.lockPreview && todayStr() < LOCK_OPEN_DATE) return null;
  const v = lockView(P), d = doorView(P);
  const lockState = v.st === "solved" ? "今天打開了" : v.st === "pried" ? "今天是硬撬開的" : `今天還剩 ${v.left} 次`;
  const doorState = !d.target ? "每扇門都開過了" : d.have === 0 ? "暗的，轉不動" : d.ready ? "紙片夠了，可以轉" : `還差 ${d.need - d.have} 張紙片`;
  const mini = h("span", { class: "rl-mini", "aria-hidden": "true" }, [2, 1, 0].map(r => h("i", { class: `m${r}`, style: { "--p": v.start[r] } })));
  return h("section", { class: "rl-box", "aria-label": "星盤鎖和銅門" },
    h("div", { class: "rl-boxrow" }, mini, h("div", { class: "rl-boxt" }, h("b", null, "今天的星盤鎖"), h("small", null, `${lockState}・這週紙片 ${v.papers}／${NUM.lockDoor.papers}`)),
      btn(v.st === "open" ? "轉轉看" : "看壹下", openLock, v.st === "open" ? "primary small" : "small")),
    h("div", { class: "rl-boxrow door" + (d.have === 0 ? " dark" : "") }, h("span", { class: "rl-minidoor", "aria-hidden": "true" }), h("div", { class: "rl-boxt" }, h("b", null, "銅門"), h("small", null, doorState)),
      d.have === 0 ? h("span", { class: "rl-why" }, "還沒有紙片") : btn(d.ready ? "轉開" : "走到門前", openDoor, d.ready ? "primary small" : "small")));
}
ADDONS.cellarLock = lockBox;
export const openStarLock = openLock, openCopperDoor = openDoor; // 開發用（debug_boot 的 #cellarlock）
