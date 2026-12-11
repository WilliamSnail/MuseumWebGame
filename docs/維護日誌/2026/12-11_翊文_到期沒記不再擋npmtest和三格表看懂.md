---
日期: 2026-12-11 12:04:29
作者: 翊文
AI: Claude Sonnet 5.5（Claude Code）
類型: 修正
範圍: [tools/content/day/, tools/content/story/, shared/core/systems_text.js, content/story/, docs/未來更新.md]
PR: 無
版本: 2026.11.11-1
測試: npm test、npm run build；week_check 用 12-14、12-21、2027-01-04 試過
狀態: 待合併
相關: []
---

## 為什麼要改

> 「12-14 起 week_check 的 revealBeats 會讓整個 npm test 變紅，排程一停所有 PR 都卡」
>
> 「審查：支線排了週，排程看不到」

## 改了什麼

- 揭露和設定「到期沒記」：npm test 只警告，day:check 帶 --due 才擋。
- 支線這週要走哪步，ledger today 和 day:plan 會印；story:board 多列沒收的謎。
- 《三格表的填法》看懂換一個說法，不再把書的最後一句重講；W51 週三照抄句和藍圖裡不存在的手稿改掉。

## 怎麼確認的

- 五位讀者讀《三格表》兩輪都過，第三輪由沒看帳本的讀者查打架和爆雷。

## 還沒做、要注意

- 銀行 session 審查第 1、4～9 條排在未來更新。

## 給下一個人

- 改這些檢查時，到期類的一律只在 day:check 擋。
