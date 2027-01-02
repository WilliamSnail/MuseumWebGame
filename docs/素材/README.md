# 素材索引：要做新畫面，先查這裡

> 翊文 11-20：「做好素材索引才好重複使用」「只存切好的素材並分類好」。**做新畫面之前先查這份：能用現成的就不要重生。**
> 下面「全部成品」是 `node tools/assets/gen_index.cjs` 從資料夾自動產生的：每個成品一行，寫路徑、尺寸、是什麼、可以用在哪、現在哪些畫面用、從哪張原圖切的，照用途分類。

## 怎麼找
- **最快：`npm run asset -- 傘`**，搜圖裡看得到什麼（好幾個詞＝都要有，例如 `npm run asset -- 金 四角`）。
- **要看圖挑：`npm run asset -- --page`**，做出 `.claude/素材圖庫.html`，用瀏覽器打開：打字就篩，點圖複製網址。
- 一張裡有好幾格的（怪物、特效、一排圖示），關鍵字照順序寫每一格是什麼。
- **要框、邊條、九宮格**：看「框和邊條」（木框、金框、深色框、卷軸、鉚釘…）。
- **要底、材質**：看「底和材質」（木紋、羊皮紙、酒紅絨面、石板）。
- **要按鈕、頁籤、標籤**：看「按鈕和標籤」。
- **要小圖示、章**：看「圖示和印章」（房間圖示、狀態列、籌碼、券、心情、理智）。
- **要人物頭像**：看「人物頭像」。要餐點、道具：看「品項和道具插畫」。
- **要房間背景、場景**：看「房間和場景插畫」；怪物和特效在「怪物和特效」；館外地圖在「地圖零件」。
- 路徑都是 `web/public` 底下（標題畫面那組在 `web/public/title/`）。程式裡用 `/kit/…`、`/diner/…` 這樣的網址。

## 規則
1. **原圖不進 repo**（翊文 11-20）：只存裁好的成品（去綠底、切好、轉 webp），放 `web/public/<地方>/`；**會被別處借用的零件放 `web/public/kit/`**。
2. 切法照 `docs/素材/素材生成.md`：零件拆開（底、邊條、四角），不整張拉伸。
3. 新增素材之後：在 `docs/素材/素材標註.json` 加一條規則（是什麼、可以用在哪、從哪張原圖切的），在 `docs/素材/素材關鍵字.json` 加一行（圖裡看得到什麼），再跑 `node tools/assets/gen_index.cjs`；忘了寫說明、關鍵字或忘了重產，npm test 會擋（12-22）。
4. 原圖已移出 repo：要找原檔，`git show 41f45c13:assets/<資料夾>/<檔名>`（那個 commit 以前都有）；`assets/<資料夾>/README.md` 寫了每個資料夾移出了什麼。
5. `assets/` 還留著的是「切過的單張 png」（切好、沒縮成 webp 的版本，有些還沒接進遊戲），翊文 11-20 決定留下：nav、status、icons、props、rooms、badges、title、ui、cellar、panel-kit 的單張。
6. 不放 Pepe the Frog 的樣子（決定 0005；Yuga Bot 頭像是決定 0147 的唯一例外）；圖裡不放真人、品牌、政黨標誌；沒有字（九頂鴨舌帽是例外，決定 0223）。授權照 `assets/授權.md`。

## 音效
`web/public/sfx/`，清單在 `shared/game/sfx_files.js`。

<!-- AUTO:START（tools/assets/gen_index.cjs 產生，不要手改；改 docs/素材/素材標註.json） -->
（沒標註的在最下面「待標註」）

### 框和邊條

