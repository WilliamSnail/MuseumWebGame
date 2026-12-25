// ================================================================
//  星盤鎖和銅門的畫面（規則在 shared/cellar/ring_lock.js、copper_door.js，規劃 docs/規劃/玩法/星盤鎖和銅門規劃.md）
//  - 地下收藏庫入口的牆上掛兩樣東西（星盤、銅門，lockWall），點了才開大的畫面（miniLayer）。
//  - 12-18 重做（照翊文給的範例）：左邊是儀器（深色底座裡的星盤／銅門），動作長在它下面；右邊是線索和結果。圖在 lock_art.js。
//  - 星盤：每環壹張小卡直接轉（↺ ↻），不用先選環。外圈轉中圈跟著轉：滑到卡上兩環先亮；轉的時候兩環壹起滑、被帶的閃金光、冒「跟著轉」。
//  - 銅門：每張紙片跟它的轉盤同壹列；門上的數字窗跟著轉。打錯只說轉對幾個，不說是哪幾個。
//  - 動畫都只演壹次（Web Animations），不寫 infinite。
//  - 不叫 makeLock：那個有答案。畫面只用 lockView、doorView（不含答案）。
// ================================================================
import { clueText, RING_NAMES } from "../../../../shared/cellar/lock_text.js";
import { hintLock, lockView, pryLock, tryLock, turnRing } from "../../../../shared/cellar/ring_lock.js";
import { doorView, leaveInDoor, tryDoor } from "../../../../shared/cellar/copper_door.js";
import { NUM } from "../../../../shared/core/config.js";
import { ADDONS, P, miniLayer, persist, rerender, updateStatus } from "../../core/ui_core.js";
import { UI, btn, h, icon, onNewDay, snd } from "../../core/ui_dom.js";
import { todayStr } from "../../../../shared/core/logic_base.js";
import { dialSvg, doorSvg, faceSvg } from "./lock_art.js";
import { gpuOk } from "../../fx/gl_ok.js"; import { HOLD_MS } from "../../fx/gl_warm.js";

// ---------- 立體的（lock_3d.js、door_3d.js；12-25）：牆上看得到這兩樣就先載，點開就是立體的 ----------
let solid = null, asking = null;
const solidSoon = () => (!gpuOk() ? Promise.resolve(null) : asking || (asking = import("./lock_3d.js").then(async m => { await m.locksReady(); return (solid = m); }).catch(() => { asking = null; return null; })));
// 儀器的框：載好了直接放立體的；還沒好先只放深色底座（不先給平面的，會閃壹下），等太久才給平面的。kind：dialStage｜doorStage
function instrument(kind, redraw) {
  let flat = !gpuOk(), stage = null;
  if (!flat && !solid) { const give = setTimeout(() => { flat = true; redraw(); }, HOLD_MS); solidSoon().then(m => { clearTimeout(give); if (flat) return; flat = !m; redraw(); }); }
  return { put(well) { if (flat) return null; if (!solid) { well.classList.add("wait"); return null; } const s = solid[kind](well); if (!s) { solid = asking = null; flat = true; } return (stage = s); }, end() { flat = true; if (stage) stage.end(); stage = null; } };
}

