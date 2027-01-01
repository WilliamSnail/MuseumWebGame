// 佩佩博物館 4 的入口：載入樣式和每個畫面的模組，最後才開館（boot.js）。
// 順序很重要：
//   1. 樣式照第 3 版的順序（後面的蓋前面的）。
//   2. 每個畫面檔載入時會把自己的房間登記進 SCREENS（ui_core.js），所以全部先載入。
//   3. boot.js 一載入就開館，所以放在最後，而且用動態 import，確保前面都準備好了。
// 開發時網址加 #畫面（例如 #lobby、#crate）會直接進那個畫面、放好假收藏（debug_boot.js，只有 npm run dev 才有）。
import "./error_report.js"; // 前端錯誤回報（決定 0125）：越早載入越好
import "../css/core/ui.css";
import "../css/fx/fx.css";
import "../css/core/theme.css";
import "../css/core/theme_skin.css";
import "../css/panels/board.css"; // 公佈欄、信箱、選單（11-08）
import "../css/panels/net.css"; // 登入、館友、我的帳號（多人版 M1，11-08）
import "../css/panels/visitors.css"; // 三個參觀者的位子、取名字（多人版 M1，11-08，決定 0018）
import "../css/core/title.css"; // 標題畫面的新外觀（11-11，拆開的素材組起來）
import "../css/panels/party.css"; // 邀請、隊伍、一起融合（多人版 M3，11-08）
import "../css/rooms/coop.css"; // 合作地下收藏庫（多人版 M4，11-09）
import "../css/panels/visit.css"; // 參觀館友的展廳、送佩佩（多人版 M2，11-09）
import "../css/rooms/funday.css"; // 趣味節日（決定 0044）
import "../css/panels/weekcard.css"; // 每週主打圖卡（決定 0286）
import "../css/panels/signin.css"; // 每日簽到、簽到日曆、節日的外觀（11-09，決定 0030）
import "../css/panels/story.css"; // 每週劇情：書架的頁籤、今日特展、本週異狀、每週劇情面板（11-09）
import "../css/panels/admin.css"; // 管理員介面（只看不改，決定 0033）
import "../css/panels/shop.css"; // 兌換所、上課、試煉房間（11-09，決定 0032）
import "../css/panels/themeshow.css"; // 主題展辦完：展期、三級、海報（11-09，決定 0035）
import "../css/panels/rank.css"; // 本週榜單（11-09，決定 0039）
import "../css/rooms/mates.css"; // 大廳導覽圖上的館友名牌（11-09）
import "../css/panels/events.css"; // 限時活動（決定 0041）
import "../css/rooms/casino/casino.css"; // Hamachi 賭場（決定 0040）
import "../css/rooms/casino/casino_bj.css"; // 賭場牌桌重新設計（11-21）：左邊直排遊戲欄、橢圓牌桌、圓籌碼（前綴 bj-）
import "../css/rooms/casino/seats.css"; // 多人牌桌的座位（12-23，同桌 21 點、德州；前綴 seats-）
import "../css/rooms/casino/blackjack_split.css"; // 21 點拆牌的兩手（決定 0305）
import "../css/rooms/casino/race.css"; // 佩佩賽跑（決定 0265，前綴 race-）
import "../css/rooms/casino/race_3d.css"; // 佩佩賽跑的立體跑道（12-26，前綴 r3-）
import "../css/rooms/casino/holdem.css"; // 德州的立體桌（12-23，接在 seats.css 後面；前綴 hd-）
import "../css/rooms/casino/holdem_open.css"; // 德州開著的桌（決定 0267，前綴 hdo-）
import "../css/rooms/casino/holdem_gift.css"; // 德州賭神版的開幕禮卡（前綴 hdg-）
import "../css/rooms/casino/holdem_reveal.css"; // 德州賭神版的顯影特效、立體搓牌、立體道具小圖（前綴 hdv、hdq；接在 holdem.css 後面）
import "../css/rooms/casino/holdem_tune.css"; // 德州賭神版的出場曲選曲列（決定 0274，前綴 hd-tune）
import "../css/rooms/casino/holdem_meta.css"; // 元宇宙眼鏡：小卡兩顆鈕、小助理、習慣卡、名牌發亮（12-28）
import "../css/rooms/casino/holdem_phone.css"; // 德州手機直拿：對手排上面一排、下面下注台（翊文 01-01 選的「乙」，前綴 hp-）
import "../css/rooms/casino/seat_ask.css"; // 旅客來問「可以坐嗎？」的小卡（決定 0241，前綴 sa-，接在 holdem.css 後面）
import "../css/rooms/casino/blackjack.css"; // 21 點的牌桌（12-23 整個重造，前綴 blackjack-）
import "../css/panels/tasks.css"; // 每日任務的畫面零件（11-20）
import "../css/rooms/casino/casino_side_phone.css"; // 手機的賭場：打開銀行、我的帳戶時蓋滿整個賭場（12-23）
import "../css/rooms/casino/casino_wait.css"; // 賭場在等的畫面：大標誌（12-23）
import "../css/rooms/casino/report.css"; // Yuga Bot 日報（12-24，前綴 rpt-）
import "../css/rooms/casino/econ.css"; // 拚經濟小遊戲（12-18，前綴 ec-）
import "../css/rooms/casino/diner.css"; // 餐車重新設計（11-20）
import "../css/panels/discord.css"; // 我的帳號裡的「綁定 Discord」（決定 0051）
import "../css/panels/today.css"; // 「今天」清單和導覽列的「今天」（11-10）
import "../css/panels/pass.css"; // 館友證和典藏冊（11-10，決定 0058）
import "../css/panels/pass_hats.css"; // 背包裡的帽布、帽扣、手上的帽子（12-24，決定 0231，panels/ui_pass_hats.js）
import "../css/rooms/hub.css"; // 大廳的總覽（11-10，決定 0061）
import "../css/rooms/lobby.css";
import "../css/rooms/cellar_lock.css";
import "../css/rooms/crate.css"; // 地下重造：材質、場景、結果的卡（決定 0207）
import "../css/rooms/crate_home.css"; // 木箱頁、找誰一起下去
import "../css/rooms/crate_wall.css"; // 入口牆上掛的：標題、卷軸、異狀、第壹次的獎勵
import "../css/rooms/crate_pick.css"; // 選隊員
import "../css/rooms/crate_hat.css"; // 地下的隊員掛吊牌（決定 0231，還沒打開）
import "../css/rooms/crate_gift.css"; // 壹起下去的活動送的東西（決定 0236）
import "../css/rooms/crate_parcel.css"; // 寶箱箱底的布包
import "../css/rooms/crate_hp.css"; // 地下的體力、理智
import "../css/rooms/crate_walk.css"; // 走進房間的那壹段
import "../css/rooms/crate_room.css"; // 劇情的房間、試煉的卡片
import "../css/rooms/lobby_layer.css"; // 大廳細光、圖鈕、疊圖
import "../css/rooms/cellar.css"; // 地下室改版（11-11） // 新的大廳（決定 0066）
import "../css/rooms/gallery.css";
import "../css/rooms/libset.css"; // 圖庫、設定重做（11-14，ui_rooms_collect.js）
import "../css/rooms/workshop.css"; // 手作坊（12-23 重排，rooms/workshop/）
import "../css/rooms/workshop_hat.css"; // 手作坊（12-23 重排，rooms/workshop/）
import "../css/rooms/workshop_stock.css"; // 手作坊的帽子庫存（決定 0231，還沒打開）
import "../css/rooms/pillow.css"; // 抱枕工作台重做（11-14，ui_rooms_collect.js）
import "../css/rooms/origin.css"; // 圖書館（12-22 重排，rooms/origin/ui_origin.js）
import "../css/rooms/office.css"; // 館長室重做（11-14，ui_rooms_play.js） // 畫廊重做（11-14，ui_story.js、ui_art.js）
import "../css/fx/mood.css"; // 房間效果（11-15，ui_mood.js）
import "../css/core/stat.css"; // 公用數值元件（11-15，ui_stat.js）
import "../css/rooms/bank/bank.css"; // Yuga Bot 銀行廳（11-13，ui_bank.js）
import "../css/rooms/bank/bank_fx.css"; // 外匯（決定 0171，rooms/bank/bank_fx.js）
import "../css/rooms/bank/bank_fund_say.css"; // 基金的「經理人的話」（12-07，rooms/bank/bank_fund_say.js）
import "../css/rooms/bank/bank_planner.css"; // 理財專員阿利（12-06，rooms/bank/bank_planner.js）
import "../css/rooms/bank/bank_copy.css"; // 跟單（決定 0169，rooms/bank/bank_copy.js）
import "../css/rooms/bank/bank_fundpage.css"; // 基金頁籤（12-22，rooms/bank/bank_fundpage.js）
import "../css/rooms/bank/bank_save.css";
import "../css/rooms/bank/bank_cash.css";
import "../css/rooms/bank/bank_stockdesk.css";
import "../css/rooms/bank/bank_stockcard.css"; // 個股卡在寬的電腦怎麼排（12-24）
import "../css/rooms/bank/bank_nav.css"; // 銀行電腦版的側欄排法（12-10）
import "../css/rooms/bank/bank_home.css"; // 投資首頁（12-20，rooms/bank/bank_home.js）；要在 bank_nav、bank_lead 之後（手機的列數蓋掉它們）
import "../css/rooms/bank/bank_home_phone.css"; // 投資首頁的手機版（12-22，rooms/bank/bank_home_phone.js）；要在 bank_home 之後
import "../css/rooms/bank/bank_lead.css"; // 切到帶單帳戶（rooms/bank/bank_lead.js）
import "../css/rooms/bank/bank_hold.css"; // 槓桿留倉（rooms/bank/bank_hold.js）
import "../css/rooms/bank/bank_fxa.css"; // 外資帳戶（rooms/bank/bank_fxa.js）
import "../css/rooms/bank/bank_fxm.css"; // 外匯保證金帳戶（rooms/bank/bank_fxm.js）
import "../css/rooms/bank/bank_mark.css"; // 標誌和金屬卡面（12-24，rooms/bank/bank_mark.js）；要在 bank_home、bank_save 之後
import "../css/rooms/bank/bank_mini.css"; // 小銀行：賭場、同桌、德州、畫廊拍賣共用的那壹塊（12-24，bankBar）；用到 bank_mark 的卡面，要在它後面
import "../css/core/onescreen.css"; // 介面重塑：每個廳壹個畫面（11-13，docs/規劃/介面/介面整合規劃.md 第六步）。零件在 public/ui2
import "../css/rooms/commission.css"; // 委託單和側欄照大小換排法（12-24）；要在 onescreen 之後
import "../css/core/pickgrid.css"; // 挑收藏的大格子（12-23，core/ui_pickgrid.js）
import "../css/core/hat.css"; // 帽子的共用零件：吊牌、修好、換帽子（12-24，core/ui_hat.js）
import "../css/core/swap.css"; // 畫面交換的動畫（12-24，core/ui_swap.js）
import "../css/core/foil.css"; // 閃卡（12-24，core/ui_foil.js）；要在 onescreen 之後
import "../css/rooms/codex.css"; // 圖鑑室照大小換排法（12-24）；要在 onescreen、foil 之後
import "../css/rooms/codex_wall.css"; // 圖鑑的牆：壹種長相壹格（12-24，字首 cxw-）；要在 codex.css 之後
import "../css/rooms/gallery_book.css"; // 館藏名冊（rooms/gallery/gallery_book.js）
import "../css/rooms/gallery_wall.css"; import "../css/rooms/gallery_bid.css"; import "../css/rooms/gallery_plate.css"; // 畫廊的看板和牆（12-23，rooms/gallery/）
import "../css/rooms/hall.css"; // 展廳（12-23，rooms/hall/）
import "../css/rooms/map.css"; // 館外地圖（11-16，ui_map.js）
import "../css/panels/npccard.css"; // 旅客卡（11-16，ui_npc_card.js）
import "../css/rooms/hallnow.css"; // 展廳現在、評價（11-14，ui_hallnow.js）
import "../css/core/tabx.css"; // 頁籤牌子六種材質（11-14，docs/素材/頁籤牌子素材.md）
import "../css/panels/scene.css"; // 幕（12-18，ui_scene.js）
import "../css/panels/walk.css"; // 黑白格小房間（ui_walk.js）
import "../css/panels/walk_after.css"; // 小房間推開以後（walk_after.js）
import "../css/panels/lookup.css"; // 抬頭（ui_lookup.js）
import "../css/panels/vote.css"; // 全館投票（11-28，ui_vote.js）：要放在 lobby2、today、pass、board 後面
import "../css/core/under_frame.css"; // 圖還沒載完，框裡先有底色（12-25）。要放在各廳的樣式後面
import "../css/core/landscape.css"; // 手機橫拿的版面和直拿的提示（決定 0043）。要蓋掉排在它前面的樣式

