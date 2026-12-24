// Yuga Bot 銀行的標誌（12-24，翊文挑的「金庫門」）：畫成圖，放 web/public/bank/。顏色、線條要改，改這支再跑。圖案是自己畫的，字已經轉成線條，不用字型檔。
//   node tools/assets/bank_mark.cjs                 寫進 web/public/bank/
//   node tools/assets/bank_mark.cjs --out 資料夾     先寫到別處看
// mark.svg 整張標誌（等資料的畫面）、icon.svg 縮小用（標題旁）、word.svg 行名、door.svg 卡片上刻的門、brush.webp 金屬的拉絲（要開無頭瀏覽器）。
// 誰在用：web/src/rooms/bank/bank_mark.js、css/rooms/bank/bank_mark.css
const fs = require("fs"), path = require("path"), { svgToWebp } = require("./origin_art.cjs");
const BG = "#2F4358", INK = "#EEF2F5", R = n => +n.toFixed(1);
// 每個字母：寬、左邊的空、走到下壹個字的距離、線條
const CAP = 666.5, GLYPH = {
  Y: [739.3, -13.2, 712.9, "M442.4 -278.8V-51.3Q442.4 -36.1 449.5 -28.3Q456.5 -20.5 474.1 -15.6V0.0H264.6V-15.6Q282.2 -20.5 289.6 -28.3Q296.9 -36.1 296.9 -51.3V-278.8L81.5 -582.0Q53.7 -621.1 37.8 -634.5Q22.0 -647.9 0.0 -650.9V-666.5H263.2V-650.9Q230.5 -645.5 230.5 -620.6Q230.5 -611.8 250.5 -582.0L370.6 -403.3L494.1 -582.0Q514.2 -610.8 514.2 -621.1Q514.2 -632.3 505.4 -640.4Q496.6 -648.4 481.4 -650.9V-666.5H739.3V-650.9Q717.3 -647.9 701.4 -634.5Q685.5 -621.1 657.7 -582.0Z"],
  U: [722.7, 46.9, 815.9, "M691.4 -615.2V-241.7Q691.4 -135.7 652.3 -83.0Q582.0 11.7 361.8 11.7Q202.6 11.7 118.2 -39.6Q68.8 -69.3 49.8 -120.6Q31.2 -171.4 31.2 -241.7V-615.2Q31.2 -630.4 24.4 -638.2Q17.6 -646.0 0.0 -650.9V-666.5H208.5V-650.9Q190.9 -646.5 183.8 -638.4Q176.8 -630.4 176.8 -615.2V-282.7Q176.8 -225.1 183.1 -197.5Q189.5 -169.9 207.0 -151.4Q253.9 -101.6 367.2 -101.6Q481.0 -101.6 527.8 -151.4Q544.9 -169.9 551.3 -197.5Q557.6 -225.1 557.6 -282.7V-615.2Q557.6 -630.4 550.8 -638.2Q543.9 -646.0 526.4 -650.9V-666.5H722.7V-650.9Q705.1 -646.0 698.2 -638.2Q691.4 -630.4 691.4 -615.2Z"],
  G: [760.3, 44.4, 857.9, "M608.4 -239.7H443.8Q428.7 -239.7 421.1 -232.9Q413.6 -226.1 408.7 -208.5H393.1V-363.8H408.7Q413.6 -345.7 421.1 -339.1Q428.7 -332.5 443.8 -332.5H760.3V-316.9Q742.7 -312.0 735.6 -304.2Q728.5 -296.4 728.5 -281.2V-144.5Q728.5 -129.4 735.4 -121.6Q742.2 -113.8 760.3 -108.9V-96.7Q570.3 11.7 392.1 11.7Q230.5 11.7 128.4 -64.9Q0.0 -161.6 0.0 -333.5Q0.0 -493.7 114.3 -588.4Q222.7 -678.2 402.3 -678.2Q459.5 -678.2 510.0 -667.7Q560.5 -657.2 625.0 -632.3Q658.2 -619.1 672.4 -619.1Q682.6 -619.1 696.3 -630.4L710.0 -623.0L631.8 -463.4L617.7 -470.7Q617.2 -486.8 613.3 -493.9Q609.4 -501.0 595.7 -511.2Q565.9 -533.7 508.3 -549.6Q450.7 -565.4 399.4 -565.4Q294.9 -565.4 226.1 -506.8Q148.4 -440.4 148.4 -331.5Q148.4 -226.1 224.1 -161.1Q293.5 -101.6 406.7 -101.6Q461.9 -101.6 515.6 -114.3Q569.3 -127.0 608.4 -148.9Z"],
  A: [813.5, 3.4, 813.5, "M544.9 -169.9H242.2L197.3 -76.2Q188.0 -56.6 188.0 -45.4Q188.0 -23.9 220.7 -15.6V0.0H0.0V-15.6Q19.5 -19.5 29.8 -29.3Q40.0 -39.1 53.2 -67.4L298.3 -579.6Q310.1 -604.0 310.1 -618.7Q310.1 -641.1 281.7 -650.9V-666.5H518.1V-650.9Q489.3 -642.6 489.3 -622.1Q489.3 -607.9 498.5 -589.8L752.4 -76.2Q768.6 -43.5 780.8 -31.5Q793.0 -19.5 813.5 -15.6V0.0H568.4V-15.6Q600.6 -21.0 600.6 -45.9Q600.6 -56.2 590.8 -76.2ZM502.9 -261.2 395.0 -498.5 285.6 -261.2Z"],
  B: [706.1, 60.1, 806.2, "M593.8 -349.1Q706.1 -306.6 706.1 -191.9Q706.1 -100.6 640.6 -48.8Q607.4 -22.9 563.7 -11.5Q520.0 0.0 455.6 0.0H0.0V-15.6Q17.6 -20.5 24.4 -28.3Q31.2 -36.1 31.2 -51.3V-615.2Q31.2 -630.4 24.4 -638.2Q17.6 -646.0 0.0 -650.9V-666.5H451.2Q516.1 -666.5 555.7 -656.7Q595.2 -647.0 625.0 -623.5Q684.1 -577.1 684.1 -489.7Q684.1 -392.1 593.8 -349.1ZM176.8 -401.4H432.1Q490.2 -401.4 513.2 -418.5Q539.1 -438.0 539.1 -479.0Q539.1 -521.0 514.6 -538.8Q490.2 -556.6 432.1 -556.6H176.8ZM176.8 -109.9H423.8Q492.7 -109.9 522.9 -128.9Q557.6 -150.9 557.6 -200.7Q557.6 -250.0 522.9 -272.5Q493.2 -291.5 423.8 -291.5H176.8Z"],
  O: [766.1, 44.4, 855.5, "M381.8 -678.2Q556.2 -678.2 658.2 -584.0Q766.1 -485.4 766.1 -329.1Q766.1 -233.4 714.4 -150.4Q613.3 11.7 382.8 11.7Q210.0 11.7 107.9 -82.5Q53.2 -132.8 24.9 -203.1Q0.0 -265.1 0.0 -333.5Q0.0 -433.6 51.3 -516.6Q149.4 -675.3 381.8 -678.2ZM382.3 -565.4Q287.1 -565.4 223.6 -508.8Q148.4 -441.9 148.4 -333.5Q148.4 -225.1 223.6 -158.2Q287.1 -101.6 383.3 -101.6Q479.5 -101.6 542.5 -158.2Q580.1 -191.9 600.1 -240.7Q617.7 -284.2 617.7 -330.6Q617.7 -443.8 542.5 -508.8Q478.5 -564.5 382.3 -565.4Z"],
  T: [661.1, 6.8, 674.3, "M403.3 -556.6V-51.3Q403.3 -36.1 410.2 -28.3Q417.0 -20.5 434.6 -15.6V0.0H226.6V-15.6Q244.1 -20.5 251.0 -28.3Q257.8 -36.1 257.8 -51.3V-556.6H50.8Q36.1 -556.6 28.3 -550.0Q20.5 -543.5 15.6 -525.9H0.0V-698.2H15.6Q21.0 -680.2 28.6 -673.3Q36.1 -666.5 50.8 -666.5H609.9Q625.0 -666.5 632.8 -673.3Q640.6 -680.2 645.5 -698.2H661.1V-525.9H645.5Q640.6 -543.5 632.8 -550.0Q625.0 -556.6 609.9 -556.6Z"],
};
const range = (a, b, s) => { const o = []; for (let i = a; i <= b + 1e-6; i += s) o.push(i); return o; };
const mix = (a, b, t) => "#" + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("");
// 壹行字照原本的間距排開；sp 是另外加的字距
function row(text, sp = 0) { let w = 0; const ps = []; [...text].forEach((c, i) => { if (c === " ") { w += 260; return; } const [gw, l, a, d] = GLYPH[c]; ps.push([w + (i ? l : 0), d]); w += (i ? l : 0) + gw + (i < text.length - 1 ? a - l - gw + sp : 0); }); return { w, ps }; }
const high = (text, W, sp) => CAP * W / row(text, sp).w;
// 縮到剛好 W 寬；o 是外面那圈邊線
function set(text, x, y, W, fill, edge, o = 0, sp = 0) {
  const { w, ps } = row(text, sp), k = W / w, a = ps.map(([p, d]) => `<path transform="translate(${R(p)},0)" d="${d}"/>`).join("");
  return `<g transform="translate(${x},${y}) scale(${k.toFixed(4)})">${o ? `<g fill="${edge}" stroke="${edge}" stroke-width="${R(2 * o / k)}" stroke-miterlimit="3">${a}</g>` : ""}<g fill="${fill}">${a}</g></g>`;
}
const ln = (x1, y1, x2, y2, w) => `<path d="M${R(x1)},${R(y1)} L${R(x2)},${R(y2)}" stroke-width="${w}"/>`;
const spin = (n, f) => range(0, n - 1, 1).map(i => `<g transform="rotate(${R(i * 360 / n)})">${f(i)}</g>`).join("");
const rose = (r, a, n, k, w) => range(0, k - 1, 1).map(j => { let d = ""; for (let i = 0; i <= 360; i++) { const t = i * Math.PI / 180, q = r + a * Math.sin(n * t + j * 2 * Math.PI / k); d += (i ? "L" : "M") + R(q * Math.cos(t)) + "," + R(q * Math.sin(t)); } return `<path d="${d}Z" stroke-width="${w}"/>`; }).join("");
const bolt = ink => `<circle cy="-82" r="6.5" stroke-width="1.8"/><circle cy="-82" r="2.8" fill="${ink}" stroke="none"/>`;
const box = inner => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><rect width="240" height="240" fill="${BG}"/>${inner}</svg>`;
// 刻的門，由外到內：花邊、刻度、插銷、車過的圓環、放射線、把手、鑰匙孔
const LEVER = "M-8.5,0 L-6.5,-72 H6.5 L8.5,0Z";
const door = (ink, bg) => `<g fill="none" stroke="${ink}">${rose(134, 12, 30, 6, .7)}<circle r="118" fill="${bg}" stroke-width="3.6"/><circle r="112" stroke-width="1"/>${spin(60, i => ln(0, -108, 0, i % 5 ? -103 : -99, i % 5 ? 1.1 : 2.6))}<circle r="95" stroke-width="2.2"/>${spin(12, i => (i % 4 === 2 ? "" : bolt(ink)))}<circle r="69" stroke-width="2.2"/>${range(50, 65, 3).map((r, i) => `<circle r="${r}" stroke-width="${R(.8 + i * .12)}"/>`).join("")}<circle r="46" stroke-width="2.2"/>${spin(72, i => ln(0, -42, 0, i % 2 ? -32 : -26, .9))}<g transform="rotate(60)">${spin(3, () => `<path d="${LEVER}" fill="${bg}" stroke="${bg}" stroke-width="7"/><path d="${LEVER}" fill="${bg}" stroke-width="2"/>${[[2.4, 1.1], [4.6, 1.5]].map(([x, w]) => ln(x, -12, x * .8, -72, w)).join("")}<circle cy="-82" r="16.5" fill="${bg}" stroke="none"/><circle cy="-82" r="12.5" fill="${bg}" stroke-width="2.4"/><circle cy="-82" r="7" stroke-width="1.2"/><circle cy="-82" r="3" fill="${ink}" stroke="none"/>`)}</g><circle r="23" fill="${bg}" stroke-width="3"/><circle r="17.5" stroke-width="1.1"/><path d="M0,-9 a5,5 0 0 1 2.8,9.2 L5,9.5 H-5 L-2.8,.2 A5,5 0 0 1 0,-9Z" fill="${ink}" stroke="none"/></g>`;
// 卡片上的門：同壹個顏色的細刻線，上緣壹點暗、線由左上到右下變淡
const engraved = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-150 -150 300 300"><mask id="m" maskUnits="userSpaceOnUse" x="-150" y="-150" width="300" height="300">${door("#fff", "#000")}</mask><linearGradient id="f" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#DCE8F3" stop-opacity=".46"/><stop offset="1" stop-color="#DCE8F3" stop-opacity=".22"/></linearGradient><g transform="translate(0,-.8)"><path d="M-150,-150H150V150H-150Z" fill="#0E1A26" opacity=".32" mask="url(#m)"/></g><path d="M-150,-150H150V150H-150Z" fill="url(#f)" mask="url(#m)"/></svg>`;
// 整張標誌：字後面只留門框、刻度、插銷，縫裡才不會露出把手的碎片；字先墊壹圈底色
function mark() {
  const W = 208, h1 = high("YUGA", W, 60), h2 = high("BOT", W, 44), y1 = 120 - (h1 + 17 + h2) / 2 + h1, y2 = y1 + 17 + h2, ink = mix(BG, INK, .46), a = R((y1 - h1 - 127) / .955), b = R((y2 - 113) / .955);
  const rim = `<g fill="none" stroke="${ink}"><circle r="118" fill="${mix(BG, INK, .13)}" stroke-width="4"/><circle r="111.5" stroke-width="1.2"/><clipPath id="c"><path d="M-130,-130H130V${a}H-130Z M-130,${b}H130V130H-130Z"/></clipPath><g clip-path="url(#c)">${spin(60, i => ln(0, -107.5, 0, i % 5 ? -102.5 : -99, i % 5 ? 1.2 : 2.8))}<circle r="94.5" stroke-width="2.4"/>${spin(12, i => ([0, 1, 11, 5, 6, 7].includes(i) ? bolt(ink) : ""))}</g></g>`;
  return box(`<g transform="translate(120,120) scale(.955)">${rim}</g>${set("YUGA", 16, R(y1), W, BG, INK, 4.4, 60)}${set("BOT", 16, R(y2), W, BG, INK, 4.4, 44)}`);
}
// 縮小用：三隻把手剛好各差 120 度
const arms = (w, c) => `<g stroke="${c}" stroke-width="${w}" stroke-linecap="round">${[-60, 60, 180].map(a => `<path d="M0,0V-59" transform="rotate(${a})"/>`).join("")}</g>`;
const icon = box(`<g transform="translate(120,120)" fill="none"><circle r="95" stroke="${INK}" stroke-width="11"/>${arms(40, INK)}${arms(19, BG)}<circle r="7" fill="${INK}"/></g>`);
const wh = high("YUGA BOT", 436), word = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 440 ${R(wh + 2)}">${set("YUGA BOT", 2, R(wh + 1), 436, INK)}</svg>`;
// 拉絲：橫的細紋，透明底的白色，疊在漸層上（background-blend-mode: soft-light）
const brush = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="120"><filter id="b" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".004 .62" numOctaves="3" seed="8" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  .36 0 0 0 -.09"/></filter><rect width="320" height="120" filter="url(#b)"/></svg>`;

const i = process.argv.indexOf("--out"), out = i > 0 ? path.resolve(process.argv[i + 1]) : path.join(__dirname, "../../web/public/bank");
fs.mkdirSync(out, { recursive: true });
Object.entries({ mark: mark(), icon, word, door: engraved }).forEach(([k, s]) => { fs.writeFileSync(path.join(out, k + ".svg"), s + "\n"); console.log(k + ".svg", s.length); });
if (!process.argv.includes("--no-brush")) svgToWebp([{ name: "brush", svg: brush, w: 320, h: 120 }], out, .8).forEach(f => console.log(path.basename(f), fs.statSync(f).size));
