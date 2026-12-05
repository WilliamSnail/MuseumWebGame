---
日期: 2026-12-05 11:36:12
作者: Claude
AI: Claude Opus 5.5（Claude Code）
類型: 修正
範圍: [tools/dev/child.cjs, test/tools/browser_sweep.test.cjs, docs/規則/踩過的坑.md]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過
狀態: 待合併
相關: []
---

## 為什麼要改

> 「完成後也檢查一下為什麼headless browser 又忘記關閉了，之前不是才修正的嗎」

## 改了什麼

- guardBrowser 開瀏覽器時在設定資料夾留 .owner（開它的 node 的 PID），並先跑 sweepStaleBrowsers：主人已經不在的就照資料夾關掉瀏覽器、刪資料夾
- 原因：11-27 的修法靠 process 的 exit 事件，腳本被工具逾時、手動停止硬關時不會跑；另外 repo 外的一次性渲染腳本自己 br.kill()，Windows 上只關得到主程序

## 怎麼確認的

- test/tools/browser_sweep.test.cjs：死掉的 PID 收掉、自己的留著
- 12-05 手動收掉 154 個留下來的 Edge 程序

## 還沒做、要注意

- 無。

## 給下一個人

- repo 外的腳本也 require tools/dev/child.cjs 的 guardBrowser
