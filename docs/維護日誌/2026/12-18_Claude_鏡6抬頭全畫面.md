---
日期: 2026-12-18 13:20:45
作者: Claude
AI: Claude Sonnet 5.5（Claude Code）
類型: 新功能
範圍: [web/src/panels/ui_lookup.js, web/src/css/panels/lookup.css, web/src/panels/ui_scene.js, web/src/core/main.js, docs/規則/class名單.md]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過、npm run build 成功、手機 375×740 和電腦 1440×960 用 #scene:glass 看過；ui:check 沒跑；登入後用真館友名沒看
狀態: 待合併
相關: []
---

## 為什麼要改

> 「翊文生好鏡 6 第四版（磚往玻璃收攏、單一裂縫、名牌留空）；Yuga 轉述：名牌字、落灰用程式做」

## 改了什麼

- 新增 ui_lookup.js、lookup.css（前綴 lk-）：幕的 show: glass 那句，有圖就全畫面仰視：先淡入整張，1.8 秒後 4 秒慢慢靠近玻璃，名牌淡入館友名；14 顆落灰往下飄一次就停；按「……」繼續
- ui_scene.js：圖載入失敗（沒有 /lookup/up.webp）就回到原本的小玻璃，所以沒圖也不會壞
- 圖放 web/public/lookup/up.webp，git 排除，到上線那週才進 repo

## 怎麼確認的

- 手機、電腦看過靠近後的名牌（館友名「你」＝沒登入的預設）
- 長名字（6 字）縮小字仍在名牌內

## 還沒做、要注意

- 圖還沒進 repo；上線那週要放進 web/public/lookup/ 並移除 git 排除
- 沒登入看不到真館友名
- 日期由劇情設定，這支程式不管

## 給下一個人

- 名牌位置在 lookup.css 的 .lk-tag（照圖上名牌 37.4%／22.9%）；換圖要重對
- 落灰、放大的秒數在 lookup.css 和 ui_lookup.js 的 setTimeout
