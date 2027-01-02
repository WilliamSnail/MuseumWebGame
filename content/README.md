# content/：每週劇情的內容（格式）

> 最後更新：2026-12-22（地下換新以後對過地下的部分；其他節沒有逐節確認）

> 2026-11-09 寫（Claude）。給每天 03:37 的排程看，人也可以看。
> 規劃在 `docs/規劃/劇情/每週劇情.md`；排程每一步怎麼做在 `content/schedule/README.md`。
> 遊戲的規則在 `shared/story/core.js`，畫面在 `web/src/panels/ui_story.js`，檢查程式 `tools/content/day/week_check.cjs`（`npm test` 會跑）。
> 格式改了，這份、檢查程式、`shared/story/core.js` 要一起改。

---

## 一、放在哪裡

```
content/
├─ README.md            ← 這份
├─ schedule/            ← 排程：README.md（每一步怎麼做）、settings.json（「這週暫停」，第六節）、announce.json（定時發 Discord）
├─ world/               ← 已知世界：單位、市場、economy.json（台灣 GDP，world:gdp 寫）
├─ sound/fx_notes.json  ← 音效特效的備註（npm run fx:report 讀）
├─ story/帳本.json       ← 劇情帳本（第五節）。不打包進網頁
├─ notices/<月份>/<id>.json ← 館方公告：壹則壹個檔，照發布月份分資料夾（11-16 起；12-05 分月份；npm run notice 加。tools/content/notice/notices_build.cjs 合成 shared/game/notices_data.js，不進 git）
├─ highlights/<週一日期>.json ← 每週主打圖卡：一週一個檔（決定 0286；格式看 tools/content/notice/highlights.cjs，怎麼挑看 content/schedule/highlights.md）
├─ npc/<id>.json        ← 館內 NPC（第十節）：壹位壹個檔。不進網頁，伺服器用 copy_shared 打包
└─ weeks/               ← 網頁只讀這裡的 .json（web/src/panels/ui_story.js 的 import.meta.glob）
   ├─ 2026-W47/         ← 正式週：ISO 週的名字（週一開始）
   │  ├─ week.json      ← 週的設定（週一排程寫；npm run day:new 會先建骨架）
   │  ├─ d1.json … d7.json ← 一天一個（d1＝週一。那天 03:37 寫）
   │  └─ 靈感來源.md     ← 新聞的連結、取了什麼、為什麼安全（只給審的人看；.md 不進網頁）
   └─ 備用/
      ├─ 常青1/          ← 備用週：week.json＋d1–d7 都寫好（不寫 week、start、date）
      └─ 一天/插曲1.json … ← 備用的一天
```

- **網頁讀什麼**：`content/weeks/**/*.json`。`.md`、`content/story/`、`content/schedule/settings.json` 都不進網頁。
- **哪一週**：台灣時間週一 05:00 換週。今天（`todayStr()`，05:00 換日）是哪一個 ISO 週，就找那個資料夾。
- **沒有那個資料夾**（排程失敗、這週暫停）：遊戲自己用備用週（`備用/` 裡照週數輪流）。不用另外複製。
- **正式週少了某一天的檔**：那天遊戲自己用備用的一天（照日期挑一個，同一週不重複）。
- **開放時間**：一天的檔照它的日期，那天 05:00 才打開；還沒到的天不會出現（備用週也一樣，照週一往後算）。
- **id**：書、任務、畫、房間的 id 一週裡不能重複（英文、數字、`-`、`_`）。遊戲會在前面加週的名字（`2026-W47/1a`），所以不同週可以用一樣的 id。
- 每週劇情從 `NUM.story.startWeek`（2026-W46）開始；更早的週沒有劇情。

## 二、週的設定：`week.json`

```json
{
  "week": "2026-W47",            // 正式週要寫，跟資料夾一樣（備用週不寫）
  "start": "2026-11-16",         // 這週的週一（備用週不寫）
  "title": "失物招領",            // 16 字以內。公告標題是「本週地下收藏庫：〈標題〉」
  "theme": "給寫的人看的一句話",    // 不上畫面
  "holidayWeek": false,
  "econArc": { "up": "…", "flat": "…", "down": "…" }, // 選填，備用週不寫。拚經濟頁照上一週全館的結果（好、普通、爛）顯示其中一行，各 60 字以內
  "question": "箱子裡多出來的那壹隻，是誰放的？", // 本週疑點：壹句問句、40 字以內。玩家在「本週」和疑點簿看得到（排程說明 一之七）
  "summary": ["…", "…"],         // 2–5 行、每行 60 字以內：不劇透的大綱（只講開頭和氣氛、去哪裡、找什麼）
  "lines": [                     // 這週的劇情線（每本書都要掛在其中一條上；帳本裡要有一樣的 id、名字、種類）
    { "id": "w47-count", "name": "多壹隻", "kind": "week" },     // 這週的線（至少一條）
    { "id": "w47-b1door", "name": "B1 的小門", "kind": "floor" }, // 樓層的新劇情線
    { "id": "main-s1", "name": "第壹季　帳對不上", "kind": "main" } // 主線（跨週用同一個 id、同一個名字）
  ],
  "anomaly": {                   // 本週異狀（地下收藏庫入口的告示）。可以不寫
    "title": "…", "text": ["…"],
    "room": { …一間房間，格式見第四節… }
  },
  "weekly": [ …剛好 5 個每週任務（第四節）… ],
  "weeklyBonus": { "insp": 10, "items": ["mat:金線"] }, // 5 個都做完多給的；週章遊戲自己給
  "ending": { "need": { "read": 6 } },                 // 讀了這週幾本書，週日的結局才打開
  "shop": ["hat-rain", "hat-muff"],                    // 選填：這週兌換所上架哪幾件限定頭飾（第四節「兌換所上架」）。不寫就照週號輪流
  "continues": "2026-W48",       // 選填：這週的線延到下週（週日就可以不放 ending 的書）
  "events": [                    // 選填：這週的限時活動（決定 0041，下面「限時活動」）
    { "id": "double11", "kind": "coopBoost", "date": "2026-11-11", "from": "20:00", "to": "23:30", "title": "…", "words": "…" }
  ]
}
```

- **限時活動 `events`**（台灣時間；規則 `shared/story/events.js`，數字 `NUM.events`，決定 0041）：`kind` 有 `coopBoost`（活動裡出發、跟館友一起走完地下：多給籌碼、靈感，再自己挑 2～3 份東西，一場一個人一次；數字看 `NUM.events.coopBoost`，決定 0236）、`casinoBoost`（賭場：活動時間內第一次進賭場多 1 包免費大禮包，每場每人一次）、`trialBoost`（試煉房間過關的技能成長變多；單人試煉、邀館友一起打的合作試煉都算）和 `cellarChips`（地下過一場撈到籌碼時另外多給，數字看 `NUM.events.cellarChips`，單人多人都算）。`date` 在這週之內；`from`、`to` 固定照 `NUM.events.window`（寫別的會被擋）；`title` 16 字、`words` 60 字（畫面上的字，用「壹」）；一週最多 3 場、同一天不重疊、id 不重複；備用週不能寫。壞的會被 `tools/content/day/week_check.cjs` 擋；遊戲遇到壞的會直接略過（不丟錯）。大廳、公佈欄、每週劇情面板、Discord 都會自己列出來。怎麼排看 `content/schedule/README.md` 的「一之二」。
  - Functions 拿得到同一份：`tools/release/copy_shared.cjs` 部署前把 `events` 打包進 `functions/shared/events_data.js`（每週劇情合併就會部署）。

- **賭場的每週收藏 `casino`**（決定 0042，規則 `shared/casino/week.js`）：選填，沒有的舊週照常。格式：

  ```json
  "casino": {
    "line": "w46-casino",                    // 這週的哪一條劇情線（要先在 lines 宣告，帳本也要有；沒有書也可以）
    "title": "賭場的招領櫃檯",                 // 14 字以內
    "intro": "…",                              // 60 字以內
    "items": [                                 // 3～5 件（每件就是賭場的一件「財產」）
      { "id": "scarf", "name": "織壹半的圍巾", "desc": "…", "when": { "type": "wins", "n": 3 } },
      { "id": "cup", "name": "還溫的茶杯", "desc": "…", "when": { "type": "meal", "meal": "tea", "n": 1 } }
    ],
    "reward": {                                // 集滿的獎勵：只有這三樣；週章 1 枚由遊戲給，不給靈感
      "title": "招領櫃檯常客",                  // 稱號（12 字以內）
      "souvenir": { "name": "待領的圍巾", "desc": "…" },   // 紀念品（名字 12 字、說明 40 字）
      "story": { "title": "櫃檯上的四張單", "pages": ["…", "…"] }   // 集滿後讀的一小段（1～3 頁，每頁 120 字）
    }
  }
  ```

  - `name` 12 字、`desc` 50 字、畫面上的字用「壹」、過禁用字、不要英文字母。`id` 英文、數字、-、_，這週裡不能重複（包括每天加碼的）。
  - `when.type` 只能從這些挑（`shared/casino/week.js` 的 `CAS_WK_CONDS`；`n` 的上限是一週做得到的範圍）：`wins` 贏幾手（15）、`hands` 打完幾手（30）、`blackjack` 黑傑克（3）、`charlie` 五張過關（2）、`dealerBust` 看荷官爆牌（5）、`push` 平手（5）、`streak` 連贏（5）、`table` 跟館友同桌打完幾手（10，同桌要有 2 個人以上下注）、`packs` 開幾包大禮包（14；每天免費 2 包）、`bigPack` 三星以上的大禮包（3）、`econ` 拚經濟幾次（21）、`econDeep` 幾天把拚經濟追加到第 4 關（5）、`meals` 吃過幾種不同的餐點（6）、`meal` 點過某樣餐點（要寫 `meal`：`chicken`、`tea`、`feast`、`juice`、`admiral`、`sushi`，`n` 最多 3；大禮包券不算餐點）。單人和同桌的「手」都算。
  - 進度、發收藏品、集滿都是伺服器算的（玩家改畫面沒有用）。統計從週一 05:00 累計，週一 05:00 換週。過期的週：拿到的財產留著，沒拿到的就過了，不懲罰。
  - 集滿：這週 `items` 全部拿到（每天加碼的不算）。拿紀念品、稱號；週章 1 枚和故事要玩家按「領」。**不能寫靈感、心情、東西、週章**（檢查程式擋）。
  - 收藏品的說明和集滿的故事要接這週的劇情線、圍繞主旨（像副劇情），帳本 `weeks.<週>.casino` 要記（沒寫會警告）。備用週（`備用/常青1`）寫一組通用的。
  - Functions 拿得到同一份：`tools/release/copy_shared.cjs` 部署前把每週 `week.json`、`dN.json` 的 `casino` 打包進 `functions/shared/casino_week_data.js`。