| 檔（web/public 底下） | 尺寸 | 是什麼 | 可以用在 | 現在哪些畫面用 | 從哪切的 |
|---|---|---|---|---|---|
| `cellar/kit/bar-h.webp`、`cellar/kit/bar-v.webp`、`cellar/kit/corner-bl.webp`、`cellar/kit/corner-br.webp`、`cellar/kit/corner-tl.webp`、`cellar/kit/corner-tr.webp`、`cellar/kit/rivet-h.webp`、`cellar/kit/rivet-v.webp` | 460×44、44×460、200×202、200×201、200×196、220×44、44×220 | 地下室石板鐵框零件：石板、鐵條、四角、鉚釘 | 暗色石板面板 | （還沒接） | assets/panel-kit 石板系列（41f45c13）；tools/assets/build_panel_kits.py |
| `cellar/kit/stone.webp` | 512×512 | 地下室石板鐵框零件：石板、鐵條、四角、鉚釘 | 暗色石板面板 | rooms/cellar/board_view.js | assets/panel-kit 石板系列（41f45c13）；tools/assets/build_panel_kits.py |
| `diner/awning.webp`、`diner/lights.webp` | 276×56、455×48 | 條紋遮陽棚（橫向重複）／掛燈串（橫向重複） | 任何夜市、攤車的頂 | css/rooms/casino/diner.css | 餐車 D-4（11-20） |
| `gallery/frame-dark.webp`、`gallery/frame-plain.webp`、`gallery/frame-wood.webp` | 220×253 | 畫廊的畫框，三種顏色：dark 黑、wood 木頭、plain 銀白，九宮格，形狀跟 ui2-frame 一樣 | 今日特展和收藏的畫（gallery_wall.css 的 .fr-dark、.fr-wood、.fr-plain）；金色那個還是 ui_skin/ui2-frame | core/art.js、css/rooms/gallery_wall.css | ui_skin/ui2-frame.webp 換顏色（12-23，程式調的） |
| `gallery/frame-mood-gopnik.webp`、`gallery/frame-mood-sad.webp` | 400×440 | 圖鑑收滿送的畫框：下雨天的窗戶、拉開的運動外套。中間是直的長方形洞（240×280），跟寶箱那套一樣大。從立體拍下來 | 展廳牆上的畫（hall.css 的 .xh-pic.orn）；造型在 web/src/fx/things_codex.js | core/art.js |  |
| `gallery/frame-orn-copper.webp`、`gallery/frame-orn-gold.webp`、`gallery/frame-orn-silver.webp` | 400×440 | 四角雕花的整個畫框，金、銀、舊銅三色，中間是直的長方形洞（240×280），雕花全在洞的外面，畫面上 100×110 的四倍大 | 展廳牆上的畫（hall.css 的 .xh-pic.orn，限定收藏 orn-*）；疊在畫上面，不是九宮格 | core/art.js | kit/gold-orn-* 四個角拼的，換色也在裡面：tools/assets/orn_frame.py |
| `kit/dark-bar-h.webp` | 201×24 | 深色木條（橫向重複接） | 深色面板的上下緣、分隔 | （還沒接） | assets/panel-kit/card-bar-raw（41f45c13） |
| `kit/dark-frame-1.webp`、`kit/dark-frame-2.webp`、`kit/dark-frame-3.webp`、`kit/dark-frame-4.webp` | 256×253、256×247、256×246 | 深色木框（四角有金花飾，中間空；四個候選） | 要深色雕花框的面板；做九宮格 | （還沒接） | assets/panel-kit/card-corners-raw（41f45c13） |
| `kit/gold-bar-h.webp` | 184×32 | 金色寬飾條（橫向重複接） | 標題下的分隔、面板上下緣 | （還沒接） | assets/panel-kit/gold-bar-raw（41f45c13） |
| `kit/gold-orn-bl.webp`、`kit/gold-orn-br.webp`、`kit/gold-orn-tl.webp`、`kit/gold-orn-tr.webp` | 437×436、437×437、436×436 | 金色花飾四角 | 金邊面板的角 | （還沒接） | assets/panel-kit/gold-corners-raw（41f45c13）；tools/assets/build_panel_kits.py |
| `kit/gold-thin-bar-h.webp`、`kit/gold-thin-corner-bl.webp`、`kit/gold-thin-corner-br.webp`、`kit/gold-thin-corner-tl.webp`、`kit/gold-thin-corner-tr.webp` | 209×20、64×63、64×61 | 金色細框：橫條和四個角（四角有花飾） | 細金邊的卡、面板、頁籤框 | （還沒接） | assets/panel-kit/card-active-raw（41f45c13） |
| `kit/gold9.webp` | 164×164 | 金邊九宮格（可拉伸） | 橫幅、活動預告條、大按鈕底 | css/rooms/lobby.css | assets/panel-kit gold 系列（41f45c13） |
| `kit/notice9.webp` | 820×820 | 公告牌／直卷軸九宮格 | 公告、卷軸說明框 | css/rooms/cellar.css | assets/panel-kit parch、scroll-ends（41f45c13） |
| `kit/scrollv9.webp` | 962×680 | 公告牌／直卷軸九宮格 | 公告、卷軸說明框 | css/rooms/cellar.css、css/rooms/crate_wall.css | assets/panel-kit parch、scroll-ends（41f45c13） |
| `kit/wood-corner-bl.webp`、`kit/wood-corner-br.webp`、`kit/wood-corner-tl.webp`、`kit/wood-corner-tr.webp`、`kit/wood-edge-h.webp`、`kit/wood-edge-v.webp` | 40×39、69×20、20×52 | 普通木牌框零件：四角、橫邊條、直邊條、木紋底（不拉伸） | 兌換所、銀行、賭場的木牌、任何木框 | （還沒接） | 餐車 D-5 普通第 2 組（翊文 11-20 生，原圖不進 repo） |
| `kit/wood-fill.webp` | 160×160 | 普通木牌框零件：四角、橫邊條、直邊條、木紋底（不拉伸） | 兌換所、銀行、賭場的木牌、任何木框 | css/rooms/casino/diner.css、css/rooms/crate.css、css/rooms/crate_pick.css | 餐車 D-5 普通第 2 組（翊文 11-20 生，原圖不進 repo） |
| `kit/wood-gold-corner-bl.webp`、`kit/wood-gold-corner-br.webp`、`kit/wood-gold-corner-tl.webp`、`kit/wood-gold-corner-tr.webp` | 44×31、44×30、44×42、44×38 | 暗金木牌框零件：四角、橫邊條、直邊條、木紋底（不拉伸，四角固定、邊條重複接） | 貴重的牌子、獎勵框、任何要金邊的木框 | css/panels/pass.css、css/rooms/lobby_phone.css | 餐車 D-5 暗金第 1 組（翊文 11-20 生，原圖不進 repo） |
| `kit/wood-gold-edge-h.webp` | 67×22 | 暗金木牌框零件：四角、橫邊條、直邊條、木紋底（不拉伸，四角固定、邊條重複接） | 貴重的牌子、獎勵框、任何要金邊的木框 | css/panels/pass.css、css/rooms/gallery_wall.css、css/rooms/lobby_phone.css | 餐車 D-5 暗金第 1 組（翊文 11-20 生，原圖不進 repo） |
| `kit/wood-gold-edge-v.webp` | 22×78 | 暗金木牌框零件：四角、橫邊條、直邊條、木紋底（不拉伸，四角固定、邊條重複接） | 貴重的牌子、獎勵框、任何要金邊的木框 | css/panels/pass.css、css/rooms/crate.css、css/rooms/crate_home.css | 餐車 D-5 暗金第 1 組（翊文 11-20 生，原圖不進 repo） |
| `kit/wood-gold-fill.webp` | 160×160 | 暗金木牌框零件：四角、橫邊條、直邊條、木紋底（不拉伸，四角固定、邊條重複接） | 貴重的牌子、獎勵框、任何要金邊的木框 | css/rooms/gallery_wall.css、css/rooms/hall.css、css/rooms/hallnow.css | 餐車 D-5 暗金第 1 組（翊文 11-20 生，原圖不進 repo） |
| `ui_skin/og-book-in.webp` | 480×600 | 介面重塑的共通零件（框、條、徽章、印章…） | 各廳 | css/rooms/origin.css、fx/page_3d.js | assets/ui2/P-1～P-13（11-13，41f45c13） |
| `ui_skin/og-book-two.webp`、`ui_skin/og-cover-coll.webp`、`ui_skin/og-cover-cura.webp`、`ui_skin/og-cover-forb.webp`、`ui_skin/og-cover-main.webp`、`ui_skin/og-cover-seas.webp`、`ui_skin/og-cover-week.webp`、`ui_skin/og-tab-map-l1.webp`、`ui_skin/og-tab-map-l2.webp`、`ui_skin/og-tab-map-s1.webp`、`ui_skin/og-tab-map-s2.webp` | 960×600、296×480、468×156、276×150 | 介面重塑的共通零件（框、條、徽章、印章…） | 各廳 | css/rooms/origin.css | assets/ui2/P-1～P-13（11-13，41f45c13） |
| `ui_skin/sb-cap.svg` |  | 底部狀態列的零件：sb-plaque 天數牌（上緣有太陽走的軌道）、sb-cap 儀表頭的齒輪圈 | 小牌匾、圓形圖示的框 | css/core/status_bar.css、css/core/status_bar_phone.css | 程式畫的 svg（12-23），直接改檔就好 |
| `ui_skin/sb-plaque-phone.svg` |  | 底部狀態列的零件：sb-plaque 天數牌（上緣有太陽走的軌道）、sb-cap 儀表頭的齒輪圈 | 小牌匾、圓形圖示的框 | css/core/status_bar_phone.css | 程式畫的 svg（12-23），直接改檔就好 |
| `ui_skin/sb-plaque.svg` |  | 底部狀態列的零件：sb-plaque 天數牌（上緣有太陽走的軌道）、sb-cap 儀表頭的齒輪圈 | 小牌匾、圓形圖示的框 | css/core/status_bar.css | 程式畫的 svg（12-23），直接改檔就好 |
| `ui_skin/ui2-badge.webp`、`ui_skin/ui2-bar-fill.webp`、`ui_skin/ui2-bar-frame.webp`、`ui_skin/ui2-card-a.webp`、`ui_skin/ui2-card-b.webp`、`ui_skin/ui2-counter.webp`、`ui_skin/ui2-hourglass.webp`、`ui_skin/ui2-lantern-dim.webp`、`ui_skin/ui2-lantern-lit.webp`、`ui_skin/ui2-light-thread.webp`、`ui_skin/ui2-lobby-badge-dot.webp`、`ui_skin/ui2-lobby-badge-plate.webp`、`ui_skin/ui2-lobby-banner.webp`、`ui_skin/ui2-lobby-card.webp`、`ui_skin/ui2-lobby-frame.webp`、`ui_skin/ui2-more-tab.webp`、`ui_skin/ui2-new.webp`、`ui_skin/ui2-opt-1.webp`、`ui_skin/ui2-opt-2.webp`、`ui_skin/ui2-opt-3.webp`、`ui_skin/ui2-tabx-map-1.webp`、`ui_skin/ui2-tabx-map-2.webp` | 180×116、365×85、472×115、199×191、198×191、353×175、90×143、119×209、219×126、187×179、213×95、536×51、260×137、411×382、252×57、90×92、230×148、244×159、242×152、480×84 | 介面重塑的共通零件（框、條、徽章、印章…） | 各廳 | （還沒接） | assets/ui2/P-1～P-13（11-13，41f45c13） |
| `ui_skin/ui2-card-1.webp`、`ui_skin/ui2-card-2.webp`、`ui_skin/ui2-card-3.webp`、`ui_skin/ui2-pedestal-dim.webp`、`ui_skin/ui2-seal.webp`、`ui_skin/ui2-strip.webp` | 193×210、211×228、274×211、138×168、459×113 | 介面重塑的共通零件（框、條、徽章、印章…） | 各廳 | css/core/onescreen.css | assets/ui2/P-1～P-13（11-13，41f45c13） |
| `ui_skin/ui2-cork.webp` | 256×256 | 介面重塑的共通零件（框、條、徽章、印章…） | 各廳 | css/core/onescreen.css、css/rooms/crate_home.css | assets/ui2/P-1～P-13（11-13，41f45c13） |
| `ui_skin/ui2-drawer.webp`、`ui_skin/ui2-handle.webp` | 777×219、483×152 | 介面重塑的共通零件（框、條、徽章、印章…） | 各廳 | css/core/onescreen.css、css/rooms/casino/race.css、css/rooms/crate_home.css | assets/ui2/P-1～P-13（11-13，41f45c13） |
| `ui_skin/ui2-easel.webp` | 149×257 | 介面重塑的共通零件（框、條、徽章、印章…） | 各廳 | css/rooms/gallery.css、css/rooms/gallery_wall.css | assets/ui2/P-1～P-13（11-13，41f45c13） |
| `ui_skin/ui2-frame.webp` | 220×253 | 介面重塑的共通零件（框、條、徽章、印章…） | 各廳 | css/rooms/gallery_wall.css、css/rooms/hall.css | assets/ui2/P-1～P-13（11-13，41f45c13） |
| `ui_skin/ui2-lobby-badge.webp`、`ui_skin/ui2-ped-1.webp` | 177×178、225×201 | 介面重塑的共通零件（框、條、徽章、印章…） | 各廳 | css/rooms/hall.css | assets/ui2/P-1～P-13（11-13，41f45c13） |
| `ui_skin/ui2-lobby-column.webp`、`ui_skin/ui2-lobby-ribbon.webp`、`ui_skin/ui2-task-card-done.webp`、`ui_skin/ui2-task-card-on.webp` | 108×396、339×95、198×269、202×272 | 介面重塑的共通零件（框、條、徽章、印章…） | 各廳 | css/rooms/lobby.css | assets/ui2/P-1～P-13（11-13，41f45c13） |
| `ui_skin/ui2-magic-circle.webp`、`ui_skin/ui2-orb.webp`、`ui_skin/ui2-pedestal-lit.webp` | 423×348、217×158、283×211 | 介面重塑的共通零件（框、條、徽章、印章…） | 各廳 | css/core/onescreen.css、rooms/fusion/fusion_3d.js | assets/ui2/P-1～P-13（11-13，41f45c13） |
| `ui_skin/ui2-ped-2.webp` | 226×204 | 介面重塑的共通零件（框、條、徽章、印章…） | 各廳 | css/rooms/hall.css、css/rooms/workshop.css | assets/ui2/P-1～P-13（11-13，41f45c13） |
| `ui_skin/ui2-rosette.webp` | 135×234 | 介面重塑的共通零件（框、條、徽章、印章…） | 各廳 | css/core/onescreen.css、rooms/gallery/gallery_ui.js | assets/ui2/P-1～P-13（11-13，41f45c13） |
| `ui_skin/ui2-side.webp` | 341×388 | 介面重塑的共通零件（框、條、徽章、印章…） | 各廳 | css/core/onescreen.css、css/panels/pass.css、css/rooms/hallnow.css | assets/ui2/P-1～P-13（11-13，41f45c13） |
| `ui_skin/ui2-slot-1.webp` | 230×236 | 介面重塑的共通零件（框、條、徽章、印章…） | 各廳 | css/core/onescreen.css、css/panels/pass.css、css/rooms/casino/race.css | assets/ui2/P-1～P-13（11-13，41f45c13） |
| `ui_skin/ui2-slot-2.webp` | 230×236 | 介面重塑的共通零件（框、條、徽章、印章…） | 各廳 | css/core/onescreen.css、css/rooms/crate_home.css、css/rooms/crate_pick.css | assets/ui2/P-1～P-13（11-13，41f45c13） |
| `ui_skin/ui2-tabx-brass-1.webp`、`ui_skin/ui2-tabx-leather-1.webp` | 476×82、477×81 | 介面重塑的共通零件（框、條、徽章、印章…） | 各廳 | css/core/tabx.css、css/rooms/hall.css | assets/ui2/P-1～P-13（11-13，41f45c13） |
| `ui_skin/ui2-tabx-brass-2.webp` | 478×82 | 介面重塑的共通零件（框、條、徽章、印章…） | 各廳 | css/core/tabx.css、css/core/under_frame.css、css/rooms/casino/seats.css | assets/ui2/P-1～P-13（11-13，41f45c13） |
| `ui_skin/ui2-tabx-leather-2.webp`、`ui_skin/ui2-tabx-slate-1.webp`、`ui_skin/ui2-tabx-slate-2.webp`、`ui_skin/ui2-tabx-velvet-2.webp`、`ui_skin/ui2-tabx-wood-2.webp` | 477×81、478×82、476×82 | 介面重塑的共通零件（框、條、徽章、印章…） | 各廳 | css/core/tabx.css | assets/ui2/P-1～P-13（11-13，41f45c13） |
| `ui_skin/ui2-tabx-parchment-1.webp`、`ui_skin/ui2-tabx-parchment-2.webp` | 476×90、483×90 | 介面重塑的共通零件（框、條、徽章、印章…） | 各廳 | css/core/tabx.css、css/panels/pass.css | assets/ui2/P-1～P-13（11-13，41f45c13） |
| `ui_skin/ui2-tabx-velvet-1.webp` | 476×81 | 介面重塑的共通零件（框、條、徽章、印章…） | 各廳 | css/core/tabx.css、css/rooms/casino/seats.css | assets/ui2/P-1～P-13（11-13，41f45c13） |
| `ui_skin/ui2-tabx-wood-1.webp` | 478×82 | 介面重塑的共通零件（框、條、徽章、印章…） | 各廳 | css/core/tabx.css、css/rooms/casino/seats.css、css/rooms/hall.css | assets/ui2/P-1～P-13（11-13，41f45c13） |
| `ui_skin/ui2-task-card.webp` | 199×270 | 介面重塑的共通零件（框、條、徽章、印章…） | 各廳 | css/rooms/lobby.css、css/rooms/lobby_phone.css | assets/ui2/P-1～P-13（11-13，41f45c13） |
| `ui_skin/ui2-title.webp` | 500×116 | 介面重塑的共通零件（框、條、徽章、印章…） | 各廳 | css/core/onescreen.css、css/panels/pass.css、css/rooms/gallery_wall.css | assets/ui2/P-1～P-13（11-13，41f45c13） |
| `ui_skin/ui2-velvet.webp` | 244×121 | 介面重塑的共通零件（框、條、徽章、印章…） | 各廳 | css/rooms/gallery_wall.css、css/rooms/lobby_phone.css | assets/ui2/P-1～P-13（11-13，41f45c13） |

