// ================================================================
//  發牌和籌碼的立體演出（three.js，12-23）：牌從牌堆甩出來，在半空中翻面、彎壹下、落到位子上；暗牌就地掀開。21 點、同桌、德州共用。
//    cardsDrawn(桌子)：畫面每次重畫完叫壹次，跟上壹次比，多的牌飛進來、背面變正面的掀開。桌子不在就給 null（下次回來不會整桌重飛）。
//    chipThrow(桌子, 從, 到, 第幾色)：壹枚籌碼翻著飛過去。
//    牌還是原本的網頁元件，飛的時候先藏起來，落地才露出來；桌子重畫、元件換掉也接得上。只管演，不算規則。
//  只能用 import() 載入；由 ui_casino_felt.js 的 flyCards 叫。
// ================================================================
import { BackSide, CylinderGeometry, FrontSide, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry } from "three";
import { canvasOf, freeAll, hop, linear, texOf, webglOk } from "../../fx/gl_stage.js";
import { overlayScene, puffTex } from "../../fx/gl_props.js";

const FLY = 0.46, TURN = 0.6, GAP = 0.08; // 飛壹張、掀壹張幾秒；同時好幾張時，壹張接壹張差多少
const smooth = t => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };
const COLS = 10;

// ---------- 牌的樣子：跟網頁那張（casino.css 的 .cas-card）壹樣，落地換回去才看不出來 ----------
function paint(w, h, look) {
  const k = 3;
  return texOf(canvasOf(Math.round(w * k), Math.round(h * k), (g, W, H) => {
    const r = 6 * k; g.beginPath(); g.roundRect(0, 0, W, H, r); g.clip(); g.fillStyle = "#fbf7ea"; g.fillRect(0, 0, W, H);
    if (!look) { // 背面：酒紅斜紋
      g.save(); g.beginPath(); g.roundRect(2 * k, 2 * k, W - 4 * k, H - 4 * k, r - 2 * k); g.clip(); g.fillStyle = "#7a1f28"; g.fillRect(0, 0, W, H); g.strokeStyle = "#5f1520"; g.lineWidth = 6 * k; const d = 12 * k * Math.SQRT2;
      for (let x = -H; x < W + H; x += d) { g.beginPath(); g.moveTo(x, H + d); g.lineTo(x + H + 2 * d, -d); g.stroke(); } g.restore(); return;
    }
    g.strokeStyle = "#c9bfa2"; g.lineWidth = k * 1.5; g.beginPath(); g.roundRect(0, 0, W, H, r); g.stroke();
    g.fillStyle = look.red ? "#b3261e" : "#1b1b1b"; g.textAlign = "center"; g.textBaseline = "middle"; for (const t of look.texts) { g.font = `${t.bold} ${t.px * k}px ${t.font}`; g.fillText(t.text, t.x * k, t.y * k); }
  }));
}
// 字的位置和大小照網頁那張量，換了牌面的樣式這裡不用改
const lookOf = el => el.classList.contains("back") ? null : { red: el.classList.contains("red"), texts: [...el.querySelectorAll("b, i")].map(x => { const c = getComputedStyle(x); return { text: x.textContent, px: parseFloat(c.fontSize) || 20, bold: c.fontWeight, font: c.fontFamily, x: el.clientLeft + x.offsetLeft + x.offsetWidth / 2, y: el.clientTop + x.offsetTop + x.offsetHeight / 2 }; }) };

// ---------- 桌上現在有哪些牌：每個位子壹排，從左到右（蓋著的是空字串） ----------
function readTable(root) {
  const out = new Map(), seats = [...root.querySelectorAll(".hd-board, .hd-seat, .cas-seat, .blackjack-seat")];
  seats.forEach((zone, i) => out.set(zone.classList.contains("dealer") ? "dealer" : zone.classList.contains("me") ? "me" : zone.classList.contains("hd-board") ? "board" : "s" + i, [...zone.querySelectorAll(".cas-card")].map(el => ({ el, name: el.classList.contains("back") ? "" : el.getAttribute("aria-label") || el.textContent }))));
  return out;
}
// 跟上壹次比：每張新的牌對到舊的第幾張（kind：same 沒變、turn 掀開、deal 新來的）。莊家的暗牌是插在明牌前面，所以不能只看第幾張
function compare(was, now) {
  let i = 0;
  return now.map((c, j) => {
    if (i < was.length && was[i] === c.name) return { kind: "same", from: i++ };
    if (i < was.length && was[i] === "" && now.length - j === was.length - i) return { kind: "turn", from: i++ };
    return { kind: "deal", from: -1 };
  });
}

