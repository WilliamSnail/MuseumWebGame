// ================================================================
//  理智低的時候，牆上的畫變怪（three.js 的著色器，12-24）
//    oddPlay("water" 畫像水面，滴壹下、波紋擴出去｜"melt" 顏料往下流、露出黑底，再流回去, 畫框元件, 還能不能演)  演完（或中途收掉）回來
//  只在那壹幅畫上蓋壹張小畫布，不擋點擊；真的那張畫壹直在底下，沒有動它。
//  什麼時候演在 ui_sanfx.js。只能用 import() 載入。
// ================================================================
import { Mesh, PlaneGeometry, ShaderMaterial, Texture, Vector2 } from "three";
import { linear } from "./gl_stage.js";
import { overlayScene } from "./gl_props.js";

export const ODD_SEC = { water: 4.6, melt: 5.6 };
const c01 = v => Math.max(0, Math.min(1, v)), smooth = v => { const t = c01(v); return t * t * (3 - 2 * t); };
const VERT = "varying vec2 p; void main() { p = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
const HEAD = "varying vec2 p; uniform sampler2D pic; uniform float k, time, show, wide; uniform vec2 drop;\n";
const WATER = HEAD + `void main() {
  vec2 d = (p - drop) * vec2(wide, 1.0); float r = length(d), front = smoothstep(0.0, 0.14, time * 0.42 - r), h = r * 34.0 - time * 8.5;
  float amp = k * front * exp(-r * 1.6); vec2 way = d / max(r, 0.001);
  vec2 sway = vec2(sin(p.y * 11.0 + time * 2.1), cos(p.x * 9.0 + time * 1.7)) * 0.006 * k, at = p + way * sin(h) * 0.022 * amp + sway;
  vec4 c = texture2D(pic, clamp(at, 0.002, 0.998)), was = texture2D(pic, p); c.rgb = mix(was.rgb, c.rgb, c.a); float light = cos(h) * dot(way, vec2(-0.55, 0.83)) * amp;
  c.rgb += vec3(0.75, 0.9, 1.0) * max(light, 0.0) * 0.26; c.rgb *= 1.0 + min(light, 0.0) * 0.3; c.rgb = mix(c.rgb, c.rgb * vec3(0.8, 0.93, 1.0), k * 0.5);
  gl_FragColor = vec4(c.rgb, was.a * show); // 透明不透明照原本那個位置的：不然底下那張會透出來
}`;
// 每壹條往下流的快慢不壹樣；流走的地方是黑底，邊上厚厚的壹條濕顏料
const MELT = HEAD + `float rnd(float x) { return fract(sin(x * 91.7) * 43758.5453); }
float soft(float x) { float i = floor(x), f = fract(x); return mix(rnd(i), rnd(i + 1.0), f * f * (3.0 - 2.0 * f)); }
void main() {
  float lane = soft(p.x * 9.0) * 0.6 + soft(p.x * 23.0 + 7.0) * 0.4, run = k * k * (0.5 + 1.1 * lane), wob = sin(p.y * 16.0 + time * 1.4 + lane * 6.0) * 0.012 * k;
  float y = p.y + run * (0.35 + 0.65 * p.y), left = 1.0 - y; vec4 c = texture2D(pic, vec2(clamp(p.x + wob, 0.002, 0.998), clamp(y, 0.002, 0.998)));
  float paint = smoothstep(0.0, 0.012, left), lip = (1.0 - smoothstep(0.0, 0.07, left)) * paint * k;
  c.rgb = c.rgb * (1.0 - 0.28 * k * lane) * (1.0 - lip * 0.55) + vec3(1.0, 0.95, 0.85) * lip * smoothstep(0.03, 0.05, left) * 0.5;
  vec3 dark = vec3(0.045, 0.028, 0.026) + 0.02 * soft(p.x * 60.0);
  gl_FragColor = vec4(mix(dark, c.rgb, paint * c.a), texture2D(pic, p).a * show);
}`;

// 牆上那張 svg 照現在的大小畫成圖。裡面有外面的圖檔（<image>）就畫不出來，不演
async function shoot(svg, w, h) {
  if (svg.querySelector("image, foreignObject")) return null;
  const c = svg.cloneNode(true), k = Math.min(2, devicePixelRatio || 1) * 1.25; c.setAttribute("width", Math.round(w * k)); c.setAttribute("height", Math.round(h * k)); c.setAttribute("xmlns", "http://www.w3.org/2000/svg"); c.removeAttribute("style");
  const im = new Image(); im.src = "data:image/svg+xml;utf8," + encodeURIComponent(new XMLSerializer().serializeToString(c)); try { await im.decode(); } catch (e) { return null; }
  const t = new Texture(im); t.needsUpdate = true; return t; // 不換色彩空間：顏色照原本的進出，才跟底下那張壹樣
}
// 兩種各留壹份，壹直重複用：自己寫的著色器每次新做，three.js 收的時候會留下壹份，越演越多
const mats = {}, matOf = kind => (mats[kind] ||= new ShaderMaterial({ vertexShader: VERT, fragmentShader: kind === "melt" ? MELT : WATER, transparent: true, depthTest: false, depthWrite: false, uniforms: { pic: { value: null }, k: { value: 0 }, time: { value: 0 }, show: { value: 0 }, wide: { value: 1 }, drop: { value: new Vector2() } } }));
export async function oddPlay(kind, frame, ok) {
  const svg = frame.querySelector("svg"); if (!svg) return false; const s = svg.getBoundingClientRect(), f = frame.getBoundingClientRect(); if (s.width < 60 || s.height < 60) return false;
  const tex = await shoot(svg, s.width, s.height); if (!tex) return false; if (!ok()) { tex.dispose(); return false; }
  const host = document.createElement("div"); host.className = "sf-odd"; host.setAttribute("aria-hidden", "true"); Object.assign(host.style, { left: s.left - f.left - frame.clientLeft + "px", top: s.top - f.top - frame.clientTop + "px", width: s.width + "px", height: s.height + "px" }); frame.append(host);
  const S = overlayScene(host, 0, 0); if (!S) { host.remove(); tex.dispose(); return false; }
  const W = host.clientWidth, H = host.clientHeight, m = matOf(kind); m.uniforms.pic.value = tex; m.uniforms.show.value = 0; m.uniforms.wide.value = W / H; m.uniforms.drop.value.set(0.3 + Math.random() * 0.4, 0.35 + Math.random() * 0.3);
  const sheet = new Mesh(new PlaneGeometry(W, H), m), u = m.uniforms, sec = ODD_SEC[kind]; sheet.position.set(W / 2, -H / 2, 0); S.scene.add(sheet); S.show(host); const view = S.st.view; let over = false;
  const end = () => { if (over) return; over = true; S.scene.remove(sheet); sheet.geometry.dispose(); S.end(); host.remove(); tex.dispose(); u.pic.value = null; };
  await S.st.run(sec, (e, t) => {
    if (over) return; if (S.gone() || S.st.view !== view || !host.isConnected || !ok()) { end(); return; }
    const at = t * sec; u.time.value = at; u.show.value = smooth(at / 0.3) * smooth((sec - at) / 0.3); // 頭尾淡進淡出：跟底下那張有壹點差也看不出來
    u.k.value = kind === "melt" ? smooth((at - 0.3) / 2.1) * smooth((sec - 0.35 - at) / 1.9) : smooth((at - 0.2) / 0.5) * smooth((sec - 0.3 - at) / 2.2);
  }, linear);
  end(); return true;
}
