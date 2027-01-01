# class 名單

> 11-13 建。起因：新大廳在 `<html>` 上加了 `.ui2`，後來委託櫃台的 css 也拿 `.ui2` 當前綴，`.ui2 .note-card` 改到全遊戲的委託單、地下房間卡、打怪面板（PR 218 上線後才發現，PR 220 修）。
>
> 翊文：「我們把所有名字更好一點，不要縮寫成這樣，創一個名單，這樣以後不會再發生如何，做一個subagent 解決」
>
> 這份會被 `npm test` 讀（`test/tools/class_names.test.cjs`）。**表格的格式不要改**：第一欄的名字要用反引號包起來。

## 規則

1. **全域 class 不能拿來當元件樣式的前綴。** 全域 class 是加在 `<html>`、`<body>` 上的，整個遊戲都有。css 規則不能用「全域 class 加空白加別的選擇器」當開頭（例如 `.big-ui .note-card`），不然會套到全部的畫面。真的要全域（例如 `body.reduce-motion` 關動畫），寫進下面「允許的例外」。
2. **新的前綴要先查這份名單，不能重複；寫完要加進名單。**
3. **名字用看得懂的英文**，不要用 `u2`、`l2`、`cx` 這種縮寫。新的元件前綴寫成完整的字（`onescreen-`、`lobby-`）。
4. **往 `<html>`、`<body>` 加新 class，先登記到「全域 class」這一節**，不然 `npm test` 不過。
5. 舊的縮寫前綴（第三節）這次沒改，太多了、風險大。新東西不要再學它們；要動到那一整塊時順便改。
6. 圖片檔 `web/public/ui_skin/ui2-*.webp` 的名字沒改（路徑一改，要動的地方太多），這些是檔名，不是 class。

## 一、全域 class

加在 `<html>` 或 `<body>` 上的。`*` 代表後面接不同的字尾。

| class | 加在 | 誰加的 | 什麼時候有 | 意思 |
|---|---|---|---|---|
| `new-lobby-on` | html | `ui_lobby.js`（`NUM.ui.newLobby` 開著） | 一直都有，整個遊戲 | 新介面的總開關。以前叫 `ui2`。`phoneTabs()`（`ui_core.js`）也看它 |
| `lobby-wide-on` | body | `ui_lobby.js` | 畫新大廳的時候；換房間 `render()` 拿掉 | 大螢幕大廳不受 `#room` 寬度限制。以前叫 `l2-on` |
| `cellar-on` | body | `ui_rooms_play.js`（地下收藏庫入口） | 在地下收藏庫入口；換房間 `render()` 拿掉 | 石牆背景和石板、銅牌的樣子（`cellar.css`） |
| `room-frame-on` | body | `ui_core.js` `render()` | 這個畫面有導覽列和狀態列（標題、結局、黑房間沒有） | 以前叫 `chrome`，容易跟瀏覽器的 chrome 搞混 |
| `lights-out` | body | `ui_core.js` | 理智用完、燈熄了（`P.dark`）而且不在結局 | 黑房間的樣子。以前叫 `dark`（跟 `.spine.dark`、`.vs-card.dark` 撞名） |
| `reduce-motion` | body | `ui_core.js`（設定頁） | 11-15 拿掉設定後不會再加上（舊存檔讀進來就清掉） | 舊的關動畫規則還留著；**新動畫不用管它** |
| `font-*` | body | `ui_core.js` | 永遠有一個：`font-s`、`font-m`、`font-l` | 字體大小 |
| `lowsan` | body | `ui_core.js` | 理智低於 40 | 低理智的抖動、變色 |
| `sf*` | body | `ui_sanfx.js`（`ADDONS.sanFx`） | 理智低於 NUM.sanFx.tiers 的第 1／2／3 個門檻（55、40、25），壹次只有壹個 | 畫廊、展廳、大廳的怪事分段（sf3 四周壓暗；`sanfx.css`） |
| `bout` | body | `ui_core.js` | 瘋狂發作中（`P.bout`） | 發作 |
| `bout-*` | body | `ui_core.js` | 發作中的第幾種：`bout-0` 到 `bout-9` | 各種發作的樣子 |
| `watching` | body | `ui_core.js` | 理智低於 40 或發作第 3 種 | 眼睛跟著游標 |
| `free-mode` | body | `ui_core.js` | 自由模式（理智不會扣） | 自由模式 |
| `holiday-on` | body | `ui_core.js` | 今天是節日 | 節日裝飾的總開關 |
| `holiday-*` | body | `ui_core.js` | 同上，`holiday-spring`、`holiday-moon` 等，一次一個 | 哪個節日 |
| `holding` | body | `ui_core.js` | 手上拿著東西在拖 | 可以放的地方畫虛線框 |
| `faint` | body | `ui_core.js` | 昏倒演出（約 1.3 秒） | 畫面變暗 |
| `flee` | body | `ui_core.js` | 逃跑演出（約 0.65 秒） | 畫面震動 |
| `nb-open` | body | `ui_board.js` | 佈告欄、登入畫面開著 | 擋住背後的捲動 |
| `orient-skip` | body | `ui_orient.js` | 不顯示轉橫提示（11-15 起停用） | — |
| `fx-dragging` | html | `fx.js` | 拖東西的時候 | 拖的時候不選字、不捲 |
| `hp-dragging` | body | `holdem_phone.js` | 手機德州正在拖籌碼 | 桌面亮出可以放的範圍 |