let last = null, S = null, glOk = null; // last：上壹次桌上的牌；S：正在飛的場景（沒有牌在飛就收掉）
const flying = new Set(), chips = new Set(); // 牌：{ zone, i, el, name, g }；籌碼：{ g, el }
const drop = f => { f.dead = true; if (f.el) f.el.style.visibility = ""; flying.delete(f); freeAll(f.g); };
const closeIfIdle = () => { if (!flying.size && !chips.size && S) { const end = S; S = null; end.end(); } };
function stopAll() { [...flying].forEach(drop); [...chips].forEach(dropChip); closeIfIdle(); }
const dropChip = f => { f.dead = true; if (f.el) f.el.style.visibility = ""; chips.delete(f); freeAll(f.g); };
const openOn = root => { if (!S || S.gone()) S = overlayScene(root, root.clientLeft, root.clientTop); if (S) { S.host = root; S.show(root); } return S; };

function launch(zone, i, card, kind, wait, deck) {
  const w = card.el.offsetWidth, h = card.el.offsetHeight; if (!w || !h || !S) return;
  const f = { zone, i, el: card.el, name: card.name };
  const g = f.g = new Group(), geo = new PlaneGeometry(w, h, COLS, 1), look = lookOf(card.el), mats = [new MeshBasicMaterial({ map: paint(w, h, look), transparent: true, side: FrontSide }), new MeshBasicMaterial({ map: paint(w, h, null), transparent: true, side: BackSide })];
  const face = new Group(); mats.forEach(m => { const x = new Mesh(geo, m); x.renderOrder = 3; face.add(x); }); g.add(face);
  const shade = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: puffTex(), color: "#000000", transparent: true, depthWrite: false, depthTest: false })); shade.renderOrder = 1; g.add(shade); S.scene.add(g); g.visible = false;
  f.el.style.visibility = "hidden"; flying.add(f);
  const pos = geo.attributes.position, bend = amt => { for (let n = 0; n < pos.count; n++) { const x = pos.getX(n) / (w / 2); pos.setZ(n, amt * w * (x * x - 0.33)); } pos.needsUpdate = true; };
  const side = i * 0.7 - 0.5, sec = (kind === "turn" ? TURN : FLY) + wait;
  const seat = () => { let x = f.el.offsetWidth / 2, y = f.el.offsetHeight / 2, e = f.el; while (e && e !== S.host) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent; } return e ? { x, y: -y } : null; }; // 位子在桌上的哪裡（桌子重畫、牌往旁邊讓，都照新的）
  let to = seat() || { x: 0, y: 0 };
  S.st.run(sec, (_, k) => {
    if (f.dead || !S) return; const t = Math.min(1, Math.max(0, (k * sec - wait) / (sec - wait))); if (k * sec < wait) return; g.visible = true; to = seat() || to;
    let x = to.x, y = to.y, z, turn, spin = 0;
    if (kind === "turn") { z = hop(t) * 70; turn = Math.PI * (1 - smooth((t - 0.12) / 0.7)); bend(-hop(Math.min(1, t / 0.85)) * 0.32); face.rotation.x = -0.25 * hop(t); }
    else { const e = 1 - (1 - t) ** 2.6; x = deck.x + (to.x - deck.x) * e; y = deck.y + (to.y - deck.y) * e; z = 6 + hop(e) * 95; spin = (1 - e) * (2.6 + side); turn = look ? Math.PI * (1 - smooth((t - 0.2) / 0.55)) : Math.PI; bend(hop(Math.min(1, t / 0.9)) * 0.24); face.rotation.x = 0.5 * (1 - e); }
    face.position.set(x, y, z); face.rotation.y = turn; face.rotation.z = spin; const lit = 0.78 + 0.22 * Math.abs(Math.cos(turn)); mats.forEach(m => m.color.setScalar(lit));
    shade.position.set(x + z * 0.16, y - z * 0.3 - 3, 0); shade.scale.set(w * 1.5 + z * 0.4, h * 1.35 + z * 0.4, 1); shade.material.opacity = 0.75 / (1 + z / 60) * (t > 0.92 ? (1 - t) / 0.08 : 1);
  }, linear).then(() => { if (f.dead) return; drop(f); closeIfIdle(); });
}

