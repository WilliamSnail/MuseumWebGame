// 測試、模擬共用的載入器。
// shared/ 是 ES 模組（給瀏覽器和之後的伺服器用）。測試要「每一項都從頭載入一份全新的」，
// 所以這裡把 shared/ 的檔拿掉 import／export，照順序接成一段程式，放進 Node 的 vm 跑（跟第 3 版的測試一樣）。
// 模組之間的 import 對不對，另外由 test/esm_smoke.mjs 和 vite build 檢查。
const fs = require("fs"), path = require("path"), vm = require("vm");
require("../tools/dev/heavy.cjs").low(); // 測試、模擬都走這裡：設成低優先，有人要用電腦就先讓（12-22）

// 照依賴順序排：被 import 的檔在前面（shared/ 的 import 不繞圈，tools/check/check_imports.cjs 擋）。新增檔案時排在用到它的檔前面。
<<<<<<< HEAD
const ORDER = ["core/config.js", "game/lyrics.js", "game/quiet.js", "core/content.js", "core/systems_text.js", "cellar/board_text.js", "cellar/text.js", "story/holidays.js", "social/hatcraft.js", "core/need.js", "core/logic_base.js", "core/codex.js", "core/codex_themes.js", "story/state.js", "story/fetch.js", "cellar/items.js", "cellar/treat.js", "core/legacy.js", "story/events.js", "social/signin.js", "cellar/parcel.js", "social/caps.js", "core/shop.js", "story/themeshow.js", "story/pet_name.js", "story/choice.js", "story/vote.js", "cellar/crew.js", "core/systems.js", "cellar/hatbox.js", "cellar/foe_log.js", "cellar/pay.js", "npc/roster.js", "npc/core.js", "social/visitors.js", "npc/crowd_lines.js", "core/logic.js", "world/base.js", "npc/trip.js", "casino/book.js", "casino/cashflow.js", "bank/net_hist.js", "stock/trade_log.js", "casino/gdp.js", "casino/text.js", "stock/text.js", "world/roster.js", "world/markets.js", "world/events.js", "world/stat_view.js", "world/core.js", "npc/spend.js", "world/map_data.js", "world/map.js", "casino/core.js", "world/econ_events.js", "core/fresh.js", "core/guide.js", "game/notices_data.js", "game/notices.js", "social/gifts.js", "social/hatswap.js", "social/mailbox.js", "social/pass_sources.js", "social/party.js", "cellar/lock_text.js", "cellar/board_foes.js", "cellar/machine.js", "cellar/board.js", "cellar/board_ai.js", "cellar/scene_maps.js", "cellar/scene_pool.js", "cellar/scene.js", "cellar/board_party.js", "cellar/chatter.js", "cellar/scene_try.js", "cellar/chest.js", "coop/npc.js", "coop/trace.js", "casino/art_book.js", "casino/art.js", "casino/art_npc.js", "story/core.js", "cellar/scene_day.js", "cellar/ring_lock.js", "cellar/copper_door.js", "story/clues.js", "story/scenes.js", "game/admin.js", "casino/streak.js", "stock/credit.js", "stock/in_text.js", "stock/in.js", "stock/npc_hold.js", "casino/week.js", "social/npcrel.js", "npc/givers.js", "social/giver.js", "bank/loan.js", "casino/econ.js", "casino/econ_card.js", "casino/wallet.js", "casino/pass_view.js", "casino/side_bets.js", "casino/wheel.js", "casino/miscount.js", "casino/holdem_eval.js", "casino/holdem_npc.js", "casino/holdem_lines.js", "casino/npc_reply.js", "casino/holdem_say.js", "casino/holdem.js", "social/visit.js", "core/titles.js", "social/board.js", "casino/report_cards.js", "casino/report.js", "casino/ticket.js", "bank/bond.js", "casino/auction.js", "casino/npc.js", "casino/seat_ask.js", "casino/seat_yield.js", "casino/table.js", "casino/find.js", "casino/job.js", "stock/grp.js", "stock/core.js", "stock/tw.js", "stock/fx.js", "stock/fx_queue.js", "stock/fxa_text.js", "stock/fxa_wallet.js", "stock/fxa.js", "stock/fxa_us_text.js", "stock/fxa_us.js", "stock/fxa_mig.js", "stock/pack.js", "stock/out.js", "stock/daily.js", "bank/house_fund_text.js", "bank/house_fund.js", "bank/invest.js", "bank/debt.js", "bank/advisor.js", "bank/core.js", "casino/live.js", "social/mates.js", "core/orient.js", "discord/core.js", "discord/out.js", "discord/us_close.js", "discord/evening.js", "discord/play.js", "social/room_badges.js", "social/pass.js", "social/lostfound.js", "stock/lev_text.js", "stock/lev.js", "stock/fxm_text.js", "stock/fxm_wallet.js", "stock/fx_text.js", "stock/fx_trade.js", "stock/fxm_sweep.js", "stock/fxm.js", "stock/fxa_keep.js", "casino/copy_text.js", "casino/say.js", "casino/copy.js", "casino/fund.js", "casino/fund_nav.js", "casino/fund_lev.js", "casino/fund_holders.js", "casino/prospectus.js", "casino/risk_text.js", "casino/risk.js", "casino/planner_text.js", "casino/planner.js", "npc/coop.js", "npc/card.js", "story/headlines.js", "social/room_mood.js", "story/vote_text.js", "story/vote_screen.js"];
=======
const ORDER = ["core/config.js", "game/lyrics.js", "game/quiet.js", "core/content.js", "core/systems_text.js", "cellar/board_text.js", "cellar/text.js", "story/holidays.js", "social/hatcraft.js", "core/need.js", "core/logic_base.js", "core/codex.js", "core/codex_themes.js", "story/state.js", "story/fetch.js", "cellar/items.js", "cellar/treat.js", "core/legacy.js", "story/events.js", "social/signin.js", "cellar/parcel.js", "social/caps.js", "core/shop.js", "story/themeshow.js", "story/pet_name.js", "story/choice.js", "story/vote.js", "cellar/crew.js", "core/systems.js", "cellar/hatbox.js", "cellar/foe_log.js", "cellar/pay.js", "npc/roster.js", "npc/core.js", "social/visitors.js", "npc/crowd_lines.js", "core/logic.js", "world/base.js", "npc/trip.js", "casino/book.js", "casino/cashflow.js", "bank/net_hist.js", "stock/trade_log.js", "casino/gdp.js", "casino/text.js", "stock/text.js", "world/roster.js", "world/markets.js", "world/events.js", "world/stat_view.js", "world/core.js", "npc/spend.js", "world/map_data.js", "world/map.js", "casino/core.js", "world/econ_events.js", "core/fresh.js", "core/guide.js", "game/notices_data.js", "game/notices.js", "social/gifts.js", "social/hatswap.js", "social/mailbox.js", "social/pass_sources.js", "social/party.js", "cellar/lock_text.js", "cellar/board_foes.js", "cellar/machine.js", "cellar/board.js", "cellar/board_ai.js", "cellar/scene_maps.js", "cellar/scene_pool.js", "cellar/scene.js", "cellar/board_party.js", "cellar/scene_try.js", "cellar/chest.js", "coop/npc.js", "coop/trace.js", "casino/art_book.js", "casino/art.js", "casino/art_npc.js", "story/core.js", "cellar/scene_day.js", "cellar/ring_lock.js", "cellar/copper_door.js", "story/clues.js", "story/scenes.js", "game/admin.js", "casino/streak.js", "stock/credit.js", "stock/in_text.js", "stock/in.js", "stock/npc_hold.js", "casino/week.js", "social/npcrel.js", "npc/givers.js", "social/giver.js", "bank/loan.js", "casino/econ.js", "casino/econ_card.js", "casino/wallet.js", "casino/pass_view.js", "casino/side_bets.js", "casino/wheel.js", "casino/miscount.js", "casino/holdem_eval.js", "casino/holdem_npc.js", "casino/holdem_lines.js", "casino/npc_reply.js", "casino/holdem_say.js", "casino/holdem.js", "social/visit.js", "core/titles.js", "social/board.js", "casino/report_cards.js", "casino/report.js", "casino/ticket.js", "bank/bond.js", "casino/auction.js", "casino/npc.js", "casino/seat_ask.js", "casino/seat_yield.js", "casino/table.js", "casino/find.js", "casino/job.js", "stock/grp.js", "stock/core.js", "stock/tw.js", "stock/fx.js", "stock/fx_queue.js", "stock/fxa_text.js", "stock/fxa_wallet.js", "stock/fxa.js", "stock/fxa_us_text.js", "stock/fxa_us.js", "stock/fxa_mig.js", "stock/pack.js", "stock/out.js", "stock/daily.js", "bank/house_fund_text.js", "bank/house_fund.js", "bank/invest.js", "bank/debt.js", "bank/advisor.js", "bank/core.js", "casino/live.js", "social/mates.js", "core/orient.js", "discord/core.js", "discord/out.js", "discord/us_close.js", "discord/evening.js", "discord/play.js", "social/room_badges.js", "social/pass.js", "social/lostfound.js", "stock/lev_text.js", "stock/lev.js", "stock/fxm_text.js", "stock/fxm_wallet.js", "stock/fx_text.js", "stock/fx_trade.js", "stock/fxm_sweep.js", "stock/fxm.js", "stock/fxa_keep.js", "casino/copy_text.js", "casino/say.js", "casino/copy.js", "casino/fund.js", "casino/fund_nav.js", "casino/fund_lev.js", "casino/fund_holders.js", "casino/npc_fund.js", "casino/prospectus.js", "casino/risk_text.js", "casino/risk.js", "casino/planner_text.js", "casino/planner.js", "npc/coop.js", "npc/card.js", "story/headlines.js", "social/room_mood.js", "story/vote_text.js", "story/vote_screen.js"];
>>>>>>> origin/main
const DIR = path.join(__dirname, "..", "shared");

