// 登入過期時，還沒送出的存檔要丟掉（web/src/core/net_firebase.js）。真的跑那支，只有 Firebase 是假的。
const { test } = require("node:test"), assert = require("node:assert"), { registerHooks } = require("node:module");
const T = globalThis.__saveExpired = { writes: [], watchers: [], user: null };
const u = src => ({ format: "module", source: src, shortCircuit: true });
const FAKE = {
  "firebase/app": "export const initializeApp=()=>({});",
  "firebase/auth": "const T=globalThis.__saveExpired;export class GoogleAuthProvider{static credential(x){return JSON.parse(x)}}export const browserLocalPersistence=1,browserSessionPersistence=2,connectAuthEmulator=()=>{},setPersistence=async()=>{},signInWithPopup=async()=>{},signOut=async()=>{};const auth={get currentUser(){return T.user}};export const getAuth=()=>auth;export const signInWithCredential=async(a,c)=>{T.user={uid:c.sub,email:c.email}};export const onAuthStateChanged=(a,f)=>{T.watchers.push(f);queueMicrotask(()=>f(T.user));return()=>{}};",
  "firebase/firestore": "const T=globalThis.__saveExpired;export const connectFirestoreEmulator=()=>{},getFirestore=()=>({}),serverTimestamp=()=>0,updateDoc=async()=>{};export const doc=(f,c,id)=>({id});export const getDoc=async()=>({exists:()=>false});export const runTransaction=async(f,fn)=>fn({get:async()=>({exists:()=>false}),set:(r,v)=>T.writes.push([r.id,JSON.parse(v.data)])});",
  "firebase/database": "export const connectDatabaseEmulator=()=>{},get=async()=>({val:()=>null,exists:()=>false}),getDatabase=()=>({}),onChildAdded=()=>()=>{},onDisconnect=()=>({set:async()=>{},remove:async()=>{},cancel:async()=>{}}),onValue=()=>()=>{},ref=()=>({}),remove=async()=>{},serverTimestamp=()=>0,set=async()=>{};",
  "firebase/functions": "export const connectFunctionsEmulator=()=>{},getFunctions=()=>({}),httpsCallable=()=>async()=>({data:{nick:'x'}});",
};
registerHooks({ resolve(s, c, next) { return FAKE[s] ? { url: "fake:" + s, shortCircuit: true } : next(s, c); }, load(url, c, next) { return url.startsWith("fake:") ? u(FAKE[url.slice(5)]) : next(url, c); } });

test("登入過期以後換人登入：上一位沒送出的存檔不會送出去；同一位重新登入，那一份也不在了", async () => {
  const { createFirebaseNet } = await import("../../web/src/core/net_firebase.js");
  const NET = createFirebaseNet({ target: "emulator", saveDelayMs: 60000 });
  const expire = () => { T.user = null; T.watchers.forEach(f => f(null)); };
  for (const [first, second] of [["甲", "乙"], ["甲", "甲"]]) {
    await NET.login({ name: first }); await NET.loadSave();
    NET.saveSoon({ who: first }); expire();
    assert.strictEqual(NET.loggedIn, false);
    await NET.login({ name: second }); await NET.loadSave(); await NET.flush();
    assert.deepStrictEqual(T.writes, [], second + "：過期前沒送的不會再送");
    expire();
  }
});