另外 `<body>` 有屬性 `data-screen`（現在是哪個畫面，`ui_core.js`）、`data-holiday`（哪個節日）。屬性不是 class，沒有撞名的問題。

## 二、允許的例外

css 規則用上面的全域 class 加後代當開頭，只有這裡寫的才准。第二欄的 `*` 是全部的 css 檔。

| class | 檔案 | 為什麼 |
|---|---|---|
| `reduce-motion` | `*` | `body.reduce-motion .xxx { animation: none }`，故意全域 |
| `holding` | `*` | 拖的時候，所有能放的地方都要畫框，故意全域 |
| `lowsan`、`lights-out`、`faint`、`flee`、`watching`、`bout`、`bout-*`、`sf*` | `*` | 理智狀態影響全部畫面 |
| `holiday-*`、`holiday-on` | `*` | 節日裝飾全域 |
| `font-*` | `*` | 字體大小全域 |
| `room-frame-on` | `*` | 有沒有導覽列影響全部畫面 |
| `nb-open`、`fx-dragging`、`orient-skip` | `*` | 各自的開關，只有那個狀態才有 |
| `hp-dragging` | `holdem_phone.css` | 拖籌碼時才有的開關，後面接 `.hd-p`，只碰手機德州的桌面 |
| `new-lobby-on`、`lobby-wide-on`、`cellar-on` | `lobby.css`、`cellar.css`、`landscape.css`、`theme_skin.css`、`ui.css` | 新介面（決定 0066）的總開關；回滾時整批拿掉。檔案只限新大廳、地下室改版，其他檔不准用 |

## 三、CSS 前綴

class 名字開頭的字（`xxx-`）。**畫面欄是主要用的畫面**，很多前綴在 `landscape.css`（只有手機橫著拿套得到；不再設計，留著不改）、`theme_skin.css`、`ui.css` 也有補樣式。「縮寫」是這次沒改的。

### 看得懂的（新東西照這樣寫）