// ---------- 籌碼 ----------
const CHIP = ["#B32D2D", "#2B5FA8", "#2E7D4A", "#26221F", "#7A4BA8", "#8A6A3A"]; // 跟 blackjack.css 的 c0～c5 壹樣
const chipTex = c => texOf(canvasOf(128, 128, g => { g.fillStyle = CHIP[c]; g.fillRect(0, 0, 128, 128); g.fillStyle = "#FFF7E3"; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - Math.PI / 2; g.beginPath(); g.moveTo(64, 64); g.arc(64, 64, 64, a, a + Math.PI / 10); g.fill(); } g.fillStyle = CHIP[c]; g.beginPath(); g.arc(64, 64, 36, 0, 7); g.fill(); g.strokeStyle = "#FFFFFF90"; g.lineWidth = 3; g.stroke(); }));
const sideTex = c => texOf(canvasOf(256, 8, g => { g.fillStyle = CHIP[c]; g.fillRect(0, 0, 256, 8); g.fillStyle = "#FFF7E3"; for (let i = 0; i < 8; i++) g.fillRect(i * 32, 0, 13, 8); }));
// hide：落地前先藏起來的那枚（下注圈最上面那枚）
export function chipThrow(root, from, to, c, wait, hide) {
  if (glOk == null) glOk = webglOk();
  if (!glOk || document.hidden || !root.isConnected || !openOn(root)) return;
  const box = root.getBoundingClientRect(), at = el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2 - box.left - root.clientLeft, y: -(r.top + r.height / 2 - box.top - root.clientTop), r: Math.min(30, r.width / 2) }; };
  const a = at(from), b = at(hide || to), R = hide ? b.r : 16, g = new Group(), body = new Mesh(new CylinderGeometry(1, 1, 0.24, 36), [new MeshLambertMaterial({ map: sideTex(c) }), new MeshLambertMaterial({ map: chipTex(c) }), new MeshLambertMaterial({ map: chipTex(c) })]), f = { g, el: hide }, n = chips.size, sec = 0.42 + wait;
  body.rotation.x = Math.PI / 2; const turn = new Group(); turn.add(body); g.add(turn); turn.renderOrder = 4; S.scene.add(g); g.visible = false; if (hide) hide.style.visibility = "hidden"; chips.add(f);
  S.st.run(sec, (_, k) => {
    if (f.dead || !S || k * sec < wait) return; g.visible = true; const t = Math.min(1, (k * sec - wait) / (sec - wait)), e = smooth(t), size = Math.min(a.r, 24) + (R - Math.min(a.r, 24)) * e;
    g.position.set(a.x + (b.x - a.x) * e, a.y + (b.y - a.y) * e + hop(t) * 18, 12 + hop(t) * 90); turn.scale.setScalar(size); turn.rotation.set(t * Math.PI * 2 * (n % 2 ? 1 : -1), (1 - t) * 0.9, t * 2);
  }, linear).then(() => { if (f.dead) return; dropChip(f); closeIfIdle(); });
}

// root：桌子（21 點是 .blackjack，德州是 .bj-table，同桌是 .cas-felt）；skip：玩家點了跳過，牌直接在位子上
export function cardsDrawn(root, skip) {
  if (!root || !root.isConnected) { last = null; stopAll(); return; }
  const now = readTable(root), was = last; last = new Map([...now].map(([z, list]) => [z, list.map(c => c.name)]));
  if (glOk == null) glOk = webglOk();
  if (!was || skip || document.hidden || !glOk) { stopAll(); return; }
  const jobs = [], keep = new Set();
  for (const [zone, list] of now) compare(was.get(zone) || [], list).forEach((r, i) => {
    const c = list[i]; if (r.kind !== "same") { jobs.push([zone, i, c, r.kind]); return; }
    const f = [...flying].find(x => x.zone === zone && x.i === r.from && !keep.has(x)); if (f) { keep.add(f); f.next = { i, el: c.el }; }
  });
  [...flying].forEach(f => { if (!keep.has(f)) { drop(f); return; } f.i = f.next.i; f.el = f.next.el; f.el.style.visibility = "hidden"; }); // 桌子重畫了：還在飛的接到新的元件上；那張不見了、被掀開了就收掉
  if (!jobs.length && !flying.size && !chips.size) { closeIfIdle(); return; }
  if (!openOn(root)) { stopAll(); return; }
  const deck = { x: root.clientWidth / 2 + 70, y: 60 }; // 從荷官那邊（桌子上緣外面）甩出來
  jobs.forEach(([zone, i, c, kind], n) => launch(zone, i, c, kind, n * GAP, deck));
}
