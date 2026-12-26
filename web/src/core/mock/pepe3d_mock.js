// 開發用：#pepe3d 看完全立體的佩佩（fx/pepe_body.js，試作）。不用登入
//   #pepe3d:pair 左邊紙板、右邊立體；:acts 六個動作排壹排；:five 五隻壹起跑。網址加 &yaw=臉轉幾度
//   window.__pepe.at(秒) 停在那壹秒（連續照片用）
import { DirectionalLight, HemisphereLight, Mesh, MeshLambertMaterial, PerspectiveCamera, PlaneGeometry, Scene } from "three";
import { glTable, loadImg } from "../../fx/gl_stage.js";
import { makeTroop } from "../../fx/pepe_body.js";
import { makeCushion } from "../../rooms/casino/race_props.js";
import { capSpot } from "../../rooms/cellar/board_caps.js";
import { hatName, puffHat } from "../../rooms/cellar/board_hats.js";
import { paperCanvas, standee, texOf } from "../../rooms/cellar/gl_kit.js";
import { RACE_WHO } from "../../rooms/casino/race_who.js";
import { h } from "../ui_dom.js";
import { itemHTML } from "../ui_core.js";

export const pepeIt = ([color, mood, hat]) => ({ kind: "pepe", key: "", pick: { 稀有度: "普通", 心情: mood, 顏色: color, 帽子: hat, 姿勢: "站著" } });
export const troopHats = whos => Promise.all(whos.map(async w => { const it = pepeIt(w), n = hatName(it); if (["廚師帽", "黃雨帽", "紳士帽", "皇冠"].includes(n)) return { round: n, spot: { ...capSpot(it), lift: 4 } }; return n ? { hat: await puffHat(n), spot: { ...capSpot(it), lift: 4 } } : null; }));
export async function openPepe3d(what = "pair") {
  const q = new URLSearchParams(location.search), yaw = Number(q.get("yaw") || 0) * Math.PI / 180, host = h("div", { style: "position:fixed;inset:0;z-index:79;background:#2a1512" }); document.body.append(host);
  const st = glTable(), sc = new Scene(), cam = new PerspectiveCamera(22, innerWidth / innerHeight, 0.1, 100), G = RACE_WHO[2], whos = what === "five" ? RACE_WHO : what === "acts" ? Array(6).fill(G) : [G];
  const sun = new DirectionalLight("#fff1d6", 1.9); sun.position.set(-3, 7, 5); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 5, bottom: -5 }); sun.shadow.bias = -0.002;
  const floor = new Mesh(new PlaneGeometry(60, 60), new MeshLambertMaterial({ color: "#a83a34" })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; sc.add(sun, new HemisphereLight("#fff4e0", "#7a4a3a", 1.5), floor);
  const troop = makeTroop(whos, await troopHats(whos)); sc.add(troop.group); const wide = what === "pair" ? 3.4 : what === "five" ? 6.8 : 8.4, dist = wide / 2 / Math.tan(11 * Math.PI / 180) / Math.min(cam.aspect, 2.4);
  const high = Number(q.get("high") || (what === "pair" ? 16 : 32)) * Math.PI / 180; cam.position.set(0, 0.6 + dist * Math.sin(high), dist * Math.cos(high)); cam.lookAt(0, 0.6, 0);
  if (what === "pair") { const pic = standee(texOf(paperCanvas(await loadImg(itemHTML(pepeIt(G), { noBg: true })), { size: 512, edge: 2 })), 1.24, { glow: 0.42 }); pic.position.set(-0.75, 0.62, 0); sc.add(pic); }
  // 五隻紙板站成壹樣的位置，跟立體的對照用
  if (q.has("paper")) { troop.group.visible = false; await Promise.all(whos.map(async (w, i) => { const pic = standee(texOf(paperCanvas(await loadImg(itemHTML(pepeIt(w), { noBg: true })), { size: 512, edge: 2 })), 1.24, { glow: 0.42 }); pic.position.set((i - (whos.length - 1) / 2) * 1.35, 0.62, 0); sc.add(pic); })); }
  const six = ["run", "run", "run", "slip", "hug", "jump"], more = [{}, { up: 0.32, fast: 0.6 }, { turn: 1 }, {}, {}, {}];
  whos.forEach((_, i) => troop.put(i, what === "pair" ? 0.75 : (i - (whos.length - 1) / 2) * 1.35, 0, 0, what === "acts" ? 0.75 + yaw : yaw));
  if (what === "acts") { const c = makeCushion("", ""); c.scale.setScalar(92); troop.hold[4].add(c); }
  if (q.get("act") === "hug") whos.forEach((_, i) => { const c = makeCushion("", ""); c.scale.setScalar(92); troop.hold[i].add(c); });
  const draw = t => whos.forEach((_, i) => { const n = what === "acts" ? six[i] : what === "five" ? q.get("act") || "run" : q.get("act") || "stand"; troop.act(i, n, n === "slip" ? t % 1.7 : t + i * 0.13, what === "acts" ? more[i] : {}); });
  host.append(st.canvas); st.stopJobs(); st.view = { draw: r => r.render(sc, cam) }; st.size(innerWidth, innerHeight); let hold = q.has("t") ? Number(q.get("t")) : null; const t0 = performance.now();
  let last = null; const go = () => { requestAnimationFrame(go); if (hold != null && last === hold) return; last = hold; /* 停住的只畫壹次，照相才不會慢 */ draw(hold == null ? (performance.now() - t0) / 1000 : hold); st.kick(); }; go();
  window.__pepe = { at: t => { hold = t; }, info: () => ({ calls: st.calls, tris: troop.tris }) };
}