| 前綴 | 主要 css | 畫面、意思 |
|---|---|---|
| `onescreen-` | `onescreen.css`、`onescreen_flow.css` | `onescreen-flow`（矮手機整頁捲，只黏頁籤）；介面重塑的骨架：`onescreen-room`（整個廳）、`-main`、`-side`、`-drawer`、`-pull`、`-card`、`-big`、`-learn`、`-more`、`-lesson-layer`。以前叫 `u2r`、`u2-xxx` |
| `wk-`、`l2-walkbtn` | `walk.css` | 黑白格小房間三步（`ui_walk.js`，12-18）：全畫面 `wk-layer`；入口鈕 `l2-walkbtn` 在大廳導覽圖左下 |
| `lk-` | `lookup.css` | 抬頭（鏡 6，`ui_lookup.js`，12-18）：全畫面 `lk-layer`，名牌 `lk-tag`、落灰 `lk-dust` |
| `hattag`、`hat-`（變數） | `hat.css` | 帽子的共用零件（12-24，`web/src/core/ui_hat.js`）：吊牌 `hattag`（`ok`／`low`／`out`）、`hatfix`、`hatoff`、`hatrow`、`hatworn`、`hatmats`、`hatpic`、換帽子的視窗 `hatswap` |
| `scene-` | `scene.css` | 幕（12-18，`ui_scene.js`）：全畫面一句一句的演出 `scene-layer`、玻璃 `scene-glass`、圖書館的 `scene-feature` |
| `hall-` | `signin.css` | 館主名牌 `hall-plate`（展廳其他的樣式是 `xh-`） |
| `lobby-` | `hub.css` | 大廳 |
| `vote-` | `vote.css` | 全館投票（11-28，`ui_vote.js`）：`vote-entry`（大廳、任務板的卡，放在 `vote-slot` 裡）、`vote-ledger`／`vote-field`／`vote-pen`（帳頁、空欄、筆）、`vote-opt`（三個選項）、`vote-foot`（送出列）、`vote-confirm`（確認框）、`vote-bars`（比例）、`vote-line`（館史）。`l2 vote-on` 是大廳多了這條時加的 |
| `hub-` | `hub.css` | 大廳的導覽圖 |
| `sv-`、`tone-` | `stat.css` | 公用數值元件（`ui_stat.js`）：`sv-badge`（小牌）、`sv-bar`、`sv-bands`；`tone-good／neutral／warn／bad` 是顏色，只在 stat.css 定義 |
| `hl-` | `lobby.css` | 大廳「今日要聞」跑馬燈（`ui_headline.js`）：`hl-view`、`hl-track`、`hl-i`、`hl-still`（只有一則時不滾） |
| `pg-` | `core/pickgrid.css` | 挑收藏的大格子（pick grid，`ui_pickgrid.js`）：`pg-card` 整張、`pg-lead` 最上面那句、`pg-t` 每件底下的字、`pg-foot` |
| `vt-` | `core/swap.css` | 畫面交換的動畫（`ui_swap.js`，view transition）：`vt-art` 會飛的那幅畫、`vt-room` 整頁的框；`flown` 用飛的打開的看畫框 |
| `foil` | `core/foil.css` | 閃卡（`ui_foil.js`）：`foil` 會反光的卡、`foil-on` 現在亮的那一張、`foil-big` 大卡、`foil-card` 會斜的那一層、`foil-back`／`foil-light` 佩佩後面和前面的光、`foil-open` 手機的「看閃卡」、`foil-layer` 打開的大卡、`foil-ask` 問手機傾斜的鈕 |
| `xh-` | `rooms/hall.css` | 展廳（exhibit hall，12-23 重排，`rooms/hall/`）：`xh-wall` 牆、`xh-p` 展台、`xh-shelf` 收藏櫃、`xh-card` 羊皮紙卡、`xh-sheet` 整頁的說明卡 |
| `blackjack-` | `blackjack.css` | 單人 21 點的牌桌（12-23 重造，`ui_casino_blackjack.js`、`blackjack_table_3d.js`）：`blackjack`（整張桌子）、`blackjack-felt`／`blackjack-rail`（桌布、桌緣）、`blackjack-seat`（一個位子）、`blackjack-spot`／`blackjack-chip`（下注圈、籌碼）；`gl` 是立體的桌子載好了 |
| `seats-` | `seats.css` | 多人牌桌的座位（12-23，`ui_casino_seats.js`；同桌 21 點，德州接著用）：`seats`（桌子，立體載好加 `gl`）、`seats-area`（桌面）、`seats-seat`＋`at-top／lu／ru／ll／rl／me`（六個位子）、`seats-plate`（木牌名牌，輪到的人換黃銅）、`seats-rail`（桌緣，高度固定）、`seats-side`（右欄：這桌、銀行，窄的時候從下面拉上來） |
| `bj-` | `casino_bj.css` | 賭場牌桌頁籤（11-21 重新設計，`ui_casino_felt.js`）：`bj`（遊戲欄＋牌桌）、`bj-nav`／`bj-g`（切換遊戲；電腦左邊直排，手機上面一排）、`bj-table`／`bj-seat`（橢圓牌桌，德州）、`bj-chip`（圓籌碼）、`bj-amt`／`bj-acts`／`bj-how`／`bj-log` |
| `hd-` | `holdem.css` | 德州撲克的立體桌（12-23，`ui_casino_holdem_table.js`）：`hd-felt`（桌子，跟 `seats` 加在同一個元件）、`hd-row`（牌和籌碼堆）、`hd-board`（公共牌）、`hd-pot`（底池）、`hd-result`（結果）、`hd-lvs`／`hd-lv`（選盲注）、`hd-ask`、`hd-mine`、`hd-empty`（還沒開桌的空位）、`hd-clock`（倒數）、`hd-buy`／`hd-type`（帶多少）、`hd-slide`（拉桿）、`hd-log`／`hd-talk`（右欄） |
| `hdv`、`hdq` | `holdem_reveal.css` | 德州賭神版戴眼鏡的顯影畫布（`holdem_reveal.js`）、立體搓牌（`holdem_items_3d.js`，還沒接上）；道具小圖 `hdi-pic`、小卡裡轉的 `hdi-turn` 也在這支 |
| `hdi-` | `holdem.css` | 德州賭神版（`holdem_items_ui.js`）：`hdi-bar`／`hdi-item`（道具列）、`hdi-card`（小卡）、`hdi-badge`（賭神版的牌子）、`hdi-pick`（可以點的對象）、`hdi-seen`／`hdi-eyed`（看到的牌、被看的牌）、`hdi-tag`、`hdi-notes`／`hdi-rest`、`hdi-eds`（開桌選版本）、`hdi-gift`（開幕禮） |
| `hp-` | `holdem_phone.css` | 德州手機直拿的排法（`holdem_phone.js`，01-01）：`hp-step`／`hp-chips`／`hp-chip`／`hp-pres`（加注那頁）、`hp-ask`（要放多少）、`hp-big`（大鈕）、`hp-say`（桌上的話）、`hp-tool`（道具鈕）。整支只管 `.hd-p`。 |
| `hdm-` | `holdem_meta.css` | 元宇宙眼鏡（`holdem_meta_ui.js`）：`hdm-card`（小卡）、`hdm-say`（小助理）、`hdm-hab`（習慣卡）、`hdm-lit`／`hdm-worn`（戴著的名牌和眼鏡） |
| `sb-`、`wh-`、`mc-` | `casino_bj.css` | 轉盤、差壹畫（11-21，`ui_casino_sb.js`、`ui_casino_wheel.js`、`ui_casino_miscount.js`）：`sb-opt`（押法按鈕）、`sb-bar`、`sb-res`（結果）；`wh-`（轉盤的盤、顏色）；`mc-`（差壹畫的紙和正字） |
| `ec-` | `econ.css` | 拚經濟小遊戲「追加預算」（12-18，`ui_casino_econ.js`）：`ec-card`（三張卡）、`ec-stamp`（風險印章 `t-steady`／`t-normal`／`t-bold`）、`ec-run`／`ec-ladder`／`ec-dot`（開拚後的梯子）、`ec-end`、`ec-week`／`ec-rule`（本週全館的尺） |
| `gv-` | `tasks.css` | 交代人在自己待的地方說今天交代的那句（11-21，`ui_giver_note.js`）：`gv-strip`（排在壹起）、`gv-note`（壹位的字條，`done` 變淡）、`gv-t`。串門子（11-22，`ui_giver_pair.js`）：`gv-pair`（兩位同框的卡）、`s-l`／`s-r`（左右說話）。賭場荷官的泡泡用 `bj-bubble`（`casino_bj.css`） |
| `ly-` | `lobby.css`、`lyrics_tap.css`（開發用） | 深夜大廳歌曲字幕（11-21，`ui_lyrics.js`）：`ly-box`、`ly-line`（`on` 顯示、`whisper` 耳語）。開發用對時工具用 `ly-tap`、`ly-tap-*` |
| `bank-` | `bank.css` | Yuga Bot 銀行廳（`ui_bank.js`）：`bank-onescreen`（套骨架）、`bank-panel`（深藍面板）、`bank-book`（米色存摺表格）、`bank-ticker`（最下面的今日行情）。賭場銀行用的是 `cas-bank`、`bk-`，不要搞混 |
| `bank-fx-` | `bank_fx.css` | 外匯（決定 0171，`bank_fx.js`）：`bank-fx-pair`（四對報價的鈕）、`bank-fx-at`（掛單價）、`bank-fx-pos`／`bank-fx-order`（部位、掛單的卡）、`bank-fx-pend`（等待成交） |
| `bank-hm-` | `bank_home.css` | 投資首頁（12-20，`bank_home.js`）：`bank-hm-card`（六張卡）、`bank-hm-seg`（小切換）、`bank-hm-plotbox`（走勢圖的框）、`bank-hm-donut`（投資組合圓環）、`bank-hm-mv`（市場動向的列） |
| `bank-fg-` | `bank_fundpage.css` | 銀行「基金」頁籤（12-22 重造，`bank_fundpage.js`、`bank_funddesk.js`、`bank_fund_lv.js`）：`bank-fg-hero`（總值）、`bank-fg-tiles`（四格）、`bank-fg-notes`（要注意的）、`bank-fg-row`（清單的一檔，`me` 是自己管的）、`bank-fg-desk`（一檔的明細）、`bank-fg-tabs`（申購／贖回／做高・放空）、`bank-fg-go`（金鈕） |
| `bank-cp-` | `bank_copy.css` | 基金共用零件（決定 0169 跟單、0182 併帳基金，`bank_copy.js`、`bank_copy_stock.js`）：`bank-cp-fund`（股票頁的基金列，`own` 是自己管的）、`bank-cp-switch`（開放申購的開關，館友證也用）、`bank-cp-pop`（小視窗）、`bank-cp-hold`／`bank-cp-tl`（持股、最近買賣） |
| `bank-fd-` | `bank_copy.css` | 基金小檔案、風險等級、警語、排隊中的單、第一次申購的勾選（`bank_fundinfo.js`、`bank_copy.js`，決定 0182）：`bank-fd-prof`、`bank-fd-risk`、`bank-fd-warn`、`bank-fd-pend`、`bank-fd-ack` |
| `bank-pln-` | `bank_planner.css` | 理財專員阿利（12-06，`bank_planner.js`）：`bank-plnbtn`（標題列的「理專」鈕）、`bank-pln-say`（他說的話）、`bank-pln-fund`（今天介紹的那一檔）、`bank-pln-face`（圓形的頭像，圖還沒畫）；投資人風險屬性問卷（12-07，`bank_risk.js`）也用這個前綴：`bank-pln-quiz`（題目區）、`bank-pln-qno`（第幾題）、`bank-pln-opts`／`bank-pln-opt`（選項）、`bank-pln-res`（結果）、`bank-pln-risk`（理專卡上那一行） |
| `bank-fs-` | `bank_fund_say.css` | 基金的「經理人的話」（12-07，`bank_fund_say.js`）：`bank-fs-say`（明細上那一行）、`bank-fs-edit`（我管的基金裡的輸入區）、`bank-fs-in`（輸入框）、`bank-fs-count`（幾 / 40 字）、`bank-fs-log`（改動紀錄）、`bank-fs-note`（提醒小字） |
| `bank-psp-` | `bank_planner.css` | 基金公開說明書（12-07，`bank_prospectus.js`）：`bank-psp`（那張長卡）、`bank-psp-toc`（上面跳到哪一條的小標籤）、`bank-psp-sec`（每一條）；`bank-fd-warnwrap` 是警語加「看公開說明書」鈕 |
| `main-act` | `bank.css` | 主要按鈕，目前銀行用。一個面板只有一組，高度讀 `--main-act`；`ui:check` 認它放寬到 52px |
| `bank-cash-` | `bank_lead.css`、`onescreen_flow.css` | 直拿手機下單的地方寫用哪個帳戶、還有多少（`bank_lead.js` 的 `cashTags`） |
| `bank-lead-` | `bank_lead.css` | 切到帶單帳戶（`bank_lead.js`）：`bank-lead-bar`（開關，電腦版加一行摘要）、`bank-hlead`（手機的現金和總值，寫在行名底下）、`bank-lead-off`（不能用的區塊）；`.screen` 加 `bank-lead` ＝整個銀行換紫色 |
| `bank-hold-` | `bank_hold.css` | 槓桿留倉（`bank_hold.js`）：當沖／留倉切換、過夜說明、「留倉」標、部位卡的過夜資訊 |
| `bank-fxm-` | `bank_fxm.css` | 外匯保證金帳戶（`bank_fxm.js`，決定 0179）：`bank-fxm-sum`（帳戶剩的錢、維持率條）、`bank-fxm-cur`（四種餘額）、`bank-fxm-top`（槓桿頁最上面那塊）、`bank-fxm-warnline`（警語） |
| `bank-fxa-` | `bank_fxa.css` | 外資帳戶（`bank_fxa.js`、`bank_usd.js`，決定 0177）：`bank-fxa-total`（總額和上限條）、`bank-fxa-cur`（幣卡）、`bank-fxa-side`（現貨的付出／換成）、`bank-fxa-pay`（美股付法）、`bank-fxa-hint`（外匯頁最上面指到外資帳戶的那一行，樣子用 `bank-fxm-mini`，12-08） |
| `gal-` | `gallery.css` | 拍賣那一塊（`ui_art.js` 的 `auctionPane`）：`gal-lot`、`gal-easel`、`gal-sell`、`gal-last`。畫廊畫面的根是 `.gal`、`.gal-body`（`gallery_wall.css`） |
| `gw-` | `gallery_wall.css` | 畫廊的牆（12-23，`rooms/gallery/gallery_ui.js`）：標題、掛畫 `gw-hang`、價錢牌 `gw-price`、收藏的操作列 `gw-bar`、經過誰 `gw-from`、以前是你的 `gw-past`、拍賣 `gw-auc` |
| `gp-` | `gallery_plate.css` | 畫廊的牌子（12-25），特展、我的收藏、館藏名冊共用：銅牌 `gp-name`、價錢吊牌 `gp-tag`（鈕 `gp-b`）、看過的畫右下角的眼睛 `gp-eye`（靈感、理智寫在布上的小牌，看過的理智寫在眼睛旁邊）。`gp-look` 是「按畫來看」的小牌：我的收藏裡是真的鈕，名冊小卡裡只是記號。畫框本身就是看畫的鈕。改高度要一起改 `--cap`，而且要寫死數字（`gallery_hang.js` 讀不懂 `calc()`） |
| `gc-` | `gallery_bid.css` | 公開喊價的一場（12-24，`rooms/gallery/auction_lot.js`）：現在最高 `gc-now`、原價 `gc-first`、倒數 `gc-left`、快速加價 `gc-more`、誰喊過 `gc-cries` |
| `gk-` | `gallery_book.css` | 館藏名冊（12-24，`rooms/gallery/gallery_book.js`）：一列一幅 `gk-row`、分類和人 `gk-tile`、照週收合 `gk-week`、經過誰的小卡 `gk-card`、以前是你的畫 `gk-past` |
| `gb-` | `gallery_wall.css` | 畫廊的展覽看板（12-23）：海報 `gb-show`、這週的直幅 `gb-d`、三張卡 `gb-c` |
| `hn-` | `hallnow.css` | 展廳現在幾人、NPC 的即時評價（11-14，`ui_hallnow.js`）：`hn-box`（小區塊）、`hn-lobby`／`hn-hall`（大廳深色、展廳羊皮紙）、`hn-list`、`hn-rv`（一則評價）、`hn-layer`（看全部） |
| `origin-` | `origin.css` | 圖書館（`rooms/origin/ui_origin.js`）：`origin-onescreen`（套骨架）、`origin-main`（主要那塊；翻開書時多 `book-open`）、`origin-gb`（留言簿、交談紀錄的兩欄，樣式在 `hallnow.css`）、`origin-map` |
| `og-` | `origin.css` | 圖書館的零件（12-22，決定 0212）：`og-bk`（一本書的封面）、`og-desk`（書桌）、`og-case`（書櫃）、`og-chip`（類別的皮書籤）、`og-tabs`、`og-logs`（紀錄的三顆鈕）；`og-c-類別` 只帶顏色和封面圖 |
| `cellar-` | `cellar.css`、`onescreen.css` | 舊的地下收藏庫首頁（已退役）；`cellar-onescreen`（套骨架）、`cellar-entry`、`cellar-facts`、`cellar-buff`、`cellar-power` 在 `onescreen.css` |
| `crate-` | `crate.css`、`crate_home.css`、`crate_pick.css`、`crate_room.css`、`crate_walk.css` | 地下重造（決定 0207）。`crate.css`：石牆、銅牌、石鈕這些材質，還有場景、結果的卡、平面版；`crate_home.css`：木箱頁和「找誰一起下去」；`crate_pick.css`：選隊員。畫面檔 `web/src/rooms/cellar/`（`crate_*`、`board_*`） |
| `codex-` | `onescreen.css` | 圖鑑室套骨架：`codex-onescreen`、`codex-stage`（主區的框）、`codex-filter`（篩選）、`codex-no-side`（沒有側欄的頁籤）。說明牌和失敗作的格子用 `cx-`，牆用 `cxw-` |
| `room-` | `onescreen.css`、`landscape.css` | 各房間共用的標題列（`room-head`） |
| `nav-` | `theme_skin.css`、`lobby.css` | 上面的導覽列 |
| `note-` | `onescreen.css`、`ui.css` | 委託單（`note-card`） |
| `strip-` | `ui.css`、`theme.css` | 收藏的縮圖列 |
| `ped-` | `ui.css`、`onescreen.css` | 展台（pedestal）：融合室的祭壇還在用；展廳的是 `xh-p` |
| `trial-` | `cellar.css`、`shop.css` | 試煉房間 |
| `team-` | `cellar.css`、`theme_skin.css` | 地下的隊伍位子 |
| `floor-` | `cellar.css` | 地下每一層的門 |
| `story-` | `cellar.css`、`story.css` | 每週劇情的卡 |
| `reduce-` | `theme_skin.css` | 減少動態的設定頁（跟全域 `reduce-motion` 不同） |
| `holiday-` | `signin.css` | 節日簽到（跟全域 `holiday-*` 同名，注意） |
| `curio-`、`altar-`、`relic-`、`skill-`、`book-`、`sheet-`、`spine-`、`job-`、`event-`、`limit-`、`lights-`、`bout-`、`lesson-`、`mini-`、`menu-`、`focus-`、`seg-`、`tab-`、`item-`、`icon-`、`img-`、`chip-`、`mood-`、`insp-`、`work-`、`meet-`、`live-`、`day-`、`head-`、`next-`、`end-`、`fresh-`、`fit-`、`set-`、`theme-`、`art-`、`vol-`、`draw-`、`story-` | 多個檔 | 英文單字開頭，意思就是字面（例如 `curio-` 是珍奇物品畫面）；全域的 `bout-*`、`lights-*` 注意：`bout-chip` 等是狀態列的元件，不是全域 |