- `kind`：`week` 這週的、`floor` 樓層的新劇情線、`main` 主線、`season` 季節線（第八節）、`holiday` 節日、`side` 小插曲（備用的一天用）、`curator` 策展手記（之後）。
- 備用週不放 `main`、`season`、`holiday` 的線（可能在任何一週用到）。`main`、`season` 跨週用同一個 id、同一個名字。
- **每週任務只能指到週一就有的東西**：本週異狀的房間、d1 的書和房間；或用不用指定的種類（`readWeek`、`dailyAll`、`showDays`、`ending`、`cellar`、`make`…）。後面幾天才寫的房間，週一還不存在，檢查會擋。

## 三、一天：`d1.json` … `d7.json`

舉例（備用週「常青1」的第 1 天，`content/weeks/備用/常青1/d1.json`，節錄）：

```json
{
  "day": 1,
  "date": "2026-11-16",          // 正式週要寫：週一往後 day-1 天。備用週不寫
  "holiday": null,               // 節日的接口：寫節日的名字（之後接簽到分支的 holidayOf）
  "board": "失物招領箱出現在 B1；書架多了 2 本書。", // 公佈欄那則公告多的一行（44 字以內；遊戲會在前面加「第 N 天：」）
  "boardSee": ["add:房間id"],  // 公佈欄照句子順序一句一個：玩家在哪裡看得到（tools/content/day/board_see.cjs）
  "boardImg": "museum_floorplan",  // 選填：公佈欄這週的公告附壹張圖（整週都在、點了放大）。只能寫 shared/story/core.js 的 BOARD_IMAGES 裡有的名字
  "books": [                     // 1–2 本
    { "id": "1a", "line": "lost", "title": "招領箱", "spine": "招領箱", "unlock": { "type": "now" },
      "pages": ["守夜的警衛在值班紀錄上寫：\n「凌晨三點，B1 樓梯口多了壹個木箱。」", "…"] },
    // 電腦夠寬時書會攤開左右兩頁；在 title 後面用 "layout" 指定怎麼攤開："two" 打開就是第 1、2 頁；"right" 第 1 頁放右邊，之後 2-3、4-5；"one" 一次一頁。沒寫就一次一頁（賭場小故事的 story 也一樣）
    { "id": "1b", "line": "lost", "title": "第壹張招領單", "spine": "招領單", "unlock": { "type": "find", "room": "box" }, "pages": ["…", "…"] }
  ],
  "daily": [                     // 2026-11-21 起 6 個（有積分，看 schedule/rules.md 一之十二）；更早的天 3 個。下面是舊格式的例子
    { "id": "d1a", "kind": "view", "exhibit": "portrait", "reward": { "insp": 2 } },
    { "id": "d1b", "kind": "make", "need": { "顏色": "綠" }, "reward": { "insp": 2 } },
    { "id": "d1c", "kind": "show", "reward": { "mood": 5 } }
  ],
  "dailyBonus": { "items": ["mat:畫布"] },  // 舊的天：3 個都做完多給的
  "show": {                      // 今日特展：3–5 幅
    "title": "沒人來領的畫", "intro": "招領箱旁邊靠著幾幅畫。畫框背面都貼著「待領」。",
    "works": [
      { "id": "s1a", "art": "frog", "pick": { "顏色": "綠", "心情": "傷心", "姿勢": "坐著" }, "fx": ["sepia"], "frame": "wood",
        "title": "等人來接的佩佩", "lines": ["牠坐得很端正，像是在車站等人。"] },
      { "id": "s1b", "art": "portrait", "variant": 2, "fx": ["faded"], "frame": "gold", "title": "褪色的肖像", "lines": ["…"] },
      { "id": "s1c", "art": "strange", "variant": 1, "fx": ["dark"], "frame": "dark", "san": "0/1D4", "title": "…", "lines": ["…"] }
    ]
  },
  "adds": []                     // 這天加的新東西：0–2 間房間（第四節），通常放在已經過關的樓層
}
```

- **書**：`title` 16 字、`spine`（書背）6 字、`pages` 2–6 頁、每頁 120 字以內（`\n` 換行）。書裡可以寫 `[[字|動作]]`（動作只有 `void`、`mirror`、`window`、`beat`、`hat`、`codex`、`cellar`）、`{圖鑑格數}`（牆上的格數）、`{組合總數}`（選項相乘的總數）。
  - `unlock`：`now` 當天就能讀；`find` 在地下找到某一間（`room`）；`task` 做完某個任務（`task` 寫任務 id，那天以前或這週的）。
  - 週日（d7）放一本 `"ending": true` 的書（不寫 unlock），讀了 `ending.need.read` 本才打開，收這週的線、留一個接下週的線索。
  - 結局要讀的本數，不用走到 B2 以下就讀得到（新玩家也打得開）。
- **每天至少一本書**在這週的 `week` 或 `floor` 線上（接著昨天往下）。
- **線索和看懂**（選填，舊內容照常；規則 `shared/story/clues.js`，排程怎麼用 `content/schedule/README.md` 一之四）：
  - `"clue": "c-xxx"`：加在**書**、**房間**（`adds[]`）、**今日特展的畫**（`show.works[]`）上。id 是 `c-` 開頭、小寫英文、數字、`-`，壹條線索壹個 id、壹個地方。玩家把書讀完、找到房間、看過那幅畫，遊戲就悄悄記下（`P.clues`），沒有任何提示。每日任務、賭場（`casino`）、公佈欄、每週任務旁白**還不能**放 `clue`（遊戲不會算，檢查程式會擋）。備用週、備用的一天也不能。
  - `"understand": [{ "id": "u-xxx", "need": ["c-a", "c-b"], "from": "招領箱的帳", "text": "他沒有離開。……", "hint": "還有壹條在地下 B3", "layer": "物", "where": "招領箱" }]`（`layer` 必填：物、人、規矩、你，11-22；`where`、`who` 可以不寫；要有理智代價就加 `"san": "0/1D4"`、`"successAside": "(…)"`、`"failAside": "(…)"`：第一次讀懂才擲，成功不扣，失敗最多扣 10（`NUM.story.understandSanMax`）；檢查擋格式；加 `"sanFloor": 1` 是最多扣到剩 1 點，理智已經 0 或黯淡的人不擲、照樣看懂，12-18）：一組線索集齊就跳「你看懂了：text」，記進圖書館的《看懂的事》（不扣理智、不發作，給 `NUM.story.understandInsp` 靈感，一件一次）。`need` 可以放更早幾天、更早幾週的線索，不能放還沒出現的（`npm test` 擋）；`text` 80 字以內、不用寫「你看懂了：」、不放數字；2026-W52 起要寫 `see`：這句翻的是這週到今天為止看得到的哪一句（照原字抄至少四個字，`npm test` 會擋；劇本 `must` 的讀懂也一樣）；`from` 24 字以內；`hint` 40 字以內、必填，拿到一部分線索、還沒集齊時會看到「有件事快看懂了：還差 N 條」加這句；一條都沒拿到就不顯示。一天最多 2 件。
  - **劇情遺物 `keep`**（選填，11-28）：讀懂那壹刻放壹件東西進玩家的口袋，`"keep": { "name": "摺得很小的空白票", "text": "打開來，上面什麼都沒寫。", "on": "fail" }`。`name` 12 字、`text` 60 字以內；`on` 不寫或 `fail`＝擲理智失敗才拿（這時要有 `san`），`always`＝讀懂就拿。讀懂的卡片寫「你身上多了：name」，《看懂的事》最下面「口袋裡的」列出來。只能看，不影響數值。
  - **收尾的選擇 `choice`**（選填，12-11）：讀懂以後讓玩家二選一，`"choice": { "ask": "展櫃外那一件，要登記嗎？", "yes": { "label": "登記", "after": "…" }, "no": { "label": "不登記", "after": "…" } }`。`ask` 40 字、`label` 6 字、`after` 60 字以內。選一次不能改，只記在自己存檔（`P.choices`）、不公布；讀懂那張卡關掉沒選的話，《看懂的事》裡還能選。
  - 玩家拿不到的線索（過了那週還沒找到的房間、沒看的畫）不卡：遊戲只要求還拿得到的。書永遠補讀得到。
