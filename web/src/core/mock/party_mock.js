// 開發用：不用登入就看得到「壹起融合」的框（#fusion2:party）。隊伍放在這個分頁裡，按鈕照真的規則（shared/social/party.js）改，不連伺服器
import { fixParty, partyNoHat, partyPick, partyReady } from "../../../../shared/social/party.js";
import { pepeKey } from "../../../../shared/core/logic.js";
import { NET } from "../net_firebase.js";
import { openParty } from "../../panels/ui_party.js";

export function mockParty(myKey) {
  const other = pepeKey({ 稀有度: "稀有", 心情: "傷心", 顏色: "藍", 帽子: "巫師帽", 姿勢: "站著" });
  const p = fixParty({ kind: "fusion", phase: "lobby", leader: "me", at: Date.now(), members: { me: { nick: "我", pick: [myKey], ready: false, at: 1 }, you: { nick: "小花", pick: [other], ready: true, at: 2 } } });
  let tell = () => {};
  Object.defineProperty(NET, "me", { value: { id: "me" }, configurable: true }); NET.flush = async () => {};
  NET.watch = (path, cb) => { tell = () => cb(JSON.parse(JSON.stringify(p))); tell(); return () => {}; };
  NET.call = async (name, a) => {
    const r = a.act === "pick" ? partyPick(p, "me", a.keys) : a.act === "ready" ? partyReady(p, "me", a.ready) : a.act === "nohat" ? partyNoHat(p, "me", a.on) : { ok: true };
    if (!r.ok) throw new Error(r.reason);
    tell(); return r;
  };
  openParty("mock");
}
