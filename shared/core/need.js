// ================================================================
//  網頁至少要多新（12-24，帽子打開前先上的；docs/規劃/玩法/帽子素材和換帽子規劃.md 第十二節）
//  NUM.need 是壹個數字。規則改到「舊網頁繼續玩會把存檔弄錯」的時候加 1，平常上線不用動。
//    寫在兩個地方：index.html 的 <meta name="need">（vite.config.js 打包時寫）、存檔最外層的 need（migrateSave 讀過就寫）。
//    開著的網頁看到比自己大的，就蓋住畫面、請人重新整理（web/src/core/ui_update.js）。
//  0 的時候不寫進存檔，跟以前的存檔壹模壹樣。
//  存檔的記號只留大的：舊網頁讀過、存回去，數字還在（migrateSave 會留住不認得的欄位）。
// ================================================================
import { NUM } from "./config.js";

const whole = n => (Number.isInteger(+n) && +n > 0 ? +n : 0);
export const needOf = save => whole(save && save.need);
export function stampNeed(s) { const n = Math.max(needOf(s), whole(NUM.need)); if (n) s.need = n; else delete s.need; return s; }
// index.html 上寫的數字。沒寫、拿到的不是我們的網頁都算 0：看不懂就不蓋住人
export const pageNeed = html => whole((/<meta name="need" content="(\d+)"/.exec(String(html || "")) || [])[1]);
