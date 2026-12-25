// 地下棋盤上的旅客（翊文 12-25「可以是他的頭像然後旁邊提一個小燈」）：立牌是他自己的頭像紙板，右下提一盞小燈。
//   你和館友照舊是提燈。畫面各處要分得出誰是旅客，都問 bdGuestOf；壹起下去的旅客，隊員代號是 npc:名冊代號（board_party.js 的 bpNpcId）。
import { BUST } from "../../panels/npc_bust_art.js";
import { loadImg, canvasOf } from "./gl_kit.js";

export const bdGuestOf = u => { const m = u && u.side === "us" && u.kind === "you" && /^npc:(.+)$/.exec(u.owner || ""); return m && BUST[m[1]] ? m[1] : null; };
const INK = "#f6e3b0", PAPER = "#3a1c12", BRASS = "#f0c266";
export const guestSvg = id => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" color="${INK}">${BUST[id].replace(/var\(--bust-bg\)|var\(--bg\)/g, PAPER)}</svg>`;

// 256×256，底邊貼齊（立牌的腳踩在圓盤上）：拱形紙板、亮邊、頭像放大，提燈壓在右下角，不碰到臉
export async function guestCanvas(id, lamp) {
  const face = await loadImg(guestSvg(id)); if (!face) return null;
  return canvasOf(256, 256, g => {
    const arch = () => { g.beginPath(); g.moveTo(14, 250); g.lineTo(14, 112); g.arc(114, 112, 100, Math.PI, 0); g.lineTo(214, 250); g.closePath(); };
    arch(); g.fillStyle = PAPER; g.fill();
    g.save(); arch(); g.clip(); g.drawImage(face, 8, 40, 212, 212); g.restore();
    arch(); g.lineJoin = "round"; g.strokeStyle = "#1a0b06"; g.lineWidth = 14; g.stroke(); g.strokeStyle = BRASS; g.lineWidth = 8; g.stroke();
    if (lamp) { const h = 130, w = lamp.width * h / lamp.height; g.shadowColor = "#ffcf6a"; g.shadowBlur = 16; g.drawImage(lamp, 252 - w, 254 - h, w, h); g.shadowBlur = 0; }
  });
}
