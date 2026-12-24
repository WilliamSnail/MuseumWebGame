#!/usr/bin/env node
// 算下注的籌碼怎麼掉、怎麼彈、怎麼停平，寫進 web/src/rooms/casino/casino_chip_fall.js 的 FALLS。
//   遊戲裡只照著播，不載物理套件：不用多下載，手機不用算，最後一定停在對的位置。
// 用法：在別的空資料夾 npm i @dimforge/rapier3d-compat@0.21.0，再
//   node tools/dev/chip_fall_bake.cjs --rapier <那個資料夾>/node_modules/@dimforge/rapier3d-compat
// 籌碼半徑當 1，厚度看 casino_chip_3d.js 的 THICK。同樣的種子每次算出來一樣。
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "../.."), OUT = path.join(ROOT, "web/src/rooms/casino/casino_chip_fall.js");
const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const THICK = Number(/THICK = ([\d.]+)/.exec(fs.readFileSync(path.join(ROOT, "web/src/rooms/casino/casino_chip_3d.js"), "utf8"))[1]);
const GRAVITY = 110, STEP = 1 / 240, EVERY = 4, KEEP = 6, HIGH = 1.9; // 重力（半徑／秒²，比真的慢，看得清楚）；每 4 步記一格（一秒 60 格）；留幾種；從多高掉

async function main() {
  const from = arg("--rapier"); if (!from) { console.log("要給 --rapier 套件的資料夾（看檔頭）"); process.exit(1); }
  const R = require(path.resolve(from, "dist/rapier.cjs")); await R.init();
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, good = [];
  for (let n = 0; n < 4000 && good.length < 300; n++) {
    const w = new R.World({ x: 0, y: -GRAVITY, z: 0 }); w.timestep = STEP;
    const pile = w.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(0, -THICK * 2, 0)); w.createCollider(R.ColliderDesc.cylinder(THICK * 2, 1).setFriction(0.5).setRestitution(0.35), pile); // 落在一疊一樣大的籌碼上
    const a = rnd() * Math.PI * 2, tilt = 0.25 + rnd() * 0.45, s = Math.sin(tilt / 2), go = 1.5 + rnd() * 2.5;
    const b = w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(-go * 0.17, HIGH, 0).setRotation({ x: Math.cos(a) * s, y: 0, z: Math.sin(a) * s, w: Math.cos(tilt / 2) }).setLinvel(go, -3, 0).setAngvel({ x: (rnd() - 0.5) * 6, y: (rnd() - 0.5) * 8, z: (rnd() - 0.5) * 6 }).setCcdEnabled(true));
    w.createCollider(R.ColliderDesc.roundCylinder(THICK / 2 - 0.02, 0.98, 0.02).setFriction(0.5).setRestitution(0.35).setDensity(1), b);
    const f = []; let still = 0, hits = 0, last = -1;
    for (let i = 0; i < 400 && still <= 8; i++) {
      const p = b.translation(), q = b.rotation(); f.push([p.x, p.y, p.z, q.x, q.y, q.z, q.w]); w.step();
      const v = b.linvel(), t = b.angvel(); if (last < -0.5 && v.y > 0.5) hits++; last = v.y; still = Math.hypot(v.x, v.y, v.z) + Math.hypot(t.x, t.y, t.z) < 0.25 ? still + 1 : 0;
    }
    w.free(); const e = f[f.length - 1], off = Math.hypot(e[0], e[2]), flat = 1 - 2 * (e[3] ** 2 + e[5] ** 2), sec = f.length * STEP;
    if (still > 8 && flat > 0.9995 && Math.abs(e[1] - THICK / 2) < 0.02 && off < 0.3 && sec > 0.34 && sec < 0.5 && hits >= 1) good.push({ hits, off, tilt, f });
  }
  // 彈兩下的先挑，再挑停得離中心近的
  good.sort((x, y) => y.hits - x.hits || x.off - y.off); const pick = good.slice(0, KEEP); if (pick.length < KEEP) throw new Error("合格的不夠：" + good.length);
  const falls = pick.map(({ f }) => { const e = f[f.length - 1], out = []; for (let i = 0; i < f.length; i += EVERY) out.push(rel(f[i], e)); out.push([0, 0, 0, 0, 0, 0]); return out.flat(); });
  const src = fs.readFileSync(OUT, "utf8"), mark = /(\/\/ 算好的開始\n)[\s\S]*?(\/\/ 算好的結束)/; if (!mark.test(src)) throw new Error("找不到 FALLS 的位置");
  fs.writeFileSync(OUT, src.replace(mark, (_, a, z) => a + "const FALLS = [\n" + falls.map(l => "  [" + l.join(",") + "],").join("\n") + "\n];\n" + z)); console.log(`合格 ${good.length} 種，留 ${KEEP} 種，每種 ${falls.map(l => l.length / 6).join("、")} 格`);
}
// 變成「離停下來的樣子差多少」：位置、轉的角度（四元數）。物理的上面是 y，桌子的上面是 z。乘 1000 取整數
function rel(p, e) {
  const [ax, ay, az, aw] = p.slice(3), [bx, by, bz, bw] = [-e[3], -e[4], -e[5], e[6]]; let q = [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz]; if (q[3] < 0) q = q.map(v => -v);
  return [p[0] - e[0], -(p[2] - e[2]), p[1] - e[1], q[0], -q[2], q[1]].map(v => Math.round(v * 1000) || 0);
}
main().catch(e => { console.error(e); process.exit(1); });