### 底和材質

| 檔（web/public 底下） | 尺寸 | 是什麼 | 可以用在 | 現在哪些畫面用 | 從哪切的 |
|---|---|---|---|---|---|
| `bank/brush.webp` | 320×120 | 金屬的拉絲：橫的細紋，透明底的白色 | 疊在漸層上（background-blend-mode: soft-light）；要金屬卡面直接加 class bank-plate | css/rooms/bank/bank_mark.css、css/rooms/bank/bank_mini.css | 程式畫的：tools/assets/bank_mark.cjs（12-24），要改改那支重跑 |
| `cellar_board/crate-side.webp` | 256×256 | 木箱側面（直木板，上緣一條橫木和銅釘）、箱子外框木頭（橫的，上下金邊）。左右接得起來 | 木箱、櫃子、台子的側面；外框轉 90 度就是直的 | rooms/cellar/board_view.js | kit/wood-fill 加工（12-22） |
| `cellar_board/frame-wood.webp` | 256×64 | 木箱側面（直木板，上緣一條橫木和銅釘）、箱子外框木頭（橫的，上下金邊）。左右接得起來 | 木箱、櫃子、台子的側面；外框轉 90 度就是直的 | css/rooms/crate.css、css/rooms/crate_home.css、css/rooms/crate_walk.css | kit/wood-fill 加工（12-22） |
| `cellar_board/litter-4.webp` | 512×512 | 地下 B4 地上泡過水的紙，去背，2×2 格四種：單張、兩張疊、撕角、摺過 | 散在 B4 棋盤的地上（board_view.js 的 litter） | rooms/cellar/board_view.js | tools/assets/cellar_papers.py 畫的（12-22） |
| `cellar_fight/map-b1.webp` | 512×512 | 地下各層的材質：B1 舊木板 | 地板、木頭的面；地下選路的底 | rooms/cellar/board_view.js、rooms/cellar/crate_view.js | assets/cellar2 1-1、1-4（41f45c13） |
| `cellar_fight/map-b2.webp` | 512×512 | 地下各層的材質：B2 碎石板 | 地板、石牆；地下選路的底 | css/rooms/crate.css、rooms/cellar/board_view.js、rooms/cellar/crate_view.js | assets/cellar2 1-1、1-4（41f45c13） |
| `cellar_fight/map-b3.webp` | 512×512 | 地下各層的材質：B3 綠色花紋壁紙 | 牆（是壁紙，不要當地板）；地下選路的底 | rooms/cellar/board_view.js、rooms/cellar/crate_view.js | assets/cellar2 1-1、1-4（41f45c13） |
| `cellar_fight/map-b4.webp` | 512×512 | 地下各層的材質：B4 泡過水的紙 | 地板；地下選路的底 | rooms/cellar/board_view.js、rooms/cellar/crate_view.js | assets/cellar2 1-1、1-4（41f45c13） |
| `cellar_fight/map-b5.webp` | 512×512 | 地下各層的材質：B5 空白的紙（淡格線） | 地板、牆；地下選路的底 | rooms/cellar/board_view.js、rooms/cellar/crate_view.js | assets/cellar2 1-1、1-4（41f45c13） |
| `diner/board.webp` | 256×183 | 餐車的木檯面（有接縫，改用 kit/wood-fill 鋪）／黑板 | 木質底、黑板說明板 | css/rooms/casino/diner.css | 餐車 D-3（11-20） |
| `diner/counter.webp` | 256×256 | 餐車的木檯面（有接縫，改用 kit/wood-fill 鋪）／黑板 | 木質底、黑板說明板 | （還沒接） | 餐車 D-3（11-20） |
| `gl/brush.webp`、`gl/fiber-suits.webp`、`gl/fiber-tone.webp`、`gl/fiber.webp`、`gl/glaze.webp`、`gl/grain.webp`、`gl/hide-tone.webp`、`gl/hide.webp`、`gl/pile-tone.webp`、`gl/pile.webp`、`gl/room.png`、`gl/speck.webp`、`gl/weave.webp` | 256×256、512×512、768×248、128×128 | 立體畫面的材質（花紋、凹凸、顏色、反光） | three.js 的立體物件，從 gl_mats.js 叫名字用；平面的介面不要直接拿 | （還沒接） | 程式畫的：tools/dev/shot/mats_bake.cjs（12-23），要改改那支重跑 |
| `kit/parch-torn-edge.webp` | 321×120 | 羊皮紙底／撕邊紙 | 紙質的卡、便箋、書頁 | （還沒接） | assets/panel-kit/parch-raw、parch-edge-raw（41f45c13） |
| `kit/parch.webp` | 512×512 | 羊皮紙底／撕邊紙 | 紙質的卡、便箋、書頁 | css/core/onescreen_flow.css、css/core/pickgrid.css、css/core/under_frame.css | assets/panel-kit/parch-raw、parch-edge-raw（41f45c13） |
| `kit/wine.webp` | 512×512 | 酒紅絨面牌 | 標題、緞帶底 | css/rooms/gallery_wall.css、css/rooms/hall.css、css/rooms/lobby.css | assets/panel-kit/wine-raw（41f45c13） |

### 按鈕和標籤

| 檔（web/public 底下） | 尺寸 | 是什麼 | 可以用在 | 現在哪些畫面用 | 從哪切的 |
|---|---|---|---|---|---|
| `cellar_fight/act.webp`、`cellar_fight/card-1.webp`、`cellar_fight/card-2.webp`、`cellar_fight/card.webp` | 666×112、293×420、586×420 | 打怪介面零件：按鈕、血條、行動牌、告示、環 | 打怪畫面 | rooms/cellar/board_view.js | assets/cellar2 3-8～3-17（11-13，41f45c13） |
| `cellar_fight/bar-channel.webp`、`cellar_fight/bar-red.webp` | 269×36 | 打怪介面零件：按鈕、血條、行動牌、告示、環 | 打怪畫面 | css/rooms/crate.css、rooms/cellar/board_view.js | assets/cellar2 3-8～3-17（11-13，41f45c13） |
| `ui_skin/ui2-tab-1.webp`、`ui_skin/ui2-tab-2.webp` | 270×133、274×137 | 頁籤牌子（銅牌，選中／沒選） | 每個廳的頁籤 | css/core/onescreen.css、css/rooms/office.css | assets/ui2/P-13_tab-plates（41f45c13）；docs/素材/頁籤牌子素材.md |