import "./art.js";
import "../fx/fx.js";
import "./ui_core.js";
import "../rooms/ui_rooms_main.js";
import "../rooms/ui_rooms_collect.js";
import "../rooms/ui_rooms_play.js";
import "../rooms/bank/ui_bank.js"; // Yuga Bot 銀行廳（11-13）：先用示範資料，伺服器的 bankHall 接上後換掉
import "../rooms/ui_curio.js";
import "../rooms/ui_odd.js";
import "../panels/ui_board.js"; // 公佈欄、信箱（11-08）
import "../panels/ui_login.js"; // 登入、存檔放伺服器、館友（多人版 M1，11-08）
import "../rooms/ui_visit.js"; // 參觀館友的展廳、送佩佩、伺服器的信（多人版 M2，11-09）。放在 ui_party 前面：館友小卡上的按鈕照載入的順序
import "../panels/ui_party.js"; // 邀請、隊伍、一起融合（多人版 M3，11-08）
import "../rooms/ui_trace.js"; // 留下痕跡（留言牌、影子、幽影，11-09）
import "../rooms/ui_coop.js"; // 舊的合作地下留下來的：看以前的探險報告、館友小卡的「邀請壹起打地下收藏庫」
import "../panels/ui_hat_news.js"; // 帽子打開那天的說明卡（12-24，決定 0231）
import "../panels/ui_weekcard.js"; // 每週主打圖卡和大廳小牌（決定 0286）
import "../panels/ui_signin.js"; // 每日簽到、簽到日曆、節日特展（11-09，決定 0030）
import "../panels/ui_scene.js"; // 幕（12-18）：規則在 shared/story/scenes.js；ui_story 叫它
import "../panels/ui_walk.js"; // 黑白格小房間（三步）
import "../panels/ui_story.js"; // 每週劇情（11-09）：內容在 content/weeks/，規則在 shared/story/core.js
import "../panels/ui_vote.js"; // 全館投票（決定 0166）：伺服器在 functions/story/vote.js；要放在 ui_story 後面、大廳前面
import "../panels/ui_admin.js"; // 管理員介面（只看不改，決定 0033）：資料從 functions/game/admin.js 來
import "../rooms/cellar/lock_ui.js";
import "../rooms/cellar/crate_entry.js"; // 新的地下收藏庫（決定 0207，12-22 打開）的入口：畫面進去才下載
import "../rooms/lobby/lobby_traces.js"; // 大廳導覽圖上有幾天才有的小東西
import "../rooms/lobby/lobby_pet.js"; // 大廳門口打字的畫面
import "../rooms/lobby/lobby_layer.js"; // 大廳導覽圖上的細光、圖鈕、疊圖
import "../panels/ui_shop.js"; // 兌換所、委託櫃台的上課、地下的試煉房間（11-09，決定 0032）：規則在 shared/core/shop.js
import "../panels/ui_themeshow.js"; // 主題展辦完（11-09，決定 0035）：規則在 shared/story/themeshow.js
import "../panels/ui_board_rank.js"; // 本週榜單（11-09，決定 0039）：規則在 shared/social/board.js，資料是 tools/content/discord/weekly_board.cjs 每週寫的。跟公佈欄 ui_board.js 不一樣
import "../panels/ui_mates.js"; // 大廳導覽圖上的館友在哪間房（11-09）：規則在 shared/social/mates.js
import "../panels/ui_pass.js"; // 館友證和典藏冊（11-10，決定 0058，整合的第 2 步）：規則在 shared/social/pass.js；要放在 ui_login、ui_signin、ui_story 後面
import "../rooms/ui_hub.js"; // 大廳的總覽（11-10，決定 0061）：要放在 ui_signin、ui_story、ui_pass 後面；ui_today 它自己會 import
import "../panels/ui_caps.js"; // 九頂鴨舌帽：什麼時候給、拿到的卡片（決定 0223）：規則在 shared/social/caps.js
import "../panels/ui_today.js"; // 「今天」清單（11-10，整合的第 1 步）：簽到、劇情、任務、信箱、賭場剩幾次排在壹張，每項有「前往」
import "../panels/ui_events.js"; // 限時活動（決定 0041）：大廳的一條、合作和試煉的標籤；規則在 shared/story/events.js
import "../rooms/casino/ui_casino_slot.js"; // 大禮包的拉霸機（11-09）
import "../panels/ui_giver_log.js"; // 圖書館的「交談紀錄」（11-21）
import "../panels/ui_giver_pair.js"; // 串門子：兩位交代人同框（11-22）
import "../panels/ui_giver_note.js"; // 交代人在自己待的地方說今天交代的那句（11-21）：要放在 ui_story.js、ui_tasks.js 後面
import "../fx/ui_sanfx.js"; // 理智 55 以下逐漸多的怪事（11-22）
import "../fx/ui_lyrics.js"; // 深夜大廳歌曲的字幕（11-21）
import "../rooms/casino/ui_casino_live.js"; // 實況和斗內：聽 casinoLive、跳感謝、大廳的「正在實況」（決定 0053）
import "../rooms/casino/ui_casino.js";
import "../rooms/casino/holdem_tune.js"; // 德州賭神版的出場曲（決定 0274）
import "../rooms/casino/ui_casino_holdem.js"; // 德州撲克 2 人桌（決定 0150）；牌桌切換欄的順序就是這幾行的順序：21 點、德州、賽馬、轉盤（翊文 12-26）
import "../rooms/casino/ui_casino_race.js"; // 賽馬（程式裡叫 race，決定 0265；NUM.casino.race.on 沒開以前不出現）
import "../rooms/casino/ui_casino_wheel.js"; // 佩佩轉盤（決定 0150，牌桌頁籤的遊戲；要放在 ui_casino.js 後面）
import "../rooms/casino/ui_casino_diner.js"; // 餐車（12-25 重新設計；要放在 ui_casino.js 後面）
import "../rooms/casino/ui_casino_econ.js"; // 拚經濟小遊戲「追加預算」（決定 0200；要放在 ui_casino.js 後面）
import "../rooms/casino/ui_casino_miscount.js"; // 差壹畫（決定 0150） // Hamachi 賭場（決定 0040）：規則在 shared/casino/，伺服器在 functions/casino/core.js
import "./ui_orient.js"; // 手機直拿時請玩家轉橫、橫拿的版面在 css/core/landscape.css（決定 0043）
import "../panels/ui_discord.js"; // 我的帳號裡的「綁定 Discord」（決定 0051）：伺服器在 functions/discord/link.js，規則在 shared/discord/core.js
import "../panels/ui_npc_chat.js"; // 旅客的聊聊（決定 0262）
import "../panels/ui_npc_card.js";
import "../rooms/ui_map.js"; // 圖書館的「地圖」頁籤（11-16）；放在旅客卡後面（用 npcName） // 旅客卡（11-16）：點旅客名字看狀況；放在用到的檔前面
import "../rooms/ui_hallnow.js";
import "../rooms/workshop/workshop_ui.js"; // 手作坊（12-23 重排）：選零件
import "../rooms/workshop/workshop_reveal.js"; // 擲骰和揭曉（手作坊、融合室都用）
import "../rooms/gallery/gallery_ui.js"; // 畫廊（12-23 重排）：要放在 ui_rooms_main、ui_story、ui_art 後面
import "../rooms/hall/hall_ui.js"; // 展廳（12-23 重排）：常設展、本週特展、館友的展廳；要放在 ui_visit、ui_art、ui_themeshow 後面
import "../rooms/origin/ui_origin.js"; // 圖書館（12-22 重排，決定 0212）：要放在 ui_story、ui_themeshow、ui_map 後面
import "../rooms/ui_roomnow.js"; // 每個房間的「這裡現在 N 人」（11-16）；要在 ui_hallnow、ui_npc_card 後面 // 展廳現在幾人、NPC 的即時評價（11-14，伺服器 PR 418）
import "../panels/ui_pepename.js"; // 替佩佩取名（決定 0133）
import "../css/panels/pepename.css";
import "../rooms/ui_pool.js"; // 館門口的池子（決定 0132）：要放在 ui_lobby 前面（大廳畫導覽圖時會叫它）
import "../css/rooms/pool.css";
import "../rooms/ui_lobby.js"; // 新的大廳（決定 0066）：要放在 ui_today、ui_events、ui_casino_live 後面；回滾改 NUM.ui.newLobby
import "../rooms/ui_work.js"; // 欠款送參觀者去地下工作（決定 0064 第二部分）：規則在 shared/casino/wallet.js 的 casWork*；要放在 ui_login、ui_rooms_main 後面
import "../panels/ui_lost.js"; // 招領：地下遇到別的館友以前理智歸零的參觀者（翊文 11-13，shared/social/lostfound.js）
import "../rooms/casino/ui_casino_table.js"; // 賭場的館友同桌（第二階段）：伺服器在 functions/casino/table.js；放在 ui_party 後面（PARTY_HOOKS）