- **今天的現實世界 `real`**（選填）：`"real": ["台北有壹場光影展，展到月底。"]`，字串陣列，最多 3 則、每則 50 字以內。只寫查得到來源的真實台灣活動、展覽、節慶（來源記在 `靈感來源.md`，不進這個檔）；沒有就不寫這欄。遊戲裡不顯示，只有 Discord 的 `/pepe-今日活動` 會列。規矩跟新聞一樣（決定 0048），檢查程式會擋禁用字、英文字母；備用的一天不能寫。做法看 `content/schedule/README.md` 一之六。
- **世界股市新聞 `market`**（選填，11-14）：`"market": [{ "title": "掌心晶片鋪傳出訂單", "line": "島上傳出新壹批單。", "tone": "up", "ref": ["handbrain"] }]`，3 則；`title` 14 字、`line` 120 字以內（12-19 以前是 40 字）；`tone` 是 `up`、`down`、`flat`；`ref`（選填）是遊戲裡館外股票的 id（`shared/stock/text.js` 的 `OUT_STOCKS`，最多 3 個，可以寫字串或陣列）。是把「昨天外面股市發生的事」改寫成遊戲裡的新聞，顯示在銀行廳的財報頁（`bankHall.world`）。只能用遊戲裡的名字；不寫真公司、真人、真實代號、任何數字和百分比、預測和買賣建議；檢查程式會擋（`MARKET_BANNED`）。沒有合適的就整個不寫；備用的一天不能寫。做法看 `content/schedule/README.md` 一之十。
- **拚經濟的政策卡 `policy`**（選填，12-18，決定 0200）：`"policy": [{ "title": "觀光補助加碼", "line": "外地來的人變多，館裡跟著撥壹筆", "fx": "tourism", "market": "tourism" }, …]`，剛好 3 張，照順序是穩、中、險；`fx`、`market` 選填。用 `npm run world:card` 寫，規矩看 [`schedule/rules.md`](schedule/rules.md) 一之十之三。
- **賭場加碼 `casino`**（選填，決定 0042）：`"casino": { "item": { id, name, desc, when }, "note": "多壹段話（50 字以內）" }`。`item` 是一件加碼的收藏品（格式跟 week.json 的 casino.items 一樣，id 不能跟這週的重複），那天 05:00 才打開，**不算集滿的條件**；`note` 顯示在賭場的「本週收藏」和每週劇情面板。這週的 week.json 沒有 casino 就不能寫；備用的一天不能寫。
- **幕 `scene`**（選填，12-18；規則 `shared/story/scenes.js`，畫面 `web/src/panels/ui_scene.js`）：那天起進館就蓋一層全畫面，一句一句點下去，演完才關。幾天連著的幕照日期順序演：前面的沒演完，後面的不會先演（晚來的人會從第一幕補起）。`until` 以後不自己跳，收在圖書館館藏書架的「幕」，自己點開看（演過的可以重看）。演完記在玩家自己的存檔（`P.scenes`），別人看不到。
  - 格式：`"scene": { "id": "s-xxx", "title": "12 字內", "until": "YYYY-MM-DD", "beats": [ ... ], "plate": "blank"|"back", "duty": true }`。`until` 在這天到 14 天後之間。`plate`：演完自己的名牌變空（blank）或回來（back）；`duty`：演完值班欄寫上自己的名字。名牌、值班欄只改自己的畫面。
  - 一句：`{ "text": "120 字內" }`；`{name}` 會換成玩家的館友名（登入的暱稱；沒登入寫「你」）。加 `"show": "glass"` 是美術做的玻璃畫面（抬頭看到有人蹲著、名牌寫館友名）。其他 `show`：`pencil`（空玻璃上鉛筆寫館友名、敲一下、多一條縫）、`lift`（畫面往上抬一下）、`hat`（帽子的影子從上落下）、`hatin`（四周變成毛線的暗邊）。幕本身加 `"dream": true` 是夢的樣子（全黑、字大、慢慢淡入）。
  - 問題：`{ "ask": [ { "label": "把嘴閉緊", "again": "又敲了八下。", "max": 3 }, { "label": "應一聲" } ], "record": true }`。選項 2～3 個、8 字內。寫了 `again` 的選項按了只出那句、再問一次；按到第 `max` 次等於按了最後一個（最後一個不能寫 again）。寫了 `after`（60 字內）的選項，按完先多出那句再往下。`record: true` 才記下按了哪一個（一幕最多一個）。
  - 書可以等某一幕演完才出現：`"unlock": { "type": "scene", "scene": "s-xxx" }`（同一週、同一天或更早的幕）。還沒演完時書架上整本不出現，過了那週也一樣。
- 錯過的天：書還在、可以補讀；每日任務這週裡都能補做（獎勵照領；「3 個都做完多一份」和 `dailyAll` 只算當天做完的，決定 0060）；今日特展的靈感只有當天。

### 照自己選過的換字（`byChoice`，12-22；`shared/story/choice.js`、檢查 `tools/content/day/choice_check.cjs`）

前情、書的一頁、特展的說明和畫的句子、房間的字和選完的結果、看懂的句子、幕的句子，本來寫字串的地方改寫（別的地方不會換，檢查會擋）：

```json
{ "text": "預設句，沒選過的人看到", "byChoice": { "from": "u-xxx", "yes": "…", "no": "…" } }
{ "text": "預設句", "byChoice": { "from": "s-xxx", "按鈕上的字": "…", "另一顆": "…" } }
```

- `from`：看懂的 id（那件要有 `choice`），或幕的 id（那個問題要寫 `"record": true`，沒寫就不會記，事後補不回來）。要比這天早。
- 每個選項都要有句子。預設句要一樣完整：很多人沒得選。每個版本都照那個地方的字數和用詞檢查。
- 一天最多兩處。預設句不能跟別的地方的句子一模一樣（會一起被換掉）。
- 不能寫在公佈欄、標題、賭場、財經、政策、現實消息：那些大家要看到一樣的。`cellarScene` 的字目前不支援 `byChoice`。
- 只有自己的畫面會換；Discord、館史、館友證都是預設句。

### 玩家自己打的字（`{petName}`，12-24；`shared/story/pet_name.js`、檢查 `tools/content/day/choice_check.cjs`）

玩家打過一個 1～6 個字的短字以後，句子裡可以放那個字。打了不能改，只有自己看得到。

- **句子裡寫 `{petName}`**，能寫的地方跟 `byChoice` 一樣，不限幾處。沒打的人看到「你的那隻」，所以整句要兩種都讀得通。
- **兩種人要看不同的句子**：`{ "text": "沒打的人看到的", "byChoice": { "from": "petName", "named": "打了的人看到的 {petName}" } }`。算進一天兩處。
- **從哪天開始**：那天的每日檔寫 `petName` 欄，整個遊戲只能有一天。那天起一直都能打，晚來的人也可以；那天以前不能用記號。

  ```json
  "petName": { "btn": "按鈕，8 字內", "note": "按鈕下面的小字，20 字內", "ok": "送出，8 字內", "back": "先不打，8 字內", "after": ["打完才看得到的句子，1～3 句，每句 60 字內"] }
  ```

- 按鈕、標題、任務、大家一起看的地方、`week.json`、備用的內容都不能寫，檢查會擋。
- 字數照 6 個字算。劇本的必寫句寫「你的那隻」，每日檔可以換成 `{petName}`，`day:check` 當成同一句。

### 照全館投票結果分版（決定 0166；`shared/story/vote.js`、檢查 `tools/content/day/vote_check.cjs`）

同一件東西寫三版，遊戲只放勝方那一版。

- 在**書**、**房間**（`adds[]`）、**今日特展的畫**（`show.works[]`）、**看懂的事**（`understand[]`）的條目加 `"vote": "write"`、`"blank"` 或 `"return"`。不要寫在 `need` 裡。
- **公佈欄**另外寫最外層的 `"voteBoard": { "write": "…", "blank": "…", "return": "…" }`。`board` 寫三版共用的字，勝方那句接在後面。
- 同一天同一類只要寫了一版，三版就要齊（件數一樣）。三版的 `id` 各自不同。三版的線索用同一個 `clue` id。
- 今日特展有分版的畫時，至少再放一幅不分版的。
- 只能放在公布日（12-16）以後的正式週每天檔。備用週、備用的一天、`week.json`、每日任務、`weeklyWords`、賭場都不能分版。
- 不分版的任務、書的解鎖條件不要指到分版的 `id`（其他兩版會找不到，檢查會擋）。
- 還沒公布、離線、讀不到結果：分版的全部不顯示，不會預設「不寫」。
- 分版的畫不會上藝術市場。
- 其他檢查（字數、預算、結局本數）三個結果各算一次，錯誤前面會寫是哪一版。

## 四、固定的種類（只能從這裡挑；新的要寫程式、走一般的 PR）

### 任務（`shared/story/core.js` 的 `STORY_TASKS`）

| kind | 參數 | 每日／每週 | 畫面上的字（遊戲自己產生） |
|---|---|---|---|
| `make` | `n`、`need`（例如 `{ "顏色": "綠" }`） | 都可以 | 做 1 隻綠色的佩佩 |
| `deliver` | `n` | 都可以 | 交 1 張委託 |
| `fuse` | `n` | 都可以 | 在融合室融合 1 次 |
| `pillow` | `n` | 都可以 | 做 1 個抱枕 |
| `hug` | `n` | 每日 | 抱 1 次抱枕 |
| `view` | `exhibit`（畫廊的展品 id）、`n` | 都可以 | 在畫廊看「普通的佩佩肖像」 |
| `show` | — | 每日 | 看完今日特展「…」（3 幅） |
| `read` | `book`（這週的書 id） | 都可以 | 讀書架上的〈…〉 |
| `cellar` | `floor` | 都可以 | 在地下收藏庫走到 B1 |
| `spot` | `room`（這週的房間 id） | 都可以 | 房間的 `hint`（例如「去 B1 看看那個招領箱」） |
| `readWeek` | `n` | 每週 | 讀這週的書 6 本 |
| `dailyAll` | `n` | 每週 | 每日任務拿滿分 3 天 |
| `showDays` | `n` | 每週 | 看完今日特展 3 天 |
| `ending` | — | 每週 | 讀到這週的結局 |