// notices_data.js 不進 git（公告壹則壹個檔，content/notices/*.json 組成）：沒有就先組出來。11-17：Discord 預約公告的排程沒先組，11-16 下午起每次都失敗
const read = f => { if (f === "game/notices_data.js" && !fs.existsSync(path.join(DIR, f))) require("../tools/content/notice/notices_build.cjs").write(); return fs.readFileSync(path.join(DIR, f), "utf8"); };
// 拿掉 import 那一行、拿掉「export * from」「export { … } from」這種再匯出（名字本來就在同一段程式裡）、拿掉行首的 export
const strip = src => src.replace(/^import\s[^\n]*;[ \t]*$/gm, "").replace(/^export\s+(?:\*|\{[^}]*\})\s*from\s*"[^"]*";?[ \t]*$/gm, "").replace(/^export\s+/gm, "");
// 每個檔匯出的名字（一行一個宣告）
const exportsOf = src => [...src.matchAll(/^export\s+(?:async\s+)?(?:function\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm)].map(m => m[1]);

function source() { require("../tools/content/notice/notices_build.cjs").write(); /* shared/game/notices_data.js 不進 git，先產生 */ return ORDER.map(f => strip(read(f))).join("\n;\n"); }
function names() { return [...new Set(ORDER.flatMap(f => exportsOf(read(f))))]; }

// 回傳一個物件：G.名字 讀到的永遠是 vm 裡現在的值（例如 setRng 之後的 RNG）
// 同一個程序裡每次 load 都要重組、重新編譯整份 shared/（約 1.3 秒），壹支測試有幾十項就慢了：組好的程式和編譯結果只做壹次，每次只換新的 vm 環境（資料都是全新的）
let compiled = null;
// 每次 load 還是要新建 vm 環境、跑壹遍整份程式（約 20 毫秒）。只讀數值、表格的測試在檔頭載入壹次就好；要改 NUM、要乾淨狀態的才每項重載。
// 12-21：劇情檢查的測試在產生假資料的小函式裡叫 load()，壹個檔叫了 4,816 次、多花快壹分鐘。測試檔（*.test.cjs）超過 LOAD_MAX 次就算沒過（npm test 會擋）
const LOAD_MAX = Number(process.env.LOAD_MAX) || 300;
let loads = 0;
const mainFile = (require.main && require.main.filename) || "";
if (/\.test\.cjs$/.test(mainFile)) process.on("exit", () => {
  if (process.env.LOAD_REPORT) console.log(`LOADS ${loads} ${path.relative(path.join(__dirname, ".."), mainFile)}`);
  if (loads > LOAD_MAX) { console.log(`FAIL load() 叫了 ${loads} 次，超過 ${LOAD_MAX}（每次約 20 毫秒）。只讀數值的測試在檔頭載入壹次就好（test/load_shared.cjs）`); process.exitCode = 1; }
});
function load(extra = {}) {
  loads++;
  const ctx = Object.assign({ console, Buffer, setTimeout, clearTimeout }, extra);
  vm.createContext(ctx);
  if (!compiled) {
    const getters = names().map(n => `get ${n}() { return ${n}; }`).join(",\n");
    compiled = new vm.Script(source() + `\n;globalThis.__G = {\n${getters}\n};`, { filename: "shared（接起來）.js" });
  }
  compiled.runInContext(ctx);
  if (!extra.__realMoney) legacyMoney(ctx.__G.NUM);
  return ctx.__G;
}

// 決定 0081（價格照台幣感覺調、餘額不動）：舊的測試都用「新玩家有 100 萬、最大注 1,000 萬」的量級寫的，
// 測試的重點是規則、不是數字，所以預設把這幾個「起點、上限」換回舊的量級。要看真正的新數字，load({ __realMoney: true })。
function legacyMoney(NUM) {
  const C = NUM.casino;
  C.startChips = 1000000; C.minBet = 100; C.maxBet = 10000000;
  Object.assign(C.loan, { limit: 1000000, min: 10000, quick: [100000, 300000, 500000], discord: 100000 });
  Object.assign(C.bank, { min: 10000, termMin: 100000, quick: [100000, 1000000, 5000000] });
  NUM.signin.weekChips = 15000000;
  C.gdp.foodAvg = 100000;
  C.govSweep.on = false; // 決定 0140：政府帳搬進公共機構、撥款給文化部，舊的測試預設關掉；gov_sweep.test.cjs 用 __realMoney 自己測
  C.bankSplit.on = false; // 決定 0130：佩佩銀行跟賭場分開，舊的測試（借款、館債、利息都由莊家出）預設關掉；要測的用 load({ __realMoney: true }) 或自己打開
}

module.exports = { load, ORDER, DIR, strip, exportsOf };