### 圖示和印章

| 檔（web/public 底下） | 尺寸 | 是什麼 | 可以用在 | 現在哪些畫面用 | 從哪切的 |
|---|---|---|---|---|---|
| `badges/badge_board.webp`、`badges/badge_casino.webp`、`badges/badge_cellar.webp`、`badges/badge_codex.webp`、`badges/badge_fusion.webp`、`badges/badge_gallery.webp`、`badges/badge_lobby.webp`、`badges/badge_office.webp` | 256×256 | 館友證的九枚廳徽章（每個廳一枚） | 館友證、任何要代表一個廳的小章 | panels/ui_pass.js | 12-11 加（館友證放九枚廳徽章） |
| `badges/badge_hall.webp` | 256×256 | 館友證的九枚廳徽章（每個廳一枚） | 館友證、任何要代表一個廳的小章 | panels/ui_pass.js、rooms/hall/hall_visit.js | 12-11 加（館友證放九枚廳徽章） |
| `bank/card-y.svg`、`bank/chip.svg`、`bank/word.svg` |  | Yuga Bot 銀行的標誌（一組線圍成圓，中間是 Y）和昱佩嵐卡：icon 藍底小標誌、word 行名、card-y 卡上的大 Y、chip 晶片 | 銀行的標題、小銀行、金屬卡面；公告、宣傳圖也可以用 icon | css/rooms/bank/bank_mark.css | 程式畫的：tools/assets/bank_mark.cjs（12-24），要改改那支重跑 |
| `bank/icon.svg` |  | Yuga Bot 銀行的標誌（一組線圍成圓，中間是 Y）和昱佩嵐卡：icon 藍底小標誌、word 行名、card-y 卡上的大 Y、chip 晶片 | 銀行的標題、小銀行、金屬卡面；公告、宣傳圖也可以用 icon | css/rooms/bank/bank_mini.css、css/rooms/bank/bank_nav.css | 程式畫的：tools/assets/bank_mark.cjs（12-24），要改改那支重跑 |
| `casino/hamachi-mark-tall.webp`、`casino/hamachi-mark.webp` | 1120×860、2048×464 | Hamachi Casino 的金色標誌，透明底（橫的 2048×464；tall 是直的 1120×860） | 公告、宣傳圖、招牌；放深色底，淺色底會看不清楚。遊戲畫面直接用 casino_mark.js 的 markEl 畫，不要讀這張 | （還沒接） | 程式畫的：tools/assets/casino_mark.cjs（12-23），要改改 casino_mark.js |
| `casino/holdem_pick_god.webp`、`casino/holdem_pick_trad.webp` | 440×343、440×351 | 德州開桌選玩法兩張牌子裡的小圖，透明底（trad：牌和籌碼；god：牌、眼鏡、戒指） | 只給德州開桌那兩張牌子；電腦手機共用 | （還沒接） | 美術統籌用程式畫的東西拍的（12-27） |
| `cellar_board/act-hat.webp` | 448×112 | 帽子給的招的動作圖示。一張 4 格，每格 112：1「放燈」2「再動壹次」3「丟瓜子」4「真的嗎」；跟 act 同一套框，深藍底＝一個人做的 | 戴燈籠帽、蝴蝶結、瓜子項鍊、這是真的嗎帽時的按鈕；24px 看得出來 | rooms/cellar/board_icons.js | 美術統籌用 SVG 畫的（12-23） |
| `cellar_board/act-machine.webp` | 448×112 | 大機關的動作圖示。一張 4 格，每格 112：1 拉吊桿 2 推倒書架 3 推推車 4 拉轉台；跟 act 同一套框 | 地下機關房，站在拉桿、書架、推車旁邊時的按鈕（board_icons.js 的 crateIcon）；24px 看得出來 | rooms/cellar/board_icons.js | 美術統籌用 SVG 畫的（12-25） |
| `cellar_board/act.webp` | 1680×112 | 地下格子盤的動作圖示。一張 15 格，每格 112：1 推 2 大力推 3 看懂 4 說話 5 安撫 6 鼓舞 7 撞開 8 全隊鼓勁 9 擋一下 10 看看 11 遞給 12 還給牠 13 扶起 14 走 15 結束回合；深藍底＝一個人做的，酒紅底＝全隊的 | 任何同樣動作的按鈕；24px 看得出來 | rooms/cellar/board_icons.js | 3、9、14 是 cellar_fight/act 的原圖，6、8 是 act-team；1、5、11、12、13 是 SVG 重畫的（扶起用遊戲裡佩佩的造型）；其他用原圖的手、紙箱和 SVG 拼（12-22） |
| `cellar_board/got.webp` | 864×96 | 結果卡「這次拿到的」小銅章。一張 9 格，每格 96：1 靈感 2 走過一層 3 解鎖 4 鑰匙 5 書 6 怪物圖鑑 7 守門掉的 8 要休息 9 看懂的句子；跟 kit/icon-san、chip-coin 同一種銅環 | 獎勵清單、解鎖提示、圖鑑 | css/rooms/crate.css、css/rooms/crate_wall.css | tools/assets/got_medals.cjs 畫的（12-22） |
| `cellar_board/place.webp` | 384×96 | 小銅章，一張 4 格，每格 96：1 太陽 今天 2 日曆 這週 3 箭靶 試煉 4 腳印 直接探索 | 地下入口「去哪裡」的卡；也可以當今天、這週的記號 | css/rooms/crate_home.css | tools/assets/got_medals.cjs 畫的（12-22） |
| `kit/chip-coin.webp` | 96×95 | 銅籌碼／米色小券／心情（日出銅章）／理智（水滴銅章） | 價錢、獎勵、任務獎勵文字旁、狀態 | css/rooms/casino/diner.css、css/rooms/gallery_plate.css、rooms/cellar/crate_gift.js | 餐車 D-6（翊文 11-20 生，原圖不進 repo） |
| `kit/icon-mood.webp`、`kit/ticket.webp` | 96×95、128×80 | 銅籌碼／米色小券／心情（日出銅章）／理智（水滴銅章） | 價錢、獎勵、任務獎勵文字旁、狀態 | css/rooms/casino/diner.css | 餐車 D-6（翊文 11-20 生，原圖不進 repo） |
| `kit/icon-san.webp` | 96×96 | 銅籌碼／米色小券／心情（日出銅章）／理智（水滴銅章） | 價錢、獎勵、任務獎勵文字旁、狀態 | css/rooms/casino/diner.css、css/rooms/crate.css、css/rooms/crate_wall.css | 餐車 D-6（翊文 11-20 生，原圖不進 repo） |
| `lobby/nav-bag.webp`、`lobby/nav-board.webp`、`lobby/nav-calendar.webp`、`lobby/nav-fusion.webp`、`lobby/nav-mail.webp`、`lobby/nav-office.webp`、`lobby/nav-origin.webp`、`lobby/nav-pillow.webp`、`lobby/nav-rank.webp`、`lobby/nav-shop.webp`、`lobby/nav-story.webp`、`lobby/nav-workshop.webp` | 96×96 | 頂欄的房間圖示（96px） | 導覽列、手機下排 | css/rooms/lobby.css、panels/ui_weekcard.js | assets/nav/_sheet-16（翊文 11-11 生，41f45c13；assets/nav/ 還留切好的 png） |
| `lobby/nav-bank.webp`、`lobby/nav-gallery.webp` | 96×96 | 頂欄的房間圖示（96px） | 導覽列、手機下排 | css/rooms/lobby.css、panels/ui_weekcard.js、rooms/gallery/gallery_ui.js | assets/nav/_sheet-16（翊文 11-11 生，41f45c13；assets/nav/ 還留切好的 png） |
| `lobby/nav-casino.webp`、`lobby/nav-menu.webp` | 96×96 | 頂欄的房間圖示（96px） | 導覽列、手機下排 | css/core/status_bar_phone.css、css/rooms/lobby.css、panels/ui_weekcard.js | assets/nav/_sheet-16（翊文 11-11 生，41f45c13；assets/nav/ 還留切好的 png） |
| `lobby/nav-cellar.webp` | 96×96 | 頂欄的房間圖示（96px） | 導覽列、手機下排 | css/rooms/lobby.css、panels/ui_weekcard.js、rooms/hall/hall_visit.js | assets/nav/_sheet-16（翊文 11-11 生，41f45c13；assets/nav/ 還留切好的 png） |
| `lobby/nav-codex.webp` | 96×96 | 頂欄的房間圖示（96px） | 導覽列、手機下排 | css/rooms/lobby.css、css/rooms/lobby_phone.css、panels/ui_weekcard.js | assets/nav/_sheet-16（翊文 11-11 生，41f45c13；assets/nav/ 還留切好的 png） |
| `lobby/nav-hall.webp` | 96×96 | 頂欄的房間圖示（96px） | 導覽列、手機下排 | css/rooms/lobby.css、panels/ui_weekcard.js、rooms/hall/hall_parts.js | assets/nav/_sheet-16（翊文 11-11 生，41f45c13；assets/nav/ 還留切好的 png） |
| `lobby/nav-lobby.webp` | 96×96 | 頂欄的房間圖示（96px） | 導覽列、手機下排 | css/core/status_bar_phone.css、css/rooms/hallnow.css、css/rooms/lobby.css | assets/nav/_sheet-16（翊文 11-11 生，41f45c13；assets/nav/ 還留切好的 png） |
| `lobby/nav-pass.webp`、`lobby/nav-today.webp` | 96×96 | 頂欄的房間圖示（96px） | 導覽列、手機下排 | css/core/status_bar_phone.css、css/rooms/lobby.css、css/rooms/lobby_phone.css | assets/nav/_sheet-16（翊文 11-11 生，41f45c13；assets/nav/ 還留切好的 png） |
| `lobby/seal-dark.webp`、`lobby/seal-gold.webp`、`lobby/seal-green.webp`、`lobby/seal-wine.webp` | 128×128 | 大廳右欄的小圓章 | 週章、委託、靈感、收藏的數字章 | （還沒接） | assets/ui 印章（41f45c13） |
| `lobby/st-chips.webp`、`lobby/st-day.webp`、`lobby/st-insp.webp`、`lobby/st-mood.webp`、`lobby/st-myth.webp`、`lobby/st-poss.webp`、`lobby/st-quirk.webp`、`lobby/st-san.webp`、`lobby/st-track.webp` | 64×64 | 狀態列小圖示（64px）：天數、心情、理智、靈感、週章… | 狀態列、任何要小圖示的數字 | css/rooms/lobby.css | assets/status/_icons-11（11-11，41f45c13；assets/status/ 還留切好的 png） |
| `lobby/st-jobs.webp`、`lobby/st-stamps.webp` | 64×64 | 狀態列小圖示（64px）：天數、心情、理智、靈感、週章… | 狀態列、任何要小圖示的數字 | css/rooms/lobby.css、css/rooms/lobby_phone.css | assets/status/_icons-11（11-11，41f45c13；assets/status/ 還留切好的 png） |