- 每日任務（上表沒列的種類看 `STORY_TASKS`）：`n` 最多 2；`make` 的 `need` 只能用一開始就有的選項（紅、綠、開心、傷心、沒有、棒球帽、站著、坐著）；`view` 只能挑不用理智檢定的畫（`portrait`、`rare`）；`cellar` 只能寫 `floor` 1（B2 以下放每週，決定 0216）；一天 6 個，積分、時間、重複的規矩看 `content/schedule/rules.md` 一之十二。
- 不放一定要掉理智的任務。
- **Yuga Bot 交代的任務（選填，每日任務才能寫）**：任務本身還是上面的種類和獎勵，多三個欄位：`"giver": "yuga"`、`"says": "R，我剛想到壹件事。B2 那邊你幫我數壹下。"`（必填，40 字以內，荷官交代的話）、`"done": "R。我就知道。……"`（選填，40 字以內，做完後荷官說一次）。同一位交代人一天最多 2 個（別的交代人看 `content/schedule/rules.md` 一之四之四）；備用週、備用的一天不能寫。字母只有「R」（荷官叫玩家的方式）可以寫；「一」要寫「壹」。遊戲裡：每週劇情的任務清單標「Yuga Bot 交代」並顯示 `says`；進賭場時荷官說 `says`（沒做完），做完後進賭場說 `done`（只說一次，記在存檔 `P.story.said`）；Discord 綁定的人用 `/pepe-籌碼`、`/pepe-21點`、`/pepe-餐車` 時，沒做完就在回覆最後多一行 `says`（`tools/release/copy_shared.cjs` 只打包 `says`，不打包任務種類和答案）。**不能在台詞裡寫答案**。
- 每個任務都要有 `reward`。

### 獎勵

- `reward`：`{ "insp": 1–10, "mood": 1–10, "items": [最多 2 樣] }`。週章不要寫：每週任務遊戲自己給 `NUM.story.stampPerTask` 枚，全做完多 `stampAllBonus` 枚。
- 東西（`STORY_ITEMS`）：技能書 `book:偵查`、`book:鑑賞`、`book:神秘學`、`book:幸運`、`book:手工藝`、`book:說服`（用了技能 +1D3，最多 80）；`firstAid` 急救箱（受傷的佩佩全好）；材料 `mat:畫布`、`mat:金箔`、`mat:金線`（收著，在兌換所每 3 份換一枚週章）。領的時候可以「馬上使用」。
- **房間的獎勵可以多寫技能成長**：`{ "insp": 3, "skill": "偵查" }`（只有房間：`adds`、`anomaly.room`）。技能只能寫 `偵查`、`鑑賞`、`神秘學`、`幸運`、`手工藝`、`說服`；加多少是遊戲定的（`NUM.shop.trialSkill`，現在 +1D5，最多到 80），找到房間時給現在這位參觀者。
  - 有技能成長的房間**不能有 `check.type: "none"` 的選項**（不然不挑戰也算過）。
  - 一天最多一間、一週最多 `NUM.shop.weekSkillRooms`（2）間。結局要讀的書不要指到這種房間（要挑戰才過得了）。
- **預算**（`NUM.story`）：一天全部（每日任務＋全做完那份＋那天的書 × `bookInsp`＋那天的房間＋今日特展上限）最多 `dayBudget`（靈感 22、心情 10、東西 1、技能成長 1）；每週任務 5 個＋全做完那份＋本週異狀的房間最多 `weekTaskBudget`（靈感 60、心情 20、東西 3、技能成長 1）。

### 兌換所上架（`week.json` 的 `shop`）

週包可以指定這週賣哪幾件限定頭飾，照這週的主題挑。**只能從下面已經畫好的挑**（`shared/core/config.js` 的 `LIMITED_ITEMS` 裡 `shop: true` 的）；要新畫的寫提案（`content/schedule/README.md` 第六節）。

| id | 名字（草稿） | 適合什麼主題 |
|---|---|---|
| `hat-rain` | 黃雨帽 | 下雨、淹水、颱風前的天氣 |
| `hat-chef` | 廚師帽 | 排隊美食、吃的、夜市 |
| `hat-muff` | 毛耳罩 | 寒流、冬天、噪音 |
| `hat-miner` | 礦工帽 | 挖地下、找東西、停電 |
| `hat-wreath` | 花環 | 春天、賞花、畢業、慶祝 |
| `hat-bow` | 蝴蝶結 | 失物招領、送禮、可愛的東西 |
| `hat-pot` | 鐵鍋帽 | 做菜、搶購、吵吵鬧鬧的週 |
| `hat-paper` | 摺紙帽 | 報紙、書、紙、手作 |

- 寫 1～`NUM.shop.limitedMax`（4）件，不重複。不寫這一欄就照週號輪流（一週 `limitedRotate` 件，大家同一週同一批）；備用週通常不寫。
- 一件 5 枚週章（`LIMITED_ITEMS` 的 `price`）。買到的帽子打開在手作坊，不算進「全部解鎖」。下週沒上架就買不到了，等輪回來或週包再指定。
- 公告會自動多一行「這週上架的限定頭飾：…」，不用自己寫。

### 今日特展的畫（`SHOW_ART`、`SHOW_FX`、`SHOW_FRAMES`；新畫 `svg` 見第九節）

- 一幅畫寫 `art`（舊的畫換參數）或 `svg`（自己畫，第九節），一天 3–5 幅可以混著。**每天至少用 `svg` 畫 1–2 幅全新的。**
- `art`：`frog`（遊戲自己的青蛙，`pick` 寫手作坊的選項：稀有度、心情、顏色、帽子、姿勢、背景、手上拿的東西）、`portrait`、`strange`、`rare`、`statue`、`hidden`（畫廊已經有的畫，`variant` 0–3）。**不畫 Pepe the Frog 的樣子**。
- `fx`（最多 2 個）：`sepia`、`faded`、`dust`、`dark`、`flip`、`water`、`torn`、`shadow`（只剩影子）、`glow`。
- `frame`：`gold`、`dark`、`wood`、`plain`、`ornate`。
- `rarity`：稀有度 0～3（尋常、少見、珍藏、孤品），決定藝術市場的價錢。平常不寫：有金框、`san`、`clue` 其中一個就是「少見」，都沒有是「尋常」。珍藏（`2`）、孤品（`3`）只能手寫，只在館方拍賣買得到（展出那天起第 3 天晚上收標）。什麼時候寫看 `content/schedule/rules.md` 一之十二。展過的畫不能改稀有度。
- `san`：可怕的才寫，成功一定不扣（`0/1D4`），失敗最多 `NUM.story.showSanMax`（6）點。不寫的就是不可怕的（看了也治好「看壹幅不可怕的畫」的怪癖）。
- 第一次看一幅給 `showInsp` 靈感，一天最多 `showInspDay`。這週前幾天的畫自動收在下面（只能看；週日叫「本週回顧展」）。

### 房間（本週異狀、`adds`）

跟 `shared/core/systems_text.js` 的 `CELLAR` 一樣的格式，多幾個欄位：

```json
{ "id": "backdoor", "floor": 1, "line": "backdoor",
  "title": "箱子後面的小門", "hint": "去 B1，看看招領箱後面", "intro": "…",
  "lines": ["…", "…"], "mood": "生氣", "color": "綠",
  "choices": [
    { "label": "循著腳印走進去", "check": { "type": "skill", "skill": "偵查", "mod": 0 },
      "success": { "text": "…", "insp": 3 }, "fail": { "text": "…", "san": "1D2" } },
    { "label": "把門整個推開", "check": { "type": "power", "target": 12 }, "success": { … }, "fail": { … } },
    { "label": "從門縫看就好", "check": { "type": "none" }, "success": { "text": "…" } }
  ],
  "reward": { "insp": 3 } }
```

- `hint` 寫成「去 B1 …」：只說去哪裡、做什麼（劇情線的下一步、任務的字都用它）。
- `check.type`：`power`（強度門檻照樓層：B1 11–13、B2 15–16、B3 17–19、B4 19–21、B5 20–23）、`skill`（`mod` -20～20）、`san`（失敗最多 8）、`none`。結果的 `insp` 1–5、`myth` 最多 1、`san` 最多扣 4、`injure: true`。
- 玩家帶 3 隻進去只走這一間；**任何一個選項過了就算找到**（要不扣理智也能找到，就放一個 `none`）。找到時給 `reward`、解開 `unlock.find` 指到這間的書。
- 樓層要走到過（`floor` ≤ 走到的最深＋1）才進得去。結局要的書不要放在 B2 以下。

### 地下的場景（`dN.json` 的 `cellarScene`、`week.json` 的 `cellarWeek`，決定 0207）

每場劇情場景會自己多放一個寶箱（決定 0253）。這場在講箱子、不想多一個，場景寫 `"chest": false`。機關房放大小兩個（決定 0296），當天場景的大寶箱跟劇情場景同一組。

新的地下 12-22 打開了；每天的房間照舊寫 `adds`。劇情 session 寫好、審過的場景放帳本 `extend.weeks.<週>.cellar`，`day:new` 原樣帶進那天的檔和 `week.json`，不要改字。**格式、工具、檢查、每週怎麼接，全部寫在 `content/cellar/README.md`**，這裡不重複。舊的「今日怪物」`cellar` 欄位不要寫，`day:check` 會擋。

## 五、劇情帳本：`content/story/帳本.json`

只給寫的人、審的人、排程看，**不打包進網頁**。週一的排程寫之前先讀、寫完同一個 PR 更新；每天的排程也讀。

| 欄位 | 內容 |
|---|---|
| `calendar` | 節日表以外大家會聊的日子（雙 11、情人節……）：`date` 或 `when`、`name`、`idea`（草稿點子）。每天的排程看到就融進今天 |
| `main.depths` | 主旨往深處走的方向（`layers`：一層一個問題、怎麼藏進故事、接到哪；`seasons`：之後幾季的方向）。一季往下挖一層，不下結論，不把問句直接寫進遊戲 |
| `main.theme` | **主線的主旨**（翊文定案，不要改；要改先問翊文）：所有劇情線共同的主軸（沒有就擋）。每週的線、每天的書、季節線都圍繞它（決定 0037） |
| `main.direction`、`main.connects` | 主線的大方向、接到遊戲已經有的故事 |
| `main.seasons[]` | 一季一筆：`season`、`name`、`weeks`、`summary`、`chapters[]`（`week`、`title`、`tell` 每章要交代的事） |
| `lines[]` | 每一條劇情線：`id`、`name`、`kind`、`start`（哪一週開始；主線以外要跟週一樣）、`status`（還沒開始／進行中／收尾了／先放著／備用）、`summary` |
| `foreshadow[]` | 伏筆：`id`、`what`、`planted`、`due`（預計哪一週收，或 `S2` 這種）、`closed`、`note` |
| `characters[]`、`places[]`、`items[]` | 角色（名字、說話的樣子）、地點、物品，避免前後不一樣 |
| `news[]` | 用過的新聞元素（只寫抽象的元素） |
| `seasonal.lines[]` | 季節線一季一條：`id`、`name`、`season`（冬／春／夏／秋）、`year`、`status`、`summary` 或 `direction`、`chapters[]`（第八節） |
| `weeks{}` | 每週一筆：`use`（正式週或 `備用/常青1`）、`main`（這週主線推到哪，正式週一定要寫）、`ties`（這週碰到主軸的哪一點，週一寫；沒寫只警告）、`carry`（每天留給明天的一張，`tools/content/day/carry.cjs`）、`news`（這週用的元素）、`casino`（有賭場收藏的週要寫：這週賭場收藏接哪條線、碰到主軸的哪一點） |

