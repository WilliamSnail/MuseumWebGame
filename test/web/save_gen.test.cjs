// 卡住的舊存檔：登出、同一人重登、換人、伺服器改了存檔之後，都不准再寫上去。真的跑 net_firebase.js，只有 Firebase 是假的。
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

for (const fail of [false, true]) test(`登出、別台存了新的、同一人重登：卡住的舊存檔${fail ? "晚一點失敗" : "回來"}也不會蓋掉`, async () => {
  const NET = await start("甲"); await stuck(NET);
  await NET.logout(); elsewhere("甲", "phone"); await NET.login({ name: "甲" }); await NET.loadSave();
  T.gates[0](fail); await tick(); await NET.flush(); await tick();
  assert.strictEqual(of(idOf("甲")), "phone"); assert.strictEqual(NET.unsaved, false);
});
test("登出、重登讀不到存檔、舊的那份才失敗、改登別人：不會寫進別人的存檔", async () => {
  const NET = await start("甲"); await stuck(NET, false);
  await NET.logout(); await NET.login({ name: "甲" }); T.loadFails = true; await assert.rejects(NET.loadSave()); T.gates[0](true); await tick();
  T.loadFails = false; await NET.login({ name: "乙" }); await NET.loadSave(); await NET.flush(); await tick();
  assert.strictEqual(T.docs[idOf("乙")], undefined);
});
test("換人以後，新的人的存檔不用等前一位卡住的那次", async () => {
  const NET = await start("甲"); await stuck(NET, false);
  await NET.logout(); await NET.login({ name: "乙" }); await NET.loadSave(); NET.saveSoon({ s: "yi" }); NET.flush(); await tick();
  assert.strictEqual(of(idOf("乙")), "yi"); assert.strictEqual(NET.unsaved, false); T.gates[0](false); await tick(); assert.strictEqual(of(idOf("乙")), "yi");
});
test("伺服器改了存檔、重讀之後：正在送的和排著的舊存檔都不寫", async () => {
  const NET = await start("甲"); await stuck(NET);
  elsewhere("甲", "server"); NET.dropPending(); await NET.loadSave(); T.gates[0](false); await tick(); await NET.flush(); await tick();
  assert.strictEqual(of(idOf("甲")), "server");
  NET.saveSoon({ s: "new" }); await NET.flush(); assert.strictEqual(of(idOf("甲")), "new", "之後照常存得上去");
});
