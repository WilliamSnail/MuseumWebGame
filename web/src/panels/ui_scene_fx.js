// ================================================================
//  夢的畫面效果（美術統籌，12-18）：幕的 beat 加 show 就叫這裡。規則在 shared/story/scenes.js 的 SCENE_SHOWS。
//  - lift：畫面往上抬壹下（地板往上動了壹下）
//  - hat：壹頂毛線帽的影子從上面落下來
//  - hatin：帽子落到頭上——四周變成毛線的暗邊，像在帽子裡看出去
//  - 點頭／搖頭：選了之後卡片自己點頭或搖頭壹下（ui_scene.js 叫 nodCard）
//  全部只演壹次，不是 infinite。
// ================================================================
import { h } from "../core/ui_dom.js";

const HAT_SVG = '<svg viewBox="0 0 200 220" aria-hidden="true"><defs><pattern id="scknit" width="8" height="10" patternUnits="userSpaceOnUse"><path d="M0 10 L4 2 L8 10" fill="none" stroke="#2a2830" stroke-width="1.4"/></pattern></defs><circle cx="100" cy="22" r="20" fill="#16151a" stroke="#2a2830" stroke-width="2"/><path d="M26 150 Q26 40 100 40 Q174 40 174 150Z" fill="#101014" stroke="#25232b" stroke-width="2"/><path d="M26 150 Q26 40 100 40 Q174 40 174 150Z" fill="url(#scknit)" opacity=".7"/><rect x="18" y="148" width="164" height="42" rx="10" fill="#141318" stroke="#2a2830" stroke-width="2"/><rect x="18" y="148" width="164" height="42" rx="10" fill="url(#scknit)" opacity=".8"/></svg>';

export function sceneFx(show, layer) {
  if (show === "lift") { layer.classList.add("sc-lift"); setTimeout(() => layer.classList.remove("sc-lift"), 1200); return; }
  if (show === "hat") { layer.append(h("div", { class: "sc-hat", html: HAT_SVG })); return; }
  if (show === "hatin") { const hat = layer.querySelector(".sc-hat"); if (hat) hat.classList.add("gone"); layer.classList.add("sc-hatin"); }
}
// 選了［點頭］［搖頭］：卡片自己動壹下，動完再往下
export function nodCard(card, label, done) {
  const cls = /點頭/.test(label) ? "sc-nod" : /搖頭/.test(label) ? "sc-shake" : "";
  if (!cls) { done(); return; }
  card.classList.add(cls);
  setTimeout(() => { card.classList.remove(cls); done(); }, 800);
}
