---
日期: 2026-12-05 12:07:57
作者: Claude
AI: Claude Opus 5.5（Claude Code）
類型: 文件
範圍: [web/src/css, web/src/core/main.js, tools/check/code_rules.cjs, tools/check/repo_rules.cjs, test/tools/class_names.test.cjs, test/web/motion.test.cjs, test/web/orient.test.cjs, docs/規則/class名單.md]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過、npm run build 成功、打包出來的 css 跟 main 一個位元組都沒差
狀態: 待合併
相關: []
---

## 為什麼要改

> 「資料夾整理 D 包（docs/規則/目標結構.md）：web/src/css 平放 58 支，還有 9 支數字結尾」

## 改了什麼

- web/src/css 照畫面檔分 core、rooms（bank、casino）、panels、fx；main.js 的 import 順序沒變
- 數字結尾改名：lobby2、cellar2、gallery2、libset2、office2、origin2、pillow2、workshop2 去掉 2；theme3 → core/theme_skin.css
- 檢查跟著改，不然會靜靜地什麼都不查：code_rules 的 infinite、錢的顏色白名單照檔名比對；class_names、motion 兩個測試改成遞迴讀資料夾；orient 測試換路徑
- repo_rules：css 只准放 core、rooms、panels、fx（配測試）
- 程式註解、文件裡短寫的 css/xxx.css、舊檔名一起換（日誌是歷史不換）

## 怎麼確認的

- npm run build 的 css 跟 main 的 build 逐位元組比對完全一樣（規則和順序都沒變），所以畫面不會變，沒另外跑 ui:check
- class_names 讀到 58 個檔（改之前會讀到 0 個）

## 還沒做、要注意

- 無。

## 給下一個人

- 新的 css 檔放對資料夾，加進 web/src/core/main.js；順序有意義（vote 在 lobby 之後、landscape 最後）
