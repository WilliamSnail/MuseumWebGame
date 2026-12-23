// ================================================================
//  賭場的立體籌碼（three.js，12-23）：陶土的材質、壓花的面、側面的分界線。21 點的牌桌、大禮包共用。
//    chipSet() → { stack(第幾色, 幾枚, 半徑, 不能按, 中間留空), mats(第幾色, 幾枚), disc, free() }；同樣的壹疊共用材質，離開的時候 free()
//    stack 回傳的東西：.userData.lift 是中心離底多高
//  只能用 import() 載入。
// ================================================================
import { CylinderGeometry, Mesh } from "three";
import { canvasOf, texOf } from "../../fx/gl_stage.js";
import { mat } from "../../fx/gl_mats.js";

export const CHIP = ["#B32D2D", "#2B5FA8", "#2E7D4A", "#26221F", "#7A4BA8", "#8A6A3A"]; // 跟 blackjack.css 的 c0～c5 壹樣
export const THICK = 0.26; // 厚度是半徑的幾倍
const CREAM = "#FFF4DA";
// 面：外圈八塊米色、壹圈小花色、中間金線和 H。relief＝壓花（灰的，亮的地方凸）
function face(c, relief, plain) { // plain：中間留空，上面要疊字的（手邊的籌碼）
  return canvasOf(256, 256, g => {
    const base = relief ? "#909090" : CHIP[c], pale = relief ? "#909090" : CREAM, ring = (r, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(128, 128, r, 0, 7); g.stroke(); };
    g.fillStyle = base; g.fillRect(0, 0, 256, 256); g.fillStyle = pale;
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - Math.PI / 2; g.beginPath(); g.arc(128, 128, 128, a, a + 0.34); g.arc(128, 128, 90, a + 0.34, a, true); g.fill(); if (!relief) { g.fillStyle = CHIP[c]; g.beginPath(); g.arc(128, 128, 116, a + 0.14, a + 0.2); g.arc(128, 128, 102, a + 0.2, a + 0.14, true); g.fill(); g.fillStyle = pale; } }
    ring(124, 6, relief ? "#d8d8d8" : "#00000030"); ring(88, 4, relief ? "#f0f0f0" : "#ffffff90"); ring(58, 3, relief ? "#e0e0e0" : "#ffffff70");
    g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = relief ? "#ffffff" : "#ffffffb0"; g.font = "20px serif"; for (let i = 0; i < 12; i++) { g.save(); g.translate(128, 128); g.rotate(i * Math.PI / 6); g.fillText("♠♦♣♥"[i % 4] + "\ufe0e", 0, -73); g.restore(); }
    if (plain) return; g.fillStyle = relief ? "#ffffff" : "#ffe3a0"; g.font = "800 62px Georgia, serif"; g.fillText("H", 128, 131);
  });
}
const side = c => canvasOf(512, 32, g => { g.fillStyle = CHIP[c]; g.fillRect(0, 0, 512, 32); g.fillStyle = CREAM; for (let i = 0; i < 8; i++) g.fillRect(i * 64, 0, 28, 32); g.fillStyle = "#00000080"; g.fillRect(0, 0, 512, 4); g.fillStyle = "#ffffff40"; g.fillRect(0, 25, 512, 4); }); // 上緣壹條暗線：疊起來才看得出壹枚壹枚

export function chipSet() {
  const kept = new Map(), disc = new CylinderGeometry(1, 1, 1, 44); disc.rotateX(Math.PI / 2); disc.userData.keep = true;
  const mats = (c, n = 1, dim = false, plain = false) => {
    const k = `${c}:${n}:${dim ? 1 : 0}:${plain ? 1 : 0}`; if (!kept.has(k)) { const s = texOf(side(c), true), color = dim ? "#6f6a66" : "#ffffff"; s.repeat.set(1, n); const cap = mat("clay", { map: texOf(face(c, false, plain)), bump: Object.assign(texOf(face(c, true, plain)), { colorSpace: "" }), color }); cap.bumpScale = 2.2; kept.set(k, [mat("clay", { map: s, color, repeat: [6, n] }), cap, cap]); }
    return kept.get(k);
  };
  return {
    disc, mats,
    stack(c, n, r, dim, plain) { const m = new Mesh(disc, mats(c, n, dim, plain)); m.scale.set(r, r, r * THICK * n); m.castShadow = m.receiveShadow = true; m.userData.lift = r * THICK * n / 2; return m; },
    free() { disc.dispose(); kept.forEach(l => l.forEach(m => { [m.map, m.bumpMap].forEach(t => t && t.dispose()); m.dispose(); })); kept.clear(); },
  };
}
