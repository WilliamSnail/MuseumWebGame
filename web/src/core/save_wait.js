// ================================================================
//  按了以後要先存檔的，最多等幾秒（12-25）。存檔有時候會卡很久（德州實走看過二十幾秒），以前是壹直等，按鈕看起來像壞掉。
//    NET.saved(ms)：把還沒送的送上去，最多等 ms 毫秒。回 true＝伺服器有最新的存檔；false＝沒等到、沒送成、或別的分頁先存了。存檔自己會繼續送，不會因為不等就不見。
//  兩種用法，要分清楚：
//    伺服器會讀、會改我的存檔（送佩佩、領信、出價、簽到加送…）：沒等到就不要叫伺服器，說 SAVE_LATE，請他等壹下再按。照送的話，伺服器看到的是舊的，或是改完跟這邊撞在壹起，剛剛玩的會不見。
//    伺服器會看，但舊壹點也沒關係（進賭場）：await NET.saved(2000)，不管有沒有等到都往下走。
//  伺服器根本不看存檔的（邀請、開桌、打牌、看拍賣清單）就不用等。伺服器哪裡會讀，看 functions/ 裡的 saves/、save: true。
//  直接寫 await NET.flush() 會被檢查擋下來（tools/check/code_rules.cjs 第 28 項）。
// ================================================================
export const SAVE_MS = 5000;
export const SAVE_LATE = "剛剛玩的還沒存好，等壹下再按。";
// flush()：送存檔（回 promise）；missed()：上壹次沒送成、還欠著
export function waitSave(flush, missed = () => false, ms = SAVE_MS) {
  return new Promise(done => {
    const t = setTimeout(() => done(false), ms), end = ok => { clearTimeout(t); done(ok); };
    Promise.resolve().then(flush).then(r => end(!(r && (r.conflict || r.stale)) && !missed()), () => end(false));
  });
}
// 伺服器要看最新存檔的那些：沒等到就丟出 SAVE_LATE，讓本來的 catch 顯示出來
export async function needSaved(net, ms) { if (!(await net.saved(ms))) throw new Error(SAVE_LATE); }
