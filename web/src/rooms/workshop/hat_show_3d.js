// ================================================================
//  手作坊帽子說明卡的立體帽子（three.js，12-24 翊文：「直接畫立體的帽子，然後還有一些相應的動畫」）。
//    hatShow(框, 帽子, { lock })  放壹頂：掉下來、彈壹下，平常左右慢慢轉壹點。同壹頂重畫（換了框）就接著，不再掉壹次
//    hatShowAct(招)               演它在地下發動的動作（board_hats.js 的 HAT_ACT、board_caps.js 的 CAP_ACT）；沒給招就彈壹下。正在演就不理
//    hatShowEnd()                 離開帽子頁：收掉、釋放
//  帽子和動作都是地下場上那壹套，這裡只搭壹個小舞台：框高 ＝ VH，圓台是 css 的圖，帽子的底就是原點。
//  地下的動作有轉整圈、翻過來、飛很高的。這裡是近看，不能看到帽子裡面、也不能飛出框，所以畫的時候才收小（tame），動作本身不改。
//  只能用 import() 載入（three.js 不能跟著首頁壹起下載）。
// ================================================================
import { Color, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Scene, Vector3 } from "three";
import { CAP_ART } from "../../core/art_caps.js";
import { easeIn, easeOut, freeAll, glTable, hop, linear } from "../../fx/gl_stage.js";
import { overlayLights, puffTex } from "../../fx/gl_props.js";
import { CAP_ACT, capTex, makeCap } from "../cellar/board_caps.js";
import { HAT_ACT, alive, dropHat, puffHat, sway } from "../cellar/board_hats.js";

const VH = 1.55, FAR = 9, EYE = 0.12, FLOOR = 0.13, WIDE = 0.8, TALL = 0.72; // 框高幾單位、鏡頭多遠、往下看幾度（弧度，跟 hat-plinth 那張圖壹樣）、帽子的底在框的多高、帽子最多佔框寬和框高多少
const TURN = 0.16, SWING = 0.34, FALL = 0.24, LAND = 0.42; // 平常朝哪邊、左右各轉多少；掉下來、彈壹下各幾秒
const c01 = v => Math.max(0, Math.min(1, v));
let me = null, want = null;

export async function hatShow(box, name, { lock = false } = {}) {
  want = { box, name, lock };
  if (me && me.name === name && me.lock === lock && !me.st.lost) { attach(); return; }
  const ask = want, res = CAP_ART[name] ? { tex: await capTex(name) } : await puffHat(name, { step: 1.75 });
  if (!want || want.name !== name || want.lock !== lock || (me && me.name === name && me.lock === lock)) { dropHat(res); return; } // 等圖的時候又換了壹頂，或同壹頂叫了兩次
  if (!want.box.isConnected) { dropHat(res); if (want === ask) want = null; return; }
  clear(); build(name, lock, res); attach(); land();
}
export function hatShowEnd() { want = null; clear(); }

function build(name, lock, res) {
  const st = glTable(), scene = new Scene(), cam = new PerspectiveCamera(2 * Math.atan(VH / 2 / FAR) * 180 / Math.PI, 1, 1, 30), body = new Group(), props = new Group(), mid = (0.5 - FLOOR) * VH;
  cam.position.set(0, mid + FAR * Math.sin(EYE), FAR * Math.cos(EYE)); cam.lookAt(0, mid, 0); scene.add(...overlayLights(1.1, 1.5), body, props); props.scale.setScalar(0.85);
  // 鎖著的：全黑，花樣看不出來
  const pic = { rotation: { x: 0 }, position: new Vector3(), material: { color: new Color(lock ? "#000" : "#fff"), emissive: new Color(lock ? "#000" : "#fff"), emissiveIntensity: lock ? 0 : 0.42, opacity: 1 } };
  const cap = makeCap({ tex: res.tex, geo: res.body && res, up: 0, turn: TURN, alive: alive(name), spot: { x: 100, y: 0, s: 1 }, k: 1, pic }), c = cap.userData.cap, seat = cap.children[0], [edge, shell] = c.hat.children, geo = shell.geometry; geo.computeBoundingBox(); edge.visible = false; // 不要外面那圈奶油色的框（翊文 12-24）；地下暗，那裡照舊有
  body.add(cap);
  const from = new Group(); from.userData = { cap, body, pic, us: true, k: 1 }; const to = new Group(); to.position.set(0.5, 0.08, 0.1); to.userData = { k: 0.9 };
  const shade = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: puffTex(), color: "#1a0806", transparent: true, depthWrite: false })); shade.rotation.x = -Math.PI / 2; shade.position.y = 0.002; shade.renderOrder = -1; scene.add(shade);
  me = { name, lock, res, st, scene, cam, body, props, c, seat, from, to, shade, b: geo.boundingBox, busy: false, amp: 0, ph: 0, room: 10, side: 6 };
  const it = me; me.view = { draw(ren) { const back = it.busy === "act" ? tame(it) : null; ren.render(scene, cam); if (back) back(); } };
}

