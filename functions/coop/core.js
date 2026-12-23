// ================================================================
//  合作地下收藏庫（多人版 M4）。規則在 shared/coop/core.js、shared/coop/flow.js；這個檔只管讀寫。
//  放哪裡：
//    Firestore /coopRuns/{pid}            這一趟完整的狀態（data：JSON 字串）。只有 Functions 碰得到：線索、幻覺、地圖都在裡面
//    Realtime Database /coopView/{pid}/{uid}  給這個人看的樣子（viewFor，r：第幾版，j：JSON 字串）。只有他自己讀得到
//    Realtime Database /parties/{pid}     隊伍（準備區、phase）。隊員讀得到
//  每一步：Firestore 交易裡讀 run 和每個人的存檔 → setRng → coopAct → setRng(null) → run 和存檔一起寫回（rev 各加一）
//          → 交易成功才更新 /coopView、通知 save_changed。
//  交易可能重跑：種子只看 run.id、run.step、run.rev，重跑擲出來一樣。setRng 到換回來之間不能 await。
//  結果寫回下去的那一位參觀者：存檔上現在是別位的話，先換過去、算完換回來（決定 0018）。
// ================================================================
import "../options.js"; // 地區、initializeApp：一定要最先（見 options.js）
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { COOP, coopFix, coopMember, coopPresent } from "../shared/coop/base.js";
import { viewFor } from "../shared/coop/core.js";
import { coopAct } from "../shared/coop/flow.js";
import { coopReportProblem, coopSayBuild, coopSayGap } from "../shared/coop/fun.js";
import { fixParty, partyBack, partyFloor, partyGuard, partyLeave, partyTrial } from "../shared/social/party.js";
import { trialById } from "../shared/core/shop.js";
import { ensureDay, hashStr, mulberry32, setRng, taipeiDay } from "../shared/core/logic.js";
import { switchVisitor } from "../shared/social/visitors.js";
import { bad, changeParty, clearPartyOf, inbox, memberOf, needMember, now, partyHooks, rtdb, statusOf } from "./party.js";
import { traceRunEnd } from "./trace.js";
import { coopNpcEnd, coopNpcRelease } from "./npc.js";
import { coopNpcP } from "../shared/coop/npc.js";

const runRef = pid => getFirestore().doc(`coopRuns/${pid}`);
const viewPath = (pid, uid) => `coopView/${pid}/${uid}`;

// 給每個人看的樣子。兩步差很近時，晚到的舊版不能蓋掉新的（r 比較大的留著）
async function publish(pid, run) {
  await Promise.all(run.members.filter(m => m.out !== "left" && !m.npc).map(m => {
    const r = run.rev, j = JSON.stringify(viewFor(run, m.id));
    return rtdb().ref(viewPath(pid, m.id)).transaction(cur => (cur && cur.r > r ? undefined : { r, j }));
  }));
}