### 人物頭像

| 檔（web/public 底下） | 尺寸 | 是什麼 | 可以用在 | 現在哪些畫面用 | 從哪切的 |
|---|---|---|---|---|---|
| `tasks/giver-yuga.webp` | 256×256 | 任務交代人頭像（Yuga Bot：玩家 Yuga 手繪，決定 0147；其他五位用程式畫的剪影 SVG，在 web/src/panels/ui_giver_bust.js，每位不同：堂主＝瓜皮帽加字條、郵差＝前簷帽加郵包和信、店員＝側簷帽加名牌和小帳、阿秤＝毛巾加秤、號碼機＝機器加叫號紙；由 ui_tasks.js 的 giverAv 接上，顏色在 GIVER_TONE） | 任務卡、任務板、小橫幅 | panels/ui_tasks.js、rooms/casino/ui_casino_blackjack.js、rooms/casino/ui_casino_table.js | 翊文給的手機截圖（原圖不進 repo） |

### 品項和道具插畫

| 檔（web/public 底下） | 尺寸 | 是什麼 | 可以用在 | 現在哪些畫面用 | 從哪切的 |
|---|---|---|---|---|---|
| `casino/desk-choco.webp`、`casino/desk-ink.webp`、`casino/desk-meta-on.webp`、`casino/desk-meta.webp`、`casino/desk-radio.webp`、`casino/desk-regret.webp`、`casino/desk-ring-black.webp`、`casino/desk-ring-chain.webp`、`casino/desk-ring-gear.webp`、`casino/desk-ring-gold.webp`、`casino/desk-ring-pepe.webp`、`casino/desk-ring-ruby.webp`、`casino/desk-ring-seal.webp`、`casino/desk-ring-silver.webp`、`casino/desk-ring-square.webp`、`casino/desk-ring-wood.webp`、`casino/desk-ring.webp`、`casino/desk-swap.webp`、`casino/desk-us.webp`、`casino/desk-vinyl.webp`、`casino/desk-west.webp` | 288×288 | 德州賭神版道具擺在桌上的樣子（立體造型拍的，去背有影子，288×288；拍法 tools/dev/shot/desk.models.js） | 德州賭神版牌桌下方的道具 | （還沒接） |  |
| `casino/flip-meta.webp` | 2016×144 | 道具列換格的長條圖（一張 14 格，每格 144×144）：元宇宙眼鏡翻成後悔眼鏡 | holdem_item_fx.js 的 itemFlip | （還沒接） | tools/dev/shot/props_bake.cjs --page desk.models.js 拍的（12-28） |
| `casino/item-choco.webp`、`casino/item-ink.webp`、`casino/item-meta-on.webp`、`casino/item-meta.webp`、`casino/item-radio.webp`、`casino/item-regret.webp`、`casino/item-ring-black.webp`、`casino/item-ring-chain.webp`、`casino/item-ring-gear.webp`、`casino/item-ring-gold.webp`、`casino/item-ring-pepe.webp`、`casino/item-ring-ruby.webp`、`casino/item-ring-seal.webp`、`casino/item-ring-silver.webp`、`casino/item-ring-square.webp`、`casino/item-ring-wood.webp`、`casino/item-ring.webp`、`casino/item-swap.webp`、`casino/item-us.webp`、`casino/item-west.webp` | 144×144 | 德州賭神版七樣道具的去背小圖（從立體造型拍的，144×144） | 桌邊圖示、開幕禮、獎勵 | （還沒接） | tools/dev/shot/props_bake.cjs 拍的（12-26），造型在 web/src/rooms/casino/holdem_things_3d.js |
| `casino/turn-choco.webp`、`casino/turn-ink.webp`、`casino/turn-meta.webp`、`casino/turn-radio.webp`、`casino/turn-regret.webp`、`casino/turn-ring-black.webp`、`casino/turn-ring-chain.webp`、`casino/turn-ring-gear.webp`、`casino/turn-ring-gold.webp`、`casino/turn-ring-pepe.webp`、`casino/turn-ring-ruby.webp`、`casino/turn-ring-seal.webp`、`casino/turn-ring-silver.webp`、`casino/turn-ring-square.webp`、`casino/turn-ring-wood.webp`、`casino/turn-ring.webp`、`casino/turn-swap.webp`、`casino/turn-us.webp`、`casino/turn-west.webp` | 3840×120 | 德州賭神版七樣道具慢慢轉的長條圖（一張 32 格，每格 120×120，從左轉到右） | 道具小卡（樣式 hdi-turn，來回播） | （還沒接） | tools/dev/shot/props_bake.cjs 拍的（12-26），造型在 web/src/rooms/casino/holdem_things_3d.js |
| `cellar_board/prop-archive-box.webp`、`cellar_board/prop-binders.webp`、`cellar_board/prop-cabinet.webp`、`cellar_board/prop-carpet-roll.webp`、`cellar_board/prop-carton.webp`、`cellar_board/prop-frame-oval.webp`、`cellar_board/prop-frame-tall.webp`、`cellar_board/prop-frame-wide.webp` | 256×145、256×151、203×256、256×132、256×208、183×256、169×256、256×243 | B2～B4 的小擺設：捲起來的地毯、空畫框三種（橢圓、橫的、直的）、檔案櫃、檔案盒、資料夾、紙箱。去背 | 地圖的 decor、put，見 shared/cellar/scene.js 的 SCENE_ART | core/ui_bundle.js | tools/assets/cellar_layers.py 做的（12-22） |
| `cellar_board/prop-bell.webp`、`cellar_board/prop-bucket.webp`、`cellar_board/prop-chair.webp`、`cellar_board/prop-cocoa.webp`、`cellar_board/prop-crib.webp`、`cellar_board/prop-glove.webp`、`cellar_board/prop-lost-box.webp`、`cellar_board/prop-sewing-kit.webp`、`cellar_board/prop-shoes.webp`、`cellar_board/prop-torch.webp`、`cellar_board/prop-umbrella.webp` | 256×256、187×256、189×256、222×256、256×253、256×213、227×256、256×186、115×256 | B1 的小擺設：椅子、舊傘、號碼機、水桶、針線包、招領箱、鞋、衣帽架、小夜燈、熱可可、小抄。去背，長邊 256，光從左上 | 地下的場景擺設、道具圖 | core/ui_bundle.js | SVG 畫的（12-22），沒有生成原圖 |
| `cellar_board/prop-bundle.webp` | 256×256 | B1 的小擺設：椅子、舊傘、號碼機、水桶、針線包、招領箱、鞋、衣帽架、小夜燈、熱可可、小抄。去背，長邊 256，光從左上 | 地下的場景擺設、道具圖 | core/ui_bundle.js、rooms/cellar/crate_rules.js | SVG 畫的（12-22），沒有生成原圖 |
| `cellar_board/prop-chest.webp` | 256×226 | B1 的小擺設：椅子、舊傘、號碼機、水桶、針線包、招領箱、鞋、衣帽架、小夜燈、熱可可、小抄。去背，長邊 256，光從左上 | 地下的場景擺設、道具圖 | core/ui_bundle.js、rooms/cellar/crate_got.js | SVG 畫的（12-22），沒有生成原圖 |
| `cellar_board/prop-hat-box.webp` | 245×256 | B1 的小擺設：椅子、舊傘、號碼機、水桶、針線包、招領箱、鞋、衣帽架、小夜燈、熱可可、小抄。去背，長邊 256，光從左上 | 地下的場景擺設、道具圖 | core/ui_bundle.js、css/rooms/crate.css | SVG 畫的（12-22），沒有生成原圖 |
| `cellar_board/prop-hat-stand.webp` | 143×256 | B1 的小擺設：椅子、舊傘、號碼機、水桶、針線包、招領箱、鞋、衣帽架、小夜燈、熱可可、小抄。去背，長邊 256，光從左上 | 地下的場景擺設、道具圖 | core/ui_bundle.js、rooms/workshop/workshop_hat.js | SVG 畫的（12-22），沒有生成原圖 |
| `cellar_board/prop-nightlight.webp` | 232×256 | B1 的小擺設：椅子、舊傘、號碼機、水桶、針線包、招領箱、鞋、衣帽架、小夜燈、熱可可、小抄。去背，長邊 256，光從左上 | 地下的場景擺設、道具圖 | core/ui_bundle.js、rooms/cellar/board_flat.js、rooms/cellar/board_view.js | SVG 畫的（12-22），沒有生成原圖 |
| `cellar_board/prop-number-machine.webp` | 162×256 | B1 的小擺設：椅子、舊傘、號碼機、水桶、針線包、招領箱、鞋、衣帽架、小夜燈、熱可可、小抄。去背，長邊 256，光從左上 | 地下的場景擺設、道具圖 | core/ui_bundle.js、rooms/cellar/crate_view.js | SVG 畫的（12-22），沒有生成原圖 |
| `diner/food-admiral.webp`、`diner/food-chicken.webp`、`diner/food-feast.webp`、`diner/food-juice.webp`、`diner/food-sushi.webp`、`diner/food-tea.webp`、`diner/food-ticket1.webp`、`diner/food-ticket11.webp` | 209×215、210×213、209×213、210×215、212×212 | 餐車品項插畫（烤雞、啤酒、壽司、分享餐、葡萄酒、白蘭地、1 抽券、11 抽券） | 品項卡、獎勵、任務 | （還沒接） | 餐車 D-7 八格＋D-7_beer（11-20） |
| `diner/m-admiral.webp`、`diner/m-chicken.webp`、`diner/m-feast.webp`、`diner/m-juice.webp`、`diner/m-reader.webp`、`diner/m-sushi.webp`、`diner/m-tea.webp`、`diner/m-ticket1.webp`、`diner/m-ticket11.webp` | 192×192 | 餐車八樣食物和刷卡機的去背小圖（從立體造型拍的，192×192） | 菜單小圖、獎勵、任務 | rooms/casino/ui_casino_diner.js | tools/dev/shot/props_bake.cjs 拍的（12-25），造型在 web/src/fx/things_diner.js |
| `diner/prop-board.webp` | 240×194 | 餐車道具：便條紙、杯墊小杯、空托盤、小黑板雕花框 | 字條、托盤、說明板 | （還沒接） | 餐車 D-8（11-20） |
| `diner/prop-cup.webp`、`diner/prop-tray.webp` | 120×103、240×132 | 餐車道具：便條紙、杯墊小杯、空托盤、小黑板雕花框 | 字條、托盤、說明板 | rooms/casino/ui_casino_diner.js | 餐車 D-8（11-20） |
| `diner/prop-note.webp` | 240×308 | 餐車道具：便條紙、杯墊小杯、空托盤、小黑板雕花框 | 字條、托盤、說明板 | css/rooms/casino/diner.css | 餐車 D-8（11-20） |
| `gallery/chest-copper-back.webp`、`gallery/chest-copper-front.webp`、`gallery/chest-gold-back.webp`、`gallery/chest-gold-front.webp`、`gallery/chest-silver-back.webp`、`gallery/chest-silver-front.webp` | 420×460 | 打開的寶箱，金、銀、舊銅三色，各分後面（蓋子、內襯、錢幣）和前面（前板、鎖）兩張，疊起來剛好對上，東西可以夾在中間 | 展廳的展台（hall_parts.js 的 hallPed，限定收藏 chest-*） | core/art.js | tools/dev/shot/props_bake.cjs 用立體材料庫算的，要改樣子改 props.page.js 再跑 |
| `gallery/mood-angry-back.webp`、`gallery/mood-angry-front.webp`、`gallery/mood-happy-back.webp`、`gallery/mood-happy-front.webp` | 420×460 | 圖鑑收滿送的展台：馬戲團的鼓、黑色火山石。各分後面（整座）和前面（現在是空的）兩張，疊起來剛好對上。從立體拍下來 | 展廳的展台；造型在 web/src/fx/things_codex.js，改了用 tools/dev/shot/props_bake.cjs 重拍 | core/art.js |  |
| `week/hat.webp`、`week/ink.webp`、`week/race.webp` | 960×720 | 每週主打圖卡的插圖（960×720、去背、不寫字，重點在中間 640×640） | 每週圖卡（ui_weekcard.js）；規格在 content/schedule/highlights.md | core/mock/week_mock.js | 12-27 樣圖的 3D 模型照圖再合成 |
| `workshop/hat-plinth.webp` | 432×100 | 矮的木頭圓台，邊上一圈細銅線，從稍微上面看下去。去背 | 手作坊帽子說明卡的小展示窗，立體的帽子放在上面；別的小東西要有地方放也可以用 | rooms/workshop/workshop_hat.js | tools/dev/shot/props_bake.cjs 用立體材料庫算的，要改樣子改 props.page.js 的 plinth 再跑 |

