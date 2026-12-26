// ================================================================
//  瀏覽器端的連線：Firebase 版（決定 0021，翊文 11-08：「我目前想部屬在Firebase好了」）
//  介面跟以前 Node 伺服器版的 NET 一樣（畫面不用改）：
//    info、login、restore、logout、updateMe、loadSave、save、saveSoon、flush、connect、disconnect、where、send、on、
//    me、state、roster、rev、loggedIn
//  事件：status、login、logout、roster、arrive、leave、message、saved、saveError、conflict
//  資料放哪裡、規則：docs/操作/Firebase做法.md。
//  - 登入：Firebase Auth。模擬器：打名字就登入（模擬器接受假的 Google 憑證，email 是 dev-…@dev.local）。正式：Google 登入。
//    登入後叫 Functions 的 join（檢查邀請名單、建館友）。
//  - 存檔：Firestore 的 saves/{uid}，用交易檢查 rev（別的分頁先存了 → conflict）。
//  - 在線名單：Realtime Database 的 /status；斷線時 onDisconnect 自動改成離線。5 分鐘沒動算「離開」。
//  - 給我的通知：/inbox/{uid}（Functions 寫），收到就送 message 事件、刪掉。
//  - 網址帶 ?user=名字（開發）：登入只放在這個分頁（sessionStorage），一台電腦開幾個分頁就是幾個人。
// ================================================================
import { initializeApp } from "firebase/app";
import { GoogleAuthProvider, browserLocalPersistence, browserSessionPersistence, connectAuthEmulator, getAuth, onAuthStateChanged, setPersistence, signInWithCredential, signInWithPopup, signOut } from "firebase/auth";
import { connectFirestoreEmulator, doc, getDoc, getFirestore, runTransaction, serverTimestamp, updateDoc } from "firebase/firestore";
import { connectDatabaseEmulator, get, getDatabase, onChildAdded, onDisconnect, onValue, ref, remove, serverTimestamp as rtdbNow, set } from "firebase/database";
import { connectFunctionsEmulator, getFunctions, httpsCallable } from "firebase/functions";
import { SAVE_VERSION, setNowClock } from "../../../shared/core/logic.js";
import { NUM } from "../../../shared/core/config.js";
import { createStash, judge, textHash } from "./save_stash.js";
import { waitSave } from "./save_wait.js";
import { titlesFromDb } from "../../../shared/core/titles.js";
import { presenceLost } from "../../../shared/social/party.js";
import { dcJoinParam, dcStripJoin } from "../../../shared/discord/core.js";
import { EMULATOR_PORTS, FIREBASE_PROJECTS, FUNCTIONS_REGION, firebaseTarget } from "./firebase_config.js";
import { NetError } from "./net_error.js";

const AWAY_MS = 5 * 60 * 1000;     // 5 分鐘沒動算「離開」（跟原本的伺服器一樣）
const ROOM_RE = /^[a-z][a-z0-9_:-]{0,31}$/;

// 看不見的字（控制字元、零寬空白、方向控制、BOM）：用字碼判斷，不在原始碼寫那種跳脫（工具會換成真的換行字元）
const invisible = ch => { const n = ch.codePointAt(0); return n < 0x20 || n === 0x7f || (n >= 0x200b && n <= 0x200f) || (n >= 0x2028 && n <= 0x202e) || (n >= 0x2060 && n <= 0x206f) || n === 0xfeff; };
const clean = s => [...String(s || "")].filter(ch => !invisible(ch)).join("").trim();
// 名字變成 email 的前半（模擬器用）：UTF-8 的位元組轉成十六進位，中文也可以
const hexOf = s => [...new TextEncoder().encode(s)].map(b => b.toString(16).padStart(2, "0")).join("");