// 位置 0～3＝上、右、下、左（順時針）
const FACE = ["看上面", "看右邊", "看下面", "看左邊"];
const ARROW = ["↑", "→", "↓", "←"];
// 轉哪壹環，會壹起動的環：外→中、中→內、內只有自己
const pulled = r => (r < 2 ? [r + 1] : []);
const EASE = "cubic-bezier(.2,0,0,1)";
const play = (el, frames, opt) => el && el.animate ? el.animate(frames, Object.assign({ duration: 280, easing: EASE }, opt)) : null;
const svgBox = (html, cls) => h("div", { class: cls, html });
// 旋轉箭頭（24×24 細線，跟 icon() 同壹種畫法）
const ROT = d => h("span", { class: "ic", "aria-hidden": "true", html: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d < 0 ? '<path d="M5 9a7.5 7.5 0 1 1-.6 6"/><path d="M4.5 4v5h5"/>' : '<path d="M19 9a7.5 7.5 0 1 0 .6 6"/><path d="M19.5 4v5h-5"/>'}</svg>` });
const banner = (msg, extra) => h("div", { class: "rl-banner" + (msg ? (msg.bad ? " bad" : msg.good ? " good" : " info") : " empty"), role: "status", "aria-live": "polite" },
  msg ? [h("span", { class: "rl-banner-i", "aria-hidden": "true" }, msg.bad ? "✗" : msg.good ? "✓" : "•"), h("span", null, msg.t)] : extra || "");
const head = (title, chips, done) => h("div", { class: "rl-head" }, h("h2", null, title), ...chips,
  h("button", { type: "button", class: "icon-btn rl-x", "aria-label": "關起來", onClick: done }, icon("close")));

// ---------- 星盤 ----------
// after：關起來以後做什麼。從入口開的只重畫牆上那兩樣；開發用的沒有給，整頁重畫
function openLock(after = rerender) {
  const v0 = lockView(P), at = (v0.st !== "open" && P.cellar.lock.last) || v0.start; // 今天結束了：照停的樣子擺，才跟線索的勾對得上
  // ang：三環累積的角度（不取餘數，3→0 才不會倒轉壹大圈）
  const st = { pos: at.slice(), ang: at.map(p => p * 90), msg: null, badAt: null, fx: null };
  // 開著過了早上五點：換成今天的題目，不能拿昨天轉好的去試（會白白用掉今天壹次，12-25）
  let day = todayStr();
  const turned = () => { if (day === todayStr()) return false; day = todayStr(); const s = lockView(P).start; Object.assign(st, { pos: s.slice(), ang: s.map(p => p * 90), badAt: null, fx: null, msg: { t: "過了早上五點，換成今天的題目了" } }); return true; };
  const m = miniLayer("星盤鎖", "");
  m.card.classList.add("wide", "rl-modal", "rl-lockm");
  m.layer.addEventListener("click", e => { if (e.target === m.layer) done(); });
  const box = instrument("dialStage", () => { if (m.layer.isConnected) draw(); });
  const done = () => { box.end(); m.close(); after(); };
  const hot = (svg, r, on, gl) => { if (gl) { gl.hot(r, on, pulled(r)); return; } [r, ...pulled(r)].forEach((x, k) => { const g = svg.querySelector(`.rl-g${x}`); if (g) g.classList.toggle(k ? "pull" : "hot", on); }); };
  const draw = () => {
    turned(); const v = lockView(P), over = v.st !== "open", won = v.st === "solved";
    const well = svgBox(dialSvg(st.ang, { solved: won }), "rl-well" + (won ? " won" : ""));
    const svg = well.firstChild;
    well.setAttribute("role", "img");
    well.setAttribute("aria-label", "星盤：" + [0, 1, 2].map(r => `${RING_NAMES[r]}${FACE[st.pos[r]]}`).join("，"));
    const tag = h("span", { class: "rl-tag", "aria-hidden": "true" });
    well.append(tag); const fx = st.fx, gl = box.put(well); st.fx = null;
    if (gl && !(fx && fx.kind === "turn")) gl.set(st.ang, won); // 轉的那次從現在畫的角度接著轉，不先擺好
    const turn = (r, dir) => {
      if (over) return; if (turned()) { draw(); return; }
      const before = st.ang.slice();
      st.pos = turnRing(st.pos, r, dir);
      [r, ...pulled(r)].forEach(x => { st.ang[x] += dir * 90; });
      st.badAt = null;
      st.msg = { t: `${RING_NAMES[r]}${dir > 0 ? "順時針" : "逆時針"}轉了壹格` + (pulled(r).length ? `，${RING_NAMES[pulled(r)[0]]}跟著轉` : "，其他不動") };
      st.fx = { kind: "turn", r, before };
      snd("click"); draw();
    };
    const ctrls = h("div", { class: "rl-ctrls" }, [0, 1, 2].map(r => {
      const hinted = v.hint && v.hint.ring === r;
      return h("div", { class: "rl-ctrl" + (hinted ? " hinted" : ""), onMouseenter: () => hot(svg, r, true, gl), onMouseleave: () => hot(svg, r, false, gl), onFocusin: () => hot(svg, r, true, gl), onFocusout: () => hot(svg, r, false, gl) },
        h("b", { class: "rl-cname" }, h("span", { class: "rl-cface", html: faceSvg(r, st.pos[r], won) }), RING_NAMES[r]),
        h("span", { class: "rl-read rl-read" + r }, h("i", { "aria-hidden": "true" }, ARROW[st.pos[r]]), FACE[st.pos[r]]),
        h("small", { class: "rl-link" }, hinted ? `提示：要${FACE[v.hint.side]}` : pulled(r).length ? `${RING_NAMES[pulled(r)[0]]}跟著` : "只有自己"),
        h("div", { class: "rl-rot" },
          h("button", { type: "button", class: "rl-rb", disabled: over, "aria-label": `${RING_NAMES[r]}逆時針轉壹格`, onClick: () => turn(r, -1) }, ROT(-1)),
          h("button", { type: "button", class: "rl-rb", disabled: over, "aria-label": `${RING_NAMES[r]}順時針轉壹格`, onClick: () => turn(r, 1) }, ROT(1))));
    }));
    const tryIt = () => {
      if (turned()) { draw(); return; }
      const r = tryLock(P, st.pos); persist(); updateStatus();
      if (r.ok) { snd("submit"); st.badAt = null; st.fx = { kind: "won" }; st.msg = { t: `打開了！靈感 +${r.insp}、銅門紙片 +1（這週 ${r.papers} 張）`, good: true }; }
      else if (r.reason === "wrong") { snd("error"); st.badAt = r.bad; st.fx = { kind: "bad" }; st.msg = { t: `還沒對上：第 ${r.bad + 1} 條線索不符。今天還剩 ${r.left} 次`, bad: true }; }
      else st.msg = { t: "今天不能再試了", bad: true };
      draw();
    };
    const hint = () => { if (turned()) { draw(); return; } const r = hintLock(P); persist(); if (r) st.msg = { t: `提示：${RING_NAMES[r.ring]}那隻要${FACE[r.side]}（靈感少壹點，紙片照拿）` }; draw(); };
    const pry = () => { if (turned()) { draw(); return; } const r = pryLock(P); persist(); updateStatus(); if (r.ok) st.msg = { t: `硬撬開了。靈感 +${r.insp}，沒有紙片`, good: true }; draw(); };
    const clues = h("ol", { class: "rl-clues" }, v.clues.map((c, i) => h("li", { class: st.badAt === i ? "bad" : won ? "ok" : "" },
      h("span", { class: "rl-cn" }, String(i + 1).padStart(2, "0")), h("span", null, clueText(c)),
      st.badAt === i ? h("em", null, "✗", h("i", null, " 不符")) : won ? h("em", { class: "g" }, "✓") : null)));
    const status = won ? "今天打開了" : v.st === "pried" ? "今天是硬撬開的" : `今天還剩 ${v.left} 次`;
    const prize = over ? null : h("div", { class: "rl-prize" }, h("span", { class: "rl-prize-i", "aria-hidden": "true" }, icon("key")),
      h("div", null, h("b", null, "打開拿"), h("small", null, v.hint ? `靈感 +${NUM.lockDoor.hinted}（用過提示）・銅門紙片 1 張` : `靈感 +${NUM.lockDoor.solve}・銅門紙片 1 張`)),
      h("span", { class: "rl-prize-n" }, `紙片 ${v.papers}／${NUM.lockDoor.papers}`));
    const idle = over ? "" : "轉到你覺得對的樣子，再按「試著打開」。";
    m.card.replaceChildren(
      head("星盤鎖", [h("span", { class: "rl-chip st" + (won ? " good" : over ? " done" : "") }, status), h("span", { class: "rl-chip num" }, `銅門紙片 ${v.papers}／${NUM.lockDoor.papers}`)], done),
      h("div", { class: "rl-body" },
        well, ctrls,
        // 這兩句壹直留著，不會被操作紀錄蓋掉（紀錄在下面的 banner）
        h("p", { class: "rl-rule" }, h("span", null, "轉外圈，中圈跟著；轉中圈，內圈跟著；只帶下壹圈。"), over ? null : h("span", null, "轉幾下都不算次數，按「試著打開」才算壹次。")),
        h("div", { class: "rl-side" },
          h("h3", { class: "rl-cap" }, "四條線索"), clues),
        // 用過的提示放在同壹條橫條，不多佔壹列（手機上會把「還沒對上」擠到按鈕後面）；轉鈕的卡片上也有寫
        prize, banner(st.msg || (v.hint && !over ? { t: `提示：${RING_NAMES[v.hint.ring]}那隻要${FACE[v.hint.side]}` } : null), idle),
        h("div", { class: "rl-acts" },
          over ? null : btn([icon("refresh"), "回到起點"], () => { st.pos = v.start.slice(); st.ang = v.start.map(p => p * 90); st.badAt = null; st.msg = null; draw(); }, "ghost"),
          v.hint == null && !over ? btn([icon("lamp"), "給我提示"], hint, "ghost") : null,
          v.canPry ? btn("硬撬", pry, "ghost") : null,
          btn(over ? "關起來" : [icon("unlock"), "試著打開"], over ? done : tryIt, "primary big rl-go", { disabled: !over && v.left === 0 }))));
    if (!fx) return;
    if (gl) { if (fx.kind === "turn") gl.turn(st.ang, [fx.r, ...pulled(fx.r)]); else if (fx.kind === "bad") gl.bad(); else gl.won(); if (fx.kind !== "turn") return; }
    if (fx.kind === "turn") {
      // 轉的那環和被帶的那環，從舊角度滑到新角度；被帶的閃金光、冒「跟著轉」，它那張卡的方向字也閃壹下
      [fx.r, ...pulled(fx.r)].forEach((x, k) => {
        play(svg.querySelector(`.rl-g${x}`), [{ transform: `rotate(${fx.before[x]}deg)` }, { transform: `rotate(${st.ang[x]}deg)` }]);
        play(svg.querySelector(`.rl-up${x}`), [{ transform: `rotate(${-fx.before[x]}deg)` }, { transform: `rotate(${-st.ang[x]}deg)` }]);
        play(m.card.querySelector(`.rl-read${x}`), [{ background: k ? "rgba(232,180,90,.55)" : "rgba(110,80,32,.18)" }, { background: "transparent" }], { duration: 700 });
        if (k) {
          play(svg.querySelector(`.rl-g${x} .rl-pullmark`), [{ opacity: 1, strokeWidth: 5 }, { opacity: 0, strokeWidth: 2 }], { duration: 750, easing: "ease-out" });
          tag.textContent = `${RING_NAMES[x]}跟著轉`;
          play(tag, [{ opacity: 0, transform: "translate(-50%, 6px)" }, { opacity: 1, transform: "translate(-50%, 0)", offset: .2 }, { opacity: 1, offset: .75 }, { opacity: 0 }], { duration: 1300, easing: "ease-out" });
        }
      });
    } else if (fx.kind === "bad") {
      play(well, [{ transform: "translateX(0)" }, { transform: "translateX(-7px)" }, { transform: "translateX(6px)" }, { transform: "translateX(-4px)" }, { transform: "translateX(0)" }], { duration: 380, easing: "ease-out" });
    } else if (fx.kind === "won") {
      // 解開的那壹刻：中心的鎖轉開、金光往外擴壹圈、三環亮起來
      play(svg.querySelector(".rl-hub"), [{ transform: "rotate(-90deg) scale(.8)" }, { transform: "rotate(0) scale(1.15)", offset: .7 }, { transform: "rotate(0) scale(1)" }], { duration: 650 });
      play(svg.querySelector(".rl-burst"), [{ r: 30, opacity: .95, strokeWidth: 10 }, { r: 196, opacity: 0, strokeWidth: 2 }], { duration: 900, easing: "ease-out" });
      play(well, [{ boxShadow: "inset 0 0 0 3px #FDE7A8, 0 0 0 0 rgba(253,231,168,.9)" }, { boxShadow: "inset 0 0 0 0 transparent, 0 0 0 18px rgba(253,231,168,0)" }], { duration: 900, easing: "ease-out" });
    }
  };
  onNewDay(m.layer, draw); draw();
}

// ---------- 銅門 ----------
function openDoor(after = rerender) {
  const st = { digits: [0, 0, 0], msg: null, got: null, fx: { kind: "pin" } };
  const m = miniLayer("銅門", "");
  m.card.classList.add("wide", "rl-modal", "rd-modal");
  m.layer.addEventListener("click", e => { if (e.target === m.layer) done(); });
  const box = instrument("doorStage", () => { if (m.layer.isConnected) { if (!st.fx && !st.got) st.fx = { kind: "pin" }; draw(); } });
  const done = () => { box.end(); m.close(); after(); };
  const draw = () => {
    const v = doorView(P), t = v.target, dark = v.have === 0 && !st.got;
    const state = st.got ? "open" : dark ? "dark" : "locked";
    const look = { notes: [0, 1, 2].map(i => !!(v.notes[i] && v.notes[i].text) || !!st.got), digits: st.digits, state }, well = svgBox(doorSvg(look), "rl-well rd-well " + state);
    well.setAttribute("role", "img");
    well.setAttribute("aria-label", st.got ? "銅門開了" : dark ? "暗的銅門，轉不動" : `銅門，這壹邊有門把；數字窗是 ${st.digits.join("、")}`);
    const svg = well.firstChild, fx = st.fx, gl = box.put(well); st.fx = null;
    if (gl && !(fx && fx.kind === "roll")) gl.set(look);
    const spin = (i, d) => { st.digits[i] = (st.digits[i] + d + 10) % 10; st.fx = { kind: "roll", i, d }; snd("click"); draw(); };
    const rows = h("div", { class: "rd-rows" }, [0, 1, 2].map(i => {
      const n = v.notes[i], has = !!(n && n.text);
      return h("div", { class: "rd-row" },
        h("div", { class: "rd-slip" + (has ? "" : " empty"), style: { "--tilt": ["-1deg", ".8deg", "-.6deg"][i] } },
          h("small", null, `第 ${i + 1} 張`), h("span", null, has ? n.text : t ? "還沒拿到" : "—")),
        h("div", { class: "rd-tum", role: "group", "aria-label": `轉盤 ${i + 1}` },
          h("button", { type: "button", class: "rl-rb", disabled: !v.ready, "aria-label": `轉盤 ${i + 1} 減壹`, onClick: () => spin(i, -1) }, icon("minus")),
          h("b", { class: "rd-n rd-n" + i, "aria-live": "polite" }, String(st.digits[i])),
          h("button", { type: "button", class: "rl-rb", disabled: !v.ready, "aria-label": `轉盤 ${i + 1} 加壹`, onClick: () => spin(i, 1) }, icon("plus"))));
    }));
    const open = () => {
      const r = tryDoor(P, st.digits.slice()); persist(); updateStatus();
      if (r.ok) { snd("submit"); st.got = r; st.fx = { kind: "open" }; st.msg = { t: r.insp ? `開了！靈感 +${r.insp}` : (r.makeup ? "補開了。只給東西，不給靈感" : "開了"), good: true }; }
      else if (r.reason === "wrong") { snd("error"); st.fx = { kind: "bad" }; st.msg = { t: `轉對 ${r.right} 個（不說是哪幾個）。今天還剩 ${r.left} 次`, bad: true }; }
      else st.msg = { t: ({ papers: "紙片還不夠", tries: "今天不能再轉了", done: "這週的門開過了" })[r.reason] || "轉不動", bad: true };
      draw();
    };
    const why = !t ? "每壹扇門都開過了" : dark ? "門是暗的，轉不動。星盤鎖每解開壹次，拿壹張紙片" : v.have < v.need ? `還差 ${v.need - v.have} 張紙片，門才轉得動` : !v.left ? "今天轉不動了，明天再來" : "照紙片上的問題轉三個數字，再按「轉開」" + (t.makeup ? "（這是補開上壹次沒開的門）" : "");
    const leaveRow = (week, item) => {
      const left = ((P.cellar.lock.doors[week] || {}).left);
      return h("div", { class: "rd-leave" }, h("small", null, left == null ? "留壹樣在門裡（選了就收不回）：" : "你留下的："),
        (item.leave || []).map((x, i) => left == null ? btn(x, () => { leaveInDoor(P, week, i); persist(); st.msg = { t: "留下了", good: true }; draw(); }, "rd-leave-b")
          : left === i ? h("span", { class: "rd-left" }, x) : null));
    };
    const result = st.got ? h("div", { class: "rd-item" }, h("div", { class: "rd-thing", "aria-hidden": "true" }, icon("gift")), h("div", null, h("h3", null, `門後：${st.got.item.name}`), h("ul", null, st.got.item.lines.map(l => h("li", null, l))),
      leaveRow(st.got.week, st.got.item))) : null;
    const opened = v.opened.length ? h("div", { class: "rd-opened" }, h("small", null, "開過的門"), v.opened.map(o => h("button", { type: "button", class: "rd-chip", onClick: () => { st.got = { week: o.week, item: o.item, insp: 0 }; st.msg = null; draw(); } }, o.item.name))) : null;
    const status = st.got ? "開了" : dark ? "暗的" : v.ready ? `今天還剩 ${v.left} 次` : !v.left && v.have >= v.need ? "今天轉不動了" : "鎖著";
    m.card.replaceChildren(
      head("銅門", [h("span", { class: "rl-chip st" + (st.got ? " good" : dark ? " dim" : "") }, status), h("span", { class: "rl-chip num" }, `紙片 ${v.have}／${v.need}`)], done),
      h("div", { class: "rl-body rd-body" }, well,
        h("div", { class: "rl-side" }, st.got ? null : [h("h3", { class: "rl-cap" }, "三張紙片・三個轉盤"), rows], banner(st.msg, st.got ? "" : why), result, opened),
        h("div", { class: "rl-acts" }, st.got ? [v.ready ? btn("回到門前", () => { st.got = null; st.msg = null; draw(); }, "ghost") : null, btn("關起來", done, "primary big rl-go")] : [btn("關起來", done, "ghost"), btn([icon("key"), "轉開"], open, "primary big rl-go", { disabled: !v.ready })])));
    if (!fx) return;
    if (gl) { if (fx.kind === "pin") gl.pin([0, 1, 2]); else if (fx.kind === "bad") gl.bad(); else if (fx.kind === "open") { gl.open(); play(m.card.querySelector(".rd-item"), [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: 380, delay: 1500, fill: "backwards" }); } else { gl.roll(fx.i, st.digits[fx.i], fx.d); play(m.card.querySelector(`.rd-n${fx.i}`), [{ opacity: 0, transform: fx.d > 0 ? "translateY(-12px)" : "translateY(12px)" }, { opacity: 1, transform: "none" }], { duration: 200 }); } return; }
    if (fx.kind === "pin") {
      // 打開銅門時，拿到的紙片壹張壹張貼上門
      svg.querySelectorAll(".rd-pin").forEach((g, k) => play(g, [{ opacity: 0, transform: "translateY(-18px) rotate(-10deg)" }, { opacity: 1, transform: "none" }], { duration: 420, delay: 150 + k * 140, fill: "backwards", easing: "cubic-bezier(.3,1.4,.5,1)" }));
    } else if (fx.kind === "roll") {
      const from = fx.d > 0 ? "translateY(12px)" : "translateY(-12px)";
      [svg.querySelector(`.rd-w${fx.i}`), m.card.querySelector(`.rd-n${fx.i}`)].forEach(el => play(el, [{ opacity: 0, transform: from }, { opacity: 1, transform: "none" }], { duration: 200 }));
    } else if (fx.kind === "bad") {
      play(well, [{ transform: "translateX(0)" }, { transform: "translateX(-7px)" }, { transform: "translateX(6px)" }, { transform: "translateX(-4px)" }, { transform: "translateX(0)" }], { duration: 380, easing: "ease-out" });
      svg.querySelectorAll(".rd-win").forEach(el => play(el, [{ fill: "#B3261E" }, { fill: "#1E140D" }], { duration: 700, easing: "ease-out" }));
    } else if (fx.kind === "open") {
      // 門把轉下去、門閂退回、門板往裡開、露出後面的光
      play(svg.querySelector(".rd-handle"), [{ transform: "rotate(0)" }, { transform: "rotate(-90deg)" }], { duration: 260, fill: "backwards" });
      play(svg.querySelector(".rd-bolts"), [{ transform: "translateX(0)" }, { transform: "translateX(-22px)" }], { duration: 260, delay: 220, fill: "backwards" });
      play(svg.querySelector(".rd-leaf"), [{ transform: "scaleX(1)", filter: "brightness(1)" }, { transform: "scaleX(.16)", filter: "brightness(.55)" }], { duration: 620, delay: 460, fill: "backwards", easing: "cubic-bezier(.5,0,.2,1)" });
      play(m.card.querySelector(".rd-item"), [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: 380, delay: 900, fill: "backwards" });
    }
  };
  onNewDay(m.layer, draw); draw();
}

// ---------- 地下收藏庫入口：掛在牆上的星盤和銅門 ----------
// 電腦掛在左牆「本週異狀」下面，手機是「去哪裡」下面的壹排兩顆（crate_ui.js 決定放哪）。點了開大的畫面，關起來只重畫這兩樣，不重進地下。
// 1/4 才放給玩家（12-18 版面草稿先進去、不顯示）；開發時網址 #cellarlock 會設 UI.lockPreview
export const LOCK_OPEN_DATE = "2027-01-04";
export const lockShown = () => !!UI.lockPreview || todayStr() >= LOCK_OPEN_DATE;
let drawWall = null; // 牆上現在這壹份怎麼重畫。大的畫面開著時視窗換大小，牆會整面重排，舊的那份已經不在畫面上了
document.addEventListener("newday", () => { if (drawWall) drawWall(); }); // 開著過了早上五點：牆上的「還能試幾次」換成今天的
export function lockWall() {
  if (!lockShown()) return null;
  solidSoon();
  const box = h("div", { class: "crate-lock", role: "group", "aria-label": "星盤鎖和銅門" });
  const one = (cls, art, name, say, on, open) => h("button", { type: "button", class: "crate-lock-b " + cls + (on ? " can" : ""), onClick: () => { snd("click"); open(() => drawWall && drawWall()); } }, art, h("span", null, h("b", null, name), h("small", null, say)));
  const draw = () => {
    const v = lockView(P), d = doorView(P);
    box.replaceChildren(
      one("dial", svgBox(dialSvg(v.start.map(p => p * 90), { mini: true, solved: v.st === "solved" }), "rl-mini"), "星盤鎖", v.st === "solved" ? "今天開了" : v.st === "pried" ? "今天撬開了" : `還能試 ${v.left} 次`, v.st === "open", openLock),
      one("door" + (d.have === 0 ? " dark" : ""), svgBox(doorSvg({ mini: true, state: d.have === 0 ? "dark" : "locked" }), "rl-minidoor"), "銅門", !d.target ? "都開過了" : d.ready ? "可以轉了" : `紙片 ${d.have}／${d.need}`, !!d.ready, openDoor));
  };
  draw(); drawWall = draw;
  return box;
}
ADDONS.cellarLock = lockWall;
export const openStarLock = () => openLock(), openCopperDoor = () => openDoor(); // 開發用（debug_boot 的 #cellarlock）
