// ================================================================
//  賽馬的展廳（three.js，12-26，翊文：「甲白天、乙晚上兩個都做」）：石磚地板、橋和坡旁邊的石牆拱門、燈。race_course.js 用。
//    skyOf(v)            這壹場是 "day" 還是 "night"：看開場那壹刻台灣幾點，早上六點到傍晚六點是白天。大家看到的壹樣，跑到壹半不會換
//    SKY[哪壹個]          顏色和燈；race_3d.js 的太陽、天光也讀這裡
//    tileMat(sky, wax)   石磚加金線；地板的 uv 用世界座標除以 TILE
//    stoneMat(sky)、STONE 石牆：貼圖上半是磚、下半是壹個拱門
//    selfLit(材質, 多亮)  不吃燈也亮壹點
//    poolLight(材質, sky, 地板, 光圈)  地上的光圈：算成壹張圖，畫地板的時候壹起加亮
//  同壹套模型只換顏色和燈，兩個時段畫的次數壹樣。
// ================================================================
import { DoubleSide, MeshLambertMaterial, MeshStandardMaterial, NoColorSpace } from "three";
import { casRaceAt } from "../../../../shared/casino/race.js";
import { canvasOf, seeded, texOf } from "../../fx/gl_stage.js";

export const TILE = 5.2, STONE = 2.2, LAMP = 9; // 四塊石磚多寬；石牆的圖壹份多寬多高；幾格壹盞燈（地上的光圈和跑道的亮暗同壹份）
export const SKY = {
  day: { tile: ["#ded3bd", "#cfc1a5"], line: "#a8905f", dot: "#8c2f35", vein: ["#ffffff", "#8a7650"], stone: ["#d2bb93", "#c4ab80", "#dcc8a4"], gap: "#b9a27a", rim: "#e6d5b2", hole: ["#3a2418", "#6b4a30"], wall: "#a87a58", sun: ["#fff0d2", 2.3], air: ["#fff6e6", "#8a6a4c", 1.55], env: 0.5, track: 0.08, pool: ["#ffe2a0", 0.34], lamp: 0.13, edge: 0.92, under: 0.5 },
  night: { tile: ["#4a5b59", "#3e4d4e"], line: "#b08a45", dot: "#1f2a2c", vein: ["#a8c4c0", "#000000"], stone: ["#83736a", "#75665e", "#8f7f74"], gap: "#675a52", rim: "#a08f82", hole: ["#120c10", "#33231f"], wall: "#8a5e44", sun: ["#ffdca8", 1.7], air: ["#e6dccf", "#4c4654", 1.12], env: 0.32, track: 0.3, pool: ["#ffc470", 0.85], lamp: 0.62, edge: 1.2, under: 0.72 },
};
export const skyOf = v => { if (v.sky) return v.sky; const start = v.until ? casRaceAt(v.until - 1).start : Date.now(), hour = Math.floor(start / 3600000 + 8) % 24; return hour >= 6 && hour < 18 ? "day" : "night"; }; // v.sky 只有開發用的假資料會給

export function tileMat(sky, wax) {
  const p = SKY[sky], r = seeded(9), t = texOf(canvasOf(512, 512, g => {
    for (let k = 0; k < 4; k++) {
      const X = (k % 2) * 256, Y = (k >> 1) * 256; g.fillStyle = p.tile[(k + (k >> 1)) % 2]; g.fillRect(X, Y, 256, 256); g.save(); g.beginPath(); g.rect(X, Y, 256, 256); g.clip(); g.lineJoin = g.lineCap = "round";
      // 石頭的紋路：同壹條由粗到細疊幾次，邊才是糊的（不用 filter，iPhone 沒有）
      for (let i = 0; i < 9; i++) { let a = X + r() * 256, b = Y + r() * 256; const q = [[a, b]]; for (let j = 0; j < 5; j++) q.push([a += (r() - 0.4) * 90, b += (r() - 0.4) * 90]); g.strokeStyle = p.vein[r() > 0.45 ? 0 : 1]; g.globalAlpha = 0.014; for (let w = 44; w > 2; w -= 6) { g.lineWidth = w; g.beginPath(); q.forEach(([x, y], n) => (n ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); } }
      g.restore();
    }
    g.strokeStyle = p.line; g.lineWidth = 5; g.strokeRect(0, 0, 256, 256); g.strokeRect(256, 256, 256, 256); g.strokeRect(0, 0, 512, 512);
    for (let y = 0; y <= 512; y += 256) for (let x = 0; x <= 512; x += 256) { g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillStyle = p.line; g.fillRect(-24, -24, 48, 48); g.fillStyle = p.dot; g.fillRect(-17, -17, 34, 34); g.restore(); }
  }), true);
  return new MeshStandardMaterial({ map: t, color: wax ? "#ffffff" : "#e4e0da", roughness: wax ? 0.16 : 0.62 });
}

// 自己亮壹點：拿剛讀到的那壹點來加，不用 emissiveMap 再讀壹次同壹張圖（12-27 量過，沒有顯示卡的機器差很多）
export function selfLit(m, k) {
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace("#include <map_fragment>", () => `#include <map_fragment>\n  totalEmissiveRadiance += sampledDiffuseColor.rgb * ${k.toFixed(3)};`); }; m.customProgramCacheKey = () => "race-lit" + k; return m;
}

