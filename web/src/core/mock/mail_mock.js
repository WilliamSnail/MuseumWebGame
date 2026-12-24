// 開發用：信箱裡有信的樣子（?mock&mail=1#lobby）。句子用真的規則寫，編號跟 functions/casino/art.js 寄的一樣
import { CAS_AUC, casAucMails, casAucOutLine } from "../../../../shared/casino/auction.js";
import { CAS_ADVISOR } from "../../../../shared/bank/advisor.js";
import { todayStr } from "../../../../shared/core/logic.js";

export function mailMock() {
  const day = todayStr(), a = { id: "h~demo", title: "測試：很長很長的壹幅畫的名字", top: { u: "x", name: "名字很長的館友", amt: 12340000 } }, one = (id, lot, line, title) => casAucMails(lot.id, lot, { me: [line] }, day, 30, title).map(x => Object.assign(x.mail, { id }));
  const plain = (id, from, title, note) => ({ id, from, title, note, gift: { insp: 0, mood: 0, pepe: null }, sent: day, expire: one("x", a, "x")[0].expire, claimed: false });
  return { mail: [...one("aucx-h_demo", a, casAucOutLine(a), CAS_AUC.outTitle), ...one("auc-p_demo", { id: "p~demo", title: "測試：賣掉的" }, CAS_AUC.unsoldLine.replace("{title}", () => "測試：賣掉的")), plain("advisor-first", CAS_ADVISOR.name, CAS_ADVISOR.mailTitle, "（測試用的信）")], guests: null, calls: [], today: day };
}
