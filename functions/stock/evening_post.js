// 每天傍晚 18:17 發到 Discord 的那壹則（翊文 11-27）：上面是「今日館訊」（館方公告），下面是「傍晚行情」（台股收盤＋美股盤前）。
//   「傍晚行情 這個還不錯，可以也排成發嗎」→「還是這兩個整合壹起 就18:17發壹次」→「好啊」。以前 20:00 另外發館訊彙整（discord_digest.js），現在那支不發了。
// 不另開排程（Cloud Scheduler 超過免費的數量要收錢）：掛在 stock_div.js 的 stockDivTick（台灣每小時 :17），台灣 18 點那次叫 eveningRun。
// 館訊挑「最近 3 天發布、還沒發過的」公告（發過的 id 記在 discordDigest/seen），18:17 以後才上線的更新隔天那則補上。
// 組字：shared/discord/out.js（dcDigestPick、dcDigestText）、shared/discord/evening.js（dcEveningText）。
// 寫進 discordOutbox/evening-日期（outboxPut 用 create，同壹天只會寫進壹次），discordOutboxSend 撿起來發。兩邊都沒東西就不發。
import { getFirestore } from "firebase-admin/firestore";
import { taipeiDay } from "../shared/core/logic.js";
import { OUT_NAMES_EMO } from "../shared/stock/text.js";
import { TW_IDS, US_IDS, usEarlyClose, usNyDay } from "../shared/stock/tw.js";
import { dcEveningText } from "../shared/discord/evening.js";
import { casFxaOn } from "../shared/stock/fxa_wallet.js";
import { DC_DIGEST_SITE, dcDigestPick, dcDigestText, dcSeenAdd, dcSeenStart } from "../shared/discord/out.js";
import { NOTICES, NOTICE_AREAS, noticeArea } from "../shared/game/notices.js";
import { TW_SYMBOLS } from "./tw.js";
import { US_SYMBOLS } from "./us.js";
import { outboxPut } from "../discord/out.js";

export const EVENING_HOUR = 18; // 台灣幾點那次發（:17）
export const DIGEST_MAX = 1000; // 合併時館訊那段最多幾個字（Discord 壹則 2000 字，傍晚行情約 800 字；12-07 重排後多了排版記號，test/discord/evening.test.cjs 會量合併後不超過 2000）
const NAMES = OUT_NAMES_EMO; // 名字前面有 emoji（11-28）
export const taipeiHour = ms => new Date(ms + 8 * 3600000).getUTCHours();

// 台股大盤（加權指數 t00）：證交所即時報價介面，抓不到就不寫那行。d 要是今天（休市日回的是上壹個交易日）
export async function fetchTaiex(nowMs, fetcher = fetch) {
  try {
    const r = await fetcher("https://mis.twse.com.tw/stock/api/getStockInfo.jsp?ex_ch=tse_t00.tw&json=1&delay=0&_=" + nowMs, { headers: { "User-Agent": "Mozilla/5.0", Referer: "https://mis.twse.com.tw/stock/fibest.jsp" }, signal: AbortSignal.timeout(8000) });
    const a = r.ok ? ((await r.json()).msgArray || [])[0] : null, px = a && +a.z, prev = a && +a.y;
    return a && a.d === taipeiDay(nowMs).split("-").join("") && px > 0 && prev > 0 ? { px, prev } : null;
  } catch (e) { return null; }
}
export function eveningText(tw, us, nowMs, twIdx, fxDoc) {
  const usDay = usNyDay(nowMs);
  return dcEveningText({ day: taipeiDay(nowMs), usDay, tw, us, twIdx, names: NAMES, twIds: TW_IDS, usIds: US_IDS, twSyms: TW_SYMBOLS, usSyms: US_SYMBOLS, early: usEarlyClose(usDay), fxDoc });
}
// 第一次（還沒有 seen）：11-28 以前發布的公告都當成發過（規則在 shared/discord/out.js 的 dcSeenStart）
// manualDoc：今天手動提早發的那則（discordOutbox/digest-日期，固定動作 digest-now 寫的 ids）。12-18 翊文「修掉」：手動發過的不要 18:17 再列一次。
//   digest-now 自己也會把 ids 記進 seen；這裡再看一次，是怕它寫 seen 那步沒成功
export function seenStart(seenDoc, manualDoc) {
  const base = dcSeenStart(NOTICES, seenDoc);
  return manualDoc && Array.isArray(manualDoc.ids) ? dcSeenAdd(base, manualDoc.ids) : base;
}
// 組那壹則：{ text, picked }；兩邊都沒有回 text ""
export function eveningPost(tw, us, seenIds, nowMs, twIdx, fxDoc) {
  const day = taipeiDay(nowMs), picked = dcDigestPick(NOTICES, day, seenIds);
  const digest = picked.length ? dcDigestText(NOTICES, day, noticeArea, NOTICE_AREAS, picked, DIGEST_MAX) : "";
  const market = eveningText(tw, us, nowMs, twIdx, fxDoc);
  const parts = [digest, market].filter(Boolean);
  return { text: parts.length ? parts.join("\n\n━━━━━━━━━━\n\n") + `\n\n🎟 入館：${DC_DIGEST_SITE}` : "", picked: picked.map(n => n.id) };
}
export async function eveningRun(nowMs = Date.now(), dbx) {
  const D = dbx || getFirestore(), day = taipeiDay(nowMs), seenRef = D.doc("discordDigest/seen");
  const [a, b, c, m, ix] = await Promise.all([D.doc("stocksTw/latest").get(), D.doc("stocksUs/latest").get(), seenRef.get(), D.doc(`discordOutbox/digest-${day}`).get(), fetchTaiex(nowMs)]);
  const seen = seenStart(c.exists ? c.data() : null, m.exists ? m.data() : null);
  const fxs = casFxaOn() ? await D.doc("stocksFx/latest").get() : null; // 美股改用美金：行情寫即時匯率
  const { text, picked } = eveningPost(a.exists ? a.data() : null, b.exists ? b.data() : null, seen, nowMs, ix, fxs && fxs.exists ? fxs.data() : null);
  if (!text) return `傍晚那則 ${day}：沒有新公告、兩邊也都沒開，不發`;
  const ok = await outboxPut({ id: `evening-${day}`, kind: "evening", text });
  if (ok) await seenRef.set({ ids: dcSeenAdd(seen, picked), at: nowMs, day });
  return `傍晚那則 ${day}：${ok ? `寫進去了（公告 ${picked.length} 則）` : "寫過了或寫不進去"}`;
}
