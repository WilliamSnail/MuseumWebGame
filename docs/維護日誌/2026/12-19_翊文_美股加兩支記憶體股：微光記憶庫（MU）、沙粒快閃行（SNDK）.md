---
日期: 2026-12-19 18:24:32
作者: 翊文
AI: Claude Opus 5.5（Claude Code）
類型: 新功能
範圍: [shared/stock/text.js, shared/core/config.js, functions/stock/us.js, tools/content/stock/stocks_fetch.cjs, content/stocks/daily.json, test/stock/doc_limits.test.cjs, test/stock/out_stocks_cat.test.cjs, test/stock/stocks_us.test.cjs]
PR: 無
版本: 2026.11.11-1
測試: npm test 全過、econ:check 0 沒過、npm run build 成功；daily.json 抓到兩支
狀態: 待合併
相關: []
---

## 為什麼要改

> 「美股可以加入幾個記憶體股票嗎」
>
> 「找兩支最容易漲跌的加進去就好」

## 改了什麼

- 館外美股加「微光記憶庫」（id memoryvault，跟著 MU）和「沙粒快閃行」（id sandflash，跟著 SNDK），科技、ext。美股 30 支變 32 支。
- 怎麼挑的：四支記憶體、硬碟股（MU、SNDK、WDC、STX）抓 Yahoo 比。過去一個月 15 分鐘報酬的標準差是 0.79%、1.02%、0.73%、0.76%；過去三個月每天漲跌超過 5% 的天數是 25、26、23、22（共 63 天）。挑最大的兩支。
- sd15、minSd：memoryvault 0.57／0.14，sandflash 0.74／0.19。現在量到的值整體比 11-13 訂設定時高，所以照 NVDA、IONQ、OKLO 的「設定值 ÷ 現在量到的值」（約 0.72）換算，讓它們跟舊股票比起來的大小是對的。
- `test/stock/doc_limits.test.cjs` 估最滿的行情文件時，每分鐘的價原本用 12345.67（8 個字）。真的存法是相對昨收的倍數、小數 5 位（最長 7 個字，Firestore 存數字也是 8 bytes），改成照真的格式估。30 支估 692 KB，正式站 `house-size` 量到 689 KB；舊的估法是 800 KB，多加一支就會超過八成。32 支估 737 KB。
- 館方公告一則；Discord 上線後發。

## 怎麼確認的

- `node tools/dev/us_quote_probe.cjs MU,SNDK,WDC,STX`：CNBC、Nasdaq、Yahoo 都抓得到。
- `npm run fb -- house-size`（只讀）：stocksUs/latest 689 KB。
- npm test 全過、`npm run econ:check` 89 項 0 沒過、`npm run build` 成功。
- 好不好玩審查（Sonnet）：7 分（選擇張力 7、在乎 7、個性 6、名字 7、多人 7、經濟安全 9）。照建議改了說明：一支講漲跌兩面，一支點出「隨身帶的卡片」，兩支才分得開。
- 好不好玩：7 分：選擇張力 7、在乎 7、個性 6、名字和台詞 7、多人 7、經濟安全 9；照建議改了兩支的說明

## 還沒做、要注意

- 上線後下一個開盤看 `stock-status` 有沒有兩支的價。
- 波動值是記憶體股最熱的這一個月量的，題材冷下來以後要回頭看要不要調低。
- 沒有在瀏覽器看過銀行的美股清單（要登入）；名字和 emoji 走的是現有的共用清單。

## 給下一個人

- 再加美股前先跑 `node test/stock/doc_limits.test.cjs`：32 支估 737 KB，上限是 1 MiB 的八成（819 KB），大約還能再加 3 支。再多就要把前一天的每分鐘價移出行情文件（前一天的價已經另存在 stocksUsDays，但週末畫上一場走勢、掛單檢查、晨間行情還在讀）。
