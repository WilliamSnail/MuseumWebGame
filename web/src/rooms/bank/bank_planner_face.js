// 理財專員阿利的頭像（翊文 12-24 看樣圖選「丙 遞名片」）：剪影，跟交代人的頭像同壹種畫法（ui_giver_bust.js）。
// 顏色靠 css：currentColor＝剪影，var(--bg)＝挖洞用的底色（bank_planner.css 的 .bank-pln-face、.bank-pln-q）。
// 小的另外畫：鈕上只有二十幾像素，照大的縮小，名片會變成壹個點，所以頭小壹點、名片大壹點、只留壹條線。
const C = "currentColor", B = "var(--bg)";
const svg = inner => `<svg viewBox="0 0 48 48" aria-hidden="true">${inner}</svg>`;

// 油頭旁分、只看得到笑、領帶、遞出來的名片
export const PLANNER_FACE = svg(`<circle cx="24" cy="19.5" r="8.800" fill="${C}"/><path d="M14.800 19.500c-1.400-7.500 3-12.500 9.700-12.500 6 0 10 4 9 12.500-.9-3.200-1.700-5-3-6.200-4.200 1-8.700.6-12.200-1.300-1.700 1.900-2.700 4.200-3.500 7.500z" fill="${C}"/>`
  + `<path d="M18.200 11.600c3.600 2 8.200 2.400 12.600 1.400" fill="none" stroke="${B}" stroke-width="1.300"/><path d="M19.600 22.600c1.200 3.300 7.600 3.300 8.800 0z" fill="${B}"/>`
  + `<path d="M3 49c1-13 8-18.500 21-18.500S44 36 45 49z" fill="${C}"/><path d="M15.500 30l8.500 19 8.500-19z" fill="${B}"/><path d="M22.700 31h2.600l1.200 7-2.500 3-2.500-3z" fill="${C}"/>`
  + `<rect x="29" y="34" width="15" height="9.600" rx="1" transform="rotate(-10 36 39)" fill="${C}" stroke="${B}" stroke-width="1.500"/><path d="M32 38.300l7-1.250M32.500 41l5-.9" stroke="${B}" stroke-width="1.200"/>`);

export const PLANNER_FACE_S = svg(`<circle cx="19" cy="17" r="10" fill="${C}"/><path d="M8.500 17C7 8 12 3 19.500 3S31 8 29.500 17c-1-3.500-2-5.500-3.500-7-5 1.200-10 .7-14-1.500-2 2.200-3 5-3.500 8.500z" fill="${C}"/><path d="M12.500 8.300c4 2.200 9 2.700 13.800 1.700" fill="none" stroke="${B}" stroke-width="2.200"/>`
  + `<path d="M13 19.800c1.600 5 10.400 5 12 0z" fill="${B}"/><path d="M-3 50c0-13 8-20 22-20s22 7 22 20z" fill="${C}"/>`
  + `<g transform="rotate(-10 32 35)"><rect x="17.500" y="26.500" width="28" height="18" rx="1.500" fill="${C}" stroke="${B}" stroke-width="3.200"/><path d="M23 35.500h17" stroke="${B}" stroke-width="3.200"/></g>`);
