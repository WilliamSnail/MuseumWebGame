// ================================================================
//  這台電腦能不能畫立體的（不含 three.js，壹般畫面檔可以直接 import）
//    webglOk()  能不能用 WebGL2；glAgain(平的) 立體的開不起來以後再試壹次：重新問壹次能不能用，傳 true 就這次都用平的；whyNot(錯誤) 是檔案沒載到還是立體的開不起來；gpuOk()  有沒有真的顯示卡（賭場的立體畫面看這個）
// ================================================================
let gl2 = null; // 試過壹次就記著：每試壹次要多開壹張畫布
export function webglOk() {
  if (gl2 != null) return gl2;
  try { if (/[?&]flat\b/.test(location.search) || !window.WebGL2RenderingContext) return (gl2 = false); const g = document.createElement("canvas").getContext("webgl2"); if (!g) return (gl2 = false); const x = g.getExtension("WEBGL_debug_renderer_info"); name = g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER); const l = g.getExtension("WEBGL_lose_context"); if (l) l.loseContext(); return (gl2 = true); } catch (e) { return (gl2 = false); }
}
export const glAgain = flat => { gl2 = flat ? false : null; };
// 進某個廳出錯，是哪壹種："file" 檔案沒載到（各家瀏覽器的說法）、"gl" 立體的開不起來（three.js 丟的）、"other" 其他
export const whyNot = err => { const t = String((err && err.message) || err); return /dynamically imported|importing a module|failed to fetch|load failed|networkerror|unable to preload/i.test(t) ? "file" : /webgl|context/i.test(t) ? "gl" : "other"; };
// 有沒有真的顯示卡。沒有的話瀏覽器用 CPU 硬算，21 點發牌時壹秒只有 3 格（12-23 量的），所以賭場的立體畫面看這個，不看 webglOk
const SOFT = /swiftshader|llvmpipe|softpipe|basic render|\bwarp\b|software/i; let name = "";
export const isSoft = name => SOFT.test(String(name || ""));
export const gpuOk = () => webglOk() && !isSoft(name);