### 房間和場景插畫

| 檔（web/public 底下） | 尺寸 | 是什麼 | 可以用在 | 現在哪些畫面用 | 從哪切的 |
|---|---|---|---|---|---|
| `board/museum_floorplan.webp` | 1344×756 | 文化部寄來的館舍平面圖 | 公佈欄附圖（點了放大） | （還沒接） | 12-11 加（W51 公佈欄） |
| `cellar/banner-iron.webp`、`cellar/notice.webp`、`cellar/scroll.webp` | 621×91、466×272、278×233 | 地下室素材（石牆背景、鐵框石面板、告示、鐵橫條、捲軸、門、展台、稀有度卡、按鈕） | 地下收藏庫畫面 | css/rooms/cellar.css | assets/cellar/_c1～_c5 總表（翊文 11-11 生，41f45c13）；assets/cellar/ 還留著切好的單張 |
| `cellar/bg.webp` | 1024×572 | 地下室素材（石牆背景、鐵框石面板、告示、鐵橫條、捲軸、門、展台、稀有度卡、按鈕） | 地下收藏庫畫面 | css/rooms/cellar.css、css/rooms/crate.css、css/rooms/crate_walk.css | assets/cellar/_c1～_c5 總表（翊文 11-11 生，41f45c13）；assets/cellar/ 還留著切好的單張 |
| `cellar/card-common.webp`、`cellar/card-eldritch.webp`、`cellar/card-epic.webp`、`cellar/card-legend.webp`、`cellar/card-rare.webp` | 198×268、196×268、200×270、197×268 | 地下室素材（石牆背景、鐵框石面板、告示、鐵橫條、捲軸、門、展台、稀有度卡、按鈕） | 地下收藏庫畫面 | css/core/onescreen.css、css/rooms/cellar.css | assets/cellar/_c1～_c5 總表（翊文 11-11 生，41f45c13）；assets/cellar/ 還留著切好的單張 |
| `cellar/door-current.webp`、`cellar/door-locked.webp`、`cellar/door-open.webp`、`cellar/door-sealed.webp`、`cellar/key.webp`、`cellar/medallion.webp`、`cellar/ped-broken.webp`、`cellar/step-disabled.webp`、`cellar/step-hover.webp`、`cellar/step-normal.webp`、`cellar/step-pressed.webp`、`cellar/tag.webp` | 240×353、86×179、180×179、240×234、560×123、220×202 | 地下室素材（石牆背景、鐵框石面板、告示、鐵橫條、捲軸、門、展台、稀有度卡、按鈕） | 地下收藏庫畫面 | （還沒接） | assets/cellar/_c1～_c5 總表（翊文 11-11 生，41f45c13）；assets/cellar/ 還留著切好的單張 |
| `cellar/lantern.webp` | 96×194 | 地下室素材（石牆背景、鐵框石面板、告示、鐵橫條、捲軸、門、展台、稀有度卡、按鈕） | 地下收藏庫畫面 | css/rooms/crate.css、css/rooms/crate_wall.css、rooms/cellar/board_art.js | assets/cellar/_c1～_c5 總表（翊文 11-11 生，41f45c13）；assets/cellar/ 還留著切好的單張 |
| `cellar/ped-glow.webp` | 240×253 | 地下室素材（石牆背景、鐵框石面板、告示、鐵橫條、捲軸、門、展台、稀有度卡、按鈕） | 地下收藏庫畫面 | css/rooms/crate.css、css/rooms/crate_home.css、css/rooms/crate_pick.css | assets/cellar/_c1～_c5 總表（翊文 11-11 生，41f45c13）；assets/cellar/ 還留著切好的單張 |
| `cellar/ped-normal.webp` | 240×234 | 地下室素材（石牆背景、鐵框石面板、告示、鐵橫條、捲軸、門、展台、稀有度卡、按鈕） | 地下收藏庫畫面 | css/rooms/crate_home.css | assets/cellar/_c1～_c5 總表（翊文 11-11 生，41f45c13）；assets/cellar/ 還留著切好的單張 |
| `gallery/bg.webp` | 1707×1280 | 畫廊的背景：深褐暗花壁紙、一條木頭掛畫線和三盞黃銅畫燈、下面是木頭牆裙，左右兩邊酒紅布幕 | 畫廊整間的背景 | core/art.js、css/rooms/gallery_wall.css | 翊文 12-25 生的圖（指令在介面重塑素材清單.md 的 B-7） |
| `lobby/cellar-land.webp`、`lobby/cellar-port.webp` | 636×354、570×471 | 大廳地圖的地下收藏庫那一格：石頭井、螺旋樓梯、底下的火光、提燈（橫式／手機直式） | 蓋在大廳底圖上（ui_lobby.js 的 cellarArt） | （還沒接） | tools/assets/lobby_cellar.cjs 畫的（12-22） |
| `lobby/land.webp` | 1024×572 | 大廳導覽圖底圖（橫式／手機直式） | 大廳 | rooms/lobby/lobby_layer.js、rooms/ui_lobby.js | assets/floorplan（41f45c13） |
| `lobby/plan-a.webp` | 2048×1144 | 大廳那一層的舊圖（照大廳底圖的位置畫的；第二張 01-09 起換） | 大廳「舊圖」鈕打開時疊上去 | core/debug_boot.js、rooms/lobby/lobby_layer.js | PR 2019（翊文 12-30 同意放進來） |
| `lobby/plan-b.webp` | 2048×1144 | 大廳那一層的舊圖（照大廳底圖的位置畫的；第二張 01-09 起換） | 大廳「舊圖」鈕打開時疊上去 | rooms/lobby/lobby_layer.js | PR 2019（翊文 12-30 同意放進來） |
| `lobby/port.webp` | 572×1024 | 大廳導覽圖底圖（橫式／手機直式） | 大廳 | （還沒接） | assets/floorplan（41f45c13） |
| `lookup/clean.webp` | 672×1456 | 全畫面的底圖 | 指定的那個畫面專用，別的地方不要拿來用 | core/debug_boot.js、panels/ui_lookup.js | 12-18 做的 |
| `ui_skin/ui2-bank-chart.webp`、`ui_skin/ui2-bank-tag-down.webp`、`ui_skin/ui2-bank-tag-up.webp` | 240×163、211×121 | 介面重塑的房間背景、書架、書、便箋、銀行零件 | 圖書館、委託櫃台、銀行 | css/rooms/bank/bank.css、rooms/bank/ui_bank.js | assets/ui2/B-*、P-*（41f45c13） |
| `ui_skin/ui2-bank-jar.webp`、`ui_skin/ui2-bank-safe.webp`、`ui_skin/ui2-bank-slot.webp` | 145×134、194×150、301×116 | 介面重塑的房間背景、書架、書、便箋、銀行零件 | 圖書館、委託櫃台、銀行 | rooms/bank/ui_bank.js | assets/ui2/B-*、P-*（41f45c13） |
| `ui_skin/ui2-bank-lock-open.webp`、`ui_skin/ui2-bank-lock.webp` | 105×152、103×138 | 介面重塑的房間背景、書架、書、便箋、銀行零件 | 圖書館、委託櫃台、銀行 | css/rooms/workshop.css、rooms/bank/ui_bank.js | assets/ui2/B-*、P-*（41f45c13） |
| `ui_skin/ui2-bg-1.webp`、`ui_skin/ui2-bg-2.webp`、`ui_skin/ui2-book-1.webp`、`ui_skin/ui2-book-10.webp`、`ui_skin/ui2-book-11.webp`、`ui_skin/ui2-book-12.webp`、`ui_skin/ui2-book-2.webp`、`ui_skin/ui2-book-3.webp`、`ui_skin/ui2-book-4.webp`、`ui_skin/ui2-book-5.webp`、`ui_skin/ui2-book-6.webp`、`ui_skin/ui2-book-7.webp`、`ui_skin/ui2-book-8.webp`、`ui_skin/ui2-book-9.webp`、`ui_skin/ui2-book-open.webp`、`ui_skin/ui2-books-flat-1.webp` | 1024×572、117×171、121×158、46×138、119×137、73×139、87×145、122×96、90×150、48×173、108×94、117×147、41×149、208×187、243×190 | 介面重塑的房間背景、書架、書、便箋、銀行零件 | 圖書館、委託櫃台、銀行 | （還沒接） | assets/ui2/B-*、P-*（41f45c13） |
| `ui_skin/ui2-bg-3.webp`、`ui_skin/ui2-shelf-board.webp`、`ui_skin/ui2-shelf-frame.webp` | 1024×572、385×58、319×261 | 介面重塑的房間背景、書架、書、便箋、銀行零件 | 圖書館、委託櫃台、銀行 | css/rooms/origin.css | assets/ui2/B-*、P-*（41f45c13） |
| `ui_skin/ui2-bg-bank.webp` | 1024×572 | 介面重塑的房間背景、書架、書、便箋、銀行零件 | 圖書館、委託櫃台、銀行 | css/rooms/bank/bank.css | assets/ui2/B-*、P-*（41f45c13） |
| `ui_skin/ui2-books-flat-2.webp` | 250×156 | 介面重塑的房間背景、書架、書、便箋、銀行零件 | 圖書館、委託櫃台、銀行 | rooms/origin/ui_origin.js | assets/ui2/B-*、P-*（41f45c13） |
| `ui_skin/ui2-note-1.webp` | 271×330 | 介面重塑的房間背景、書架、書、便箋、銀行零件 | 圖書館、委託櫃台、銀行 | css/core/onescreen.css、css/rooms/commission.css、css/rooms/hall.css | assets/ui2/B-*、P-*（41f45c13） |
| `ui_skin/ui2-note-2.webp` | 271×329 | 介面重塑的房間背景、書架、書、便箋、銀行零件 | 圖書館、委託櫃台、銀行 | css/core/onescreen.css、css/rooms/commission.css | assets/ui2/B-*、P-*（41f45c13） |

