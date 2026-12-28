---
日期: 2026-12-28 16:09:24
作者: 翊文
AI: Claude Sonnet 5.6（Claude Code）
session: 程式設計2
類型: 新功能
範圍: [.github/workflows/ui-check-label.yml, .github/workflows/browser-check.yml, tools/check/cloud_check.cjs, test/tools/cloud_check.test.cjs]
PR: 無
版本: 2026.11.11-1
測試: cloud_check.test.cjs（留言那段用假的 GitHub 跑）；在自己的 PR 貼標籤實跑
狀態: 待合併
相關: []
---

## 為什麼要改

量版面和點擊要下指令；翊文 12-28 要讓另一邊貼標籤就能量。

## 改了什麼

- 貼 ui-check：GitHub 量全部版面和點擊，結果留言回 PR、拿掉標籤；同一個 PR 只留一則。
- 量的 job 唯讀；留言的 job 不抓程式。只收本 repo 的分支。
- 沒量完寫「沒測到」。標籤用英文。
- 文件改了：docs/操作/一起開發.md、docs/操作/GitHub流程和金鑰.md、tools/README.md

## 怎麼確認的

- 假的 GitHub：沒量完不寫成過、怪字丟掉、舊留言用改的。
- 好不好玩：不適用：只是開發工具

## 還沒做、要注意

- 實跑的結果看那個 PR 上的留言。

## 給下一個人

- 坑寫在：沒有新的，原因：安全的做法寫在流程檔頭
