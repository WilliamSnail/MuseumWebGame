// ================================================================
//  地下重造：幾個人壹起下同壹場（翊文 12-22：「應該和邀請玩家和旅客合在一起做」）。規則在 shared/cellar/board_party.js；這個檔只管讀寫。
//  放哪裡：
//    Realtime Database /parties/{pid}   隊伍（kind "board"）。邀請、準備、離開跟壹起融合同壹套（party.js），旅客跟舊的合作地下同壹套（npc.js）
//    Realtime Database /boardRun/{pid}  這壹場 { r 第幾步, j JSON 字串 }。隊員讀得到、只有這裡寫；隊伍解散就刪（gift.js 的 dropRun，活動裡走完的會先留個紀錄）
//  每壹步是 /boardRun 上的壹個交易：兩個人同時按也照順序算。骰子的種子在場景裡，交易重跑結果壹樣。
//  這裡只讀存檔（帶的佩佩是不是真的有、有沒有受傷），不寫。獎勵、受傷、理智由每個人自己的畫面照結果算（shared/cellar/pay.js 的 crateSettle，同壹場只算壹次），跟單人壹樣。
// ================================================================
import { twSecret } from "../stock/tw.js";
import "../options.js"; // 地區、initializeApp：一定要最先（見 options.js）
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { bpBack, bpOpen, bpRunId, bpStep } from "../shared/cellar/board_party.js";
import { crewBoost, crewUnit } from "../shared/cellar/crew.js";
import { traitSum } from "../shared/core/logic_base.js";
import { CELLAR_ITEMS, pocketAll, pocketFew } from "../shared/cellar/items.js";
import { hatboxReady } from "../shared/cellar/hatbox.js";
import { hatsOut } from "../shared/social/hatcraft.js";
import { SCENE_TRY } from "../shared/cellar/scene_try.js";
import { casHouseFix } from "../shared/casino/wallet.js";
import { coopNpcKey, coopNpcP } from "../shared/coop/npc.js";
import { NUM, SKILLS } from "../shared/core/config.js";
import { skillOf } from "../shared/core/legacy.js";
import { ensureDay, fromKey, hashStr, pepeNameClean, taipeiDay } from "../shared/core/logic.js";
import { NPC_LIST } from "../shared/npc_list_data.js";
import { npcCoopGifted, npcCoopHold, npcCoopInfo, npcCoopLine } from "../shared/npc/coop.js";
import { canStartParty, fixParty, newParty, partyBack, partyBag, partyMembers, partyPlace, pruneProblem } from "../shared/social/party.js";
import { nwSan } from "../shared/world/base.js";
import { coopNpcEnd } from "./npc.js";
import { dropRun, runRef } from "./gift.js";
import { sceneOf, trialScene } from "./scenes.js";
import { bad, changeParty, leaveCurrent, ledParty, memberOf, needMember, newId, now, partyHooks, pruneGone, rtdb, statusOf, withdrawBoardInvites } from "./party.js";

const sceneNow = id => trialScene(id) || sceneOf(id, taipeiDay(now())); // 能壹起去的：scenes.js
const skillsOf = P => Object.fromEntries(SKILLS.map(s => [s, skillOf(P, s)]));

// 壹步：在 /boardRun 的交易裡算
async function step(pid, uid, act, data) {
  let why = null, run = null, noop = false;
  const tx = await runRef(pid).transaction(cur => {
    if (cur === null) return cur; // 第一次拿到的可能是快取的空值，伺服器會再給一次真的
    run = JSON.parse(cur.j); const r = bpStep(run, uid, act, data || {}, now());
    why = r.ok ? null : r.why || "現在不能這樣做"; noop = !!r.noop; if (why || noop) return undefined;
    return { r: run.n, j: JSON.stringify(run) };
  });
  if (why) throw bad(why); if (noop) return { ok: true };
  if (!tx.committed || !tx.snapshot.exists()) throw bad("這壹場已經結束了");
  if (run.s.over) await ended(pid, run);
  return { ok: true, n: run.n };
}
// 結束：隊伍回到「走完了」，旅客回館裡；壹起走完的加好感度
async function ended(pid, run) {
  await rtdb().ref(`parties/${pid}`).update({ phase: "done", npcs: null }).catch(() => {});
  if (!run.s.players.some(p => p.npc)) return; const back = bpBack(run, true);
  await coopNpcEnd(back).catch(() => coopNpcEnd(back)).catch(e => console.error("壹起下地下：旅客收尾寫不進去", run.id, e));
}

