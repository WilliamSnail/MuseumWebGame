// ================================================================
//  邀別桌的旅客（決定 0278）：一張桌子動完以後，推一下另一張（規則在 shared/casino/npc_move.js）。
//  兩張桌子不在一個交易裡改：原桌放人、新桌收人各是各的交易。哪一邊先有人動，就由它去叫另一邊往前走。
//  各種牌桌在載入的時候把自己登記進來（npcMovePoke[g]）：往前走一步、寫回、更新畫面，回傳它那邊還要推誰。
// ================================================================
import { getFirestore, FieldValue } from "firebase-admin/firestore";

export const npcMovePoke = {}; // { bj: async pid => [{ pid, g }], holdem: …, race: … }
const DOC = { bj: "casinoTables", holdem: "casinoHoldem" };
const db = () => getFirestore();

// 桌子已經收了、旅客還記著在那裡：記號拿掉，新桌才收得到人
async function freeGone(pid) {
  if ((await Promise.all(Object.values(DOC).map(c => db().doc(`${c}/${pid}`).get()))).some(s => s.exists)) return;
  const ref = db().doc("casinoHouse/main");
  await db().runTransaction(async tx => {
    const s = await tx.get(ref);
    if (!s.exists) return;
    const house = JSON.parse(s.data().data), at = house.npcCas && house.npcCas.at;
    const ids = Object.keys(at || {}).filter(id => at[id] && at[id].pid === pid);
    if (!ids.length) return;
    ids.forEach(id => delete at[id]);
    tx.set(ref, { data: JSON.stringify(house), updatedAt: FieldValue.serverTimestamp() });
  });
}
const poke = async ({ pid, g }) => {
  if (g === "race") return npcMovePoke.race ? npcMovePoke.race() : []; // 賽馬全館一場，不看有沒有那張桌子
  if (!npcMovePoke[g] || !(await db().doc(`${DOC[g]}/${pid}`).get()).exists) { await freeGone(pid); return []; }
  return npcMovePoke[g](pid);
};
// list：npcMvTouch 給的那幾桌；from：剛動完的這桌。原桌放了人就回頭讓這桌收；最多走兩步，不繞圈。出錯不能擋原本那個動作
export async function npcMoveSettle(list, from) {
  if (!list || !list.length) return;
  try {
    const next = [];
    for (const x of list) next.push(...await poke(x));
    if (next.some(x => x.pid === from.pid && x.g === from.g)) await poke(from);
  } catch (e) { console.error("邀別桌旅客：推另一桌出錯", from.pid, e); }
}
