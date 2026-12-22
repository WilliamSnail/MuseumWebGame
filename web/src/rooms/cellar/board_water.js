// 地下重造（決定 0207）的水面：不是壹張圖，是算出來的。兩層波浪往不同方向流、有光點，踩進去或推下去會有壹圈漣漪。
//   用 Lambert 材質改壹小段，所以燈、影子、每格的明暗照樣有用。停手以後時間不走，水就停在那裡（不重畫）。
//   makeWater() → { mat, time(秒), drop(x, z, 多大) 從那裡開始壹圈, age(0～1) 那壹圈走到哪 }
import { Color, MeshLambertMaterial, Vector4 } from "three";

const NOISE = `
uniform float uT; uniform vec4 uRing; uniform float uAge; varying vec2 vW;
float wHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float wNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wHash(i), wHash(i + vec2(1.0, 0.0)), f.x), mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), f.x), f.y); }
`;
const COLOR = `
{
  vec2 p = vW * 2.1; float t = uT;
  float a = wNoise(p * 1.4 + vec2(t * 0.28, t * 0.17)), b = wNoise(p * 2.3 - vec2(t * 0.22, -t * 0.3));
  float r = distance(vW, uRing.xy), w = (0.12 + uAge * 1.5) * uRing.z, wave = uAge < 1.0 ? (smoothstep(0.13, 0.0, abs(r - w)) + 0.6 * smoothstep(0.09, 0.0, abs(r - w * 0.6))) * (1.0 - uAge * uAge) : 0.0;
  float line = smoothstep(0.075, 0.0, abs(a - b)) * 0.75 + wave * 1.5, spark = smoothstep(0.84, 0.98, wNoise(p * 5.0 + vec2(-t * 0.5, t * 0.35))) * 0.5;
  vec3 deep = mix(vec3(0.035, 0.15, 0.23), vec3(0.09, 0.34, 0.45), a * 0.75 + b * 0.25);
  diffuseColor.rgb *= deep + vec3(0.36, 0.62, 0.68) * line + vec3(0.8, 0.92, 0.9) * spark;
}
`;
export function makeWater() {
  const u = { uT: { value: 0 }, uRing: { value: new Vector4(0, 0, 0, 0) }, uAge: { value: 1 } }, mat = new MeshLambertMaterial({ color: new Color("#ffffff"), vertexColors: true, emissive: new Color("#0a2c3c"), emissiveIntensity: 0.7 });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u); sh.vertexShader = "varying vec2 vW;\n" + sh.vertexShader.replace("#include <begin_vertex>", () => "#include <begin_vertex>\n vW = position.xz;");
    sh.fragmentShader = NOISE + sh.fragmentShader.replace("#include <color_fragment>", () => "#include <color_fragment>\n" + COLOR);
  };
  return { mat, time(t) { u.uT.value = t; }, drop(x, z, big = 0.5) { u.uRing.value.set(x, z, big, 0); u.uAge.value = 0; }, age(v) { u.uAge.value = v; } };
}