### 怪物和特效

| 檔（web/public 底下） | 尺寸 | 是什麼 | 可以用在 | 現在哪些畫面用 | 從哪切的 |
|---|---|---|---|---|---|
| `cellar_fight/foe-f1a.webp` | 900×284 | B1 發抖的紙箱。一張三格：平常、出招、安靜了（掛著牌子） | 地下打怪；第三格可以當「已經安靜」的擺設 | rooms/cellar/board_art.js、rooms/cellar/board_flat.js、rooms/cellar/board_view.js | assets/cellar2 2-1、2-2（翊文 11-12 生，41f45c13） |
| `cellar_fight/foe-f1b.webp` | 900×270 | B1 沒人領的失物。一張三格：平常、出招、安靜了（掛著牌子） | 地下打怪；第三格可以當「已經安靜」的擺設 | rooms/cellar/board_art.js、rooms/cellar/board_flat.js、rooms/cellar/board_view.js | assets/cellar2 2-1、2-2（翊文 11-12 生，41f45c13） |
| `cellar_fight/foe-f1g.webp` | 564×300 | B1 守門：多出一箱的那疊。一張三格：平常、出招、安靜了（掛著牌子） | 地下打怪；第三格可以當「已經安靜」的擺設 | rooms/cellar/board_art.js、rooms/cellar/board_flat.js、rooms/cellar/board_view.js | assets/cellar2 2-1、2-2（翊文 11-12 生，41f45c13） |
| `cellar_fight/foe-f2a.webp` | 888×295 | B2 白布底下的。一張三格：平常、出招、安靜了（掛著牌子） | 地下打怪；第三格可以當「已經安靜」的擺設 | rooms/cellar/board_art.js、rooms/cellar/board_flat.js、rooms/cellar/board_view.js | assets/cellar2 2-1、2-2（翊文 11-12 生，41f45c13） |
| `cellar_fight/foe-f2b.webp` | 900×256 | B2 空白的名牌。一張三格：平常、出招、安靜了（掛著牌子） | 地下打怪；第三格可以當「已經安靜」的擺設 | rooms/cellar/board_art.js、rooms/cellar/board_flat.js、rooms/cellar/board_view.js | assets/cellar2 2-1、2-2（翊文 11-12 生，41f45c13） |
| `cellar_fight/foe-f2g.webp` | 720×300 | B2 守門：沒有名牌的那一尊。一張三格：平常、出招、安靜了（掛著牌子） | 地下打怪；第三格可以當「已經安靜」的擺設 | rooms/cellar/board_art.js、rooms/cellar/board_flat.js、rooms/cellar/board_view.js | assets/cellar2 2-1、2-2（翊文 11-12 生，41f45c13） |
| `cellar_fight/foe-f3a.webp` | 780×300 | B3 走下來的影子（黑畫框）。一張三格：平常、出招、安靜了（掛著牌子） | 地下打怪；第三格可以當「已經安靜」的擺設 | rooms/cellar/board_art.js、rooms/cellar/board_flat.js、rooms/cellar/board_view.js | assets/cellar2 2-1、2-2（翊文 11-12 生，41f45c13） |
| `cellar_fight/foe-f3b.webp` | 747×300 | B3 沒簽名的畫。一張三格：平常、出招、安靜了（掛著牌子） | 地下打怪；第三格可以當「已經安靜」的擺設 | rooms/cellar/board_art.js、rooms/cellar/board_flat.js、rooms/cellar/board_view.js | assets/cellar2 2-1、2-2（翊文 11-12 生，41f45c13） |
| `cellar_fight/foe-f3g.webp` | 828×300 | B3 守門：不肯回框的那一幅。一張三格：平常、出招、安靜了（掛著牌子） | 地下打怪；第三格可以當「已經安靜」的擺設 | rooms/cellar/board_art.js、rooms/cellar/board_flat.js、rooms/cellar/board_view.js | assets/cellar2 2-1、2-2（翊文 11-12 生，41f45c13） |
| `cellar_fight/foe-f4a.webp` | 759×300 | B4 泡爛的帳頁。一張三格：平常、出招、安靜了（掛著牌子） | 地下打怪；第三格可以當「已經安靜」的擺設 | rooms/cellar/board_art.js、rooms/cellar/board_flat.js、rooms/cellar/board_view.js | assets/cellar2 2-1、2-2（翊文 11-12 生，41f45c13） |
| `cellar_fight/foe-f4b.webp` | 900×300 | B4 浮上來的算盤珠。一張三格：平常、出招、安靜了（掛著牌子） | 地下打怪；第三格可以當「已經安靜」的擺設 | rooms/cellar/board_art.js、rooms/cellar/board_flat.js、rooms/cellar/board_view.js | assets/cellar2 2-1、2-2（翊文 11-12 生，41f45c13） |
| `cellar_fight/foe-f4g.webp` | 900×300 | B4 守門：還在寫的帳本。一張三格：平常、出招、安靜了（掛著牌子） | 地下打怪；第三格可以當「已經安靜」的擺設 | rooms/cellar/board_art.js、rooms/cellar/board_flat.js、rooms/cellar/board_view.js | assets/cellar2 2-1、2-2（翊文 11-12 生，41f45c13） |
| `cellar_fight/foe-f5a.webp` | 756×300 | B5 排隊的。一張三格：平常、出招、安靜了（掛著牌子） | 地下打怪；第三格可以當「已經安靜」的擺設 | rooms/cellar/board_art.js、rooms/cellar/board_flat.js、rooms/cellar/board_view.js | assets/cellar2 2-1、2-2（翊文 11-12 生，41f45c13） |
| `cellar_fight/foe-f5b.webp` | 756×300 | B5 差一點的。一張三格：平常、出招、安靜了（掛著牌子） | 地下打怪；第三格可以當「已經安靜」的擺設 | rooms/cellar/board_art.js、rooms/cellar/board_flat.js、rooms/cellar/board_view.js | assets/cellar2 2-1、2-2（翊文 11-12 生，41f45c13） |
| `cellar_fight/foe-f5g.webp` | 756×300 | B5 守門：門前的那一個。一張三格：平常、出招、安靜了（掛著牌子） | 地下打怪；第三格可以當「已經安靜」的擺設 | rooms/cellar/board_art.js、rooms/cellar/board_flat.js、rooms/cellar/board_view.js | assets/cellar2 2-1、2-2（翊文 11-12 生，41f45c13） |
| `cellar_fight/fx-brave.webp`、`cellar_fight/fx-calm.webp`、`cellar_fight/fx-grow.webp`、`cellar_fight/fx-guard.webp`、`cellar_fight/fx-push.webp`、`cellar_fight/fx-san.webp`、`cellar_fight/fx-see.webp`、`cellar_fight/fx-stamp.webp` | 1188×160、918×200、894×148、720×180、1400×186、738×200、936×158、630×220 | 打怪的特效：壯膽、安撫、逃跑、成長、擋、第二階段、推、理智、看穿、蓋章 | 地下打怪、其他戰鬥回饋 | rooms/cellar/board_fx.js、rooms/cellar/board_view.js | assets/cellar2 2-3_*（11-12，41f45c13） |
| `cellar_fight/stage-b1.webp`、`cellar_fight/stage-b2.webp`、`cellar_fight/stage-b3.webp`、`cellar_fight/stage-b4.webp`、`cellar_fight/stage-b5.webp` | 1376×768、1024×572、1376×774 | 打怪畫面的怪物（五層×三種）／各層舞台 | 地下打怪 | rooms/cellar/board_view.js | assets/cellar2 2-1、2-2（翊文 11-12 生，41f45c13） |

