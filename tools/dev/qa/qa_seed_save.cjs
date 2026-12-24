// QA：給模擬器裡的某位館友放一份「有 N 隻佩佩的挑戰存檔」，測合作地下、打怪、委託、展廳不用先做佩佩。
// 只連 127.0.0.1 的模擬器。
//   node tools/dev/qa/qa_seed_save.cjs --set 3 --nick 小明 [--pepes 12] [--sanity 64] [--insp 50] [--hall 3] [--extras] [--no-job]
// 沒有這位的存檔就新建（要先登入過一次、或用 npm run emu:call 叫過任何東西，members 才有這個人）。
const { load } = require("../../../test/load_shared.cjs");
const { toFs, fromFs, firestorePort } = require("../emu/emu_doc.cjs");
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i >= 0 ? process.argv[i + 1] : d; };
const SET = Number(arg("set", 8)), NICK = arg("nick", "小明"), N = Number(arg("pepes", 12));
const G = load();
G.setRng(G.mulberry32(Number(arg("seed", 11))));
const P = G.newProfile("challenge");
G.CATS.forEach(c => G.partOf(c).options.forEach(o => { if (!o.forbidden && !o.mix && o.limited !== "show" && o.limited !== "week" && o.limited !== "deed" && /* deed＝九頂鴨舌帽：先解鎖的話遊戲以為拿過了，第一次拿到的卡測不到 */!P.unlocked[c].includes(o.name) && o.name !== "皇冠" && o.name !== "斯拉夫蹲") P.unlocked[c].push(o.name); }));
P.unlockCount = 8;
// 先選好職業：沒選的話，進地下會停在「你是誰？」，兩人實走按不到準備（12-23）。要看那個視窗才加 --no-job
if (!process.argv.includes("--no-job") && !G.chooseJob(P, "detective")) throw new Error("選職業沒成功");
for (let i = 0; i < N; i++) { const pick = G.codexPick(Math.floor(G.RNG() * G.BASE_TOTAL)); G.hatAdd(P, pick.帽子); G.finishMake(P, pick, { natural: 30 + Math.floor(G.RNG() * 60) }); } // 要用掉的帽子先放一頂在手上（決定 0231）
if (arg("hall", null) != null) Object.keys(P.pepes).slice(0, Number(arg("hall", 3)) || 3).forEach((k, i) => G.placeInHall(P, i, { kind: "pepe", key: k })); // --hall 3：把前 3 隻放上展台（測展廳參觀者）
P.sanity = Number(arg("sanity", 64)); P.mood = 60; P.insp = Number(arg("insp", 50));
// --extras：再給每種地下道具和壹幅自己的畫（量道具匣、拿畫去拍要有東西）
if (process.argv.includes("--extras")) {
  for (let i = 0; i < 3; i++) { G.POCKET_KINDS.forEach(k => G.pocketGain(P, k)); }
  P.art = { v: 1, own: { qa_own: { tier: 3, date: "2026-12-01", d: "2026-12-01", paid: 1000000, title: "測試：自己的畫" } } };
}
G.setRng(null);
(async () => {
  const base = `http://127.0.0.1:${firestorePort(SET)}/v1/projects/demo-pepe4/databases/(default)/documents`;
  const H = { Authorization: "Bearer owner", "Content-Type": "application/json" };
  const req = async (url, o) => { const r = await fetch(url, Object.assign({ headers: H }, o)); const j = await r.json(); if (!r.ok) throw new Error(`${r.status}：${JSON.stringify(j).slice(0, 200)}`); return j; };
  const members = (await req(`${base}/members`)).documents || [];
  const m = members.find(d => (d.fields.nick || {}).stringValue === NICK);
  if (!m) throw new Error(`沒有「${NICK}」這位館友：先用 ?user=${NICK} 登入一次，或 npm run emu:call -- --set ${SET} --user ${NICK} casino '{"act":"peek"}'`);
  const uid = m.name.split("/").pop();
  let save = { v: 3, current: "challenge", profiles: {} }, rev = 0;
  try { const d = await req(`${base}/saves/${uid}`); save = JSON.parse(fromFs(d.fields.data)); rev = fromFs(d.fields.rev) || 0; } catch (e) { /* 沒有就新建 */ }
  save.profiles = save.profiles || {}; save.profiles.challenge = P; save.current = "challenge"; save.tutorialDone = true;
  await req(`${base}/saves/${uid}?updateMask.fieldPaths=data&updateMask.fieldPaths=rev`, { method: "PATCH", body: JSON.stringify({ fields: { data: toFs(JSON.stringify(save)), rev: toFs(rev + 1) } }) });
  console.log(`放好了：${NICK}（${uid}）有 ${Object.keys(P.collection || P.pepes || {}).length || N} 隻佩佩、理智 ${P.sanity}、靈感 ${P.insp}，rev ${rev + 1}`);
})().catch(e => { console.error("✗", e.message); process.exit(1); });
