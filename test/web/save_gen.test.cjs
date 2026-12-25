// 存檔代數：過期的份不寫。真的跑 net_firebase.js，只有 Firebase 是假的。
const { test } = require("node:test"), assert = require("node:assert"), { registerHooks } = require("node:module");
// docs：伺服器上的 saves；hold：下一次存檔交易掛著，gates 裡放行（go(true)＝這次失敗）
const T = globalThis.__saveGen = { docs: {}, hold: 0, gates: [], user: null, watchers: [], loadFails: false };
const u = src => ({ format: "module", source: src, shortCircuit: true });
const FAKE = {
  "firebase/app": "export const initializeApp=()=>({});",
  "firebase/auth": "const T=globalThis.__saveGen;export class GoogleAuthProvider{static credential(x){return JSON.parse(x)}}export const browserLocalPersistence=1,browserSessionPersistence=2,connectAuthEmulator=()=>{},setPersistence=async()=>{},signInWithPopup=async()=>{},signOut=async()=>{T.user=null};const auth={get currentUser(){return T.user}};export const getAuth=()=>auth;export const signInWithCredential=async(a,c)=>{T.user={uid:c.sub,email:c.email}};export const onAuthStateChanged=(a,f)=>{T.watchers.push(f);queueMicrotask(()=>f(T.user));return()=>{}};",
  "firebase/firestore": `const T=globalThis.__saveGen;export const connectFirestoreEmulator=()=>{},getFirestore=()=>({}),serverTimestamp=()=>0,updateDoc=async()=>{};export const doc=(f,c,id)=>({id});
const snap=id=>({exists:()=>!!T.docs[id],data:()=>T.docs[id]});export const getDoc=async r=>{if(T.loadFails)throw Object.assign(new Error('x'),{code:'unavailable'});return snap(r.id)};
export const runTransaction=async(f,fn)=>{if(T.hold>0){T.hold--;const fail=await new Promise(go=>T.gates.push(go));if(fail)throw Object.assign(new Error('x'),{code:'unavailable'});}return fn({get:async r=>snap(r.id),set:(r,v)=>{T.docs[r.id]=v}})};`,
  "firebase/database": "export const connectDatabaseEmulator=()=>{},get=async()=>({val:()=>null,exists:()=>false}),getDatabase=()=>({}),onChildAdded=()=>()=>{},onDisconnect=()=>({set:async()=>{},remove:async()=>{},cancel:async()=>{}}),onValue=()=>()=>{},ref=()=>({}),remove=async()=>{},serverTimestamp=()=>0,set=async()=>{};",
  "firebase/functions": "export const connectFunctionsEmulator=()=>{},getFunctions=()=>({}),httpsCallable=()=>async()=>({data:{nick:'x'}});",
};
registerHooks({ resolve(s, c, next) { return FAKE[s] ? { url: "fake:" + s, shortCircuit: true } : next(s, c); }, load(url, c, next) { return url.startsWith("fake:") ? u(FAKE[url.slice(5)]) : next(url, c); } });
const tick = () => new Promise(r => setTimeout(r, 20));
const of = id => T.docs[id] && JSON.parse(T.docs[id].data).s, idOf = n => "dev-" + Buffer.from(n).toString("hex");
const elsewhere = (name, s) => { const d = T.docs[idOf(name)]; T.docs[idOf(name)] = { data: JSON.stringify({ s }), rev: (d ? d.rev : 0) + 1 }; };
// 假的頁面：看得出「切到背景」「關掉」時做了什麼
const pages = [];
function fakePage() {
  const on = {}, page = { on, hidden: false };
  globalThis.window = { addEventListener: (ev, fn) => (on["w:" + ev] = fn) };
  globalThis.document = { get hidden() { return page.hidden; }, addEventListener: (ev, fn) => (on[ev] = fn) };
  pages.push(page); return page;
}
const hide = p => { p.hidden = true; if (p.on.visibilitychange) p.on.visibilitychange(); }, close = p => p.on["w:pagehide"](); // 同一個程式裡兩個分頁：掛鉤在第一次存檔時掛到當時那一頁
let make;
async function start(name) {
  make = make || (await import("../../web/src/core/net_firebase.js")).createFirebaseNet;
  Object.assign(T, { docs: {}, hold: 0, gates: [], user: null, watchers: [], loadFails: false });
  const NET = make({ target: "emulator", saveDelayMs: 60000 });
  await NET.login({ name }); await NET.loadSave();
  return NET;
}
// 一份正在送（卡住）、一份排在後面
async function stuck(NET, queued = true) { T.hold = 1; NET.saveSoon({ s: "old1" }); NET.flush().catch(() => {}); await tick(); if (queued) { NET.saveSoon({ s: "old2" }); NET.flush().catch(() => {}); } }

