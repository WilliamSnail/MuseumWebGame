// ================================================================
//  理智低的時候，牆上的畫變怪（three.js 的著色器，12-24）
//    oddPlay("water" 畫像水面，滴壹下、波紋擴出去｜"melt" 顏料照畫的顏色壹條壹條往下滴，再縮回去, 畫框元件, 還能不能演)  演完（或中途收掉）回來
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
// 顏料照畫裡那個位置的顏色，壹條壹條往下滴，頭是圓的；底下的畫慢慢跟著垂。四排，上面的蓋住下面的；不要太密，暗的畫會像在下雨
const MELT = HEAD + `float rnd(vec2 v) { return fract(sin(dot(v, vec2(91.7, 37.3))) * 43758.5453); }
void main() {
  float sag = k * (0.05 + 0.035 * sin(p.x * 7.0 + 1.0) + 0.02 * sin(p.x * 13.0)); vec4 was = texture2D(pic, p), c = texture2D(pic, vec2(p.x, min(p.y + sag * (0.3 + 0.7 * p.y), 0.995)));
  vec3 col = mix(was.rgb, c.rgb, c.a); float N = max(3.0, floor(wide * 5.0)), grow = smoothstep(0.0, 0.3, k);
  for (int i = 0; i < 4; i++) { float r = float(i), off = 0.5 * mod(r, 2.0), base = 0.24 + r * 0.24;
    for (int j = -1; j < 2; j++) {
      float n = floor(p.x * N + off) + float(j); vec2 id = vec2(n, r); if (rnd(id + 9.4) < 0.22) continue; float cx = (n - off + 0.5 + (rnd(id) - 0.5) * 0.7) / N, y0 = base + (rnd(id + 3.1) - 0.5) * 0.15;
      float len = k * (0.16 + 0.42 * rnd(id + 7.7)), hw = (0.042 + 0.036 * rnd(id + 5.3)) * grow, along = clamp((y0 - p.y) / max(len, 0.001), 0.0, 1.0), w = hw * mix(0.74, 1.0, along * along);
      vec2 d = vec2((p.x - cx) * wide, p.y - clamp(p.y, y0 - len, y0)); float dist = length(d) / w, inside = 1.0 - smoothstep(0.9, 1.0, dist);
      col *= 1.0 - 0.3 * (1.0 - smoothstep(0.9, 1.6, length(d - vec2(0.006, -0.008)) / w)) * (1.0 - inside) * smoothstep(0.0, 0.25, along) * grow;
      if (inside > 0.0) { vec4 ink = texture2D(pic, vec2(clamp(cx + d.x / wide * 0.5, 0.004, 0.996), min(y0 + 0.02, 0.99))); float side = d.x / w, up = d.y / w;
        vec3 wet = ink.rgb * (1.05 - 0.38 * dist * dist) + vec3(1.0, 0.97, 0.9) * (0.07 + 0.36 * dot(ink.rgb, vec3(0.3, 0.6, 0.1))) * smoothstep(0.42, 0.0, length(vec2(side + 0.35, up * 0.6 + 0.1))) * smoothstep(0.3, 0.8, along);
        col = mix(col, wet, inside * ink.a * smoothstep(0.0, 0.12, along)); }
    }
  }
  gl_FragColor = vec4(col, was.a * show);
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