## 六、排程設定：`content/schedule/settings.json`

```json
{ "pause": false, "pauseWeeks": [], "note": "" }
```

- `pause: true`：排程不寫新的週、新的天（遊戲自己用備用週、備用的一天）。
- `pauseWeeks: ["2026-W48"]`：只停那幾週。
- 遊戲不讀這份；排程開始前讀。

## 七、檢查程式擋什麼（`node tools/content/day/week_check.cjs`）

- 格式：放的位置、檔名（`week.json`、`d1`–`d7`）、週的名字、`start` 是週一、`date` 對得上、還沒到的天先寫（比遊戲的今天晚超過一天）。
- 字數（第三節的數字）、畫面上的字用「壹」（**不准有「一」**）、禁用字（真實的職位、政黨、人名、災難、傷亡、犯罪、醫療、品牌……，清單在 `tools/content/day/week_check.cjs` 的 `BANNED`；選舉、投票、兩岸這類一般的字可以寫）、英文字母（樓層 B1、骰子 1D3 除外）、大括號只准 `{圖鑑格數}`、`{組合總數}`、書裡的動作要存在。
- 任務的種類和參數、每日任務做得完、獎勵的東西存在、不超過預算。
- 賭場收藏（`casino`）：件數 3～5、條件種類和 `n` 的範圍、`meal` 要寫是哪樣、id 不重複、字數、畫面用「壹」、禁用字、英文字母；集滿的獎勵只能有稱號、紀念品、小故事（不能寫靈感、週章）；每天加碼的格式。帳本 weeks 沒寫 `casino` → 警告。
- 房間獎勵的技能成長：只有房間可以、技能要存在、不能有 `none` 的選項、一天和一週的上限。週包的 `shop`：要是陣列、id 要是兌換所賣的、不重複、不超過上限。
- 每本書掛在這週存在的劇情線上；每天至少一本接這週的線；解開的條件指到存在的房間、任務；週日有結局（或 `continues`）；結局新玩家打得開。
- 今日特展的畫法、效果、畫框、理智檢定；`svg` 的標籤、屬性、外部網址、大小、裡面的字（第九節）；那天一幅新畫都沒有 → 警告。房間的強度門檻、技能、理智、`hint` 的寫法。
- 劇情帳本：有 `main.theme`；每條劇情線都在帳本裡、名字和種類一樣（季節線也是）；正式週要寫這週主線推到哪；到期還沒收的伏筆、重複的新聞元素、這週沒寫 `ties`、季節線的章沒寫 `ties`、季節線的章到週日還沒放書 → **警告**（不擋，寫進 PR）。
- 排程設定的格式；`web/src/` 不准讀帳本和排程設定。
- 擋得住的例子都在 `test/story/week_check.test.cjs`。

## 八、季節線（決定 0037）

- 一年四季各一條線，跨好幾週，大約每兩週一章，接得上當季的節日（`shared/story/holidays.js` 的 `holidayOf`）。
- **季節照節氣切**：立冬約 11/7 起是冬、立春約 2/4 起是春、立夏約 5/5 起是夏、立秋約 8/7 起是秋（`yearSeason(日期)`）；這週的週一屬於哪一季就算哪一季（`weekSeason(週)`）。節日剛好在換季那週，可以放在新的那一季（2027-W05 的週一還沒立春，除夕 2/5 已經過了，放春天）。
- **是副劇情**：每章從季節和節日的角度碰到主線的東西（同一個帳、同一批人物或地方、同一個謎的另一面），不揭曉主線的謎底、不搶主線的進度。
- **帳本** `seasonal.lines[].chapters[]`：`week`（哪一週）、`title`、`holiday`（當週的節日，可以 `null`）、`tell`（要交代的事）、`ties`（碰到主線的哪一點）、`written`（還沒寫 `null`；寫了放書的 id）。`lines` 也要有這條線（`kind: "season"`，`start` 寫第一章那週）。
- **週包**：那週的 `week.json` 的 `lines` 加 `{ "id": "season-2026-winter", "name": "冬天的明信片", "kind": "season" }`（id、名字跟帳本一樣，好幾週同一個）；某一天放一本 `"line": "season-2026-winter"` 的書，`"unlock": { "type": "now" }`。沒有書的週不用寫這條線。
- **遊戲怎麼算**：好幾週的書算同一條線；書放圖書館書櫃的「節日」那一類，過了那週還是可以補讀（不給靈感）；劇情線面板看得到進度和下一步。有更新的一條線（換季）舊的就算走完，收進劇情回顧。**季節線的書不算進結局要讀的本數**：沒讀也不會卡住這週、卡住主線。

## 九、今日特展的新畫：`works[].svg`（翊文：「新的畫廊的話好像只是原本的畫改一點點，之後能不能更加不一樣」）

每幅畫可以帶自己的向量圖，照這週的故事畫。寫成字串，或字串的陣列（接起來，JSON 裡比較好讀）。屬性用單引號，JSON 不用跳脫。例子看 `content/weeks/備用/常青1/`：d1 `s1b`、d3 `s3b`、d6 `s6d`、d7 `s7c`、`s7d`。

```json
{ "id": "s3b", "svg": ["<svg viewBox='0 0 240 300'><defs>…</defs>", "<rect width='240' height='300' fill='url(#w)'/>", "…", "</svg>"],
  "fx": [], "frame": "dark", "san": "0/1D4", "title": "門縫後面", "lines": ["門縫很窄，只看得到壹點點光。", "光的旁邊，有東西眨了壹下。"] }
```

### 不能畫什麼

- **不畫 Pepe the Frog 的樣子，也不畫青蛙或任何像 Pepe 的角色**。新的畫以**場景、物品、抽象、光影**為主。要青蛙就用 `art: "frog"`（遊戲自己的青蛙）。
- 不下載、不描別人的圖；不用真實的品牌標誌；不畫真人。

### 規矩（`shared/story/core.js` 的 `sanitizeSvg`：檢查程式擋，畫面也會再淨化一次）

- 只准這些標籤（`SVG_TAGS`）：`svg`、`g`、`defs`、`path`、`rect`、`circle`、`ellipse`、`line`、`polyline`、`polygon`、`text`、`tspan`、`title`、`desc`、`linearGradient`、`radialGradient`、`stop`、`clipPath`、`mask`、`pattern`、`use`，還有 `filter` 和裡面的 `feGaussianBlur`、`feTurbulence`、`feDisplacementMap`、`feColorMatrix`、`feComponentTransfer`、`feFuncR/G/B/A`、`feBlend`、`feComposite`、`feMerge`、`feMergeNode`、`feOffset`、`feFlood`、`feDropShadow`。
- 屬性也有白名單（`SVG_ATTRS`：幾何、顏色、線條、字型、漸層、濾鏡）。**不准**：`script`、`foreignObject`、`image`、`a`、`style`（標籤和屬性都不准，顏色直接寫在屬性上）、`class`、`on` 開頭的事件、外部網址、註解、CDATA。
- `url()` 和 `href` 只能連到這幅畫裡面的 `#id`（`use`、漸層、`pattern` 才能有 `href`），id 要存在、不能重複。id 不用怕跟別幅撞到：畫面會加前綴。
- 最外面一個 `<svg>`，要有 `viewBox`（建議 `0 0 240 300`，跟畫廊的畫一樣直的）。`width`、`height` 會拿掉，大小由畫框決定。
- **一幅最多 `NUM.story.showSvgKB`（12）KB。**
- 畫裡的字（`text`、`tspan`、`title`、`desc`）也算遊戲文字：用「壹」、過禁用字、不要英文字母，一段 40 字以內；`&` 只准 `&amp;` `&lt;` `&gt;`。字會讀得很小，少放。
- 有哪裡不合，整幅都不畫（畫面改放空白的佔位），所以一定要過 `npm test`。

### 畫風（給排程看）

這間博物館的畫要有**不安感和手繪感**：暗色、羊皮紙色，像油畫或版畫。

- **一幅一個清楚的主題**：一眼看得出畫的是什麼（一個箱子、一扇門、一本帳本），再讓人覺得哪裡不對。不要只是幾何圖形堆疊。
- **同一天的幾幅彼此要明顯不同**：構圖、顏色、題材都換（一幅場景、一幅物品、一幅抽象）。
- **跟這週的故事有關**，說明牌（`lines`）跟畫的東西要對得上。
- 手繪感三個小技巧（`常青1` 的畫都這樣）：
  - 線條抖一點：`<filter id='r'><feTurbulence type='fractalNoise' baseFrequency='.03' numOctaves='3' seed='4' result='n'/><feDisplacementMap in='SourceGraphic' in2='n' scale='5' xChannelSelector='R' yChannelSelector='G'/></filter>`，整組形狀放進 `<g filter='url(#r)'>`。`seed` 每幅換。
  - 畫布的顆粒：最上面蓋一張 `<rect width='240' height='300' filter='url(#n)'/>`，`n` 是 `<filter id='n' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='.75' numOctaves='3' seed='8' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .16 0 0 0 0 .11 0 0 0 0 .06 0 0 0 .5 -.16'/></filter>`。
  - 四邊暗下來：`radialGradient` 中間透明、邊上接近黑（`stop-opacity` .86）。

