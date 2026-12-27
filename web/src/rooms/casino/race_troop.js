// ================================================================
//  賽馬的五隻佩佩，立體的（翊文 12-27：「不錯可以換成立體了」，決定 0276）。身體和動作在 fx/pepe_body.js；這裡管牠們在賽道上臉朝哪、抱枕怎麼抱。race_3d.js 用。
//    await makeRunners()      載不好會丟錯，race_3d.js 就回 null、畫面檔用平面的
//      .group                 放進場景
//      .tops                  五隻從腳到帽子頂多高
//      .show(p, at, m, U)     第幾隻站哪 { x, y, z, size }，在做什麼 m：
//          act 哪個動作、t 第幾秒、more 給動作的（pepe_body.js 的 ACTS）
//          d 在第幾格：臉照那壹格的路轉。沒有 d 就看 yaw
//          face 轉過來看鏡頭多少（0～1）、yaw 看鏡頭是朝哪
//          air 整隻離地多高；hold 抱著的東西（場景裡那個抱枕）、fat 抱枕多大
//          回 [身體離地多高, 歪多少]，頭上的箭頭跟著動
//      .hide(p)、.free()
//  往上跑的時候背對鏡頭，臉會轉壹點過來；轉哪邊只看賽道算，選了壹邊就不換，過彎真的要換才慢慢轉（前後 1.2 格）。
// ================================================================
import { makeTroop } from "../../fx/pepe_body.js";
import { capSpot } from "../cellar/board_caps.js";
import { dropHat, hatName, puffHat } from "../cellar/board_hats.js";
import { RACE_WHO } from "./race_who.js";

export const raceIt = ([color, mood, hat]) => ({ kind: "pepe", key: "", pick: { 稀有度: "普通", 心情: mood, 顏色: color, 帽子: hat, 姿勢: "站著" } });
const ROUND = ["廚師帽", "黃雨帽", "紳士帽", "皇冠"]; // 圓的帽子用轉的捏，別的把圖鼓起來
export async function troopOf(whos) {
  const hats = await Promise.all(whos.map(async w => { const it = raceIt(w), n = hatName(it), spot = n && { ...capSpot(it), lift: 4 }; return !n ? null : ROUND.includes(n) ? { round: n, spot } : { hat: await puffHat(n, { step: 5 }), spot }; }));
  try { return makeTroop(whos, hats); } finally { hats.forEach(o => o && o.hat && dropHat(o.hat)); } // 帽子已經接到身體上了
}

const swing = x => Math.atan2(Math.sin(x), Math.cos(x)), clip = (x, m) => Math.max(-m, Math.min(m, x));
export async function makeRunners() {
  const troop = await troopOf(RACE_WHO); let sides = null, of = null;
  const heading = (U, d, p) => { const q = U.at(d + 0.35, p), b = U.at(d - 0.35, p); return [Math.atan2(q.x - b.x, q.z - b.z), Math.atan2(q.y - b.y, Math.hypot(q.x - b.x, q.z - b.z) || 1)]; };
  function sideAt(U, d, p) {
    if (of !== U) { of = U; sides = RACE_WHO.map((_, i) => { let s = 0; return Array.from({ length: Math.ceil((U.track.L + 8) * 4) }, (_, k) => { const [g] = heading(U, k / 4, i); s = s && Math.abs(g) > 2.4 ? s : g < 0 ? -1 : 1; return { s, back: Math.abs(g) > 1.2 }; }); }); }
    const list = sides[p], at = Math.max(0, d) * 4, k = Math.min(list.length - 1, Math.round(at)); if (!list[k].back) return list[k].s;
    let sum = list[k].s, n = 1; for (const w of [-1, 1]) for (let i = 1; i <= 5; i++) { const o = list[k + w * i]; if (!o || !o.back) break; const f = 1 - Math.max(0, Math.abs(k + w * i - at) - 4); if (f <= 0) break; sum += o.s * Math.min(1, f); n += Math.min(1, f); } return sum / n;
  }
  return {
    group: troop.group, tops: troop.tops, free: troop.free, hide(p) { troop.put(p, 0, -50, 0); troop.act(p, "stand", 0); },
    show(p, { x, y, z, size }, { act, t = 0, d = null, yaw = 0, face = d == null ? 1 : 0, air = 0, hold = null, fat = 1, more = {} }, U) {
      let to = yaw, way = {};
      if (d != null && U) {
        const [go, up] = heading(U, d, p), side = sideAt(U, d, p), far = Math.min(Math.abs(go), 2.2), front = Math.abs(go) < 1.2, run = front ? go : Math.PI - side * (Math.PI - far), open = 1 - face;
        to = run + swing(yaw - run) * face; way = { up: up * open, chin: front ? 0.24 * Math.cos(go) * open : 0, turn: clip(swing(U.at(d + 0.9, p).a - U.at(Math.max(0, d - 0.9), p).a) * 1.1, 1) * open, look: (front ? -go * 0.68 : -side * Math.min(far * 0.68, 1.5)) * open };
      }
      troop.put(p, x, y + air, z, to, size); troop.act(p, act, t, { ...way, ...more, hug: !!hold });
      if (hold) { const h = troop.hold[p], pic = hold.userData.pic; h.position.set(0, pic ? 6 : 15, pic ? 47 : 45); h.rotation.x = pic ? 0.5 : Math.PI / 2 - 0.12; /* 有圖案的是壹片，本來斜靠著，要轉正 */ h.updateWorldMatrix(true, false); h.matrixWorld.decompose(hold.position, hold.quaternion, hold.scale); hold.scale.multiplyScalar((pic ? 70 : 92) * fat); }
      return troop.pose(p);
    },
  };
}
