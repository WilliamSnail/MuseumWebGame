// 開發用：館友名單和本週榜單有人的樣子（?mock&people=1#lobby）。名字都寫到最長 12 個字，數字寫到上限，看得出會不會擠壞
import { BOARD_DEFS } from "../../../../shared/social/board.js";
import { CAS_ACH } from "../../../../shared/casino/text.js";
import { NUM } from "../../../../shared/core/config.js";
import { addDays, nowMs, todayStr } from "../../../../shared/core/logic_base.js";
import { weekMonday } from "../../../../shared/story/core.js";

const NICKS = ["名字寫滿十二個字的館友甲", "ABCDEFGHIJKL", "小花", "很會推怪物的那壹位館友", "阿土"];
const TITLE = [...CAS_ACH].sort((a, b) => b.name.length - a.name.length)[0];
export function peopleMock(me) {
  const ago = min => new Date(nowMs() - min * 60000).toISOString(), title = { id: TITLE.id, name: TITLE.name };
  const one = (i, status, room, min) => ({ id: "mock-p" + i, nick: NICKS[i], status, room, lastSeen: ago(min), me: false, title: i % 2 ? null : title });
  return [{ id: me.id, nick: me.nick, status: "online", room: "lobby", lastSeen: ago(0), me: true, title }, one(0, "online", "crate", 0), one(1, "online", "casino", 1), one(2, "away", "gallery", 20), one(3, "offline", "", 180), one(4, "offline", "", 60 * 24 * 40)];
}
// 每個榜三名，第二名同分兩個人；全勤那種寫全部的人。榜的清單讀規則那份，以後加榜會自己跟著有
export function boardMock() {
  const from = addDays(weekMonday(todayStr()), -7), rows = d => (d.all ? NICKS.map(nick => ({ rank: 1, nick, value: 7, title: TITLE.name })) : [[1, 0], [2, 1], [2, 3], [3, 2]].map(([rank, i]) => ({ rank, nick: NICKS[i], value: Math.floor((d.chips ? NUM.board.chipCap : 90) / rank), title: i % 2 ? "" : TITLE.name })));
  return { v: 1, week: "測試的週", from, to: addDays(from, 6), first: false, casFirst: false, empty: false, boards: BOARD_DEFS.map(d => ({ id: d.id, title: d.title, rows: rows(d) })), tips: ["測試用的建議：這壹句寫得長壹點，看手機上會不會換行換得很奇怪。"], nudges: [{ nick: NICKS[0], text: "差壹點就上榜了，再走壹層就到" }] };
}