三種寫法的例子：

1. **漸層背景＋剪影**（`常青1` d1 `s1b`「沒人來領的箱子」）：`radialGradient` 當燈光和牆，物品用深色 `path` 剪出來，只有燈下那一小塊有顏色。
2. **用 path 畫的房間**（d3 `s3b`「門縫後面」）：牆、地板的透視線、門框、門板都是 `path`；最亮的只有門縫和地上那道光，門縫裡站著一個看不清楚的影子。
3. **抽象的冷風**（d7 `s7d`「風把招領單吹走了」）：深藍底，幾條又粗又抖的 `path`（`stroke` 用漸層、兩頭透明），再疊一層 `feGaussianBlur` 的霧；紙片越遠越小。

新畫要照這個順序確認：`npm test` 過（`tools/content/day/week_check.cjs` 擋不准的東西）。**檢查不看畫得好不好、像不像青蛙**：那是寫的人自己要守的。

## 預約公告

今日館訊（早上 08:30 以後）和限時活動開跑是自動發的，不用寫在這裡（決定 0045）。

`content/schedule/announce.json`：指定幾點發到 Discord，時間是台灣時間。開 PR 合併之後才生效（12-06 起不用跑 `npm run announce:sync`）。AI 只有翊文要求時才排。工作流程每 15 分鐘看一次，會比寫的時間晚 0～15 分鐘發，GitHub 的定時尖峰時更晚；過了 6 小時就不發。

## 每週任務的旁白

每週任務底下可以多一句話（40 字以內，選填，決定 0048）：`week.json` 的 `weekly[].words`，或當天 `dN.json` 的 `weeklyWords: [{ task, words }]`（晚的蓋掉早的，一天最多 2 句）。寫法看 `content/schedule/rules.md` 一之四。

## 十、館內 NPC：`content/npc/`（11-14，翊文：每個 NPC 都有名字、都有故事線）

> 規劃在 `docs/規劃/NPC/館內NPC規劃.md`（步驟 3 的內容那一半）；檢查程式 `tools/check/npc_check.cjs`（`npm test` 和 `week_check` 都會跑）；數字範圍在 `shared/core/config.js` 的 `NUM.npc`。
> **名單和故事線由每天的排程寫**（`content/schedule/README.md` 一之十一）；程式已經接上（行程、花錢、打牌、買畫、拍賣、日報），改這裡會改到玩法和錢。

**一位 NPC 一個檔**：`content/npc/<id>.json`，檔名就是 id。網頁不讀這裡（不打包進網頁）；伺服器靠 `tools/release/copy_shared.cjs` 打包成 `functions/shared/npc_list_data.js` 的 `NPC_LIST`（整份、照 id 排序），跟 `content/weeks` 打包的方式壹樣。

```json
{
  "id": "c-umbrella",              // 英文小寫、數字、-；旅客 v-、委託人 c-、劇情角色 t- 開頭；壹旦用了就不改
  "name": "賣傘的老闆",              // 12 字以內，每位都要有名字，不能跟別人重複
  "kind": "client",                // visitor 旅客｜client 委託人｜trace 劇情角色
  "note": "只在下雨天開門。",         // 只有委託人：shared/core/content.js CLIENTS 的原文，不改
  "story": "在巷口賣傘，傘架上總有壹把沒標價。", // 60 字以內的小傳（跟 note 不同，是新寫的）
  "likes": ["food", "hall", "尋常"],  // 1～5 個：地點、展廳主題、畫的稀有度（下表）
  "route": { "food": 5, "hall": 3, "job": 2 }, // 一天的行程權重，0～10 的整數，至少壹個大於 0
  "budget": { "tier": "modest", "perDay": 240000, "max": 150000, "week": 10500, "save": 760000 }, // 預算（下表）、每週收入、存款
  "stay": { "daily": true, "mul": 1.4, "from": [19, 19.5], "until": "23:50", "early": { "oneIn": 7, "from": [13, 18] } }, // 可以不寫：天天來的常客（下面）
  "arc": [ { "step": 1, "from": "2026-11-16", "text": "…", "news": "…" } ] // 故事線 1～6 段（下面）
}
```

- **`likes` 能寫的**：地點 `hall` 展廳、`food` 餐車、`bj` 牌桌、`job` 委託櫃台、`cellar` 地下收藏庫、`craft` 手作坊、`bank` 銀行、`auction` 拍賣；展廳主題 `legend angry tears russia8 rainbow hats pillows joy flat failed`；畫的稀有度 `尋常 少見 珍藏 孤品`。`route` 的鍵只能是地點那八個。
- **預算依「他是誰」分四級**（單位：籌碼；`NUM.npc.tiers`）：

| tier | 誰 | `perDay`（壹天最多花） | `max`（單筆最多，出價、買畫） |
|---|---|---|---|
| `drifter` 路人 | 學生、打工的、貓 | 20,000～200,000 | 10,000～150,000 |
| `modest` 小資 | 上班族、攤販、司機 | 100,000～600,000 | 50,000～400,000 |
| `comfortable` 小康 | 店老闆、老師、藝術家 | 500,000～1,500,000 | 300,000～1,000,000 |
| `collector` 藏家 | 收藏家、當舖老闆、神祕的有錢人 | 1,500,000～3,000,000 | 1,000,000～3,000,000 |
| `none` | 只給劇情角色（不帶錢） | 0 | 0 |

  - `max` ≤ `perDay`，都取壹千的倍數；**每位 NPC 的 `perDay` 不能跟別人壹樣**（翊文：「每個 NPC 根據他是誰，可以拿的數目壹定不壹樣」），檢查會擋。身分決定 tier，tier 之內再挑壹個沒人用過的數字。
  - `perDay` 是賭場下注大小和買畫的額度，不是他的存款；有存款的旅客，一天能輸多少看手上的存款和週薪（決定 0243）。全館一天的 NPC 總額上限由拍賣那一步的程式訂。
  - **`week` 和 `save`（決定 0240，旅客、委託人都要寫，劇情角色不寫）**：`week` 是每週收入（0～200,000；一般上班 8,000～14,000）；`save` 是第一次拿到的存款（0～3 億；**每個人不能一樣**，只有貓可以是 0）。剛起步幾千到 20 萬、普通 20 萬～250 萬、寬裕 300 萬～2,000 萬、很有錢 5,000 萬以上。調高已經上線的人的存款時，另外寫 `topup`（累計調高了多少；以後再調高就把它加大），系統會從公共補那一次；只改 `save` 不會補錢，反而帶不上桌。旅客在店裡花多少照這兩個算。
  - **`stay`（可以不寫）**：`daily` 每天一定來（要寫 `talk`）、`mul` 每站待的時間乘幾倍（1～3）；`from` 是幾點到 `[幾點, 幾點]`（5～29，可以寫半點 19.5，凌晨寫 24～29；沒寫＝9～12 點；實際會再晚 0～30 分）；`early` 是大約幾天有一天改早一點來 `{ "oneIn": 7, "from": [13, 18] }`（12-31 起，`from` 在 18 點以後的常客不看 `early`，改成每天輪一位在 `NUM.npc.earlyHours`（13:00～13:30，再晚 0～30 分）就到）；`until` 是最早幾點離開（`"23:50"`；寫了就從到館一路待著，兩站中間不離開）。待的時間要在清晨 5 點前放得下。
  - **不是天天來的另外兩種寫法**：`perWeek`（一週大約來幾次，0～7，例如 0.5 ＝ 兩週一次）、`night: true`（輪到的晚上 20:00～23:30 只在賭場，每晚 2～3 位輪流；不用寫 `route.bj`）。這兩種人不佔其他旅客的名額，`daily`、`mul` 可以不寫。
