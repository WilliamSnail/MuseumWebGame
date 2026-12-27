# 找 NPC 一起下地下：畫面要接的欄位（數值平衡 11-21，決定 0149）

> 狀態：已上線（決定 0149，畫面已接；新地下照 0211）

伺服器、規則、畫面都已上線（下面是當時給畫面的欄位交接）。畫面做三件事：準備區邀旅客、隊伍裡看到 NPC、趟裡看到 NPC。

## 1. 準備區（合作地下的 lobby）
- **誰邀得動**：呼叫 `coopNpc`（onCall）`{ pid, act: "who" }` →
  `{ ok, gift: 5000, max: 1, list: [{ id, name, role, chance, giftChance, san, cool }] }`
  - `role`：`carry`（搬運）、`lead`（帶路）、`calm`（壯膽）、`null`（沒專長）。名字用 `NPC_ROLE_TEXT`（shared/npc/coop.js 的 `NPC_COOP_ROLE_TEXT`）。
  - `chance`／`giftChance`：答應率 %（沒送／送禮）；`san`：他現在的理智（顯示分級就好，別寫數字，照決定 0090）；`cool`：被拒絕後還要等幾毫秒（> 0 時按鈕灰掉並寫「等一下再問」）。
  - `max`：每隊最多幾位（`NUM.casino.coopNpc.maxNpc`，現在 3）。
- **邀一位**：`{ pid, act: "invite", npc: id, gift: true|false }` → `{ ok, accepted, line, name, chips?, gifted? }`。`line` 是他的回話（答應或婉拒），直接顯示。答應了才扣 5,000 籌碼（錢包回傳在 `chips`）。
- **請走**：`{ pid, act: "dismiss", npc: id }`（禮物不退）。
- **隊伍裡的 NPC**：`/parties/{pid}/npcs` ＝ `{ [npcId]: { name, role, style } }`（Realtime Database，`fixParty` 會補成物件）。不在 `members` 裡，不用按準備。座位數 ＝ 真人 ＋ NPC，最多 4。
- 送禮是個勾選（預設不勾），旁邊寫「答應機率 +20%」和「5,000 籌碼」；籌碼不夠就灰掉。
- 資訊要看得到：誰是真人、誰是旅客（NPC 加個小標記）、他的專長一句話、答應率。

## 2. 趟裡
- `run.members[]` 多了 `npc`（NPC 的 id，真人是 `null`）、`style`、`role`。畫面的投票燈號、隊員列表把他當一般隊員，加「旅客」小標記；他的投票已經先投好（`run.votes[他的 id]` 有值），所以輪到你時他的燈是亮的。
- 他離隊：`m.out === "left"` 且 `m.leftWhy === "san"`，`run.log` 有一筆 `{ npcLeave, name }`，畫面寫「他有點撐不住，先上去了」。
- NPC 不拿獎勵，結算頁他那一列不顯示靈感。

## 3. 每日任務
- 新種類 `withNpc`「帶壹位旅客壹起下地下收藏庫」（40 分），圖示先用 `stairs`（`web/src/panels/ui_tasks.js`），點了跳 `cellar`。

## 當時還沒接的（後來有沒有做，看程式）
- NPC 說的話（進房、過關、離隊）：資料在 `content/npc/<id>.json` 的 `cellar.lines`，沒寫用 `NPC_COOP_LINES` 預設；開場時跟著隊伍一起送，畫面已經接好（`functions/coop/board.js`、`board_ui.js`）。九類的說明在 `content/README.md`。
- 要看這個功能：`NUM.casino.coopNpc.on` 是 true，入口在 `web/src/rooms/cellar/crate_people.js`。
