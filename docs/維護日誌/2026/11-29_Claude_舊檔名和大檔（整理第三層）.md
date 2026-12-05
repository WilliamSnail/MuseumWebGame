---
日期: 2026-11-29 10:52:05
作者: Claude
AI: Claude Opus 5.5（Claude Code）
類型: 文件
範圍: [web/src/rooms/ui_rooms_main.js, web/src/rooms/ui_rooms_collect.js, web/src/rooms/ui_rooms_play.js, web/src/rooms/ui_lobby.js, test/sim/stock/gstock_lev_push_sim.cjs, docs/規劃/經濟/經濟體系規劃/, docs/規劃/總規劃/, tools/dev/rename_names.cjs, tools/dev/split_doc.cjs, docs/規則/改名對照.md]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過、npm run build 成功、npm run ui:check 51 個畫面沒有問題
狀態: 待合併
相關: []
---

## 為什麼要改

> 「翊文 11-29：整理三層都要做。第三層：帶數字的舊檔名改成看得出用途的名字，兩份太大的規劃拆開。」

## 改了什麼

- 改名：ui_screens1 → ui_rooms_main（開場、大廳、畫廊、圖書館、手作坊、揭曉）、ui_screens2 → ui_rooms_collect（抱枕、委託、圖鑑、展廳、圖庫、設定、結局）、ui_screens3 → ui_rooms_play（職業、技能、融合室、館長室、地下、每週特展）、ui_lobby2 → ui_lobby、gstock_lev_sim2 → gstock_lev_push_sim、handover2 → 美術統籌交接_11-13。
- 新腳本 tools/dev/rename_names.cjs：改名連只寫檔名的引用一起改（64 個檔），維護日誌和決定是歷史不改，對照寫進 docs/規則/改名對照.md。repo_rules 的舊檔名白名單清空。
- 新腳本 tools/dev/split_doc.cjs：經濟體系規劃.md（2,039 行）、規劃.md（1,424 行）各拆成 5 份放在 經濟體系規劃/、總規劃/，原檔留當索引（每個小節在哪一份）。
- 改名改到的三行文件順便用一般的「一」。

## 怎麼確認的

- 拆開的文件：各份去掉檔頭接回去，跟原檔的非空行逐行一樣（1,522、1,123 行）。
- 改名後 check_imports：214 個模組 import 都對；打包成功；ui:check 51 個畫面手機、電腦都沒有問題。
- 早上加的「看不見的字元」檢查擋到了 Write 工具又寫進的 BOM。

## 還沒做、要注意

- ui2/、cellar2/ 素材資料夾沒改名：在圖片網址裡，改了風險大、好處小；由來寫在 assets/README.md。
- css 檔名還有 lobby2.css、gallery2.css 這種數字結尾（repo_rules 只管 js），沒改。

## 給下一個人

- 改檔名用 node tools/dev/rename_names.cjs 對照.json（會連只寫檔名的引用一起改）；搬資料夾用 move_paths。
- 舊紀錄裡的舊檔名照 docs/規則/改名對照.md 查。