async function start(me, pid) {
  const { party } = await changeParty(pid, p => {
    if (p.kind !== "board") return { ok: false, reason: "這不是地下的隊伍" };
    if (p.members[me.uid] && p.members[me.uid].pick.length) p.members[me.uid].ready = true; // 隊長按出發就算準備好了
    const can = canStartParty(p, me.uid); if (!can.ok) return p.phase === "running" || p.phase === "done" ? { ok: false, reason: "已經開始了" } : can;
    p.phase = "running"; delete p.fail; return { ok: true };
  });
  if (party.phase !== "running") throw bad("已經開始了");
  const db = getFirestore(), t = now(), today = taipeiDay(t), list = partyMembers(party), npcIds = Object.keys(party.npcs || {});
  try {
    const snaps = await Promise.all(list.map(m => db.doc(`saves/${m.id}`).get()));
    const members = list.map((m, i) => {
      const P = snaps[i].exists ? (JSON.parse(snaps[i].data().data).profiles || {}).challenge : null; if (!P) throw bad(`${m.nick} 要先用挑戰模式的參觀者進館`);
      ensureDay(P, today); // 只在這裡算（過期的傷清掉），不寫回去
      const out = hatsOut(P), crew = m.pick.filter(k => P.pepes && P.pepes[k] && !(P.injured || {})[k]).map(k => Object.assign(crewUnit({ key: k, pick: fromKey(k), perfect: !!P.pepes[k].perfect, out: !!out[k] }), { nm: pepeNameClean(P.pepes[k].nm).name || "" })); if (!crew.length) throw bad(`${m.nick} 帶的佩佩不能下去，要換壹隻`); crewBoost(crew, traitSum(P, "power"));
      const have = new Set(pocketAll(P, today).filter(x => x.ready).map(x => x.id)), bag = pocketFew(m.bag.filter(id => CELLAR_ITEMS[id] && (have.has(id)))).slice(0, NUM.cellarBoard.item.carry); // 收著的最多壹樣，畫面報幾樣都壹樣
      return { id: m.id, name: m.nick, san: Math.max(10, P.sanity || 50), skills: skillsOf(P), bag, pocket: [...have], rack: hatboxReady(P, today), crew }; // pocket：走進去以後能換的，只從存檔算，畫面報的不算
    });
    const npcs = npcIds.length ? await holdNpcs(me, pid, npcIds, today, t) : [];
    const sc = party.scene ? sceneNow(party.scene) : SCENE_TRY; if (!sc) throw bad("日子換了，這個地方今天沒開。回大廳再下來壹次"); // 選好以後過了換日（05:00）才出發：說清楚，不要不出聲換成別的場景
    const id = bpRunId(pid, t), run = bpOpen(sc, { id, members, npcs, seed: hashStr(id) | 0 || 1 });
    await runRef(pid).set({ r: 0, j: JSON.stringify(run) });
  } catch (e) { // 開始不了：回到準備的樣子，原因寫進隊伍，大家都看得到
    if (e && e.npcLost) await Promise.all(e.npcLost.map(n => rtdb().ref(`parties/${pid}/npcs/${n}`).remove())).catch(() => {});
    const err = e instanceof HttpsError ? e : new HttpsError("internal", "伺服器出錯了，再試壹次"); if (!(e instanceof HttpsError)) console.error("壹起下地下開始不了", e);
    await rtdb().ref(`parties/${pid}`).update({ phase: "lobby", fail: { reason: err.message, at: now() } }); throw err;
  }
  return { ok: true };
}
// 旅客還留給這壹隊嗎；他的理智、技能、帶的那隻、要說的話
async function holdNpcs(me, pid, ids, today, t) {
  const db = getFirestore(), ref = db.doc("casinoHouse/main");
  return db.runTransaction(async tx => {
    await twSecret();
    const hs = await tx.get(ref), { house } = casHouseFix(hs.exists ? JSON.parse(hs.data().data) : null, today), lost = ids.filter(n => !npcCoopHold(house, today, n, pid, me.uid, t));
    if (lost.length) { const er = bad("有位旅客已經被別隊請走了，再邀壹位吧"); er.npcLost = lost; throw er; }
    tx.set(ref, { data: JSON.stringify(house), updatedAt: FieldValue.serverTimestamp() });
    return ids.map(nid => {
      const n = NPC_LIST.find(x => x && x.id === nid); if (!n) throw bad("有位旅客找不到了");
      const info = npcCoopInfo(n), san = nwSan(house, nid), key = coopNpcKey(nid);
      return { npc: nid, name: info.name, role: info.role, san, skills: skillsOf(coopNpcP(info, 1, san, today, [])), crew: [crewUnit({ key, pick: fromKey(key) })], lines: Object.fromEntries(["enter", "win", "lose", "scared", "leave", "rest"].concat(npcCoopGifted(house, today, nid) ? ["thanks"] : []).map(k => [k, npcCoopLine(n, k, `${pid}|${t}|${nid}|${k}`)])) };
    });
  });
}

