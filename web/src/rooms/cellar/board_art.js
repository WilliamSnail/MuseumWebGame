// 地下重造（決定 0207）：場景裡每個人、每隻怪物、每樣東西的圖。先全部載好、畫成紙板，畫面檔只管拿。
//   怪物壹張三格：0 平常、1 出招、2 安靜了（掛著牌子）。佩佩用遊戲裡的畫法（itemHTML），你和館友是壹盞提燈，旅客是自己的頭像（board_guest.js）。
import { SCENE_ART } from "../../../../shared/cellar/scene.js";
import { itemHTML } from "../../core/ui_core.js";
import { capName, capSpot, capTex } from "./board_caps.js";
import { alive, dropHat, hatName, puffHat } from "./board_hats.js";
import { loadImg, paperCanvas, texOf } from "./gl_kit.js";
import { guestCanvas, bdGuestOf } from "./board_guest.js";

const FOE = foe => `/cellar_fight/foe-${foe}.webp`;
export async function makeArt(s, items = {}) { // items：隊員 id → 收藏裡的那隻（itemHTML 吃的格式）
  const svg = {}, caps = {}, body = {}, capT = new Map(), img = new Map(), tex = new Map(), frames = new Map(), foes = new Set(s.units.filter(u => u.side === "foe").map(u => u.foe)); foes.forEach(f => { if (f === "f1g") foes.add("f1a"); if (f === "f5g") foes.add("f5a"); }); // 會生小的，先載
  // 戴帽子的：場上的紙板不畫帽子，帽子另外做立體的（鴨舌帽 board_caps.js、舊的 board_hats.js）；下面那排的小圖照舊整隻
  function dress(id, it) { const n = capName(it) || hatName(it); svg[id] = itemHTML(it, { noBg: true }); body[id] = n ? itemHTML(it, { noBg: true, noHat: true }) : svg[id]; caps[id] = n ? { name: n, old: !capName(it), spot: capSpot(it) } : null; }
  const loadCaps = () => Promise.all([...new Map(Object.values(caps).filter(c => c && !capT.has(c.name)).map(c => [c.name, c.old]))].map(async ([n, old]) => { const h = old ? await puffHat(n) : { tex: await capTex(n) }; if (capT.has(n)) dropHat(h); else capT.set(n, h); }));
  s.units.filter(u => u.kind === "pepe").forEach(u => { dress(u.id, items[u.id] || { kind: "pepe", key: u.key, pick: u.look }); });
  const want = [["you", "/cellar/lantern.webp"], ["note", "/" + SCENE_ART.note]].concat([...foes].map(f => [f, FOE(f)]), Object.entries(body), s.things.map(t => t.art || "note").concat((s.decor || []).map(d => d[0])).map(k => ["art:" + k, "/" + SCENE_ART[k]]));
  await Promise.all(want.map(async ([k, src]) => { img.set(k, await loadImg(src)); }).concat(loadCaps()));
  const guests = new Map(); await Promise.all([...new Set(s.units.map(bdGuestOf).filter(Boolean))].map(async id => { const c = await guestCanvas(id, img.get("you")); if (c) guests.set(id, c); })); // 旅客的立牌先畫好
  const ver = {}, get = (k, make) => { if (!tex.has(k)) tex.set(k, texOf(make())); return tex.get(k); };
  const frame = u => (frames.has(u.id) ? frames.get(u.id) : u.quiet || u.gone ? 2 : u.intent && u.intent.cells ? 1 : 0); // 亮招的時候就是出招的樣子，看得出誰要動手
  return {
    face: u => (u.side === "foe" ? u.foe + ":" + frame(u) : u.kind === "you" ? (guests.has(bdGuestOf(u)) ? "guest:" + bdGuestOf(u) : "you") : u.id + (ver[u.id] || "")),
    tex: u => (u.side === "foe" ? get(u.foe + ":" + frame(u), () => paperCanvas(img.get(u.foe), { i: frame(u), n: 3, size: u.big ? 384 : 256 })) : guests.has(bdGuestOf(u)) ? get("guest:" + bdGuestOf(u), () => guests.get(bdGuestOf(u))) : u.kind === "you" ? get("you", () => paperCanvas(img.get("you"))) : get(u.id + (ver[u.id] || ""), () => paperCanvas(img.get(u.id)))),
    thing: t => get("art:" + (t.art || "note"), () => paperCanvas(img.get("art:" + (t.art || "note")), { size: 192, edge: 0.9 })),
    cap: u => { const c = u.kind === "pepe" && caps[u.id]; return c && capT.has(c.name) ? { key: u.id + c.name + (ver[u.id] || ""), tex: capT.get(c.name).tex, geo: capT.get(c.name).body && capT.get(c.name), up: capT.get(c.name).up, turn: capT.get(c.name).turn, alive: alive(c.name), spot: c.spot } : null; },
    async redo(id, it) { dress(id, it); const n = (ver[id] || 0) + 1, [p] = await Promise.all([loadImg(body[id]), loadCaps()]); img.set(id, p); ver[id] = n; }, // 換了帽子（帽盒）：這隻重畫壹張
    setFrame(id, k) { if (k == null) frames.delete(id); else frames.set(id, k); }, canvas: paperCanvas, svg: id => svg[id] || "", foeUrl: foe => FOE(foe), thingUrl: t => "/" + SCENE_ART[t.art || "note"],
    clearFrames() { frames.clear(); }, free() { tex.forEach(t => t.dispose()); tex.clear(); capT.forEach(dropHat); capT.clear(); img.clear(); },
  };
}