// Firebase 的錯誤 → 跟原本伺服器一樣的 NetError（畫面看 code、message）
function toNetError(e) {
  if (e instanceof NetError) return e;
  const code = String((e && e.code) || "");
  // Functions 的 SDK 會在伺服器那句話後面加「 [400]」這種 HTTP 狀態碼：玩家只看那句話（代碼在 code、瀏覽器的 console 也看得到）
  const msg = (e && e.message ? String(e.message).replace(/^Firebase:\s*/, "").replace(/\s*\(.*\)\.?$/, "").replace(/\s*\[\d{3}\]$/, "") : "") || "出錯了";
  if (code.includes("permission-denied")) return new NetError(403, "not_invited", msg.includes("邀請") ? msg : "沒有權限（不在邀請名單上？）");
  if (code.includes("unauthenticated")) return new NetError(401, "need_login", "要先登入");
  if (code.includes("unavailable") || code.includes("network") || code.includes("deadline")) return new NetError(0, "network", "連不上 Firebase");
  if (code.includes("popup-closed") || code.includes("cancelled-popup")) return new NetError(400, "cancelled", "登入的視窗關掉了");
  return new NetError(500, code || "firebase", msg);
}

export function createFirebaseNet(opts = {}) {
  const target = opts.target || firebaseTarget();
  const config = FIREBASE_PROJECTS[target];
  const emulator = target === "emulator";
  const listeners = new Map();
  const emit = (type, payload) => { for (const fn of listeners.get(type) || []) { try { fn(payload); } catch (e) { console.error(`net_firebase.js 的 ${type} 處理函式出錯`, e); } } };

  let app = null, auth = null, fs = null, rtdb = null, fns = null, ready = null;
  const perTab = typeof location !== "undefined" && /[?&]user=/.test(location.search || ""); // ?user=（開發）：一個分頁一個帳號
  function boot() {
    if (ready) return ready;
    if (!config) { ready = Promise.reject(new NetError(0, "no_config", `還沒有設定 Firebase 專案（${target}），看 web/src/core/firebase_config.js`)); ready.catch(() => {}); return ready; }
    app = initializeApp(config);
    auth = getAuth(app);
    fs = getFirestore(app);
    rtdb = getDatabase(app);
    fns = getFunctions(app, FUNCTIONS_REGION);
    if (emulator) {
      connectAuthEmulator(auth, `http://127.0.0.1:${EMULATOR_PORTS.auth}`, { disableWarnings: true });
      connectFirestoreEmulator(fs, "127.0.0.1", EMULATOR_PORTS.firestore);
      connectDatabaseEmulator(rtdb, "127.0.0.1", EMULATOR_PORTS.database);
      connectFunctionsEmulator(fns, "127.0.0.1", EMULATOR_PORTS.functions);
    }
    ready = setPersistence(auth, perTab ? browserSessionPersistence : browserLocalPersistence).then(() => new Promise(res => {
      const off = onAuthStateChanged(auth, u => { off(); res(u); });
    }));
    onAuthStateChanged(auth, u => { if (!u && me) { const uid = me.id; me = null; dropPending(); stash.clearUser(uid); stopPresence(); emit("logout", { code: "need_login" }); } });
    return ready;
  }
  // 伺服器回傳裡有 letter（剛寄進信箱的信，例如還款專員的信，functions/casino/core.js）：叫 letterHook，畫面馬上提示（11-17 翊文：「介面會提示嗎」）
  let letterHook = null;
  const call = async (name, data = {}) => {
    let d;
    try { d = (await httpsCallable(fns, name)(data)).data; } catch (e) { throw toNetError(e); }
    if (d && d.letter && letterHook) { try { letterHook(d.letter); } catch (e) { /* 提示失敗不影響動作 */ } }
    return d;
  };

  let me = null, rev = 0, state = "idle", roster = [], room = null, wanted = false;
  let statusRaw = null, titles = {}; // 在線名單的原始資料、館友戴的稱號（titles/{uid}，決定 0050）
  let pending = null, saveTimer = null, chain = Promise.resolve(), sending = 0, missed = false, flushNo = 0, gen = 0; // sending：正在送的；missed：上壹次沒存成；flushNo：第幾份
  const saveDelayMs = opts.saveDelayMs ?? 3000;
  // 離開頁面前會先存（save_stash.js）。base：伺服器上那一版 { rev, hash }；sent：base 之後送出、還沒確認的；inflight：最後送出去的那份。
  // held：剛讀到伺服器的存檔、畫面還沒換過去，手上的是舊資料配新 base，這時候不能寫。
  // loadSave 改了 rev 以後，要到 dropPending 或 recover 才放開；中間不能寫那一格，不然下次會把伺服器的蓋掉
  const stash = createStash();
  let base = null, sent = [], inflight = null, held = false, changedAt = 0; // changedAt：最後一次改動
  const recoverMs = opts.recoverMs ?? 5000; // 補送最多等多久，不能卡住登入
  const hidden = () => typeof document !== "undefined" && !!document.hidden;
  function keep() {
    const data = pending || (sending ? inflight : null);
    if (!data || !me || !base || held) return;
    stash.put(me.id, { data: JSON.stringify(data), base: base.rev, baseHash: base.hash, sent: sent.slice(), v: SAVE_VERSION, need: NUM.need, at: changedAt });
  }
  function setState(s, extra = {}) { if (state === s && s !== "retrying") return; state = s; emit("status", { state: s, ...extra }); }

  // ── 登入 ──
  // Discord 的加入連結（決定 0051）：網址帶 ?join=碼，登入後傳給 join。伺服器回了（成功或拒絕）就把參數從網址拿掉；斷線沒回就留著，等下次
  let joinCode = typeof location !== "undefined" ? dcJoinParam(location.search) : "";
  function clearJoinCode() {
    joinCode = "";
    try { history.replaceState(null, "", location.pathname + dcStripJoin(location.search) + location.hash); } catch (e) { /* 沒有 history 就算了 */ }
  }
  async function joinAs(user) {
    const code = joinCode;
    let r;
    try { r = await call("join", code ? { code } : {}); }
    catch (e) { if (code && e && e.code !== "network") clearJoinCode(); throw e; }
    if (code) clearJoinCode();
    if (me && me.id !== user.uid) dropPending(); // 沒按登出就換人：上一位沒送出的不留
    stash.clearOthers(user.uid); // 共用的電腦：換人登入，上一位的不留
    me = { id: user.uid, nick: r.nick, invisible: !!r.invisible, email: user.email || "" };
    return me;
  }
  async function login(cred = {}) {
    try { await boot(); } catch (e) { throw toNetError(e); }
    try {
      if (emulator) {
        const name = clean(cred.name);
        if (!name) throw new NetError(400, "bad_name", "先打壹個名字。");
        if ([...name].length > 12) throw new NetError(400, "bad_name", "名字最多 12 個字。");
        const id = "dev-" + hexOf(name).slice(0, 40);
        const fake = JSON.stringify({ sub: id, email: `${id}@dev.local`, email_verified: true, name });
        await signInWithCredential(auth, GoogleAuthProvider.credential(fake));
      } else {
        await signInWithPopup(auth, new GoogleAuthProvider());
      }
      await joinAs(auth.currentUser);
    } catch (e) {
      const err = toNetError(e);
      if (err.code === "not_invited") { try { await signOut(auth); } catch (x) { /* 已經登出了 */ } }
      throw err;
    }
    emit("login", me);
    return me;
  }
  async function restore() {
    let u;
    try { u = await boot(); } catch (e) { throw toNetError(e); }
    if (!u) { if (!perTab) stash.clearOthers(null); return null; } // 登出、過期了：照規矩丟掉（?user= 一個分頁一個帳號，不互清）
    try { return await joinAs(u); }
    catch (e) {
      const err = toNetError(e);
      if (err.status === 403 || err.status === 401) { try { await signOut(auth); } catch (x) { /* 沒關係 */ } return null; }
      throw err;
    }
  }
  async function logout() {
    await waitSave(flush, () => missed, 2000); // 存不了也要登出（還沒存好的，畫面那邊先問過了，ui_login.js）
    await Promise.race([goOffline(), new Promise(r => setTimeout(r, 2000))]); // 斷線的時候寫不出去會壹直等
    stopPresence();
    const uid = me && me.id;
    me = null; dropPending(); stash.clearUser(uid); // 沒送成的不留著
    try { if (auth) await signOut(auth); } catch (e) { /* 已經登出了 */ }
    emit("logout", { code: "logout" });
  }
  async function updateMe(changes = {}) {
    if (!me) throw new NetError(401, "need_login", "要先登入");
    const upd = {};
    if (changes.nick !== undefined) {
      const n = clean(changes.nick);
      if (!n || [...n].length > 12) throw new NetError(400, "bad_nick", "暱稱要 1–12 個字。");
      upd.nick = n;
    }
    if (changes.invisible !== undefined) upd.invisible = !!changes.invisible;
    if (!Object.keys(upd).length) return me;
    try { await updateDoc(doc(fs, "members", me.id), upd); } catch (e) { throw toNetError(e); }
    me = { ...me, ...upd };
    writeStatus();
    if (upd.invisible !== undefined) call("casinoHoldem", { act: "republish" }).catch(e => console.warn("德州公開表沒更新", e)); // 名字要拿掉或放回去
    return me;
  }

  // ── 存檔 ──
  async function loadSave() {
    if (!me) throw new NetError(401, "need_login", "要先登入");
    try {
      const snap = await getDoc(doc(fs, "saves", me.id));
      sent = []; held = true;
      if (!snap.exists()) { rev = 0; base = null; return { data: null, rev: 0, updatedAt: null }; }
      const d = snap.data();
      rev = d.rev; base = { rev: d.rev, hash: textHash(d.data) };
      return { data: JSON.parse(d.data), rev: d.rev, updatedAt: d.updatedAt && d.updatedAt.toDate ? d.updatedAt.toDate().toISOString() : null };
    } catch (e) { throw toNetError(e); }
  }
  async function save(data, id = me && me.id, g = gen) { // id、g：開始送的那一刻是誰、第幾代
    if (g !== gen) return { stale: true }; // 之後登出過、或整份換成伺服器的了：舊的這份不送
    if (!me || me.id !== id) throw new NetError(401, "need_login", "要先登入");
    const str = JSON.stringify(data), hash = textHash(str);
    if (sent[sent.length - 1] !== hash) sent = [...sent.slice(-19), hash];
    let out;
    try {
      out = await runTransaction(fs, async tx => {
        const r = doc(fs, "saves", id);
        const cur = await tx.get(r);
        if (g !== gen) return { stale: true }; // 交易重試也會再走到這裡
        const curRev = cur.exists() ? cur.data().rev : 0;
        if (curRev !== rev) return { conflict: true, rev: curRev };
        tx.set(r, { data: str, rev: curRev + 1, updatedAt: serverTimestamp() });
        return { conflict: false, rev: curRev + 1 };
      });
    } catch (e) { if (g !== gen) return { stale: true }; throw toNetError(e); }
    if (g !== gen || !me || me.id !== id) return out; // 已經登出了
    if (out.conflict) { emit("conflict", { rev: out.rev }); return out; }
    rev = out.rev; base = { rev, hash }; sent = []; held = false;
    emit("saved", out);
    return out;
  }
  function saveSoon(data, ms = saveDelayMs) {
    pending = data; changedAt = Date.now();
    hookWindow();
    if (!saveTimer) saveTimer = setTimeout(() => { saveTimer = null; flush().catch(() => {}); }, ms);
    if (hidden()) keep(); // 看不見的期間又改了
  }
  function flush() {
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    if (!pending) { const busy = sending > 0; return chain.then(r => (busy ? r : undefined), () => {}); } // 正在送的那壹份：結果（撞到別的分頁）也要說
    const data = pending, who = me && me.id, no = ++flushNo, g = gen;
    pending = null; sending++; inflight = data;
    chain = chain.catch(() => {}).then(() => save(data, who, g)).then(r => { if (g !== gen) return r; sending--; missed = false;
      if (!r.conflict && !r.stale) { const had = stash.clearMine(); if (had || hidden()) keep(); } // 存到了，那一格舊了；還有沒送的就重寫
      return r; }, e => { if (g !== gen) throw e; sending--; if (!me || me.id !== who) throw e; missed = true; // 換代了（dropPending 已經歸零）、已經登出了：不留著
      if (!pending && no === flushNo) pending = data; // 後面已經排了新的，就不把舊的放回去（不然舊的蓋掉新的）
      // 沒有權限這壹類不自己壹直送，下次有人要存的時候再送
      if ((e.status === 0 || e.status >= 500) && !saveTimer) saveTimer = setTimeout(() => { saveTimer = null; flush().catch(() => {}); }, 10000);
      if (hidden()) keep();
      emit("saveError", e);
      throw e;
    });
    return chain;
  }
  // 丟掉還沒送出去的存檔：伺服器改了我的存檔（例如一起融合），等一下要整份換成伺服器的。
  // 不丟的話，手上那份舊的會在幾秒後照新的 rev 送出去，把伺服器剛寫好的蓋掉。
  // 登出、登入過期也走這裡。代數加一：正在送的、排著的舊存檔都作廢（它們送之前、寫之前會看代數），新的不用排在卡住的那次後面
  function dropPending() {
    gen++; chain = Promise.resolve(); sending = 0;
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    pending = null; missed = false; inflight = null; held = false;
    stash.clearMine();
  }
  // 登入讀完存檔之後：上次離開時沒送到的那份，伺服器沒被改過才補。回傳要用的存檔、"conflict"（要重讀）或 null。
  // 送不出去（斷線、卡住）也回那份給畫面用，之後照平常的方式重試
  async function recover() {
    held = false;
    const id = me && me.id;
    if (!id || !base) return null; // 伺服器沒有存檔：不補
    let best = null;
    for (const [key, slot] of stash.list(id)) {
      if (judge(slot, { rev: base.rev, hash: base.hash, v: SAVE_VERSION, need: NUM.need }, Date.now()) !== "send") stash.remove(key);
      else if (!best || slot.at > best[1].at) best = [key, slot];
    }
    if (!best) return null;
    let data;
    try { data = JSON.parse(best[1].data); } catch (e) { stash.remove(best[0]); return null; }
    const g = gen;
    let timer = null;
    try {
      const out = await Promise.race([save(data), new Promise((res, rej) => { timer = setTimeout(() => rej(new NetError(0, "network", "補送太久")), recoverMs); })]);
      if (out.stale) return null;
      stash.remove(best[0]); // 寫成功，或確定不符合了才清
      return out.conflict ? "conflict" : data;
    } catch (e) {
      if (g !== gen || !me || me.id !== id) return null;
      dropPending(); // 卡住的那次作廢：晚回來也不算數
      saveSoon(data); changedAt = best[1].at; // 那一格留著
      return data;
    } finally { clearTimeout(timer); }
  }

  // ── 網路的時間（決定 0026，翊文 11-09：「遊戲裡的內容也是跟著那網路抓取的真實時間時間」） ──
  // .info/serverTimeOffset：Firebase 給的「伺服器時間 − 這台電腦的時間」（毫秒），連上之後自己會更新。
  // 拿到之後遊戲裡的「現在」（shared/core/logic.js 的 nowMs）＝這台電腦的時間＋這個差。還沒拿到之前照電腦的時間。
  // 斷線、登出時留著最後一次的差，不改回電腦的時間：電腦的時鐘差很多時，連線斷斷續續會讓「今天」跳來跳去、多換一天。
  let clockOffset = null;
  function watchClock() {
    return onValue(ref(rtdb, ".info/serverTimeOffset"), snap => {
      const off = Number(snap.val());
      if (!Number.isFinite(off)) return;
      clockOffset = off;
      setNowClock(() => Date.now() + clockOffset);
    }, () => {});
  }

  // ── 在線名單（Realtime Database 的 /status） ──
  let offs = [], lastInput = Date.now(), awayTimer = null, wasAway = false, winHooked = false, baseline = true, leaving = false;
  const statusRef = () => ref(rtdb, `status/${me.id}`);
  function statusNow() {
    const away = Date.now() - lastInput > AWAY_MS;
    return { state: me.invisible ? "offline" : away ? "away" : "online", room: room && ROOM_RE.test(room) ? room : "title", nick: [...me.nick].slice(0, 12).join(""), at: rtdbNow() };
  }
  function writeStatus() { if (me && rtdb && wanted) set(statusRef(), statusNow()).catch(() => {}); }
  async function goOffline() { leaving = true; if (me && rtdb) { try { await set(statusRef(), { state: "offline", room: room && ROOM_RE.test(room) ? room : "title", nick: me.nick, at: rtdbNow() }); } catch (e) { /* 已經斷了 */ } } }
  const rosterNow = () => Object.entries(statusRaw || {}).map(([id, s]) => ({ id, nick: s.nick || "館友", status: s.state || "offline", room: s.room || null, lastSeen: s.at ? new Date(s.at).toISOString() : null, me: id === me.id, title: Object.prototype.hasOwnProperty.call(titles, id) ? titles[id] : null }));
  function setRoster(list) {
    if (!baseline) {
      const before = new Map(roster.map(p => [p.id, p.status]));
      for (const p of list) {
        if (p.me) continue;
        const was = before.get(p.id) || "offline";
        if (was === "offline" && p.status !== "offline") emit("arrive", p);
        if (was !== "offline" && p.status === "offline") emit("leave", p);
      }
    }
    baseline = false;
    roster = list;
    emit("roster", list);
  }
  const lost = () => !!(me && statusRaw && presenceLost(statusRaw[me.id], { connected: state === "online", leaving, invisible: me.invisible }));
  // 被別條連線寫成離線：等一下再寫回去（別的分頁登出的話，這時候這裡也已經登出了，就不寫）
  function keepOnline() { if (lost()) setTimeout(() => { if (lost() && auth.currentUser) writeStatus(); }, 1500); }
  function connect() {
    wanted = true; leaving = false;
    hookWindow();
    if (!me || offs.length) return;
    setState("connecting");
    baseline = true;
    offs.push(watchClock());
    offs.push(onValue(ref(rtdb, ".info/connected"), snap => {
      if (snap.val() === true) {
        onDisconnect(statusRef()).set({ state: "offline", room: "title", nick: me.nick, at: rtdbNow() }).then(writeStatus, () => {});
        setState("online");
        if (pending) flush().catch(() => {});
      } else if (state === "online") setState("retrying");
    }));
    offs.push(onValue(ref(rtdb, "status"), snap => {
      statusRaw = snap.val() || {};
      setRoster(rosterNow());
      keepOnline();
    }, () => setState("retrying")));
    // 稱號：Functions 寫、館友讀。讀不到（規則還沒放、斷線）就當大家都沒有稱號，不影響連線狀態
    offs.push(onValue(ref(rtdb, "titles"), snap => {
      titles = titlesFromDb(snap.val());
      if (statusRaw) setRoster(rosterNow()); // 名單還沒讀到就先不動：太早叫 setRoster 會讓「上線了」的提示判斷錯
    }, () => { titles = {}; if (statusRaw) setRoster(rosterNow()); }));
    offs.push(onChildAdded(ref(rtdb, `inbox/${me.id}`), snap => {
      const m = snap.val();
      remove(snap.ref).catch(() => {});
      if (m && typeof m === "object") emit("message", m);
    }));
    awayTimer = setInterval(() => {
      const away = Date.now() - lastInput > AWAY_MS;
      if (away !== wasAway) { wasAway = away; writeStatus(); }
    }, 30000);
  }
  function stopPresence() {
    wanted = false;
    offs.forEach(off => { try { off(); } catch (e) { /* 已經關了 */ } });
    offs = [];
    statusRaw = null; titles = {};
    if (awayTimer) { clearInterval(awayTimer); awayTimer = null; }
    setState("stopped");
  }
  function disconnect() { goOffline(); stopPresence(); }
  function hookWindow() {
    if (winHooked || typeof window === "undefined") return;
    winHooked = true;
    ["pointerdown", "keydown", "touchstart", "wheel"].forEach(ev => window.addEventListener(ev, () => {
      lastInput = Date.now();
      if (wasAway) { wasAway = false; writeStatus(); }
    }, { passive: true }));
    // 離開頁面前會先存：切到背景（切 app、切分頁、鎖螢幕）和關掉頁面時，手上有還沒送的就馬上送。走 flush() 排隊，不跟正在送的並行
    const flushOnLeave = () => { keep(); if (pending) flush().catch(() => {}); }; // 存檔略過：頁面要走了，沒有人在等
    window.addEventListener("pagehide", flushOnLeave);
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => { if (document.hidden) flushOnLeave(); });
  }

  return {
    on(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
      return () => listeners.get(type).delete(fn);
    },
    // 畫面看 auth：模擬器用打名字的登入框（"dev"），正式用 Google 登入（"firebase"）
    async info() {
      await boot();
      if (emulator) { // 模擬器有沒有開：問一下 Auth 模擬器（沒開就丟錯誤，標題寫「連不上」）
        const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
        const t = ctl ? setTimeout(() => ctl.abort(), 2500) : null;
        try { await fetch(`http://127.0.0.1:${EMULATOR_PORTS.auth}/`, { signal: ctl ? ctl.signal : undefined }); }
        catch (e) { throw new NetError(0, "network", "Firebase 模擬器沒有開（npm run emulators）"); }
        finally { if (t) clearTimeout(t); }
      }
      return { ok: true, auth: emulator ? "dev" : "firebase", target, emulator };
    },
    login,
    restore,
    logout,
    updateMe,
    loadSave,
    save,
    saveSoon,
    flush,
    saved: ms => waitSave(flush, () => missed, ms), // 先存檔，最多等幾秒：true 存好了、false 沒等到（save_wait.js）
    dropPending,
    recover,
    connect,
    disconnect,
    where(r) { room = r; writeStatus(); return true; },
    // 邀請、隊伍都走 Functions（call）；舊的 send 留著，回傳 false。
    send() { return false; },
    call,
    setLetterHook(fn) { letterHook = typeof fn === "function" ? fn : null; },
    // 聽 Realtime Database 的一個位置（例如隊伍 parties/{pid}）：有變就 fn(值)；沒權限、斷了 fn(null, 錯誤)。回傳停止的函式
    watch(path, fn) {
      if (!rtdb) return () => {};
      return onValue(ref(rtdb, path), snap => fn(snap.val()), err => fn(null, err));
    },
    // 本週榜單（決定 0039）：讀 boards/latest。還沒有榜單回 null；讀不到丟 NetError（規則：館友才讀得到，firestore.rules）
    async readBoard() {
      if (!me) throw new NetError(401, "need_login", "要先登入");
      try { const snap = await getDoc(doc(fs, "boards", "latest")); return snap.exists() ? snap.data() : null; }
      catch (e) { throw toNetError(e); }
    },
    // 讀一次 Realtime Database 的一個位置；沒權限、讀不到都回 null（例如已經不是這個隊伍的隊員）
    async read(path) {
      if (!rtdb) return null;
      try { return (await get(ref(rtdb, path))).val(); } catch (e) { return null; }
    },
    get me() { return me; },
    get state() { return state; },
    get roster() { return roster; },
    get rev() { return rev; },
    get unsaved() { return !!pending || sending > 0 || missed; }, // 還有沒存上去的。flush() 在別人正在送的時候，失敗了也不說，要看這個（12-24）
    get loggedIn() { return !!(auth && auth.currentUser); },
  };
}

// 整個遊戲共用這一個
export const NET = createFirebaseNet();
