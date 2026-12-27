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
//          回 [身體離地多高, 歪多少, 身體朝哪]，頭上的箭頭跟著動
//      .hide(p)、.free()
//  跑的時候整隻照路的方向，往畫面裡面跑就看到背影；身體只往鏡頭多轉壹點點（PEEK）。滑倒、絆倒才轉過來。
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

const swing = x => Math.atan2(Math.sin(x), Math.cos(x)), clip = (x, m) => Math.max(-m, Math.min(m, x)), sm = x => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
const PEEK = 0.18; // 跑的時候身體往鏡頭多轉多少（弧度，約 10 度，跑步自己還會左右扭壹點）。再多就像側著跑、倒著跑（翊文 12-27）
export async function makeRunners() {
  const troop = await troopOf(RACE_WHO);
  const heading = (U, d, p) => { const q = U.at(d + 0.35, p), b = U.at(d - 0.35, p); return [Math.atan2(q.x - b.x, q.z - b.z), Math.atan2(q.y - b.y, Math.hypot(q.x - b.x, q.z - b.z) || 1)]; };
  return {
    group: troop.group, tops: troop.tops, free: troop.free, hide(p) { troop.put(p, 0, -50, 0); troop.act(p, "stand", 0); },
    show(p, { x, y, z, size }, { act, t = 0, d = null, yaw = 0, face = d == null ? 1 : 0, air = 0, hold = null, fat = 1, more = {} }, U) {
      let to = yaw, way = {};
      if (d != null && U) {
        const [go, up] = heading(U, d, p), open = 1 - face, o = more.oops, fell = o ? sm(o[1] / 0.2) * (1 - sm((o[1] - 0.8) / 0.2)) : 0; // fell：絆倒、拍灰、甩頭的時候轉過來給人看，演完轉回去
        to = go + swing(yaw - go) * face; way = { up: up * open, chin: 0.24 * Math.max(0, Math.cos(go)) * open, turn: clip(swing(U.at(d + 0.9, p).a - U.at(Math.max(0, d - 0.9), p).a) * 1.1, 1) * open, look: (-PEEK * Math.sin(go) * (1 - fell) + clip(-go * 0.68, 1.5) * fell) * open };
      }
      troop.put(p, x, y + air, z, to, size); troop.act(p, act, t, { ...way, ...more, hug: !!hold });
      if (hold) { const h = troop.hold[p], pic = hold.userData.pic; h.position.set(0, pic ? 6 : 15, pic ? 47 : 45); h.rotation.x = pic ? 0.5 : Math.PI / 2 - 0.12; /* 有圖案的是壹片，本來斜靠著，要轉正 */ h.updateWorldMatrix(true, false); h.matrixWorld.decompose(hold.position, hold.quaternion, hold.scale); hold.scale.multiplyScalar((pic ? 70 : 92) * fat); }
      return troop.pose(p);
    },
  };
}
