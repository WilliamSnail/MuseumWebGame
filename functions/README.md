# functions：伺服器（Firebase Cloud Functions）

伺服器說了算的事（錢、投票、多人）。規則照舊寫在 `shared/`，這裡只接資料庫和權限。

| 在哪 | 是什麼 |
|---|---|
| `index.js` | 所有函式的入口 |
| `options.js` | 共用設定 |
| `casino/`、`stock/`、`world/`、`npc/`、`coop/`、`game/`、`social/`、`story/`、`discord/` | 照系統分，跟 `shared/` 同名；檔名不再重複資料夾名（12-05：`casino/casino.js` → `casino/core.js`、`discord/discord_out.js` → `discord/out.js`）。import shared 一律寫 `../shared/…`（部署只上傳 functions/，npm test 會擋） |

不准從自己電腦 `firebase deploy`、不碰正式專案（決定 0021）；合併到 main 由 GitHub 自動部署。本機用模擬器：`docs/操作/本機模擬器實測.md`。查正式站的問題：`docs/操作/伺服器除錯.md`。
