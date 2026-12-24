// 地下重造（決定 0207）：場景裡每個人、每隻怪物、每樣東西的圖。先全部載好、畫成紙板，畫面檔只管拿。
//   怪物壹張三格：0 平常、1 出招、2 安靜了（掛著牌子）。佩佩用遊戲裡的畫法（itemHTML），你是壹盞提燈。
import { SCENE_ART } from "../../../../shared/cellar/scene.js";
import { itemHTML } from "../../core/ui_core.js";
import { capName, capSpot, capTex } from "./board_caps.js";
import { loadImg, paperCanvas, texOf } from "./gl_kit.js";

const FOE = foe => `/cellar_fight/foe-${foe}.webp`;
export async function makeArt(s, items = {}) { // items：隊員 id → 收藏裡的那隻（itemHTML 吃的格式）
  const svg = {}, caps = {}, body = {}, capT = new Map(), img = new Map(), tex = new Map(), frames = new Map(), foes = new Set(s.units.filter(u => u.side === "foe").map(u => u.foe)); foes.forEach(f => { if (f === "f1g") foes.add("f1a"); if (f === "f5g") foes.add("f5a"); }); // 會生小的，先載
  // 戴鴨舌帽的：場上的紙板不畫帽子，帽子另外做立體的（board_caps.js）；下面那排的小圖照舊整隻
  function dress(id, it) { const n = capName(it); svg[id] = itemHTML(it, { noBg: true }); body[id] = n ? itemHTML(it, { noBg: true, noHat: true }) : svg[id]; caps[id] = n ? { name: n, spot: capSpot(it) } : null; }
  const loadCaps = () => Promise.all([...new Set(Object.values(caps).filter(Boolean).map(c => c.name))].filter(n => !capT.has(n)).map(async n => { const t = await capTex(n); if (capT.has(n)) t.dispose(); else capT.set(n, t); }));
  s.units.filter(u => u.kind === "pepe").forEach(u => { dress(u.id, items[u.id] || { kind: "pepe", key: u.key, pick: u.look }); });
  const want = [["you", "/cellar/lantern.webp"], ["note", "/" + SCENE_ART.note]].concat([...foes].map(f => [f, FOE(f)]), Object.entries(body), s.things.map(t => t.art || "note").concat((s.decor || []).map(d => d[0])).map(k => ["art:" + k, "/" + SCENE_ART[k]]));
  await Promise.all(want.map(async ([k, src]) => { img.set(k, await loadImg(src)); }).concat(loadCaps()));
  const ver = {}, get = (k, make) => { if (!tex.has(k)) tex.set(k, texOf(make())); return tex.get(k); };
  const frame = u => (frames.has(u.id) ? frames.get(u.id) : u.quiet || u.gone ? 2 : u.intent && u.intent.cells ? 1 : 0); // 亮招的時候就是出招的樣子，看得出誰要動手
  return {
    face: u => (u.side === "foe" ? u.foe + ":" + frame(u) : u.kind === "you" ? "you" : u.id + (ver[u.id] || "")),
    tex: u => (u.side === "foe" ? get(u.foe + ":" + frame(u), () => paperCanvas(img.get(u.foe), { i: frame(u), n: 3, size: u.big ? 384 : 256 })) : u.kind === "you" ? get("you", () => paperCanvas(img.get("you"))) : get(u.id + (ver[u.id] || ""), () => paperCanvas(img.get(u.id)))),
    thing: t => get("art:" + (t.art || "note"), () => paperCanvas(img.get("art:" + (t.art || "note")), { size: 192, edge: 0.9 })),
    cap: u => { const c = u.kind === "pepe" && caps[u.id]; return c && capT.has(c.name) ? { key: u.id + c.name + (ver[u.id] || ""), tex: capT.get(c.name), spot: c.spot } : null; },
    async redo(id, it) { dress(id, it); const n = (ver[id] || 0) + 1, [p] = await Promise.all([loadImg(body[id]), loadCaps()]); img.set(id, p); ver[id] = n; }, // 換了帽子（帽盒）：這隻重畫壹張
    setFrame(id, k) { if (k == null) frames.delete(id); else frames.set(id, k); }, canvas: paperCanvas, svg: id => svg[id] || "", foeUrl: foe => FOE(foe), thingUrl: t => "/" + SCENE_ART[t.art || "note"],
    clearFrames() { frames.clear(); }, free() { tex.forEach(t => t.dispose()); tex.clear(); capT.forEach(t => t.dispose()); capT.clear(); img.clear(); },
  };
}