### 地圖零件

| 檔（web/public 底下） | 尺寸 | 是什麼 | 可以用在 | 現在哪些畫面用 | 從哪切的 |
|---|---|---|---|---|---|
| `map/fog.webp`、`map/ledger.webp`、`map/paper.webp`、`map/pin-lit.webp`、`map/pin-new.webp`、`map/pin-outline.webp`、`map/stamp-header.webp`、`map/stamp-initials.webp`、`map/stamp-ring1.webp`、`map/stamp-ring2.webp`、`map/stamp-ring3.webp`、`map/stamp-square.webp` | 800×242、74×86、512×512、176×266、177×266、170×262、357×138、199×199、263×263、261×261、227×232 | 館外地圖零件：紙底、帳頁行線、紙邊角、圖釘、章、人物剪影、腳印、霧 | 館外地圖 | rooms/ui_map.js | assets/map/M-1～M-9（11-16，41f45c13）；tools/assets/map_assets.py |
| `map/icon-blank.webp`、`map/icon-bridge.webp`、`map/icon-cup.webp`、`map/icon-gate.webp`、`map/icon-harbour.webp`、`map/icon-island.webp`、`map/icon-lamp.webp`、`map/icon-mailbox.webp`、`map/icon-market.webp`、`map/icon-pawn.webp`、`map/icon-school.webp`、`map/icon-shop.webp`、`map/icon-signboard.webp`、`map/icon-stop.webp`、`map/icon-umbrella.webp` | 121×125、159×86、77×102、154×137、152×85、136×119、46×148、80×121、142×136、120×132、143×142、116×103、109×148、72×143、114×115 | 館外地圖的地點圖示 | 館外地圖 | rooms/ui_map.js | assets/map/M-5（41f45c13）；tools/assets/map_assets.py |
| `map/icon-netcafe.webp` | 125×133 | 館外地圖的地點圖示：網咖 | 館外地圖 | rooms/ui_map.js | tools/assets/map_icon_draw.py（程式畫的） |

### 其他

| 檔（web/public 底下） | 尺寸 | 是什麼 | 可以用在 | 現在哪些畫面用 | 從哪切的 |
|---|---|---|---|---|---|
| `cellar_fight/ui-frame.webp` | 140×136 | 地下打怪的其他介面零件 | 打怪畫面 | css/rooms/crate.css、rooms/cellar/board_view.js | assets/cellar2（41f45c13） |
| `cellar_fight/ui-panel.webp` | 640×262 | 地下打怪的其他介面零件 | 打怪畫面 | css/core/onescreen.css、css/rooms/crate_pick.css、css/rooms/pillow.css | assets/cellar2（41f45c13） |
| `cellar_fight/ui-plate.webp` | 240×78 | 地下打怪的其他介面零件 | 打怪畫面 | css/rooms/crate.css、css/rooms/crate_pick.css、css/rooms/gallery_plate.css | assets/cellar2（41f45c13） |
| `cellar_fight/ui-ribbon.webp` | 700×120 | 地下打怪的其他介面零件 | 打怪畫面 | css/rooms/hall.css、rooms/cellar/board_view.js | assets/cellar2（41f45c13） |
| `cellar_fight/ui-ring-1.webp` | 120×120 | 地下打怪的其他介面零件 | 打怪畫面 | css/rooms/crate_home.css、rooms/cellar/board_view.js | assets/cellar2（41f45c13） |
| `cellar_fight/ui-sbtn.webp` | 220×91 | 地下打怪的其他介面零件 | 打怪畫面 | css/core/onescreen.css、css/rooms/crate.css、rooms/cellar/board_view.js | assets/cellar2（41f45c13） |
| `lobby/banner-thin.webp`、`lobby/card-active.webp`、`lobby/card-done.webp`、`lobby/card-normal.webp`、`lobby/divider.webp`、`lobby/dot-green.webp`、`lobby/panel-parch.webp` | 1116×92、900×229、899×210、899×208、600×62、48×48、548×389 | 大廳零件（卡、分隔線、頭像框…） | 大廳 | css/rooms/lobby.css | assets/ui（41f45c13） |
| `lobby/dot-red.webp`、`lobby/ic-nameplate.webp`、`lobby/ic-postcard.webp`、`lobby/ic-quill.webp`、`lobby/ic-rosette.webp`、`lobby/ic-scroll.webp`、`lobby/ic-watch.webp`、`lobby/ring-hover.webp`、`lobby/ring-pressed.webp`、`lobby/room-bank.webp`、`lobby/room-board.webp`、`lobby/room-casino.webp`、`lobby/room-cellar.webp`、`lobby/room-fusion.webp`、`lobby/room-library.webp`、`lobby/room-office.webp`、`lobby/room-workshop.webp` | 48×49、72×72、128×128、96×96 | 大廳零件（卡、分隔線、頭像框…） | 大廳 | （還沒接） | assets/ui（41f45c13） |
| `lobby/ring-normal.webp` | 128×128 | 大廳零件（卡、分隔線、頭像框…） | 大廳 | css/rooms/lobby.css、css/rooms/lobby_phone.css | assets/ui（41f45c13） |
| `lobby/room-gallery.webp` | 96×96 | 大廳零件（卡、分隔線、頭像框…） | 大廳 | rooms/gallery/gallery_ui.js | assets/ui（41f45c13） |
| `title/bg.webp`、`title/btn-primary.webp`、`title/btn.webp`、`title/card-cur.webp`、`title/card-empty.webp`、`title/card.webp`、`title/divider.webp`、`title/ribbon-last.webp`、`title/stat.webp` | 1024×572、1024×254、364×432、350×390、360×428、461×78、320×80、230×90 | 標題畫面（背景、按鈕、卡、分隔線、緞帶）縮成 webp 的版本 | 標題畫面 | css/core/title.css | assets/title、assets/ui（11-11，41f45c13；assets/title/ 還留切好的單張） |

<!-- AUTO:END -->