// 一步：交易裡讀 run、存檔，叫 coopAct，寫回
async function runStep(pid, uid, act, data = {}) {
  const db = getFirestore(), t = now();
  const log = (await rtdb().ref(`coopChatLog/${pid}`).get()).val() || {}; // 探險報告：搞笑的一刻（要先讀，交易裡不能讀 Realtime Database）
  const opt = { warps: Object.values(log), today: taipeiDay(t) };
  const res = await db.runTransaction(async tx => {
    const rs = await tx.get(runRef(pid));
    if (!rs.exists) throw bad("這壹趟已經結束了");
    const run = coopFix(JSON.parse(rs.data().data));
    const ids = coopPresent(run).filter(m => !m.npc).map(m => m.id); // NPC 沒有存檔（決定 0149）：他的 P 每一步照資料現做
    const snaps = await Promise.all(ids.map(id => tx.get(db.doc(`saves/${id}`))));
    const Ss = {}, Ps = {}, revs = {}, backs = {};
    snaps.forEach((s, i) => {
      const id = ids[i];
      if (!s.exists) throw bad("有人的存檔不見了");
      Ss[id] = JSON.parse(s.data().data);
      const P = Ss[id].profiles && Ss[id].profiles.challenge, m = coopMember(run, id);
      if (!P) throw bad("有人的存檔不見了");
      backs[id] = P.vid;
      if (m.vid && P.vid !== m.vid) switchVisitor(P, m.vid); // 他換了參觀者：結果寫回下去的那一位
      Ps[id] = P;
      revs[id] = s.data().rev;
    });
    run.members.filter(m => m.npc && !m.out).forEach(m => { Ps[m.id] = coopNpcP({ npc: m.npc, role: m.role }, run.floor, m.san, opt.today, m.got && m.got.injured); });
    // 骰子：中間不 await
    setRng(mulberry32(hashStr(`${run.id}:${run.step}:${run.rev || 0}`)));
    let r;
    try { r = coopAct(run, Ps, uid, act, data, t, opt); } finally { setRng(null); }
    if (!r.ok) throw bad(r.reason);
    if (r.noop) return { r, run, saved: {} };
    ids.forEach(id => { if (backs[id] && Ps[id].vid !== backs[id]) switchVisitor(Ps[id], backs[id]); });
    run.rev = (run.rev || 0) + 1;
    tx.set(runRef(pid), { data: JSON.stringify(run), rev: run.rev, updatedAt: FieldValue.serverTimestamp() });
    const saved = {};
    if (r.saves) ids.forEach(id => {
      saved[id] = revs[id] + 1;
      tx.set(db.doc(`saves/${id}`), { data: JSON.stringify(Ss[id]), rev: saved[id], updatedAt: FieldValue.serverTimestamp() });
    });
    return { r, run, saved };
  });
  if (!res.r.noop) await afterStep(pid, res, uid, act);
  return res;
}
// 交易成功之後：更新畫面、通知、處理離隊、收尾
async function afterStep(pid, { r, run, saved }, uid, act) {
  await publish(pid, run);
  await Promise.all(Object.entries(saved).map(([id, rev]) => inbox(id, { t: "save_changed", rev, why: "coop" })));
  for (const id of r.dropped) {
    if (id === uid && act === "leave") continue; // 自己按離開：partyAction 接著會把他移出隊伍
    const m = coopMember(run, id);
    if (m && m.npc) continue; // 旅客沒有帳號：不寫通知、不動隊伍
    await rtdb().ref(viewPath(pid, id)).remove();
    await changeParty(pid, p => partyLeave(p, id)).catch(() => {});
    await clearPartyOf(id, pid);
    await inbox(id, { t: "coop_out", pid, why: "afk" });
    for (const o of coopPresent(run)) if (o.id !== id && !o.npc) await inbox(o.id, { t: "party", pid, left: m ? m.name : "隊友", why: "afk" });
  }
  if (r.ended) {
    await rtdb().ref(`parties/${pid}`).update({ phase: "done", npcs: null }).catch(() => {});
    await coopNpcEnd(run).catch(() => coopNpcEnd(run)).catch(e => console.error("找 NPC 下地下：收尾寫不進去（旅客的理智、停留的標記沒更新）", run.id, e)); // 失敗再試壹次；還是不行就留在 fn-errors 看得到
    await traceRunEnd(run).catch(e => console.error("合作地下：痕跡寫不進去", e)); // 最後的影子、幽影（機制 7）
  }
}


// ---------- 離隊的掛鉤（functions/coop/party.js 的 leaveParty 叫） ----------
partyHooks.beforeLeave.push(async (pid, uid) => {
  const p = fixParty((await rtdb().ref(`parties/${pid}`).get()).val());
  if (!p || p.kind !== "cellar") return;
  await rtdb().ref(viewPath(pid, uid)).remove().catch(() => {});
  if (p.phase !== "running") return;
  try { await runStep(pid, uid, "leave"); }
  catch (e) { if (!(e instanceof HttpsError)) console.error("合作地下離隊出錯", e); } // 這一趟已經不在了：照樣離開隊伍
});
partyHooks.closed.push(async pid => {
  // 找 NPC 下地下（審查 11-21 第 8 點）：隊伍解散時，還沒收尾的趟要把旅客的理智寫回、留給這隊的旅客放走
  const rs = await runRef(pid).get().catch(() => null);
  if (rs && rs.exists) {
    const run = JSON.parse(rs.data().data);
    if (!run.ended) await coopNpcEnd(run).catch(e => console.error("找 NPC 下地下：解散時收尾寫不進去", pid, e));
  }
  await coopNpcRelease(pid).catch(e => console.error("找 NPC 下地下：解散時放走旅客寫不進去", pid, e));
  await clearRunStuff(pid);
});
async function clearRunStuff(pid) {
  await rtdb().ref().update({ [`coopView/${pid}`]: null, [`coopChat/${pid}`]: null, [`coopChatLog/${pid}`]: null, [`coopChatAt/${pid}`]: null }).catch(() => {});
  await runRef(pid).delete().catch(() => {});
}

