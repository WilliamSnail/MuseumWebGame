// ================================================================
//  地下大機關的動作（樣子在 board_machine.js，規則在 docs/規劃/玩法/地下大機關.md）。這裡只演，不碰規則
//    playLever(o)   .pull()  往右扳，到底彈壹下，把手變暗；.rest(拉過沒) 直接擺好
//    playHang(o)    .drop({ hit })  先震壹下，繩子抽上去，框掉下來，落地彈壹下、揚灰、鏡頭震壹下
//                   .warn(要不要)  拉了、還沒掉：影子變紅，跟牠要打的紅線不壹樣（虛線的框、沒有斜線）
//                   .rest(掉了沒)  直接擺好；.free() 收掉
//    o：{ st 畫布, view 地圖, snd(名字), g 機關（makeLever、makeHang 做的，放在 view.world 裡） }
//  每個動作都回傳 Promise，演完才算完。hit 是框碰到地板的那壹刻：疼、扣不安都等到那時候才演。
//  hangAt、pullAt 是純算的，測試直接跑。
// ================================================================
import { Mesh, MeshBasicMaterial, Vector3 } from "three";
import { canvasOf, linear, plane, texOf } from "./gl_kit.js";

export const PULL_SEC = 0.25, DROP = { shake: 0.2, fall: 0.35, back: 0.15 }; // 秒
const DROP_SEC = DROP.shake + DROP.fall + DROP.back, clamp = v => Math.max(0, Math.min(1, v)), DEG = Math.PI / 180;

// 拉桿在第幾成的時候扳到哪：0 左邊、1 右邊，中間會超過壹點再回來
export function pullAt(t) { t = clamp(t); if (t < 0.62) return 1.1 * (t / 0.62) ** 2; const u = (t - 0.62) / 0.38; return 1 + 0.1 * Math.cos(u * Math.PI * 1.5) * (1 - u); }
// 畫框在第幾秒的時候：up 離地多高（1 吊著、0 在地上）、tilt 歪幾度、rope 繩子抽走幾成、down 碰到地板了沒
export function hangAt(sec) {
  const a = DROP.shake, b = a + DROP.fall, s = Math.max(0, Math.min(DROP_SEC, sec));
  if (s < a) { const u = s / a; return { up: 1 - 0.02 * Math.sin(u * Math.PI * 4) * u, tilt: 1.6 * Math.sin(u * Math.PI * 6) * (0.4 + 0.6 * u), rope: 0, down: false }; }
  if (s < b) { const u = (s - a) / DROP.fall; return { up: 1 - u * u, tilt: 1.5 * Math.sin(u * Math.PI), rope: clamp(u * 1.4), down: false }; }
  const u = (s - b) / DROP.back; return { up: 0.06 * Math.sin(u * Math.PI), tilt: 0.7 * Math.sin(u * Math.PI * 2) * (1 - u), rope: 1, down: true };
}

export function playLever({ st, g, snd = () => {} }) {
  const m = g.userData.m;
  return {
    rest(used) { m.set(used ? 1 : 0); st.kick(); },
    async pull() { snd("box-lock"); await st.run(PULL_SEC, (e, t) => m.set(pullAt(t)), linear); m.set(1); },
  };
}

const HIGH = 6; // 晃的時候，當作綁在這麼高的地方
export function playHang({ st, view, g, snd = () => {} }) {
  const m = g.userData.m, { frame, ropes, shade, high } = m; let down = false, red = false;
  const pic = texOf(canvasOf(256, 256, c => { c.fillStyle = "#c2241a66"; c.fillRect(6, 6, 244, 244); c.lineCap = "round"; [["#1a0505", 13], ["#ff9a5c", 7]].forEach(([k, w]) => { c.strokeStyle = k; c.lineWidth = w; c.setLineDash(w > 10 ? [] : [22, 17]); c.strokeRect(12, 12, 232, 232); }); }));
  const hot = new Mesh(plane, new MeshBasicMaterial({ map: pic, transparent: true, depthWrite: false })); hot.rotation.x = -Math.PI / 2; hot.scale.set(2, 2, 1); hot.position.y = 0.03; hot.renderOrder = 2; hot.visible = false; g.add(hot);
  const pose = s => { const p = hangAt(s); frame.position.set(0, high * p.up + 0.075, 0); frame.rotation.set(p.tilt * 0.6 * DEG, 0, p.tilt * DEG); ropes.position.set(0, high + 0.075 + p.rope * p.rope * 5, 0); ropes.rotation.z = 0; ropes.visible = p.rope < 1; shade.visible = !p.down; hot.visible = red && !p.down; return p; };
  // 吊著的時候很慢地晃，左右不到壹度。影子不動：那是要砸到的地方
  const idle = (t, k) => { if (down || !m.live) return; const a = k * 0.8 * DEG * Math.sin(t * 0.9), b = k * 0.5 * DEG * Math.sin(t * 0.7 + 1); frame.rotation.set(b, 0, a); frame.position.set(a * HIGH, high + 0.075, -b * HIGH); ropes.position.copy(frame.position); ropes.rotation.set(b, 0, a); if (red) hot.material.opacity = 0.75 + 0.25 * k * Math.sin(t * 5); };
  const rest = on => { down = !!on; red = red && !down; m.live = !down; pose(down ? DROP_SEC : 0); st.kick(); };
  view.alive.add(idle); rest(false);
  return {
    rest, warn(on) { red = !!on && !down; hot.visible = red; hot.material.opacity = 1; st.kick(); },
    async drop({ hit = () => {} } = {}) {
      if (down) return; m.live = false; let fell = false, gone = false; const jobs = [], x0 = frame.position.x, z0 = frame.position.z; snd("box-lock");
      await st.run(DROP_SEC, (e, t) => {
        const s = t * DROP_SEC, p = pose(s), k = Math.max(0, 1 - s / DROP.shake); if (k) { frame.position.x = x0 * k; frame.position.z = z0 * k; ropes.position.x = x0 * k; ropes.position.z = z0 * k; } /* 從晃到壹半的地方接下去，不會跳壹下 */ if (p.rope && !gone) { gone = true; snd("swing"); }
        if (p.down && !fell) { fell = true; snd("fall"); hit(); jobs.push(view.shake(0.13, 0.32)); for (const [x, y] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) jobs.push(view.burst(g.localToWorld(new Vector3(x * 0.95, 0, y * 0.95)), { n: 7, color: "#cdb893", up: 1.1, speed: 1.1, size: 0.15, sec: 0.55 })); }
      }, linear);
      rest(true); await Promise.all(jobs);
    },
    free() { view.alive.delete(idle); pic.dispose(); hot.material.dispose(); g.remove(hot); },
  };
}