### 縮寫（這次沒改，新東西不要再用）

| 前綴 | 主要 css | 畫面、意思 |
|---|---|---|
| `nb-` | `board.css` | 佈告欄（notice board）、登入／簽到彈窗也用 |
| `fx-` | `fx.css` | 特效、拖放（`fx.js`）；`fx-drop-hover` 等 |
| `cx-` | `codex.css`、`ui.css`、`coop.css` | 圖鑑的格子和說明牌：`cx-grid`、`cx-detail`（說明牌）、`cx-info`（說明牌的字和鈕）、`cx-peek`（矮手機暫時貼在頁籤下）。舊的地下探險的畫面（單人與合作共用：英雄卡、成員、寵物；已退役） |
| `cxw-` | `codex_wall.css` | 圖鑑的牆（12-24，`ui_codex_wall.js`）：小頁 `cxw-pg`、格子 `cxw-g`／`cxw-c`、四顆星 `cxw-stars` |
| `cxh-` | `coop.css` | 舊的合作地下的大廳側欄（已退役） |
| `cas-` | `casino.css` | 賭場 |
| `st-` | `theme_skin.css`、`ui.css`、電腦版 `status_bar.css`、手機版 `status_bar_phone.css` | 狀態列（status） |
| `sg-` | `signin.css` | 每日簽到（sign-in） |
| `sl-` | `casino.css` | 賭場的拉霸（slot） |
| `ts-` | `themeshow.css` | 主題展（theme show） |
| `vs-` | `visitors.css` | 參觀者卡 |
| `vw-` | `theme_skin.css` | 歷任參觀者牆（visitor wall） |
| `scr-` | `landscape.css`、`ui.css` | 每個畫面的外框（`scr-lobby` 等） |
| `sp-` | `story.css` | 每週劇情的頁（story page） |
| `fp-` | `ui.css`、`theme_skin.css` | 融合室的佩佩（fusion pepe） |
| `cs-` | `theme_skin.css` | 選佩佩、隊伍（choose） |
| `ad-` | `theme_skin.css`、`onescreen.css` | 一鍵交件、自動接件（auto deliver）的列和視窗 |
| `rv-` | `ui.css` | 只剩 `rv-btns`：對話框和融合室底下那排按鈕（揭曉的舞台 12-23 改成 `wb-`） |
| `wb-` | `workshop.css` | 手作坊（12-23 重排，`rooms/workshop/`）：展台 `wb-st`、抽屜 `wb-dr`、選項卡 `wb-c`、「做」`wb-make`、骰盤 `wb-roll`、1～100 的尺 `wb-rule`、揭曉 `wb-done` |
| `pt-` | `party.css` | 邀請、隊伍、一起融合（party） |
| `rg-` | `theme_skin.css`、`onescreen.css` | 老主顧（regulars） |
| `bk-` | `casino.css` | 賭場的書（book） |
| `cw-` | `casino.css` | 賭場的每週收藏（casino week） |
| `sf-` | `sanfx.css` | 理智低時的怪事（sanity fx）：眼睛、白布、佩佩轉頭、「今日要聞」換口氣 |
| `ps-` | `pass.css` | 通行證卡（pass） |
| `pv-` | `pass.css` | 通行證預覽（pass view） |
| `qk-` | `theme_skin.css` | 怪癖（quirk） |
| `sc-` | `story.css`、`shop.css`、`cellar.css` | 劇情卡裡的房間列（story card）、兌換所 |
| `md-` | `theme_skin.css`、`board.css` | 彈窗裡的管理區（modal） |
| `rk-` | `rank.css` | 排行榜（rank） |
| `ws-` | `workshop.css` | 只剩 `ws-fx`：「在地下會什麼」的框（手作坊、旅客的卡片 `ui_visit.js` 都用） |
| `lib-`／`set-` | `libset.css`（舊的在 `ui.css`） | 圖庫、設定重做（11-14，`ui_rooms_collect.js`）：`library-onescreen`、`lib-main`（左上傳和每個心情一列、右預覽和對準）、`settings-onescreen`、`set-tabs`（一般／聲音／存檔／怎麼玩）、`set-main` |
| `pl-` | `ui.css`、`pillow.css` | 展示牌（placard）；抱枕工作台重做（11-14）：`pillow-onescreen`（套骨架）、`pl-main`（左展示框、右選項和做，12-24 重排）、`pl-show`、`pl-tag`（名牌）、`pl-info`、`pl-act` |
| `shp-` | `shop.css` | 兌換所（shop） |
| `nf-` | `net.css` | 館友動態（net feed） |
| `si-` | `theme_skin.css`、`cellar.css` | 隊伍條裡的一格（strip item） |
| `npk-` | `npccard.css` | 旅客卡（11-16，`ui_npc_card.js`）：`npk-name`（看得出能按的旅客名字）、`npk-card`（卡）、`npk-row`（壹列）、`npk-trail`（今天去過） |
| `cel-` | `fx.css` | 短慶祝（11-16，`ui_dom.js` 的 `celebrate`／`celebrateEl`）：`cel`（粒子層）、`cel-gold`（拍賣成交）、`cel-calm`（地下打贏）、`cel-screen`（蓋整個畫面） |
| `nc-` | `onescreen.css`、`ui.css` | 委託單內部（note card） |
| `cm-` | `onescreen.css` | 委託櫃台（commission） |
| `ex-` | `theme_skin.css` | 兌換、換取（exchange） |
| `uk-` | `theme_skin.css` | 《看懂的事》（understood knowledge） |
| `cand-` | `theme_skin.css` | 候選人（選參觀者的職業） |
| `gf-` | `visit.css` | 送佩佩（gift） |
| `lf-` | `net.css` | 招領單（lost & found） |
| `tr-` | `coop.css` | 合作地下的痕跡（trace） |
| `inv-` | `party.css` | 邀請（invite） |
| `tb-` | `lobby.css` | 手機的最上面一條（top bar） |
| `lg-` | `theme_skin.css` | 外觀選項（look group）彈窗 |
| `hp-` | `hub.css` | 大廳的照片（hub photo） |
| `hst-`、`hsh-` | `hub.css` | 大廳的標題（hub strip head）、今天要做的事 |
| `ls-` | `signin.css` | 簽到的節日列 |
| `lim-` | `signin.css` | 限定配件（limited） |
| `hg-` | `signin.css` | 簽到的獎勵格 |
| `ev-` | `events.css` | 限時活動（event） |
| `td-`、`lt-` | `today.css` | 今天要做的事（today）、列表 |
| `rl-`、`rh-` | `theme_skin.css` | 清單、回上一頁列 |
| `na-` | `net.css` | 館友的名字、綁 Discord（name） |
| `ns-` | `theme_skin.css` | 新手提示（next step） |
| `pal-`、`qm-`、`dk-` | `theme_skin.css` | 調色盤、問號箱、黑房間（dark room） |
| `adm-` | `admin.css` | 管理員畫面 |
| `l2-` | `lobby.css` | 新大廳（lobby 2）。**別拿來當全域 class**，全域的是 `lobby-wide-on` |
| `t-` | `title.css`、`net.css` | 標題畫面（title） |
| `k-` | `casino.css`、`econ.css`、`seats.css`、`coop.css`、`crate.css`、`crate_home.css` | 結果或種類（kind）：賭場結算、拚經濟的結局、地下 |
| `f-` | `theme_skin.css` | 空白的臉部元件（face） |
| `or-` | `landscape.css` | 轉橫提示（orient，停用） |
| `has-` | 多個檔 | 狀態：有某個東西（`has-new`、`has-dot`），加在元件自己身上 |
| `is-` | `fx.css`、`lobby.css` | 狀態：現在是某個狀態（`is-open`、`is-landed`、`is-closing`），加在元件自己身上 |
| `nd-` | `discord.css` | 綁定 Discord 的步驟說明 |
| `spend-` | `theme_skin.css` | 花靈感、花籌碼的確認框（spend） |
| `p-` | `themeshow.css` | 主題展裡各種佩佩的圖例（`p-angry`、`p-tears`、`p-russia8`） |
| `cr-`、`trait-`、`member-`、`ch-` | `cellar.css` | 舊的地下走房間（`cellarRoom`，已退役）：`cr-body`／`cr-left`／`cr-right` 兩個等高面板；`trait-` 房間的心情顏色小牌；`member-` 隊員格裡的影響小標；`ch-` 選項的號碼章和小標（11-18 回爐重造） |
| `pnm-` | `pepename.css` | 替佩佩取名（11-19，`ui_pepename.js`）：`pnm-plate`（銅名牌；`blank` 空白名牌、`mini` 展台用、`flip` 翻過來看背面號碼）、`pnm-stamp`（重新取名後的小空心圓章）、`pnm-ask`（取名小視窗）、`pnm-edit`／`pnm-block`／`pnm-btn` |
| `tkc-` | `tasks.css` | 每日任務的畫面零件（11-20，`ui_tasks.js`）：`tkc-card`（任務卡）、`tkc-av`（交代人頭像）、`tkc-bubble`、`tkc-pts`（積分板）、`tkc-trough`／`tkc-pin`（槽和里程碑釘）、`tkc-burst`（領獎小儀式） |
| `rtk`、`rtk-` | `story.css` | 房間裡的『這裡有任務』小橫幅（11-20，`ui_story.js` roomTaskBar）：`rtk`（`done` 做完）、`rtk-main`、`rtk-t`（裡面分 `rtk-h` 任務字、`rtk-n` 進度，12-18）、`rtk-go`、`rtk-x` |
| `dn-` | `diner.css` | 餐車（12-25 重新設計，`ui_casino_diner.js`）：`dn-stage`（檯面；`--tray`、`--reader` 是平面那層托盤和刷卡機的左右位置，要跟 `casino_diner_3d.js` 的 `lay` 對齊）、`dn-host`（平面的一層，立體的畫布掛這裡；`dn-3d` 立體的好了、`dn-hold` 還在載）、`dn-board`（黑板）、`dn-got`（剛買到什麼）、`dn-info`（手機的說明）、`dn-group`／`dn-cards`／`dn-card`（`dn-off` 買不了）、`dn-buy`（`dn-sure` 變成「確定買？」）、`dn-odds`、`dn-note`（堂主字條）、`dn-rgs`（戒指、手錶那一區；`dn-rule` 規矩一句、`dn-watches` 手錶兩欄）、`dn-rg`（一款一張；`dn-on` 戴著的金框、`dn-worn`「戴著」不是鈕、`dn-have`「你有了」） |