// ---------- 隊友斷線太久：伺服器自己看 /status 再移 ----------
async function pruneRun(me, pid, uid) {
  if (typeof uid !== "string" || !uid || uid === me.uid) throw new HttpsError("invalid-argument", "要說移出誰");
  const them = await memberOf(uid);
  if (them && them.invisible) return { ok: true, pruned: false, reason: "隱身的館友看不出在不在線" };
  const st = await statusOf(uid);
  if (st && st.state !== "offline") return { ok: true, pruned: false, reason: "還在線上" };
  if (st && typeof st.at === "number" && now() - st.at < COOP.offlineMs) return { ok: true, pruned: false, reason: "再等壹下" };
  const res = await runStep(pid, uid, "leave");
  await rtdb().ref(viewPath(pid, uid)).remove().catch(() => {});
  await changeParty(pid, p => partyLeave(p, uid)).catch(() => {});
  await clearPartyOf(uid, pid);
  const m = coopMember(res.run, uid);
  for (const o of coopPresent(res.run)) if (!o.npc) await inbox(o.id, { t: "party", pid, left: m ? m.name : "隊友", why: "offline" });
  await inbox(uid, { t: "coop_out", pid, why: "offline" });
  return { ok: true, pruned: true };
}

// ---------- Functions ----------
// 說話（機制 4）：短句、叫聲、自由打字（決定 0020、0036）。伺服器變形，畫面動不了。
// 放哪裡：大家看到的（已經變形的）放 /coopChat/{pid}，隊員讀得到，隊伍解散就清掉；
//   短句變形前的原文放 /coopChatLog/{pid}（只有伺服器，探險報告用，打的字不進報告）；
//   打的字留紀錄放 /coopTalkLog/{這一趟}（誰、原文、變形後、時間；不記 email；只有 Functions 和之後的管理員讀得到，不會清）。
async function say(me, pid, data) {
  const rs = await runRef(pid).get();
  if (!rs.exists) throw bad("這壹趟已經結束了");
  const run = coopFix(JSON.parse(rs.data().data)), t = now();
  setRng(mulberry32(hashStr(`${pid}:${me.uid}:${t}`)));
  let r;
  try { r = coopSayBuild(run, me.uid, data); } finally { setRng(null); }
  if (!r.ok) throw bad(r.reason);
  // 送太快會擋：交易裡比上次的時間（放在檢查之後：幽靈、壞掉的句子不算一句）
  let tooFast = false;
  await rtdb().ref(`coopChatAt/${pid}/${me.uid}`).transaction(cur => {
    const g = coopSayGap(cur, r.kind, t);
    tooFast = !g.ok;
    return g.ok ? g.next : undefined;
  });
  if (tooFast) return { ok: false, reason: "說慢壹點" };
  const ref = rtdb().ref(`coopChat/${pid}`).push();
  await ref.set({ by: me.uid, name: r.name, text: r.text, k: r.kind, id: r.id, at: t });
  if (r.kind === "text") await rtdb().ref(`coopTalkLog/${run.id}/${ref.key}`).set({ by: me.uid, name: r.name, from: r.from, to: r.text, at: t });
  else if (r.warped) await rtdb().ref(`coopChatLog/${pid}/${ref.key}`).set({ by: me.uid, name: r.name, from: r.from, to: r.text, at: t });
  return { ok: true };
}
// 檢舉一句打的字：記下來給管理員（管理員介面之後再接）。讀的是伺服器存的那句，不收畫面送來的字
async function report(me, pid, key) {
  if (typeof key !== "string" || !/^[-_0-9A-Za-z]+$/.test(key)) throw new HttpsError("invalid-argument", "找不到這句話");
  const inParty = (await rtdb().ref(`parties/${pid}/members/${me.uid}`).get()).exists();
  if (!inParty) throw bad("你不在這個隊伍裡");
  const msg = (await rtdb().ref(`coopChat/${pid}/${key}`).get()).val();
  const problem = coopReportProblem(msg, me.uid);
  if (problem) throw bad(problem);
  const rs = await runRef(pid).get();
  const run = rs.exists ? JSON.parse(rs.data().data).id : null;
  const talk = run ? (await rtdb().ref(`coopTalkLog/${run}/${key}`).get()).val() : null;
  // 同一個人檢舉同一句只留一筆
  await rtdb().ref(`coopReports/${key}_${me.uid}`).set({ pid, run, key, by: msg.by, name: msg.name, text: msg.text, from: talk ? talk.from : null, at: msg.at, reporter: me.uid, reporterNick: me.nick, reportedAt: now() });
  return { ok: true };
}

