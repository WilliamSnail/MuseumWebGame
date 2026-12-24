# shared：遊戲規則（純函式）

網頁和伺服器（`functions/`）共用的規則。不碰 DOM、不碰 localStorage；亂數用 `RNG()`、時間用 `todayStr()`、`nowMs()`（npm test 會擋）。詳細在 `docs/規則/架構.md` 第 2、4 節。

| 資料夾 | 放什麼 |
|---|---|
| `core/` | 設定和數字（`config.js` 的 `NUM`）、文字（`content.js`、`systems_text.js`）、核心規則（`logic.js`、`systems.js`、`logic_base.js`） |
| `story/` | 每週劇情、讀懂、主題展、投票 |
| `social/` | 館友互動、館友證、簽到、送禮 |
| `casino/` | 賭場和莊家（21 點、牌桌、錢包、餐車、帳本、GDP、拍賣、畫） |
| `bank/` | 銀行：活存定存（core）、館債（bond）、跟 Yuga 借錢和分期、欠款去地下工作、文化部資助（loan）、賣股還債（debt）、還款專員（advisor）、館方投資海外（invest） |
| `stock/` | 股票和外匯：館外股（out）、館內股（in）、集團股（grp）、槓桿放空當沖（lev）、外匯（fx 算術、fx_trade 買賣）、信用等級、成交紀錄 |
| `world/` | 世界經濟、世界事件 |
| `npc/` | 館內 NPC、交代人 |
| `coop/` | 合作下地下收藏庫 |
| `cellar/` | 地下收藏庫（決定 0207，12-22 打開）。規則 board、隊員 crew、場景 scene、怪物 board_foes、常設房 scene_maps（產生的）、結算 pay、圖鑑 foe_log、道具 items、文字 text 和 board_text、星盤 ring_lock、銅門 copper_door |
| `discord/` | Discord 聯動 |
| `game/` | 公告、管理、音效清單、靜音這類雜項 |

第一層只放資料夾；新系統開新資料夾，一個系統一個英文字（npm test 會擋）。改了這裡要改測試（`test/<同名資料夾>/`）。