- **賭場打法和台詞 `casino`**（旅客、委託人都要寫）：`style` 是 `careful`｜`basic`｜`bold`｜`wild`；`holdem`（可以不寫）是德州另外的打法，沒寫跟 `style` 一樣；存款少的人寫保守一點，不然一把全下就把當天能輸的額度用完、走人。`lines` 十類必寫（`accept refuse sit win lose bust bj push cheer leave`），每類 2～4 句（三位常客的 `win lose cheer` 最多 6 句）、30 字內。
  - **新旅客還要兩樣**：`content/map/旅客.json` 加一行（平常在哪裡）、`web/src/panels/npc_bust_art.js` 畫頭像。沒畫頭像 `npm test` 會紅。
  - **自己的打法 `play`**（決定 0259，可以不寫）：指到 `NUM.casino.npcCas.play` 裡的名字（怎麼下注、怎麼打、看同桌誰怎麼做）。沒寫就照 `style`。`style`、`holdem` 兩格照寫，別的地方在讀。
  - **打法使出來時說的話 `quirk`**（可以不寫）：`{ hit17, stand, river, tilt, back, follow }`，每格幾句（14 字內）。不能寫成在說自己的牌好不好。
  - **小孩不上牌桌**：整個只寫 `casino: { "table": false }`（決定 0242），不寫打法和台詞，也不能排 `night`。
  - `ownLine: false`（可以不寫）：輸贏大的時候不說通用的那幾句，照自己的 `leave` 台詞（貓這種用）。
  - **德州打牌當中說的話**（12-25，可以不寫，沒寫用 `shared/casino/holdem_lines.js` 的通用台詞）：`lines` 多寫 `allin` 自己全下、`raise` 加注、`fold` 蓋牌、`call` 跟或過牌（兩種都會用到，不能寫「跟」「過牌」，檢查會擋）、`react` 別人全下、`board` 翻出公共牌、`show` 攤牌贏（可以寫 `{牌}`，會換成牌型）、`steal` 大家都蓋牌他贏、`idle` 兩手中間、`greet` 別人剛坐下，打招呼（上面的 `sit` 是自己坐下）。**這些和下面的 `about` 每句最多 14 字**（`{牌}` 算三個字），再長泡泡會蓋到牌。寫了哪一類，那一類就只說自己的（`win`、`lose` 會跟通用的混著說）；常常只有兩個人在打，不要寫「大家」「你們」。**攤牌以前不講自己的牌好不好**：什麼時候說哪句跟底牌沒有關係，寫了會讓人以為是提示。
  - **走過來問「可以坐嗎？」**（決定 0241，可以不寫，沒寫照打法用通用的）：`lines` 多寫 `ask` 來問的話、`askno` 被說「先不要」以後回的話，各 2～4 句，一句最多 10 字。`ask` 要聽得出是在問能不能坐；`askno` 客氣地走開，不能說「等壹下再來」（今天不會再來問同一桌）。
  - **兩個人互相講**（可以不寫）：`"about": [{ "who": "v-xxx", "when": "allin", "say": ["…"] }]`，那位旅客在同一張德州桌、做了那件事時，我說這句。`when` 只能是 `allin raise fold call show steal lose`；同一個人、同一件事寫一條，`say` 1～4 句。
  - **聽到那句就接話**（可以不寫）：`"reply": [{ "who": "v-xxx", "hear": "很勇喔", "say": ["…"] }]`，同一張德州桌或 21 點桌上那位說的話裡有 `hear` 這幾個字，我回一句（`say` 1～4 句，每句最多 14 字；`hear` 要真的在他的 `lines` 或 `about` 裡）。蓋了牌、打完要走的人不接；多常接、一手最多幾句：德州在 `NUM.casino.holdem.say.reply`；21 點在 `NUM.casino.npcCas.say.reply`。接的那句還可以被回一次（一來一回，要對方也寫了 `hear` 得到那句）。蓋了牌那條是德州的。
  - **打牌當中、注意到你**（決定 0255，可以不寫，每類 1～4 句、14 字內）：`lines` 多寫 `youHit`、`youStand`、`youBust`（館友要牌、停牌、爆掉）、`dealerHigh`（莊家明牌是 A 或 10 點）、`winStreak`、`loseStreak`（這張桌子連贏、連輸 3 局）、`bigWin`（黑傑克、五張過關；德州是贏 20 個大盲以上）。前四類只有 21 點用。不教打法（不說該要、該停），連輸的句子要溫和，不叫人再玩或加注，不說金額。
  - **口頭禪一局一次**（決定 0255）：`CAS_CATCH`（`shared/casino/npc.js`）裡的詞，同一局（德州是同一手）全桌最多出現一次；撞到了改說別句。新的口頭禪要加進那張清單。
  - **說過的先不說**（決定 0255）：每位記得自己最近說過的。自己寫的那種都說過了，先拿通用的墊；通用的也說過了，挑隔最久的那句。要少一點通用的話，就把那種多寫幾句。
- **一起下地下 `cellar`**（可以不寫；寫了才邀得動，決定 0149）：`role` 專長 `carry`｜`lead`｜`calm`，`from` 哪天起邀得到。`lines` 九類，每類 2～4 句、30 字內，不放英文字母和阿拉伯數字，沒寫用 `shared/npc/coop.js` 的 `NPC_COOP_LINES`：`accept refuse` 答不答應、`enter` 進門、`win lose` 結束、`scared` 理智太低先走、`rest` 燈下休息。`thanks` 帶過心意又走贏了才說，`leave` 是你先上去時說。改完跑 `node tools/content/pack/npc_pack.cjs`，網頁的名單才會跟上。
- **旅客在哪裡會說話**（要加新的時候，先看這張，再回來補一行）：

| 哪裡 | 什麼時候 | 台詞寫在 | 沒寫用 | 規則 |
|---|---|---|---|---|
| 21 點 | 坐下、每局結算、離座 | `casino.lines` | `CAS_NPC_LINES` | `shared/casino/table.js`，機率 `NUM.casino.npcCas.say` |
| 德州 | 每個動作、翻牌、攤牌、兩手中間 | `casino.lines`、`about` | `shared/casino/holdem_lines.js` | `shared/casino/holdem_say.js`，機率 `NUM.casino.holdem.say` |
| 兩種牌桌 | 聽到別人那句 | `casino.reply` | 不接 | `shared/casino/npc_reply.js` |
| 杰哥的口頭禪 | 杰哥 | 很勇喔、好康的、裝兇叫人保密。好康的指展廳、房間、箱子、麵包；唯一能跟「我家」放一起的是「我家有好康的」炫耀（翊文 12-27：「杰哥還有一個個性是 我家有好康的」）：對全場說、同一句或下一句馬上講出很普通的東西（麵包買一送一、電風扇、賽馬錄影帶、大電視），不帶房間、過夜、睡覺、喝酒、教你、轉大人、只有你、網咖，阿偉不回「不要啦」，一場最多一次；保密不提學校班級住址，漏氣在同一句；「讓我看看」只對東西說 | | |
| 三位常客的句子 | 杰哥、阿偉、彬彬 | 寫完給沒看過的讀者遮住名字猜是誰，每位猜對 85% 以上、好笑 8 分以上才收 | | |
| 牌桌旁邊 | 來問可以坐嗎 | `casino.lines` 的 `ask askno` | 照打法的通用句 | `shared/casino/npc.js` |
| 兩種牌桌（賽馬那桌只用跑道邊的台詞） | 別桌約他：打完這手要過去、走的當下、到了新桌（決定 0278） | `casino.lines` 的 `moving moved arrive` | `CAS_NPC_LINES` | `shared/casino/table.js`、`holdem.js`，記帳在 `npc_move.js` |
| 地下 | 進門、結束、先走、休息 | `cellar.lines` | `NPC_COOP_LINES` | `shared/npc/coop.js`、`functions/coop/board.js` |
| 地下 | 打中、沒成功、被打到、隊友被打到、撿到、推開牠、箱子打開；聽到別人那句 | `cellar.lines` 的 `hit miss hurt mate got push box art mach held`（每句 14 字上下；`art` 看到畫、`mach` 拉了機關、`held` 挨打還站著、`hat` 看到隊友的帽子（不能說帽子裡面有東西）；`clear` 是走贏那張卡偶爾換著說）、`cellar.reply` | 不說、不接 | `shared/cellar/chatter.js`（決定 0247），上限 `NUM.cellarBoard.party.chatMax` |
| 地下 | 玩家說短句（指揮、心情），旅客回 | `cellar.hear`（鍵同 `BD_TEXT.hear`，決定 0254） | `BD_TEXT.hear` | `shared/cellar/board_party.js` 的 `bpHear`、`chat` |
| 地下 | 帶過心意走贏了；你先上去 | `cellar.lines` 的 `thanks`、`leave` | 走贏／沒過那句 | `functions/coop/board.js`、`board_ui.js` 的 `endLine` |
| 地下 | 走贏以後燈下聊一段（在隊裡的旅客） | `content/cellar/rest_talk.json` | 沒寫就不聊 | `shared/cellar/rest_chat.js` |
| 展廳 | 看完留言 | `talk`（天天來的）、`arc` | `VISITOR_COMMENTS` | `shared/npc/core.js` 的 `npcStoryLine` |
| 館內 | 旅客卡、同桌時的「聊聊」（兩位都在館裡會接話） | `chat`（`normal`、`arrive`、`leave`、`annoyed`、`lowSan`、`close`、`table`＝牌桌版，「｜」分兩個泡泡、每段 14 字內）、`chatPairs`（`{ 對方 id: [[他說, 對方說]] }`，寫在其中一位） | 沒寫就沒有按鈕 | `shared/social/giver.js`、`web/src/panels/ui_npc_chat.js` |
| 館內 | 旅客卡的專屬拜託 | `errands`（`kind`、`ask`、`done`、傳話多 `to`；花籌碼的 `eat` 附 `alt`） | 沒寫就沒有拜託 | `shared/social/giver.js` 的 `travelerOffers` |
| 送禮 | 喜歡、普通、不喜歡、第一次 | `bond.gift` | — | `shared/social/giver.js` |
| 拍賣 | 旅客回喊 | `auction.lines.counter`（接在金額那句後面） | 只有 `CAS_AUC.counter` | `shared/casino/auction.js` |
| 餐車 | 打開、買完（要那位現在在餐車） | `food.lines` 的 `hi buy` | 不出現 | `web/src/rooms/casino/ui_casino_diner.js` |

- **`kind: "trace"`（劇情角色）**：對應帳本 `characters` 的壹位（多壹欄 `"ledger": "帳本裡的名字"`），**不露臉、不寫長相、不去哪裡、不帶錢、不算人數、不出價**：`likes: []`、`route: {}`、`budget` 是 `none`、`arc` 可以空的。名字和 `story` 只寫痕跡（字跡、瓜子殼、值班紀錄）。
- **故事線 `arc`**（每位 1～6 段，劇情角色可以空；排程慢慢補到 3～6 段）：每段

```json
{ "step": 2, "from": "2026-11-30", "need": { "metric": "commissions", "n": 5 },
  "text": "…（90 字以內）", "news": "…（36 字以內，給日報新聞句，選填）",
  "ties": ["m-count"], "route": { "cellar": 4, "hall": 3 }, "likes": ["cellar"] }
```

  - `step` 從 1 照順序；`from` 是**這壹天起才解鎖**（要比上壹段晚）。**第 1 段只看日期。**
  - `need`（選填，第 2 段起）：除了日期，還要**全館**的進度：`commissions` 全館累計完成他的委託 n 次（只有委託人能用，n ≤ 500）、`hallVisits` 全館累計參觀展廳 n 人次（n ≤ 5000）。**不看個別玩家、不排名。** 日期和進度都到了才解鎖（取較晚的）。
  - `early`（選填）：壹句理由（60 字以內，不進遊戲）。`ties` 掛到後面季節的謎、`from` 又比前壹季收線早的時候，檢查會警告；寫了 `early` 就是「看過、確定要早」，不警告（排程說明 一之十一）。
  - `ties`（選填）：呼應帳本的哪個謎（`mysteries` 的 id）或支線（`sideArcs` 的 id），**不揭曉謎底**。`route`、`likes`（選填）：這段起改他的行程和喜好（整個換掉，不是疊加）；劇情角色不能寫。
  - `text`、`news` 的規矩跟其他畫面上的字壹樣：用「壹」不用「一」、沒有英文字母、沒有真人真公司真政黨（`BANNED` 禁用字）。