const FLOW_ACTS = ["vote", "route", "rest", "fight", "knock", "carry", "guess", "ack", "floor", "tick", "resume"];
export const coopStep = onCall(async req => {
  const me = await needMember(req);
  const { pid, act, data } = req.data || {};
  // 開一隊（一個人也能下去）：已經當隊長、還沒開始的那一隊就用那一隊
  if (act === "open" || act === "start") throw bad("地下收藏庫改版了。重新整理，從「地下」進去就能壹起下去。"); // 決定 0207：舊的不再開新的壹趟，走到壹半的照走
  if (typeof pid !== "string" || !pid) throw new HttpsError("invalid-argument", "少了隊伍的號碼");
  if (act === "setFloor") { await changeParty(pid, p => partyFloor(p, me.uid, data && data.floor)); return { ok: true }; }
  if (act === "setTrial") {
    const room = data && data.id != null ? trialById(data.id) : null;
    if (data && data.id != null && !room) throw bad("沒有這間試煉房間");
    await changeParty(pid, p => partyTrial(p, me.uid, room ? room.id : null, room ? room.floor : null));
    return { ok: true };
  }
  if (act === "setGuard") { await changeParty(pid, p => partyGuard(p, me.uid, !!(data && data.on))); return { ok: true }; }
  if (act === "setBest") {
    // 只拿來在準備區顯示「誰走到哪一層」；真的檢查在開始時照存檔算
    const best = data && Number.isInteger(data.best) ? data.best : 0;
    await changeParty(pid, p => { if (!p.members[me.uid]) return { ok: false, reason: "你不在這個隊伍裡" }; p.members[me.uid].best = best; return { ok: true }; });
    return { ok: true };
  }
  if (act === "again") {
    // 再走壹趟：上壹趟挑的照留，但這壹趟受傷的佩佩先拿下來（不然開始的時候會卡在「帶的佩佩受傷了」，畫面上又取消不了）
    const hurt = {};
    try {
      const db = getFirestore(), today = taipeiDay(now());
      const cur = (await rtdb().ref(`parties/${pid}`).get()).val();
      const ids = cur && cur.members ? Object.keys(cur.members) : [];
      const snaps = await Promise.all(ids.map(id => db.doc(`saves/${id}`).get()));
      snaps.forEach((s, i) => {
        if (!s.exists) return;
        const P = (JSON.parse(s.data().data).profiles || {}).challenge;
        if (!P) return;
        ensureDay(P, today); // 過期的傷先清掉，跟開始的時候用同一個判斷（P.injured[k] 有值就是受傷）
        hurt[ids[i]] = Object.keys((P && P.injured) || {}).filter(k => P.injured[k]);
      });
    } catch (e) { /* 讀不到就照舊，開始的時候還是會擋 */ }
    await changeParty(pid, p => {
      const r = partyBack(p, me.uid);
      if (r.ok) Object.entries(p.members || {}).forEach(([id, m]) => { if (hurt[id] && Array.isArray(m.pick)) m.pick = m.pick.filter(k => !hurt[id].includes(k)); });
      return r;
    });
    await clearRunStuff(pid);
    return { ok: true };
  }
  if (act === "prune") return pruneRun(me, pid, data && data.uid);
  if (act === "say") return say(me, pid, data || {});
  if (act === "report") return report(me, pid, data && data.key);
  if (FLOW_ACTS.includes(act)) {
    await runStep(pid, me.uid, act, data || {});
    return { ok: true };
  }
  throw new HttpsError("invalid-argument", "不認得的動作");
});
