// 開發用：信箱裡有信的樣子（?mock&mail=1#lobby）。句子用真的規則寫，編號跟伺服器寄的壹樣（casAucMailId），四種都放
import { CAS_AUC, casAucMails, casAucOutLine } from "../../../../shared/casino/auction.js";
import { CAS_ADVISOR } from "../../../../shared/bank/advisor.js";
import { gsLetter } from "../../../../shared/stock/grp.js";
import { todayStr } from "../../../../shared/core/logic.js";

export function mailMock() {
  const day = todayStr(), a = { id: "h~demo", title: "測試：很長很長的壹幅畫的名字", top: { u: "x", name: "名字很長的館友", amt: 12340000 } }, one = (kind, lot, line, title) => casAucMails(lot.id, lot, { me: [line] }, day, 30, title, kind).map(x => x.mail);
  const fill = line => line.replace("{title}", () => a.title).replace("{who}", () => a.top.name).replace("{n}", () => "1234 萬").replace("{left}", () => "58");
  const plain = (id, from, title, note) => ({ id, from, title, note, gift: { insp: 0, mood: 0, pepe: null }, sent: day, expire: one("done", a, "x")[0].expire, claimed: false });
  const gs = gsLetter({ gs: { box: [{ no: 1, day, kind: "split", id: "g-arts", n: 40, after: 200, k: 5 }, { no: 2, day, kind: "bonus", id: "g-daily", n: 100, after: 105 }, { no: 3, day, kind: "div", id: "g-daily", got: 52 }] } }, day, 30).mail; // 集團股通知（分割、配股、股息合成一封）
  return { mail: [gs, ...one("out", a, casAucOutLine(a), CAS_AUC.outTitle), ...one("sell", a, fill(CAS_AUC.sellMore), CAS_AUC.sellTitle), ...one("soon", a, fill(CAS_AUC.soonLine), CAS_AUC.soonTitle), ...one("done", { id: "p~demo", title: "測試：賣掉的" }, CAS_AUC.unsoldLine.replace("{title}", () => "測試：賣掉的")), plain("advisor-first", CAS_ADVISOR.name, CAS_ADVISOR.mailTitle, "（測試用的信）")], guests: null, calls: [], today: day };
}
