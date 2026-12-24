// ================================================================
//  內容裡放玩家自己打的一個短字（規格 .claude/交接/12-22_取名_規格.md；路線圖「每日內容可以放玩家自己打的一個短字」）
//  存檔：P.petName（字串，空的＝還沒打）。只有自己看得到：不進館友證、Discord、館史、別人的畫面。打了就不能改
//  寫法：每日檔、週檔的句子裡寫 {petName}。沒打的人看到 PET_NONE（不自動幫他打、不給預設名）
//    兩種人要看不壹樣的句子：{ "text": "沒打的人看到的", "byChoice": { "from": "petName", "named": "打了的人看到的 {petName}" } }
//  做法：讀進來的時候記號就換成 PET_NONE（choice.js 的 choiceFlat），只有自己看的畫面顯示時才換成真的字（pickText）。所以漏接的地方只會看到 PET_NONE，不會露出來
//  哪天開始、按鈕上的字：寫在那天的每日檔 petName 欄（格式 content/README.md「玩家自己打的字」），之後壹直都能打；程式裡不寫日期
//  純函式。檢查在 tools/content/day/choice_check.cjs
// ================================================================
export const PET_MARK = "{petName}";
export const PET_FROM = "petName"; // byChoice 的 from
export const PET_NAMED = "named"; // byChoice 的選項：打了的人
export const PET_NONE = "你的那隻";
export const PET_MAX = 6;
// 畫面上每個人都壹樣的字（按鈕、小字、打完的句子在每日檔）
export const PET_UI = { once: "寫上去就不能改。", will: "會寫成「{t}」", empty: "還沒寫字。", long: `最多 ${PET_MAX} 個字。`, close: "關掉", sign: "門口的牌子" };
export const petNameOf = P => (P && typeof P.petName === "string" ? P.petName : "");
export const petFill = (text, name) => (typeof text === "string" && text.includes(PET_MARK) ? text.split(PET_MARK).join(name || PET_NONE) : text);
// 玩家打的字：換行、控制字元、看不見的字、改排字方向的字、大括號（跟內容的記號撞）拿掉，前後空白去掉。回傳 { ok, name, reason }；reason：empty 空的（全是空白也算）、long 太長
export function petNameCheck(raw) {
  const name = String(raw === undefined || raw === null ? "" : raw).replace(/[\p{Cc}\p{Zl}\p{Zp}\u00ad\u115f\u1160\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\u2800\u3164\ufeff\uffa0{}]/gu, "").replace(/\s+/gu, " ").trim();
  if (!/[\p{L}\p{N}\p{P}\p{S}]/u.test(name)) return { ok: false, name: "", reason: "empty" };
  return [...name].length > PET_MAX ? { ok: false, name, reason: "long" } : { ok: true, name, reason: "" };
}
// 打上去：只有壹次。回傳 { ok, name, reason }；reason 多壹種 done 已經打過了
export function petNameSet(P, raw) {
  if (!P || typeof P !== "object") return { ok: false, name: "", reason: "empty" };
  if (petNameOf(P)) return { ok: false, name: petNameOf(P), reason: "done" };
  const r = petNameCheck(raw); if (r.ok) P.petName = r.name;
  return r;
}
// 今天能不能打：最早那壹份寫了 petName 欄的每日檔，日期到了就壹直都在。回傳那壹欄加 date；還沒到、沒有內容是 null
export function petNameOpen(lib, today) {
  const weeks = (lib && lib.weeks) || {}; let best = null;
  for (const w of Object.keys(weeks)) for (const d of Object.values(weeks[w].days || {})) {
    if (d && d.petName && typeof d.petName === "object" && typeof d.date === "string" && d.date <= today && (!best || d.date < best.date)) best = Object.assign({}, d.petName, { date: d.date });
  }
  return best;
}