// 放進框裡、照框的大小縮
function attach() {
  const { box } = want, { st, b, cam, seat, shade } = me, W = box.clientWidth, H = box.clientHeight; if (!W || !H) return;
  const vw = VH * W / H, w = b.max.x - b.min.x, h = b.max.y - b.min.y, s = Math.min(vw * WIDE / w, VH * TALL / h);
  cam.aspect = W / H; cam.updateProjectionMatrix(); seat.rotation.x = 0; seat.scale.setScalar(s); seat.position.set(-(b.min.x + b.max.x) / 2 * s, -b.min.y * s, 0); shade.scale.set(w * s * 1.1, Math.max(0.5, w * s * 0.6), 1);
  me.room = Math.max(8, (VH * (1 - FLOOR) - h * s) / s); me.side = Math.max(5, (vw - w * s) / 2 / s);
  if (st.w !== W || st.h !== H || !st.canvas.isConnected) st.size(W, H); st.view = me.view; st.onLost = hatShowEnd; box.append(st.canvas); box.classList.add("gl"); idle(); st.kick();
}
// 平常：左右慢慢轉壹點。停手就越轉越小、停下來（gl_stage.js 的 live）
function idle() {
  const it = me; if (it.lock) { it.st.live(null); return; }
  it.st.live((t, k) => { if (it !== me) return; it.amp += ((it.busy ? 0 : k) - it.amp) * 0.12; sway(t, it.amp); if (it.busy) return; it.ph += 0.042; it.c.hat.rotation.y = TURN + SWING * Math.sin(it.ph) * it.amp; }); it.st.wake();
}
async function play(kind, fn) {
  const it = me; if (!it || it.busy) return; it.busy = kind; it.amp = 0; it.ph = 0; it.c.hat.rotation.y = TURN;
  try { await fn(it); } finally { it.busy = false; if (it === me) { it.c.rest(); it.shade.material.opacity = 1; it.st.kick(); } }
}
const squash = (hat, q) => { const p = Math.cos(q * Math.PI * 2.5) * (1 - q) ** 2; hat.scale.set(1 + 0.12 * p, 1 - 0.2 * p, 1 + 0.12 * p); };
const land = () => play("land", it => it.st.run(FALL + LAND, (x, t) => {
  const s = t * (FALL + LAND), k = c01(s / FALL), hat = it.c.hat; hat.position.y = (it.room + 46) * (1 - easeIn(k)); hat.rotation.z = 0.12 * (1 - k); it.shade.material.opacity = 0.25 + 0.75 * k; if (k >= 1) squash(hat, c01((s - FALL) / LAND));
}, linear));
const bump = it => it.st.run(0.6, (x, t) => { const hat = it.c.hat, u = c01(t / 0.45); hat.position.y = Math.min(16, it.room * 0.6) * hop(u); hat.rotation.z = 0.08 * Math.sin(u * Math.PI * 2); if (u >= 1) squash(hat, c01((t - 0.45) / 0.55)); else hat.scale.setScalar(1); }, linear);
export function hatShowAct(key) {
  const act = key && (CAP_ACT[key] || HAT_ACT[key]); if (!me || me.lock) return;
  const dome = key === "cap"; me.to.position.set(dome ? 0 : key === "ask" ? 0.36 : 0.5, dome ? 0 : 0.08, dome ? 0 : 0.1); me.props.scale.setScalar(dome && me.name !== "三層帽" ? 1 : 0.85); // 罩子罩在帽子正中間；三層帽的會越疊越大，縮小壹點才不出窗子
  play(act ? "act" : "bump", it => (act ? act({ st: it.st, props: it.props, from: it.from, to: it.to, view: { pieces: new Map() }, hat: it.name }) : bump(it)));
}

// 只在畫那壹下收小，畫完擺回去：轉整圈變成左右擺，往後翻、往上飛、往旁邊衝都留在框裡
function tame({ c: { hat }, body, room, side, b: { max, min } }) {
  const r = hat.rotation, p = hat.position, s = hat.scale, b = body.position, old = [r.x, r.y, r.z, p.x, p.y, p.z, s.x, s.y, s.z, b.x, b.z, body.rotation.x], soft = (v, m) => v / (1 + Math.abs(v) / m);
  r.set(Math.max(-0.08, 0.22 * Math.sin(r.x)), TURN + 0.55 * Math.sin(r.y - TURN), soft(r.z, 0.32)); const lean = Math.sin(r.z), k = 1 - 0.5 * Math.abs(lean); // 歪壹邊的時候往回挪、縮壹點，頭才不會甩出窗子
  p.set(soft(p.x, side) * 0.5 + lean * (max.y - min.y) / 2, p.y > 0 ? soft(p.y, room * 0.8) : p.y * 0.5, 0); s.set(k + (s.x - 1) * 0.4, k + (s.y - 1) * 0.4, k + (s.z - 1) * 0.4); b.x *= 0.35; b.z = 0; body.rotation.x *= 0.6;
  return () => { r.set(old[0], old[1], old[2]); p.set(old[3], old[4], old[5]); s.set(old[6], old[7], old[8]); b.x = old[9]; b.z = old[10]; body.rotation.x = old[11]; };
}
function clear() {
  if (!me) return; const { st, view, scene, res } = me; me = null; sway(0, 0);
  if (st.view === view) { st.stopJobs(); st.view = null; st.onLost = null; if (st.canvas.parentElement) st.canvas.parentElement.classList.remove("gl"); st.canvas.remove(); }
  freeAll(scene); dropHat(res);
}
