---
日期: 2026-12-18 10:54:36
作者: 翊文
AI: Claude Opus 5.5（Claude Code）
類型: 文件
範圍: [tools/content/story/story_board.cjs, test/tools/story_board.test.cjs, content/story/registry.json, content/schedule/steps.md, docs/規劃/劇情/README.md]
PR: 無
版本: 2026.11.11-1
測試: story_board.test 12 條全過、story:board --warn 對現在的內容跑、flow:check、npm test
狀態: 待合併
相關: []
---

## 為什麼要改

> 「12-18 翊文問警衛被請進去之後館裡有沒有反應，查到 W51 d2 之後到 2/6 大約六週沒人提；又問「還有沒有其他線有這些問題」「有沒有做好流程以後都會自己修改」。原本斷線只提醒、不擋，收線的人之後怎麼樣也沒有地方寫。」

## 改了什麼

- story_board：斷線（沒排下一次又兩週沒出現）、空太久（兩次出現隔超過三週）、收線後沒寫之後（W49 起收線的人和地方，registry 沒有 after）改成 breaks；2026-12-21 起 --warn 會 exit 1，day:check 擋；之前只提醒。
- registry 可以寫 back: [{ week, what }]，劇本以外已經排好的回來也算下一次；payoff 寫「不收」的線不管間隔。
- 警衛補 after：不補新警衛，夜班空缺每週公佈欄一處，接 m-duty（翊文 12-18「好空缺」）。
- steps.md 線的總表那段、劇情 README 第 1 步和流水帳讀者的題目跟著改。

## 怎麼確認的

- 對現在的內容跑：抓到 accountant、first-collector 沒寫 after，square-stamp 從 W49 到 W53 空太久，new-year-card 斷線（《有人》1/31 才回來，還沒寫進帳本）。12-21 以前只提醒。

## 還沒做、要注意

- 沒登記進 registry 的東西（像 W46、W48 的明信片、W50 的《就任須知》）程式抓不到：試過用字尾找名詞，雜訊太多。靠劇情審查的斷線清單補登記，和流水帳讀者的新題目。

## 給下一個人

- 12-21 以前延伸劇情世界要補完上面四條，不然那天的 day:check 會擋。
