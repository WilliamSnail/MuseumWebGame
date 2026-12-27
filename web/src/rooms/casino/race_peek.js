// ================================================================
//  賽馬：佩佩跑到橋底下的時候，蓋住牠的那塊橋面開壹個洞，看得到牠（翊文：鏡頭不改）。race_3d.js、race_course.js 用。
//    makePeek(...).pair(g, [材質…])  用這些材質的多準備壹套會避開洞的：沒有洞的時候畫原本的，不用多算（路面、石牆、路上的字）
//    makePeek(at, from, to)      at(d, 第幾條) 是賽道上的位置
//      .hid({ x, y, z }, 鏡頭)    這壹點有沒有被上面的路蓋住
//      .set(第幾隻, 開多大 0～1, 畫面上的 x, y, 半徑, 腳的高度)、.close() 全部關掉。x、y、半徑是畫布的點，y 從下面算
//  只挖比牠高的東西：同壹條視線上，比較高的壹定比較靠近鏡頭，所以牠自己跑的那條路不會破。
// ================================================================
import { Vector4 } from "three";

const SIDE = 2.72 * 0.75, HOLES = { value: Array.from({ length: 5 }, () => new Vector4(0, 0, 0, 99)) }, LOW = { value: 99 }; // LOW：開著的洞裡最低的；沒有洞是 99，平的路比壹次就過
function seeThru(plain) {
  const m = plain.clone(), was = plain.onBeforeCompile, key = plain.customProgramCacheKey ? plain.customProgramCacheKey() : "";
  m.onBeforeCompile = (s, r) => { if (was) was.call(m, s, r); s.uniforms.uHole = HOLES; s.uniforms.uLow = LOW;
    s.vertexShader = "varying float vHigh;\n" + s.vertexShader.replace("#include <begin_vertex>", () => "#include <begin_vertex>\n  vHigh = position.y;");
    s.fragmentShader = "varying float vHigh;\nuniform vec4 uHole[5];\nuniform float uLow;\n" + s.fragmentShader.replace("void main() {", () => `void main() {
  if (vHigh > uLow) for (int i = 0; i < 5; i++) if (vHigh > uHole[i].w) {
    float far = distance(gl_FragCoord.xy, uHole[i].xy) / max(uHole[i].z, 0.001); if (far > 1.0) continue; if (far < 0.7) discard;
    vec2 a = mod(floor(gl_FragCoord.xy), 4.0), b = floor(a / 2.0), c = mod(a, 2.0); // 4×4 的點，越外面留越多：看起來整圈慢慢淡掉，不用真的半透明（那樣要多畫壹次）
    float dot4 = (4.0 * mod(2.0 * c.x + 3.0 * c.y, 4.0) + mod(2.0 * b.x + 3.0 * b.y, 4.0) + 0.5) / 16.0;
    if ((far - 0.7) / 0.3 < dot4) discard;
  }`); };
  m.customProgramCacheKey = () => key + "race-hole"; return m;
}
export function makePeek(at, from, to) {
  const tops = []; for (let d = from; d <= to; d += 0.3) { const p = at(d, 2); if (p.y > 0.6) tops.push({ x: p.x, y: p.y, z: p.z, c: Math.cos(p.a), s: Math.sin(p.a) }); }
  const pairs = [], holed = [], swap = on => pairs.forEach(([a, b]) => { a.visible = !on; b.visible = on; });
  const close = () => { swap(false); HOLES.value.forEach(h => h.set(0, 0, 0, 99)); LOW.value = 99; }; close();
  return {
    holed, pair(g, mats) { const kept = new Map(mats.map(m => [m, seeThru(m)])); g.children.filter(o => o.isMesh && kept.has(o.material)).forEach(o => { const b = o.clone(); b.material = kept.get(o.material); b.visible = false; g.add(b); holed.push(b); pairs.push([o, b]); }); },
    hid({ x, y, z }, eye) { return tops.some(q => { if (q.y < y + 0.3) return false; const k = (q.y - y) / (eye.y - y), a = x + (eye.x - x) * k - q.x, b = z + (eye.z - z) * k - q.z; return Math.abs(a * q.c + b * q.s) < 0.3 && Math.abs(b * q.c - a * q.s) < SIDE; }); },
    set(i, open, x, y, r, foot) { if (open > 0.02) HOLES.value[i].set(x, y, r * open, foot + 0.9); else HOLES.value[i].set(0, 0, 0, 99); LOW.value = Math.min(...HOLES.value.map(h => h.w)); swap(LOW.value < 99); }, close,
  };
}
