---
日期: 2026-12-05 11:53:43
作者: Claude
AI: Claude Opus 5.5（Claude Code）
類型: 文件
範圍: [web/public/ui_skin, web/public/cellar_fight, web/public/title, web/src/css, assets/README.md, tools/assets/gen_index.cjs, tools/check/fx_report.cjs, docs/素材/素材標註.json]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過、npm run build 成功、dist 裡沒有剩下 ui2／cellar2 的路徑、預覽伺服器上新路徑的圖都拿得到
狀態: 待合併
相關: []
---

## 為什麼要改

> 「資料夾整理 C 包（docs/規則/目標結構.md）。翊文 12-05：「改」（web/public 的 cellar2 → cellar_fight、ui2 → ui_skin，所有引用一起改）」

## 改了什麼

- web/public/ui2 → web/public/ui_skin、web/public/cellar2 → web/public/cellar_fight；css、程式、文件裡的網址一起換（assets/ 底下的舊原圖名字是歷史，沒換）。檔名的 ui2- 前綴沒改
- web/src/assets/title（9 張）搬到 web/public/title，title.css 改用 /title/xxx.webp；web/src/assets 沒了
- assets/ 只剩 README 的五個資料夾（cellar2、diner、floorplan、map、ui2）併進 assets/README.md：原稿 → 成品對照表、原圖去哪找
- gen_index 只掃 web/public；fx_report 讀新的 cellar_fight；素材標註的規則跟著改，重產素材索引（0 個沒標註）

## 怎麼確認的

- web/src 裡 178 個寫死的 /ui_skin、/cellar_fight、/title 網址檔案都存在
- npm run build 後 dist 有 title、ui_skin（95）、cellar_fight（69），css 和 js 裡沒有 ui2/、cellar2/
- vite preview 上新路徑 200、舊路徑已經不是圖
- 手機寬度照了開門畫面

## 還沒做、要注意

- 沒在瀏覽器實際打開地下打怪和介面重塑各廳看圖（路徑都對得上，用網址檢查代替）

## 給下一個人

- ui_skin 裡的檔名還是 ui2-xxx.webp（前綴不影響「數字結尾」規則）；要改得連 css 一起換約 95 個檔名
