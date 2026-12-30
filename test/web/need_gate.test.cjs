// 舊網頁壹定要重新整理（shared/core/need.js、web/src/core/need_gate.js）：存檔會留住記號、不會把人鎖在外面、存不上去會說
const assert = require("assert"), fs = require("fs"), path = require("path"), { load } = require("../load_shared.cjs");
const J = x => JSON.parse(JSON.stringify(x)), ROOT = path.join(__dirname, "..", "..");
(async () => {
  const { needCard, reloadMemo, saveTooNew } = await import("../../web/src/core/need_gate.js");
  let n = 0; const t = async (name, f) => { try { await f(); n++; } catch (e) { console.error("✗ " + name + "\n" + e.stack); process.exitCode = 1; } };
  const old = load(), neu = load(); old.NUM.need = 0; neu.NUM.need = 1;

  await t("0 的時候，存檔跟以前壹模壹樣，沒有多欄位", () => { assert(!("need" in old.migrateSave(null)) && !("need" in old.migrateSave({ v: 3, profiles: {} }))); });
  await t("新網頁讀過就寫上去，新玩家也有", () => { assert.strictEqual(neu.migrateSave({ v: 3, profiles: {} }).need, 1); assert.strictEqual(neu.migrateSave(null).need, 1); });
  await t("舊網頁讀新存檔再存回去，記號還在；壞掉的數字當沒有", () => {
    const s = J(neu.migrateSave({ v: 3, profiles: { challenge: neu.newProfile("challenge") } })); assert.strictEqual(old.migrateSave(s).need, 1); assert.strictEqual(old.needOf(J(old.migrateSave(J(old.migrateSave(s))))), 1);
    for (const bad of ["x", -1, 1.5, null, {}]) assert(!("need" in old.migrateSave({ v: 3, profiles: {}, need: bad })), "壞的：" + JSON.stringify(bad));
  });
  await t("網頁上的數字：看得懂才算，看不懂不蓋住人", () => {
    assert.strictEqual(old.pageNeed('<head><meta name="need" content="2">\n<title>'), 2);
    for (const x of ["", null, "<html>維護中</html>", '<meta name="need" content="">']) assert.strictEqual(old.pageNeed(x), 0);
    assert(/transformIndexHtml[^\n]*name="need" content="\$\{NUM\.need\}"/.test(fs.readFileSync(path.join(ROOT, "vite.config.js"), "utf8")), "打包會寫進 index.html");
    assert.strictEqual(fs.readFileSync(path.join(ROOT, "web/index.html"), "utf8").split("<title>").length, 2, "<title> 只有壹個，記號才寫得進去");
  });

  await t("帽子打開了，記號一定要加：不然開著的舊網頁做佩佩不扣帽子", () => { const ok = (open, need) => !open || need >= 1, N = load().NUM; assert.deepStrictEqual([ok(true, 0), ok(true, 1), ok(false, 0)], [false, true, true]); assert(ok(N.hats.open, N.need), "NUM.hats.open 打開了，NUM.need 要改成 1 以上（shared/core/config.js）"); });

  const gate = async (save, mine, answers) => { let asks = 0; const r = await saveTooNew(save, mine, async () => { asks++; return answers.length > 1 ? answers.shift() : answers[0]; }, async () => {}); return [r, asks]; };
  await t("平常：存檔沒有比較新，連問都不問", async () => { assert.deepStrictEqual(await gate({ need: 1 }, 1, [9]), [false, 0]); assert.deepStrictEqual(await gate({}, 0, [9]), [false, 0]); assert.deepStrictEqual(await gate(null, 0, [9]), [false, 0]); });
  await t("存檔比較新、館裡也有更新的網頁：蓋住", async () => { assert.deepStrictEqual(await gate({ need: 1 }, 0, [1]), [true, 1]); });
  await t("伺服器先換好、網頁還沒，或整支退回去了：我就是最新的，不蓋（不然重新整理幾次都進不去）", async () => { assert.deepStrictEqual(await gate({ need: 1 }, 0, [0]), [false, 1]); });
  await t("問不到：再問兩次，還是問不到就放行", async () => { assert.deepStrictEqual(await gate({ need: 1 }, 0, [null, 1]), [true, 2]); assert.deepStrictEqual(await gate({ need: 1 }, 0, [null]), [false, 3]); });

  const store = () => { const m = {}; return { m, getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } }; };
  await t("按過重新整理：還是舊的才算第二次；換到新的就忘掉", () => {
    const s = store(), a = reloadMemo(() => s, 0); assert.strictEqual(a.again(), false); a.mark(); assert.strictEqual(reloadMemo(() => s, 0).again(), true);
    assert.strictEqual(reloadMemo(() => s, 1).again(), false); assert.deepStrictEqual(s.m, {}); assert.strictEqual(reloadMemo(() => s, 1).again(), false);
  });
  await t("瀏覽器不給記：當成第二次，多給壹顆「先進去」", () => { const a = reloadMemo(() => { throw new Error("SecurityError"); }, 0); a.mark(); assert.strictEqual(a.again(), true); });
  await t("卡上的字：第壹次沒有「先進去」；第二次說館裡還在換、等壹下再按，也進得去；沒存上去要說", () => {
    const a = needCard({ left: "no" }), b = needCard({ again: true, left: "no" }), c = needCard({ left: "yes" });
    assert(!a.skip && a.go === "重新整理" && !a.bad); assert(b.title === "館裡還在換新的" && b.why.includes("等壹下再按") && b.skip); assert(c.bad && c.save.includes("還沒存上去") && needCard({ again: true, left: "yes" }).bad);
    assert(/照館裡最新/.test(needCard({ left: "other" }).save) && !needCard({ left: "other" }).bad, "別處先存了新的：不能說這邊的都存好了");
    assert(!needCard({}).save.includes("存好了"), "還沒登入，沒有存過，不能說存好了");
  });
  await t("讀伺服器存檔的每壹處，換上去之前都先問過（漏壹處，舊網頁就會蓋掉新存檔）", () => {
    const src = fs.readFileSync(path.join(ROOT, "web/src/panels/ui_login.js"), "utf8"), reads = src.split("migrateSave(r.data)").length - 1, gated = (src.match(/await needGate\(r\.data\); (NET\.dropPending\(\); )?setSave\(migrateSave\(r\.data\)\);/g) || []).length;
    assert.strictEqual(reads, 3); assert.strictEqual(gated, reads); const others = require("../../tools/dev/child.cjs").spawnSync("git", ["grep", "-l", "NET.loadSave(", "--", "web/src"], { cwd: ROOT, encoding: "utf8" }).stdout.trim().split("\n"); assert.deepStrictEqual(others, ["web/src/panels/ui_login.js"], "別的檔也讀存檔了：也要先叫 needGate");
  });
  console.log(`舊網頁要重新整理：${n} 過${process.exitCode ? "，有沒過的" : "，0 沒過"}`);
})().catch(e => { console.error(e); process.exit(1); });