export const stoneMat = sky => {
  const p = SKY[sky], r = seeded(3); return new MeshLambertMaterial({ side: DoubleSide, vertexColors: true, map: texOf(canvasOf(256, 512, g => {
    g.fillStyle = p.gap; g.fillRect(0, 0, 256, 512); for (let y = 0; y < 8; y++) for (let x = 0; x < 2; x++) { g.fillStyle = p.stone[Math.floor(r() * 3)]; const X = x * 128 + (y % 2) * 64; g.fillRect(X + 1.5, y * 64 + 1.5, 125, 61); if (X + 127 > 256) g.fillRect(X - 254.5, y * 64 + 1.5, 125, 61); } // 石塊大、縫細：小的看起來像磚牆
    const arch = (w, top) => { g.beginPath(); g.moveTo(128 - w, 512); g.lineTo(128 - w, top + w); g.arc(128, top + w, w, Math.PI, 0); g.lineTo(128 + w, 512); g.fill(); }; g.fillStyle = p.rim; arch(84, 306); const l = g.createLinearGradient(0, 318, 0, 512); l.addColorStop(0, p.hole[0]); l.addColorStop(1, p.hole[1]); g.fillStyle = l; arch(72, 318);
  }), true) });
};

// 光圈畫在壹張小圖上，地板自己加亮：壹片片半透明疊在地板上，沒有顯示卡的機器每壹點要多畫好幾次（12-27 量過）
//   floors：每塊地板 { mesh, x, z, w, h }；pools：[x, z, 直徑]。圖上下切開，壹塊地板壹條；uv1 是地板在圖上的位置
export function poolLight(m, sky, floors, pools) {
  const [color, opacity] = SKY[sky].pool, N = 512, tall = floors.map(f => f.h / f.w * N), k = Math.min(1, (N - 4 * floors.length) / tall.reduce((a, b) => a + b)); let top = 0;
  const pic = canvasOf(N, N, g => {
    g.fillStyle = "#000"; g.fillRect(0, 0, N, N); g.globalCompositeOperation = "lighter"; const rgb = [1, 3, 5].map(n => Math.round(parseInt(color.slice(n, n + 2), 16) * opacity)).join(",");
    floors.forEach((f, n) => {
      const H = tall[n] * k, sx = N / f.w, sy = H / f.h, at = f.mesh.geometry.attributes.position, own = f.mesh.geometry.attributes.uv.clone(); g.save(); g.beginPath(); g.rect(0, top, N, H + 2); g.clip();
      for (const [x, z, d] of pools) { if (Math.abs(x - f.x) > (f.w + d) / 2 || Math.abs(z - f.z) > (f.h + d) / 2) continue; g.save(); g.translate((x - f.x + f.w / 2) * sx, top + (z - f.z + f.h / 2) * sy); g.scale(sx * d / 2, sy * d / 2); const r = g.createRadialGradient(0, 0, 0.03, 0, 0, 0.97); r.addColorStop(0, `rgba(${rgb},1)`); r.addColorStop(0.5, `rgba(${rgb},0.376)`); r.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = r; g.fillRect(-1, -1, 2, 2); g.restore(); }
      g.restore(); for (let i = 0; i < at.count; i++) own.setXY(i, at.getX(i) / f.w + 0.5, 1 - (top + (0.5 - at.getY(i) / f.h) * H) / N); f.mesh.geometry.setAttribute("uv1", own); top += H + 4;
    });
  });
  const map = texOf(pic); map.colorSpace = NoColorSpace; map.channel = 1; m.emissiveMap = map; // 借自發光的位子（自發光是黑的，本來就沒有作用）：丟掉的時候會壹起清
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace("#include <emissivemap_fragment>", () => "").replace("#include <colorspace_fragment>", () => "#include <colorspace_fragment>\n  gl_FragColor.rgb += texture2D(emissiveMap, vEmissiveMapUv).rgb;"); };
  m.customProgramCacheKey = () => "race-pool";
}
