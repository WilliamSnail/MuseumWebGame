---
日期: 2026-11-29 10:20:09
作者: Claude
AI: Claude Opus 5.5（Claude Code）
類型: 文件
範圍: [docs/操作/加一個新展品.md, docs/操作/新人演練.md, docs/現況.md, docs/規劃/舊的/現況舊的做到哪.md, tools/check/doc_fresh.cjs, tools/dev/doc_yi_fix.cjs, tools/content/new_doc.cjs, tools/check/code_rules.cjs]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過
狀態: 待合併
相關: []
---

## 為什麼要改

> 「翊文 11-29：整理三層都要做；新人和正在做的人都要找得到。研究：要有照著做的教學、文件要有最後確認日期、定期做新人演練。」

## 改了什麼

- 新教學 docs/操作/加一個新展品.md：從改程式到上線十步，照程式核對過（測試寫死的清單、#focus::id、伺服器沒有另一份）。
- 新流程 docs/操作/新人演練.md：每月一次派沒看過的子代理從 README 找東西，附提示和已有的檢查；未來更新加一行。
- 入口文件 14 份加「最後確認／最後更新」日期；新檢查 tools/check/doc_fresh.cjs：沒寫擋，超過 60 天只提醒。日期照實寫，沒逐段看過的寫最後更新並註明。
- docs/現況.md 從 319 行縮到 91 行：過期的「做到哪、還沒做、還沒決定的事」搬到 docs/規劃/舊的/現況舊的做到哪.md；已知問題標成還沒逐條確認，未來更新加一行追。
- doc:new 寫日誌和決定時自動把引號外的「壹」改成「一」（tools/dev/doc_yi_fix.cjs），每天排程寫日誌不會被 code_rules 第 11 條擋；第 11 條和自動改都跳過程式區塊；錯誤訊息附自動改的指令。
- 翊文問「現況.md 會自己更新嗎」（不會），選「提醒＋自動最近上線」：
  - 新腳本 tools/content/day/recent.cjs（npm run recent）從維護日誌產生 docs/維護日誌/最近上線.md（7 天；文件類、每天的劇情各合成一行）；排程說明表格第 8 步每天上線前跑；現況〈現況〉加一行指過去。
  - ship 改了遊戲、現況超過 7 天沒動就印提醒（不擋）。
- 翊文問「有什麼檔案該自己更新卻不會」：量出架構.md 的逐檔表漏了 90 支、tools/README 漏了腳本和 16 個 npm 指令、content/README 漏了 lyrics、map。
  - 新腳本 tools/content/file_index.cjs 從每支檔的檔頭註解產生 docs/規則/檔案表.md（370 支，19 支檔頭沒寫用途），過期 npm test 擋；架構.md 4.3 指過去。
  - 新檢查 tools/check/index_cover.cjs：tools 腳本、npm 指令、content 資料夾、規劃各資料夾的檔都要列進索引；缺的都補了。
  - tools/content/regen.cjs：ship 跑測試前、併 main 之後自己重產檔案表和決定索引；merge_main 撞到這兩份也自己重產，其他 session 不會被絆到。

## 怎麼確認的

- doc_fresh、doc_yi_fix 測試 7 項；自動索引測試 6 項；code_rules 測試過。

## 還沒做、要注意

- 教學還沒有真的加一件走完全程。
- 架構.md、界線.md、content/README.md 只補了最後修改日，還沒逐段確認。
- 現況的已知問題還沒逐條確認。

## 給下一個人

- 新的入口文件加進 doc_fresh.cjs 的 ENTRY。
- 每月 1 號照新人演練做一次，順手更新日期。
