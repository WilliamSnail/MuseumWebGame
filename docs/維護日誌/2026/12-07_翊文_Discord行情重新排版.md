---
日期: 2026-12-07 18:26:08
作者: 翊文
AI: Claude Opus 5.5（Claude Code）
類型: 內容
範圍: [shared/discord/us_close.js, shared/discord/evening.js, shared/discord/out.js, functions/stock/evening_post.js, test/discord/evening.test.cjs, test/discord/us_close.test.cjs, test/discord/discord_digest.test.cjs]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過、npm run build 成功；node test/discord/evening.test.cjs（8 過，新加兩條：排版、合併後不超過 2000 字）、node test/discord/us_close.test.cjs（7 過）、node test/discord/discord_digest.test.cjs（6 過）、node test/stock/fxa_read.test.cjs（11 過）；用 12-07 那則的數字在本機印出新的字看過。沒有真的發到 Discord 看
狀態: 待合併
相關: [docs/維護日誌/2026/11-27_翊文_館訊和傍晚行情合併18點發.md]
---

## 為什麼要改

> 「翊文 12-07 貼了當天 18:17 的傍晚行情：「話說這個能排版再好一點嗎，感覺有點擠在一起」」
>
> 「原本的樣子：每一行都是 emoji 開頭、字一樣大，標題、小標、個股、家數、匯率全部連在一起，中間沒有空行」

## 改了什麼

- 傍晚行情（shared/discord/evening.js）和晨間行情（shared/discord/us_close.js）用同一套排版零件：us_close.js 新的 dcRank（排行一組一塊）、dcSmall（小字）
- 標題用 Discord 的 ##，每個市場（台股收盤、美股盤前）用 ###：字大一級，上下自己會留空
- 指數那幾行（島上大盤、夜光科技指數、全城大盤指數）整行粗體
- 家數（幾支裡漲幾支…）移到指數下面，縮成小字（-#）
- 「漲得最兇」「跌得最深」各自一塊：小標不帶冒號，下面每支一行、前面有引用線（> ）；兩塊中間空一行
- 美股的匯率說明縮成小字，放在美股那段最後；署名也縮成小字
- 個股那一行的寫法沒變（名字 代號 漲跌（價））
- 18:17 合併那則上半段的館訊標題跟著改成 ##（shared/discord/out.js 的 dcDigestText），兩段標題同一級；館訊其他地方沒動

## 怎麼確認的

- 評語那一行還是「💬 」開頭：tools/content/discord/announce.cjs 的 usCloseWithTalk 靠這個換掉晨間行情的評語，排程寫的 usTalk 照舊有效
- 合併那則的長度：館訊佔滿 1000 字上限、兩邊行情都有、挑名字最長的六支、提早收盤，合併後不超過 2000 字（新測試會量）
- 不會連空兩行（新測試會量）

## 還沒做、要注意

- 還沒在 Discord 上親眼看過新排版：下一則是 12-08 早上的晨間行情和 18:17 的傍晚行情，要看 ##、###、-#、> 在電腦和手機 Discord 上的樣子
- 早上的今日館訊（tools/content/discord/announce.cjs 發的那則）沒有動，標題還是舊的寫法
- Discord 的排版不是館內畫面，沒有加館方公告

## 給下一個人

- 兩則行情的排版零件在 shared/discord/us_close.js（dcRank、dcSmall），要改樣子改那裡，兩則會一起變
- 評語那一行一定要是「💬 」開頭、自己一行，不要包進引用線或小字，不然排程的 usTalk 換不掉
- 行情的字變長了要跑 node test/discord/evening.test.cjs：合併那則超過 2000 字 Discord 會拒收