import "./ui_scrollhint.js"; // 「往下滑還有」的提示（11-16）
import "../css/core/scrollhint.css";
import "../css/fx/sanfx.css"; // 理智低時畫廊、展廳、大廳的怪事（11-22，ui_sanfx.js）
import "../css/rooms/lobby_pet.css"; // 大廳門口打字的畫面
import "../css/rooms/lobby_phone.css"; // 大廳手機直拿的版面（12-22）；要在 lobby、hallnow、vote 之後
import "../css/core/room_head_phone.css"; // 手機每個廳的標題列壹排（12-24）；要在 fusion_phone 前面
import "../css/core/onescreen_flow.css"; // 直拿手機的長清單整頁捲、標題列捲走（12-24）；要在 onescreen、room_head_phone 和各廳的樣式後面
import "../css/rooms/fusion.css"; // 融合室電腦版：說明和融合鈕分開放（12-24）；要在 onescreen 後面
import "../css/rooms/fusion_phone.css"; // 融合室手機直拿（12-23）
import "../css/core/status_bar.css"; // 底部狀態列電腦版：左右對稱的儀表（12-23）
import "../css/core/status_bar_phone.css"; // 底部狀態列手機版（12-23）：同壹座儀表，展開後看全部
import "../css/core/short_window.css"; // 窄的、矮的電腦視窗（12-23）：狀態列壹排、矮的時候怎麼收。要放在最後
import "./ui_update.js"; // 有新版本的提示（11-10）：還開著的舊網頁跳「館裡更新了」；判斷在 shared/game/notices.js

const debugScreen = import.meta.env.DEV && location.hash.length > 1;
if (debugScreen) window.__PM_NODOOR__ = true; // 開發時直接進畫面，不放開館布幕

if (import.meta.env.DEV) import("./qa_hooks.js"); // 實測用的 window.__qa（11-21）：正式打包不會載入
import("./boot.js").then(() => {
  if (debugScreen) import("./debug_boot.js");
});
