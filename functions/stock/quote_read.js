// 賭場結算前讀台股、美股行情。讀失敗（undefined，跟「還沒有這份」的 null 不同）就馬上再讀一次；還是讀不到回 null，呼叫的人整個動作不做
export async function bothQuotes(stocksTw, stocksUs) {
  let tw = await stocksTw(), us = await stocksUs();
  if (tw === undefined) tw = await stocksTw(true);
  if (us === undefined) us = await stocksUs(true);
  return tw === undefined || us === undefined ? null : { tw, us };
}
// 一份行情的讀取加快取。讀失敗：fresh 毫秒內讀到過的還能用；失敗以後 wait 毫秒內不再讀（again 例外）
export function quoteCache(read, { ttl, fresh = 60000, wait = 8000, name, now = () => Date.now() }) {
  let cache = null, at = 0, failAt = 0;
  return async again => {
    const t = now(), old = () => (cache && t - at < fresh ? cache : undefined);
    if (cache && t - at < ttl) return cache;
    if (!again && failAt && t - failAt < wait) return old();
    try { cache = await read(); at = t; failAt = 0; }
    catch (e) { failAt = t; console.warn(name + " 讀不到", e && e.message); return old(); }
    return cache;
  };
}
