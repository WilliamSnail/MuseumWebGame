// ================================================================
//  合作地下留下來的兩樣：掛在展廳的探險報告（以前走出來的，新的地下不產生）、館友小卡的「邀請壹起打地下收藏庫」。
//  舊的合作地下畫面 12-23 收掉了（決定見 docs/決定）；伺服器和規則（functions/coop/core.js、shared/coop/）沒動。
// ================================================================
import { isFree } from "../../../shared/core/logic.js";
import { ADDONS, FRIEND_ACTIONS, P } from "../core/ui_core.js"; import { h } from "../core/ui_dom.js";
import { sendInvite } from "../panels/ui_party.js";

const canPlay = () => !!P && !isFree(P);
// ---------- 探險報告（機制 9） ----------
export function reportSheet(rep) {
  return h("article", { class: "cx-report" },
    h("div", { class: "cx-rep-head" }, h("b", null, rep.title), h("span", null, `${rep.date || ""}${rep.floors && rep.floors.length ? `・B${rep.floors.join("、B")}` : ""}`)),
    h("div", { class: "cx-rep-mem" }, (rep.members || []).map(m => h("span", { class: (m.ghost ? "ghost" : "") + (m.guard ? " guard" : "") }, h("b", null, m.name), m.guard ? " 留守" : ` 理智 ${m.san0} → ${m.san1}`, m.insp ? `，靈感 +${m.insp}` : ""))),
    h("ul", { class: "cx-rep-lines" }, (rep.lines || []).map(l => h("li", { class: "k-" + l.k }, l.t))));
}
// 掛在展廳牆上的那壹份（rooms/hall/hall_ui.js）；沒有就是 null
ADDONS.hallReport = () => (P && P.hallReport && (P.coopReports || []).find(r => r.id === P.hallReport)) || null;
ADDONS.reportSheet = reportSheet; // 參觀館友的展廳也看得到（ui_visit.js）
FRIEND_ACTIONS.push({ id: "cellar", label: "邀請壹起打地下收藏庫", show: p => p.status !== "offline" && canPlay(), run: p => sendInvite(p, "board") });