// 離開隊伍：走到壹半的那場先把他拿掉；解散就清掉
partyHooks.beforeLeave.push(async (pid, uid) => {
  const p = fixParty((await rtdb().ref(`parties/${pid}`).get()).val()); if (!p || p.kind !== "board" || p.phase !== "running") return;
  try { await step(pid, uid, "leave"); } catch (e) { if (!(e instanceof HttpsError)) console.error("壹起下地下離隊出錯", e); }
});
partyHooks.closed.push(dropRun); // 還留給這隊的旅客，npc.js 的掛鉤會放走

// 還沒按結束的人是不是斷線了：伺服器自己看，畫面說的不算。隱身的看不出來，照舊等
async function offOf(pid, uid) {
  const p = fixParty((await rtdb().ref(`parties/${pid}`).get()).val()); if (!p || !p.members[uid]) return [];
  const l = await Promise.all(partyMembers(p).filter(m => m.id !== uid).map(async m => { const [st, them] = await Promise.all([statusOf(m.id), memberOf(m.id)]); return pruneProblem(st, !!(them && them.invisible), now(), NUM.cellarBoard.party.offMs) ? null : m.id; }));
  return l.filter(Boolean);
}

export const boardStep = onCall(async req => {
  const me = await needMember(req), { pid, act, data } = req.data || {};
  if (act === "open") { // 開壹隊：已經當隊長、還沒開始的那壹隊就用那壹隊
    const led = await ledParty(me.uid, "board"); if (led) return { pid: led.pid };
    await leaveCurrent(me.uid, me.nick); const id = newId();
    await rtdb().ref(`parties/${id}`).set(newParty({ pid: id, kind: "board", leader: me.uid, leaderNick: me.nick, now: now() })); await rtdb().ref(`partyOf/${me.uid}`).set(id); return { pid: id };
  }
  if (act === "alone") { await withdrawBoardInvites(me.uid); return { ok: true }; }
  if (typeof pid !== "string" || !/^[0-9A-Za-z]{8,40}$/.test(pid)) throw new HttpsError("invalid-argument", "少了隊伍的號碼");
  if (act === "bag") { await changeParty(pid, p => partyBag(p, me.uid, data && data.bag)); return { ok: true }; }
  if (act === "place") { const id = data && data.scene; if (typeof id !== "string" || !sceneNow(id)) throw bad("這個地方還不能壹起去"); await changeParty(pid, p => partyPlace(p, me.uid, id)); return { ok: true }; }
  if (act === "start") return start(me, pid);
  if (act === "again") { await pruneGone(me, pid); await changeParty(pid, p => (p.kind === "board" ? partyBack(p, me.uid) : { ok: false, reason: "這不是地下的隊伍" })); await dropRun(pid); return { ok: true }; }
  if (act === "tick") return step(pid, me.uid, act, { off: await offOf(pid, me.uid) });
  if (["act", "end", "undo", "say", "chat"].includes(act)) return step(pid, me.uid, act, data);
  throw new HttpsError("invalid-argument", "不認得的動作");
});
