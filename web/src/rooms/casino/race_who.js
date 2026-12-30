// 佩佩賽跑的五隻長什麼樣（編號 0～4）：平面畫面和立體跑道用同壹份。[顏色, 心情, 帽子, 名字]
import { CAS_RACE_TEXT } from "../../../../shared/casino/text.js";
export const RACE_WHO = [["紅", "生氣", "棒球帽"], ["黃", "開心", "黃雨帽"], ["綠", "開心", "廚師帽"], ["黑", "俄國8+9", "紳士帽"], ["虹彩", "開心", "皇冠"]].map((w, p) => [...w, CAS_RACE_TEXT.name[p]]);
