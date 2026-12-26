// 離開頁面前會先存：關掉的那一刻伺服器存檔跑不完，先同步寫一份在這台裝置；下次登入，確定伺服器沒被別人改過才補送（net_firebase.js 用）。
// 一個分頁一格：pepeMuseum2.unsent.<uid>.<分頁亂數>。localStorage 不能用就當沒有這回事。
export const STASH_PRE = "pepeMuseum2.unsent.";
const KEEP_MS = 7 * 24 * 60 * 60 * 1000;

// 只拿來比「伺服器上是不是我認得的那一版」。要同步的：pagehide 等不了 crypto.subtle
export function textHash(s) {
  let a = 0x811c9dc5, b = 0x01000193;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x85ebca6b); }
  return s.length + "." + (a >>> 0).toString(36) + "." + (b >>> 0).toString(36);
}

// 這一格要怎麼辦：send 補送、have 伺服器已經是這樣、drop 丟掉
//  server：{ rev, hash, v, need }（剛讀到的存檔；v、need 是現在網頁的）
export function judge(slot, server, now) {
  if (!slot || typeof slot.data !== "string" || slot.v !== server.v || slot.need !== server.need || !(now - slot.at < KEEP_MS)) return "drop";
  if (textHash(slot.data) === server.hash) return "have";
  if (server.rev === slot.base && server.hash === slot.baseHash) return "send"; // 根本沒到
  const sent = Array.isArray(slot.sent) ? slot.sent : []; // 只有前面幾份到了
  return server.rev > slot.base && server.rev <= slot.base + sent.length && sent.includes(server.hash) ? "send" : "drop";
}

export function createStash(tab = Math.random().toString(36).slice(2, 10)) {
  let mine = null; // 這個分頁寫過的那一格
  const keys = () => { const out = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(STASH_PRE)) out.push(k); } return out; };
  const safe = (f, or) => { try { return f(); } catch (e) { return or; } };
  const remove = k => safe(() => localStorage.removeItem(k));
  const ofUser = uid => STASH_PRE + uid + ".";
  return {
    remove,
    put(uid, slot) { mine = ofUser(uid) + tab; safe(() => localStorage.setItem(mine, JSON.stringify(slot))); },
    list: uid => safe(() => keys().filter(k => k.startsWith(ofUser(uid))).map(k => [k, safe(() => JSON.parse(localStorage.getItem(k)), null)]), []),
    clearMine() { const had = !!mine; if (had) remove(mine); mine = null; return had; }, // 回傳：本來有沒有寫
    clearUser(uid) { if (uid) safe(() => keys(), []).forEach(k => k.startsWith(ofUser(uid)) && remove(k)); },
    clearOthers(uid) { safe(() => keys(), []).forEach(k => (!uid || !k.startsWith(ofUser(uid))) && remove(k)); },
  };
}
