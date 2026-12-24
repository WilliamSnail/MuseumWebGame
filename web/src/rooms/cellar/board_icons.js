// 地下重造（決定 0207）：動作的小圖，美術統籌 12-22 做的壹整套（cellar_board/act.webp，壹張 15 格）。深藍底＝壹個人做的，酒紅底＝全隊的
import { cicon, h } from "../../core/ui_dom.js";

const ORDER = ["push", "big", "look", "talk", "calm", "cheer", "shove", "rally", "cap", "see", "give", "use", "help", "walk", "end"];
const HAT = ["lamp", "encore", "seeds", "ask"]; // 帽子給的招（前三格美術統籌 12-23）：另外壹張 act-hat.webp，不加進 ORDER，加了舊圖會錯格
export function crateIcon(k) { if (k === "machine") return h("i", { class: "crate-ico", "aria-hidden": "true", html: MACH }); const hat = HAT.includes(k), set = hat ? HAT : ORDER, i = Math.max(0, set.indexOf(k)); return h("i", { class: "crate-ico", "aria-hidden": "true", style: { backgroundImage: hat ? "url(/cellar_board/act-hat.webp)" : "url(/cellar_board/act.webp)", backgroundSize: set.length * 100 + "% 100%", backgroundPosition: (100 * i) / (set.length - 1) + "% 0" } }); }
// 拉拉桿的小圖：先用畫線的，樣子跟著那壹套（深藍底、銅邊）；大機關的鈕都放這裡
const MACH = '<svg viewBox="0 0 64 64"><rect x="2" y="2" width="60" height="60" rx="6" fill="#1c2b3d" stroke="#8a6a34" stroke-width="3"/><g stroke="#120c0a" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"><path d="M12 50h32v7H12z" fill="#5b5f68"/><path d="M16 50a12 12 0 0 1 24 0z" fill="#d9a441"/><path d="M27 45 18 21" stroke-width="9"/><path d="M27 45 18 21" stroke="#aeb4bf" stroke-width="4"/><circle cx="17" cy="17" r="7.500" fill="#d5382b"/><path d="M31 13c9 1 16 6 18 15l6-2-9 13-11-11 6-1c-2-5-6-7-11-8z" fill="#ffd257"/></g></svg>';
// 「帽子給的」的記號：鈕、加成、說明都貼同壹顆
export const hatMark = () => cicon("hatMark", "crate-hatm");
// 牠下壹招的樣子（上面那條、頭上）：線稿，跟出招的動作同壹個意思
const HIT = { pounce: '<path d="M9 5C8 13 6 20 3 27M17 5c-1 8-3 15-6 22M25 5c-1 8-3 15-6 22"/>', topple: '<path d="M4 27h24M6 27v-8h8v8M12 17l7-4 4 7-7 4zM20 9l6-5 4 6-6 5z"/>', line: '<path d="M3 16h23M18 8l8 8-8 8M3 9h7M3 23h7"/>', ring: '<path d="M27 16a11 11 0 1 1-4-8.500M27 4v7h-7"/>', stare: '<path d="M3 16c4-6.500 8.500-9 13-9s9 2.500 13 9c-4 6.500-8.500 9-13 9s-9-2.500-13-9z"/><circle cx="16" cy="16" r="4"/>' };
export const hitIcon = k => h("i", { class: "crate-hiti", "aria-hidden": "true", html: `<svg viewBox="0 0 32 32">${HIT[k] || HIT.pounce}</svg>` });
// 道具的圖（決定 0208）：[圖, 第幾格, 共幾格]
export const ITEM_ART = { cocoa: ["cellar_board/prop-cocoa.webp", 0, 1], crib: ["cellar_board/prop-crib.webp", 0, 1], bucket: ["cellar_board/prop-bucket.webp", 0, 1], umbrella: ["cellar_board/prop-umbrella.webp", 0, 1], sewing: ["cellar_board/prop-sewing-kit.webp", 0, 1], nightlight: ["cellar_board/prop-nightlight.webp", 0, 1], glove: ["cellar_board/prop-glove.webp", 0, 1], torch: ["cellar_board/prop-torch.webp", 0, 1], bell: ["cellar_board/prop-bell.webp", 0, 1] };
export function itemIcon(id) { const a = ITEM_ART[id] || ITEM_ART.crib; return h("i", { class: "crate-ico crate-item-i", "aria-hidden": "true", style: a[2] > 1 ? { backgroundImage: `url(/${a[0]})`, backgroundSize: a[2] * 100 + "% 100%", backgroundPosition: (100 * a[1]) / (a[2] - 1) + "% 0" } : { backgroundImage: `url(/${a[0]})`, backgroundSize: "contain", backgroundPosition: "center" } }); }