for (const fail of [false, true]) test(`存檔代數：過期的份不寫（一）${fail ? "乙" : "甲"}`, async () => {
  const NET = await start("甲"); await stuck(NET);
  await NET.logout(); elsewhere("甲", "phone"); await NET.login({ name: "甲" }); await NET.loadSave();
  T.gates[0](fail); await tick(); await NET.flush(); await tick();
  assert.strictEqual(of(idOf("甲")), "phone"); assert.strictEqual(NET.unsaved, false);
});
test("存檔代數：過期的份不寫（二）", async () => {
  const NET = await start("甲"); await stuck(NET, false);
  await NET.logout(); await NET.login({ name: "甲" }); T.loadFails = true; await assert.rejects(NET.loadSave()); T.gates[0](true); await tick();
  T.loadFails = false; await NET.login({ name: "乙" }); await NET.loadSave(); await NET.flush(); await tick();
  assert.strictEqual(T.docs[idOf("乙")], undefined);
});
test("存檔代數：過期的份不寫（三）", async () => {
  const NET = await start("甲"); await stuck(NET, false);
  await NET.logout(); await NET.login({ name: "乙" }); await NET.loadSave(); NET.saveSoon({ s: "yi" }); NET.flush(); await tick();
  assert.strictEqual(of(idOf("乙")), "yi"); assert.strictEqual(NET.unsaved, false); T.gates[0](false); await tick(); assert.strictEqual(of(idOf("乙")), "yi");
});
test("存檔代數：過期的份不寫（四）", async () => {
  const NET = await start("甲"); await stuck(NET);
  elsewhere("甲", "server"); NET.dropPending(); await NET.loadSave(); T.gates[0](false); await tick(); await NET.flush(); await tick();
  assert.strictEqual(of(idOf("甲")), "server");
  NET.saveSoon({ s: "new" }); await NET.flush(); assert.strictEqual(of(idOf("甲")), "new", "之後照常存得上去");
});
for (const fail of [false, true]) test(`存檔代數：舊的回來不影響新的${fail ? "（失敗）" : ""}`, async () => {
  const NET = await start("甲"); await stuck(NET, false);
  NET.dropPending(); T.hold = 1; NET.saveSoon({ s: "new" }); NET.flush().catch(() => {}); await tick();
  T.gates[0](fail); await tick(); assert.strictEqual(NET.unsaved, true, "新的那份還在送");
  T.gates[1](false); await tick(); assert.strictEqual(of(idOf("甲")), "new"); assert.strictEqual(NET.unsaved, false);
});
test("存檔代數：換人登入時清掉", async () => {
  const NET = await start("甲"); NET.saveSoon({ s: "jia" }); await NET.login({ name: "乙" });
  assert.strictEqual(NET.unsaved, false); await NET.loadSave(); await NET.flush(); await tick(); assert.strictEqual(T.docs[idOf("乙")], undefined);
});
test("存檔代數：整份換掉之前再清一次（兩處）", () => {
  const s = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "..", "web", "src", "panels", "ui_login.js"), "utf8");
  assert.strictEqual(s.split("NET.dropPending(); setSave(migrateSave(r.data))").length - 1, 2);
});

const rev = name => T.docs[idOf(name)].rev;
async function tab(name) { const page = fakePage(), NET = make({ target: "emulator", saveDelayMs: 60000 }); await NET.login({ name }); await NET.loadSave(); return { NET, page }; }
for (const [n, go] of [["一", hide], ["二", close]]) test(`離開頁面前會先存（${n}）`, async () => {
  await start("甲"); const a = await tab("甲"); a.NET.saveSoon({ s: "x" }); go(a.page); await tick();
  assert.strictEqual(of(idOf("甲")), "x"); assert.strictEqual(a.NET.unsaved, false);
  const r = rev("甲"); a.page.hidden = false; go(a.page); await tick(); assert.strictEqual(rev("甲"), r, "沒有新的就不寫");
});
test("離開頁面前會先存（三）：有一份正在送，排在它後面，不搶", async () => {
  await start("甲"); const a = await tab("甲"); await stuck(a.NET, false); a.NET.saveSoon({ s: "new" }); close(a.page); await tick();
  assert.strictEqual(T.docs[idOf("甲")], undefined, "前一份還沒回來"); T.gates[0](false); await tick(); await tick();
  assert.strictEqual(of(idOf("甲")), "new"); assert.strictEqual(a.NET.unsaved, false);
});
test("離開頁面前會先存（四）：兩個分頁，舊的切到背景不蓋掉新的", async () => {
  await start("甲"); const a = await tab("甲"), b = await tab("甲");
  globalThis.window = { addEventListener: (ev, fn) => (b.page.on["w:" + ev] = fn) }; globalThis.document = { get hidden() { return b.page.hidden; }, addEventListener: (ev, fn) => (b.page.on[ev] = fn) }; b.NET.saveSoon({ s: "old" });
  globalThis.window = { addEventListener: (ev, fn) => (a.page.on["w:" + ev] = fn) }; globalThis.document = { get hidden() { return a.page.hidden; }, addEventListener: (ev, fn) => (a.page.on[ev] = fn) }; a.NET.saveSoon({ s: "new" }); await a.NET.flush(); hide(b.page); await tick();
  assert.strictEqual(of(idOf("甲")), "new");
  const r = rev("甲"); hide(a.page); await tick(); assert.strictEqual(rev("甲"), r, "沒有新的就不寫");
});
