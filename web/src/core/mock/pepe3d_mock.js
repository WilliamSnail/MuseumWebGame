// 開發用：#pepe3d 看完全立體的佩佩（fx/pepe_body.js）。不用登入
//   #pepe3d:pair 左邊紙板、右邊立體；:acts、:acts2 各六個動作排壹排；:five 五隻壹起跑。網址加 &yaw=臉轉幾度；:acts 加 &gait=flat、up、top、fit、down、oops0～2 是壹種跑法的六格連續動作
//   window.__pepe.at(秒) 停在那壹秒（連續照片用）
import { DirectionalLight, HemisphereLight, Mesh, MeshLambertMaterial, PerspectiveCamera, PlaneGeometry, Scene } from "three";
import { glTable, loadImg } from "../../fx/gl_stage.js";
import { makeCushion } from "../../rooms/casino/race_props.js";
import { paperCanvas, standee, texOf } from "../../rooms/cellar/gl_kit.js";
import { raceIt, troopOf } from "../../rooms/casino/race_troop.js";
import { RACE_WHO } from "../../rooms/casino/race_who.js";
import { h } from "../ui_dom.js";
import { itemHTML } from "../ui_core.js";

export async function openPepe3d(what = "pair") {
  const q = new URLSearchParams(location.search), yaw = Number(q.get("yaw") || 0) * Math.PI / 180, host = h("div", { style: "position:fixed;inset:0;z-index:79;background:#2a1512" }); document.body.append(host);
  const st = glTable(), sc = new Scene(), cam = new PerspectiveCamera(22, innerWidth / innerHeight, 0.1, 100), G = RACE_WHO[2], whos = what === "five" ? RACE_WHO : /^acts/.test(what) ? Array(6).fill(G) : [G];
  const sun = new DirectionalLight("#fff1d6", 1.9); sun.position.set(-3, 7, 5); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 5, bottom: -5 }); sun.shadow.bias = -0.002;
  const floor = new Mesh(new PlaneGeometry(60, 60), new MeshLambertMaterial({ color: "#a83a34" })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; sc.add(sun, new HemisphereLight("#fff4e0", "#7a4a3a", 1.5), floor);
  const troop = await troopOf(whos); sc.add(troop.group); const wide = what === "pair" ? 3.4 : what === "five" ? 6.8 : 8.4, dist = wide / 2 / Math.tan(11 * Math.PI / 180) / Math.min(cam.aspect, 2.4);
  const high = Number(q.get("high") || (what === "pair" ? 16 : 32)) * Math.PI / 180; cam.position.set(0, 0.6 + dist * Math.sin(high), dist * Math.cos(high)); cam.lookAt(0, 0.6, 0);
  if (what === "pair") { const pic = standee(texOf(paperCanvas(await loadImg(itemHTML(raceIt(G), { noBg: true })), { size: 512, edge: 2 })), 1.24, { glow: 0.42 }); pic.position.set(-0.75, 0.62, 0); sc.add(pic); }
  // 五隻紙板站成壹樣的位置，跟立體的對照用
  if (q.has("paper")) { troop.group.visible = false; await Promise.all(whos.map(async (w, i) => { const pic = standee(texOf(paperCanvas(await loadImg(itemHTML(raceIt(w), { noBg: true })), { size: 512, edge: 2 })), 1.24, { glow: 0.42 }); pic.position.set((i - (whos.length - 1) / 2) * 1.35, 0.62, 0); sc.add(pic); })); }
  const two = what === "acts2", six = two ? ["run", "run", "sleepy", "eager", "sad", "jump"] : ["run", "run", "run", "slip", "run", "jump"], more = two ? [{ dash: 1, fast: 1.3 }, { oops: [0, 0.25] }, {}, {}, {}, { much: 0.45 }] : [{}, { up: 0.32, fast: 0.6 }, { turn: 1 }, {}, { hug: true }, {}];
  whos.forEach((_, i) => troop.put(i, what === "pair" ? 0.75 : (i - (whos.length - 1) / 2) * 1.35, 0, 0, /^acts/.test(what) ? 0.75 + yaw : yaw));
  if (what === "acts" && !q.has("gait")) { const c = makeCushion("", ""); c.scale.setScalar(92); troop.hold[4].add(c); }
  if (q.get("act") === "hug") whos.forEach((_, i) => { const c = makeCushion("", ""); c.scale.setScalar(92); troop.hold[i].add(c); });
  const GAIT = { flat: {}, up: { up: 0.28, climb: 1, long: 1.25, tired: 1, fast: 0.8 }, top: { up: 0.28, climb: 1, long: 1.25, top: 1, tired: 1, fast: 0.8 }, fit: { up: 0.28, climb: 1, long: 1.25, tired: 0.1, fast: 0.8 }, down: { up: -0.28, fall: 1 }, oops0: 0, oops1: 1, oops2: 2 }[q.get("gait")], frame = i => (typeof GAIT === "number" ? { step: i / 6 * 2, slow: 1, fast: 0, oops: [GAIT, (i + 0.5) / 6] } : { step: i / 6, ...GAIT });
  const draw = t => whos.forEach((_, i) => { if (q.has("gait")) return troop.act(i, "run", 0, frame(i)); const n = /^acts/.test(what) ? six[i] : what === "five" ? q.get("act") || "run" : q.get("act") || "stand"; troop.act(i, n === "hug" ? "run" : n, n === "slip" ? t % 1.7 : t + i * 0.13, /^acts/.test(what) ? more[i] : { hug: n === "hug" }); });
  host.append(st.canvas); st.stopJobs(); st.view = { draw: r => r.render(sc, cam) }; st.size(innerWidth, innerHeight); let hold = q.has("t") ? Number(q.get("t")) : null; const t0 = performance.now();
  let last = null; const go = () => { requestAnimationFrame(go); if (hold != null && last === hold) return; last = hold; /* 停住的只畫壹次，照相才不會慢 */ draw(hold == null ? (performance.now() - t0) / 1000 : hold); st.kick(); }; go();
  window.__pepe = { at: t => { hold = t; }, info: () => ({ calls: st.calls, tris: troop.tris }) };
}