- **理智分岔（翊文 11-16，`content/schedule/README.md` 一之十一之二）**：`arc` 的一段可以加 `beat`（這一步掛了 `revealBeats` 的 id，例如 `"b05"`）和 `variants`；檔案可以加 `branch`。
```json
{ "step": 3, "from": "2027-02-22", "text": "…", "news": "…", "beat": "b05",
  "variants": { "steady": { "text": "…" }, "tired": { "text": "…", "news": "…", "delay": 1 },
    "uneasy": { "action": "hold", "news": "…" }, "edge": { "action": "branch", "news": "…" } } }
```
  - `variants` 的鍵只能是 `steady`／`tired`／`uneasy`／`edge`（跟 `shared/world/stat_view.js` 的 `npcSan` 壹樣）；`steady`、`tired` 要有 `text`（`tired` 可加 `delay`：1 或 2 週）；`uneasy.action` 是 `hold`／`skip`／`alt`（`alt` 要有 `text`）；`edge.action` 只能是 `branch`。**有 `beat` 的步驟只能寫 `steady`、`tired`。**劇情角色（t-）沒有理智，不寫。
  - `branch`（另壹條結局，由排程在觸發那天寫）：`{ "id", "since", "steps": [1～3 段 { step, from, text, news, ties, ending }] }`，`from` 要比 `since` 晚，最後壹段 `ending: true`。
  - 伺服器每週會結算每位旅客的分級（`shared/world/core.js` 的 `nwArcWeek`）。分岔的句子還沒有人寫，畫面也還沒讀；這裡只檢查格式。
- **檢查程式擋什麼**（`node tools/check/npc_check.cjs`）：欄位和 id 格式、名字和 id 不重複、地點和喜好只能用上面的、預算在那壹級的範圍內而且每位不壹樣、禁用字、**破梗**（`SPOILERS` 固定字句，加上跟帳本 `mysteries` 的 truth／understood 連續 6 個字壹樣就擋）、劇情角色不露臉（`FACE`）、故事線日期往後、`need` 的指標、`ties` 要在帳本裡、20 位委託人壹定都在而且 `note` 照原文、帳本的角色都要有 trace（沒有只警告；帳本角色有 `npc` 欄、指到旅客或委託人的，不用 trace 檔，但 `npc` 要找得到）。
- **誰認識誰：`content/story/旅客關係.json`**（12-25；看：`npm run npc:web`，一個人：`-- --who 名字`）。旅客的話寫到另一位旅客的名字，就要有一組，沒有會擋。
```json
{ "id": "wei-bin", "who": ["v-wei", "v-bin"], "kind": "較勁", "what": "一句話", "from": "2026-12-25",
  "steps": [{ "at": ["v-bin#2"] }], "knows": [{ "who": "v-wei", "what": "他還不知道的事", "until": "2027-03-01", "words": ["不能說的字"] }],
  "calls": { "v-xxx": ["姑姑"] }, "buy": { "with": "v-xxx" } }
```
  - `kind`：`家人`、`較勁`、`朋友`、`鄰居`、`單方面`（只有第一位提到第二位）。其他的，有人從來沒提過對方會警告。
  - `steps`：這組關係走到哪。`v-bin#2` 是那個人 `arc` 的第 2 段；日期從那裡讀，這裡不再寫，也不抄內文。同一步的兩段最多差 7 天，後一步不能比前一步早，不然會擋。
  - `knows`：那一天以前，他的話裡不能有這些字；還沒定哪天知道，`until` 寫 `null`。
  - `calls`：這一組裡怎麼叫他，只用來數提到幾次。`buy`：`with` 同一天來、`after` 隔天來、`same` 搶同一張、`above` 買更貴一級（程式還沒接）。
  - 名字要整個對上才算；撞到別的意思（例：吃的「魚丸湯」），在最上面的 `words` 寫 `{ "那位的 id": { "not": ["撞到的詞"] } }`。
- **NPC 的名字和資料已經接進遊戲**：日報新聞句（`news`）、展廳留言、館內近況、委託人的話、拍賣、牌桌、一起下去。改 `content/npc` 會改到玩家看到的字、行程和錢。

## 十一、已知世界的單位：`content/world/units/`（11-15，決定 0086，規劃 `docs/規劃/經濟/世界經濟規劃.md`）

- 一個單位一個檔，檔名＝id。單位是一棵樹：`parent` 指向上一層（頂層寫 `null`），第一版只有 7 個集團／組織加獨立的文化部（`u-culture`，劇情單位）。
- 欄位：`id`、`name`（14 字內）、`kind`（group／firm／org／story）、`parent`、`sector`（tech、daily、finance、arts、school、public、story）、`share`（占已知世界的比例）、`staff`（員工數，只用來比大小）、`stocks`（掛的館外股票 id，每支只能掛一處）、`story`（true 只給文化部）、`note`（選填，60 字內，只寫明面的說明）。
- 不要寫錢（`cash` 在伺服器）；劇情單位的劇情細節（為什麼補助、錢哪來）**不要寫在這裡**，那些在 `content/story/帳本.json`。
- NPC 的隸屬在 `content/npc/<id>.json` 的 `job`：`{ "unit": "g-daily", "title": "司機" }`（title 8 字內，`level` 1～5 選填），沒有單位的寫 `{ "kind": "student" }`（student、retired、free）。劇情角色（t-）不放 `job`。
- 改這些檔用 `npm run world:unit`、`npm run world:npc`（不手改），檢查是 `npm run world:check`（`npm test` 也會跑）。

## 十二、世界事件：`week.json` 的 sanEvents、unrest、moodEvent（決定 0092，劇情決定的欄位）

- 都是選填的陣列；**只放日期、對象的 id、數字**，劇情的理由寫在帳本（`content/story/帳本.json`），這裡不寫（不破梗）。備用週不寫。
- `sanEvents`：`[{ "date": "2026-11-18", "npc": "c-bus", "n": -5 }]`，那天收盤時某位 NPC 的理智 ±（−10～10，最多 6 筆；旅客和委託人，劇情角色 t- 不放）。
- `unrest`：`[{ "date": "2026-11-19", "unit": "g-island", "n": 8 }]`，那天某個頂層集團的集體不安 ±（−15～15，最多 4 筆；文化部不放）。
- `moodEvent`：`[{ "date": "2026-11-20", "n": -10 }]`，那天展廳氣氛 ±（−20～20，最多 3 筆）。
- 日期要在這週內；同一個對象同一天只能有一筆；不認得的欄位（例如想寫理由的 `note`）會被擋。
- **壞消息推不安**：`dN.json` 的 `market` 裡 `tone: "down"` 且 `ref` 指到某集團旗下的館外股票，那個集團的不安 +2（壹個集團壹天最多壹次）。不用另外寫。
- 用 `npm run world:event` 寫（不手改）；`npm test` 的 `week_check` 擋格式，`shared/world/events.js` 是打包出來給伺服器用的，不要手改。

## 十三、交代人互動台詞：`content/givers/<id>.json`（11-21，決定 0151，規劃 `docs/規劃/NPC/交代人互動規劃.md`）

每位交代人一個檔，檔名＝帳本 `taskGivers` 的 id。第一批（閒聊、字條、稱呼）：

- `call`：稱呼四級 `0～3`，字串可以放 `{name}`（玩家的名字）。
- `chat.morning／noon／evening／night`：四個時段各 3 句；不在的時段留空陣列，改寫 `away.<時段>`（字條，至少 2 句）。
- `chat.annoyed`（連點的不耐煩）、`chat.lowSan`（理智低）、`chat.named`（熟識度 Lv2 以上，可放 `{name}`）各 3 句。
- `chat.yesterday.task／visit／gift`：各至少 1 句。
- 每句 40 字內、「壹」不用「一」、沒有英文字母（只有 yuga 的 R）和阿拉伯數字、不寫贏輸賺賠催玩掏錢、不碰撥款信那條線。檢查：`node tools/check/givers_check.cjs`（npm test 會跑）。
- 第二批（小故事、拜託、送禮反應）、第三批（串門子、稱號）見下面。

第二批欄位（同壹個檔）：`story.parts`（3 段、每段 3 句）、`story.last`（Lv3 才看到的括號句）、`errands`（臨時拜託至少 3 件：`kind` 是現有動作 visit／sendPepe／eat／lostbox／casinoCollection／cellar／cellarExhibit／spot／read／stock／auction／tell，`tell` 要有 `to`＝另壹位交代人，不放存錢買賣那類籌碼動作；`ask`、`done`）、`gift`（`likes`、`dislikes` 的欄位只認稀有度、心情、顏色、帽子、姿勢，失敗作只能放稀有度；`love`、`ok`、`off` 各 2 句，`first` 1 句）。六位都收禮，包括號碼機。

第三批欄位（同壹個檔）：`chat.mention`（Lv2 起提到別人：對方 id → 至少 1 句）、`title`（`id` 小寫英數，成就 id 是 `npc:<交代人id>:<id>`；`name` 12 字內；`desc` 說明）、`pairs`（串門子，**只寫在字母順序在前那位的檔**，對話紀錄也記在那位名下：對方 id → `where`、`slot`、可選 `day:"sun"`、`talks`＝幾段對話，每段 2～3 句 `{by, say}`，`by` 是兩位其中壹位）。句子 id 規則見規劃第 9.2 節，**台詞只能往後加，不插入、不重排**：`content/givers/_ids.json` 記每個陣列的句數和稱號 id，變少就擋（npm test）；真的要拿掉句子，跑 `node tools/check/givers_check.cjs --update --allow-shrink` 並寫進日誌。

## 其他資料夾（11-29 補）

- `content/lyrics/`：歌詞和時間軸（深夜大廳的歌；對時看 `docs/操作/歌詞對時.md`）。
- `content/map/`：館外地圖的內容（`map_pack` 打包；決定 0174）。
