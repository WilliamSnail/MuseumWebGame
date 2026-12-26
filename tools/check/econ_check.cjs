// 經濟自我檢查（11-14，翊文：「經濟數值平衡的也寫一些腳本來自己做檢查」）
//   node tools/check/econ_check.cjs                      規則面：讀 NUM、跑小模擬，所有已知的套利條件和上限壹次驗；不安全就紅字、結束碼 1
//   node tools/check/econ_check.cjs --ledger 檔案.json   帳面：吃壹份 casinoHouse/main 的內容（或日報文件 casinoReport/日期 的 JSON），印壹頁摘要、標出異常
//   npm run econ:check                              ＝ 規則面
//   改經濟數字（shared/core/config.js 的 NUM.casino、NUM.auction 等）之前和之後都要跑；紅字不准合併（AGENTS.md 第 2 節）。
// 不碰網路、不碰正式資料。帳面的資料怎麼拿：翊文同意後跑固定動作 house-ledger／stock-status（只讀），或從 Firebase 管理畫面複製文件內容存成 JSON。
const fs = require("fs");
const { load } = require("../../test/load_shared.cjs");

const G = load({ __realMoney: true }), N = G.NUM, C = N.casino;
G.casInSecret("檢查用的祕密"); // 沒設的話價和景氣不會動
const rows = [];
const check = (name, ok, detail, level = "fail") => rows.push({ name, ok: !!ok, detail, level });
const pct = x => (Math.round(x * 1000) / 1000) + "%";
const fmt = n => Math.round(+n || 0).toLocaleString("en-US");

// 跟單（決定 0169，docs/規劃/經濟/跟單規劃.md）的數字。寫成函式，測試拿壞的數字餵它看擋不擋得住
function copyRules(K, fracMin) {
  return [
    ["跟單：帶單抽成 feePct 在 0～20%（只抽創新高多賺的部分；再高，跟單者照最會漲的打法跟也是穩虧很多）", K.feePct > 0 && K.feePct <= 20, `feePct ${K.feePct}%`],
    ["跟單：調整的最小金額 minTrade ≥ 照金額買的最少金額 fracMin（比它小的調整一律買不成）；差不到 driftPct ≥ 0.5% 不調（不然每次掃都磨手續費）", K.minTrade >= fracMin && K.driftPct >= 0.5 && K.driftPct <= 5, `minTrade ${K.minTrade}、fracMin ${fracMin}、driftPct ${K.driftPct}%`],
    ["跟單：最小的跟單帳戶 followMin ≥ minTrade × 10（至少跟得上十支）、帶單帳戶 leadMin ≥ followMin", K.followMin >= K.minTrade * 10 && K.leadMin >= K.followMin, `followMin ${fmt(K.followMin)}、leadMin ${fmt(K.leadMin)}`],
    ["跟單：帳號要開 ≥ 3 天（分身，經濟系統的坑第五節）、一人最多跟 1～5 位（每個跟單帳戶有自己的槓桿上限，越多單日能從海外拿的越多）", K.ageDays >= 3 && K.maxFollow >= 1 && K.maxFollow <= 5, `ageDays ${K.ageDays}、maxFollow ${K.maxFollow}`],
    ["跟單：預設停損 stopPct 在 0～90%、沒有新買賣時 syncMin ≤ 15 分鐘掃一次（停損最多晚這麼久）", K.stopPct >= 0 && K.stopPct <= 90 && K.syncMin >= 1 && K.syncMin <= 15, `stopPct ${K.stopPct}%、syncMin ${K.syncMin} 分鐘`],
  ];
}

// 外匯（決定 0171，docs/規劃/經濟/外匯規劃.md；下限照 test/sim/stock/sim_fx.cjs）。K ＝ NUM.casino.fx、L ＝ NUM.casino.stockLev（外匯接在股票槓桿上，強平線、本金上限沒另訂就用股票的）
const FX_SPREAD_MIN = { fx_usdtwd: 0.02, fx_jpytwd: 0.02, fx_eurusd: 0.015, fx_usdjpy: 0.01 }; // 一邊 %：來回要明顯大於只看遊戲價能猜到的毛利
const FX_JUMP_PCT = 0.5; // 外匯沒有漲跌停：用一分鐘最大跳空代替（29 天 1 分鐘資料最大 0.43%，test/sim/stock/sim_fx.cjs）
// 外資帳戶：沒有新報價時照最後的匯率換（決定 0188）。A ＝ NUM.casino.fxa、K ＝ NUM.casino.fx。
//  洞的樣子：遊戲裡的價停住、外面已經動了，照舊價換進去、等新報價出來換回。所以「這時候的價差 ＋ 換回的價差」要大於這段時間外面會動的幅度。
const FXA_QUIET_SEEN = 0.457; // %：611 個交易日（Yahoo 60 分鐘線，台北 05:00 到 09:00）美元兌台幣頭到尾最大的變動（test/sim/stock/sim_fx.cjs holes 會印）
const FXA_QUIET_MAX_MIN = 300; // 上面那個數字只量了 4 小時的空窗；離最後一個新報價超過 5 小時就不能照舊價換（長假、休市）
const FXA_QUIET_END_IDX = 270, FXA_QUIET_BACK_MIN = 60; // 只在清晨做：最晚到 09:30（遊戲日第 270 分鐘）、最後一個新報價最早 04:00。白天抓價壞掉照舊暫停（數值平衡 12-08：白天五小時動超過 0.53% 不罕見）
function fxaQuietRules(A, K) {
  const q = +A.quietSpread || 0, norm = +((A.spread || {})["USD-TWD"]) || 0, max = +A.quietMaxMin || 0, min = +K.staleMin || 0;
  if (!(q > 0)) return [["外資帳戶：沒有新報價時照最後的匯率換（關著）", true, "quietSpread 0：沒有新報價就暫停"]];
  return [
    ["外資帳戶：沒有新報價時的價差 ＋ 換回的價差，大於量到的最大變動 " + FXA_QUIET_SEEN + "%（不然看別的報價來源就能賺）", q + norm > FXA_QUIET_SEEN && q > norm, `${q}% ＋ ${norm}% ＝ ${(q + norm).toFixed(2)}%`],
    ["外資帳戶：照最後的匯率換只做到離最後一個新報價 " + FXA_QUIET_MAX_MIN + " 分鐘以內，而且要先等過暫停下單的那幾分鐘", max > min && max <= FXA_QUIET_MAX_MIN && min >= 3, `staleMin ${min}、quietMaxMin ${max}`],
    ["外資帳戶：照最後的匯率換只在清晨（遊戲日第 " + FXA_QUIET_END_IDX + " 分鐘 ＝ 09:30 以前；最後一個新報價最早在換日前 " + FXA_QUIET_BACK_MIN + " 分鐘）", A.quietEndIdx >= 0 && A.quietEndIdx <= FXA_QUIET_END_IDX && A.quietBackMin >= 0 && A.quietBackMin <= FXA_QUIET_BACK_MIN, `quietEndIdx ${A.quietEndIdx}、quietBackMin ${A.quietBackMin}`],
  ];
}
function fxRules(K, L) {
  const S = K.spread || {}, low = Object.keys(FX_SPREAD_MIN).filter(id => !(S[id] >= FX_SPREAD_MIN[id])), V = Array.isArray(K.levels) ? K.levels : [];
  const max = (L.maxLev || {}).fx, force = K.forcePct != null ? K.forcePct : L.forcePct, pos = K.posLimit != null ? K.posLimit : L.posLimit;
  return [
    ["外匯：四對的價差（開、平各收一次）不低於下限", low.length === 0, low.length ? `太低或沒設：${low.join("、")}` : Object.keys(FX_SPREAD_MIN).map(id => `${id.slice(3)} ${S[id]}%`).join("、")],
    ["外匯：倍數最多 150（決定 0196）、信用分級由小到大不超過上限；超過 50 倍的要信用 4 級以上", max > 0 && max <= 150 && V.length > 0 && V.every((x, i) => x[1] <= max && (x[1] <= 50 || x[0] >= 4) && (i === 0 || (x[0] > V[i - 1][0] && x[1] >= V[i - 1][1]))), `最多 ${max} 倍、${JSON.stringify(V)}`],
    ["外匯：超過 50 倍只能當天平倉（留倉最多 10 倍）", !(max > 50) || (K.holdLev >= 0 && K.holdLev <= 10), `holdLev ${K.holdLev}`],
    ["外匯：強平線 20～60%；50 倍以下，強平那一步（(100−強平線)÷倍數）至少是一邊價差的 20 倍（不然價差加雜訊就洗掉）", force >= 20 && force <= 60 && Object.keys(FX_SPREAD_MIN).every(id => (100 - force) / Math.min(max, 50) >= 20 * (S[id] || 0)), `強平線 ${force}%、${Math.min(max, 50)} 倍`],
    ["外匯：最高倍數的強平那一步至少是一邊價差的 10 倍", Object.keys(FX_SPREAD_MIN).every(id => (100 - force) / max >= 10 * (S[id] || 0)), `${pct((100 - force) / max)}（最高 ${max} 倍）`],
    ["外匯跳空（沒有漲跌停）：50 倍以下，剛要強平時再一分鐘跳 " + FX_JUMP_PCT + "% 也不會賠超過保證金（強平線 ÷ 倍數 ≥ 這個數）", force / Math.min(max, 50) >= FX_JUMP_PCT, `強平線 ${force}% ÷ ${Math.min(max, 50)} 倍 ＝ 還能擋 ${pct(force / Math.min(max, 50))}`],
    ["外匯跳空：最高倍數下，從開倉價一分鐘跳 " + FX_JUMP_PCT + "% 不會賠超過保證金（100 ÷ 最高倍數 ≥ 這個數；快強平時才跳的，多賠的記借款）", 100 / max >= FX_JUMP_PCT, `100 ÷ ${max} ＝ ${pct(100 / max)}`],
    ["外匯：掛單最多 7 天、報價落後超過 3 分鐘就暫停", K.orderDays >= 1 && K.orderDays <= 7 && L.maxLagMin >= 1 && L.maxLagMin <= 3, `orderDays ${K.orderDays}、maxLagMin ${L.maxLagMin}`],
    ["外匯：本金上限 × 最高倍數不超過股票槓桿部位的 10 倍（倍數高很多；超過就是賺有每天上限、賠沒有）", pos > 0 && pos * max <= L.posLimit * 10, `本金上限 ${fmt(pos)} × ${max} 倍`, "warn"],
  ];
}

// 旅客花的錢（來館＋買畫）跟已知世界每天成長比（決定 0229 第 8 條）。翊文 11-14 決定總額維持當時的數字、最多 1.2 倍；12-24 改成看平均和最多的一天（「照建議改」）：
//  要讓旅客買得起一幅珍藏，單日上限壹定超過 1.2 倍，可是珍藏不是每天有。
//  平均：超過 1.2 倍先警告（黃字，不擋 npm test），超過 1.5 倍才擋（同一天問翊文「超過 1.2 倍先警告、超過 1.5 倍才擋，可以嗎？」，他回「可以」）。最多的一天：超過 3 倍就擋。要再改先問翊文。
//  這是最多會花到的，不是真的花了多少：來館花到上限、架上的畫館友一幅都沒買。
//  平均從登記的畫算（最後 28 天），不寫死：珍藏有幾幅（一天最多算一幅，照底價；孤品旅客買不起，不算）＋架上的畫館友一幅都沒買、旅客照規則帶走的。
//  再開一場的（NUM.auction.reopenDays）沒有另外算：流標再開，旅客最多還是買一次；館友買了又賣回的會多一次，平均算不到，靠最多的一天那條擋著。
//  g ＝ load() 的規則、works ＝ artData()、npcs ＝ content/npc。寫成函式，測試拿「每天一幅珍藏」餵它看擋不擋得住
const NPC_ART_DAYS = 28, npcFiles = () => { const dir = require("path").join(__dirname, "../../content/npc"); return fs.readdirSync(dir).filter(f => f.endsWith(".json")).map(f => JSON.parse(fs.readFileSync(require("path").join(dir, f), "utf8"))); };
function npcArtRules(g, works, npcs) {
  const A = g.NUM.art, W1 = g.NUM.casino.world, S1 = g.NUM.casino.npcSpend, visit = S1.dayCap * (1 + S1.extPct / 100), up = W1.growBase;
  const add = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
  const list = Object.entries(works).map(([id, w]) => { const tier = g.casArtTier(w); return Object.assign({}, w, { id, tier, auction: !!w.auction || tier >= g.NUM.auction.minTier }); });
  const last = list.map(w => w.date).sort().pop(), from = last ? add(last, 1 - NPC_ART_DAYS) : "";
  const rare = list.filter(w => w.date >= from && w.tier >= g.NUM.auction.minTier && A.tiers[w.tier].base <= A.npcCollectorMax).length, rareDay = Math.min(1, rare / NPC_ART_DAYS) * A.tiers[g.NUM.auction.minTier].base;
  let shelf = 0;
  if (last) { const house = g.casHouseFix(g.casHouseNew(), from).house, book = g.casArtBookFix(null); house.world = W1.start || house.world; for (let i = 0; i < NPC_ART_DAYS; i++) for (const x of g.casArtNpcBuy(house, book, list, add(from, i), npcs, "econ")) shelf += x.price; }
  const avg = visit + rareDay + shelf / NPC_ART_DAYS, max = visit + A.npcBuyDay;
  return [
    ["已知世界：旅客平均一天最多會花的（來館上限＋買畫）≤ 每天成長的 1.2 倍（超過先警告，超過 1.5 倍才擋；翊文 12-24）", avg <= up * 1.2, `來館 ${fmt(visit)} ＋ 珍藏 ${fmt(rareDay)}（最後 ${NPC_ART_DAYS} 天 ${rare} 幅）＋ 架上 ${fmt(shelf / NPC_ART_DAYS)}（館友都沒買）＝ ${fmt(avg)}；每天成長 ${fmt(up)}，是 ${Math.round(avg / up * 100) / 100} 倍`, avg > up * 1.5 ? "fail" : "warn"],
    ["已知世界：旅客最多的一天（來館上限＋買畫合計上限）≤ 每天成長的 3 倍（翊文 12-24）", max <= up * 3, `來館 ${fmt(visit)} ＋ 買畫 ${fmt(A.npcBuyDay)} ＝ ${fmt(max)}，是 ${Math.round(max / up * 100) / 100} 倍`],
    ["旅客買畫合計上限扣掉架上那邊最多會花的，拍賣還買得起一幅珍藏（收藏家的單筆上限）", A.npcBuyDay - g.casArtNpcShelfMax() >= A.npcCollectorMax && A.npcCollectorMax >= A.tiers[g.NUM.auction.minTier].base, `${fmt(A.npcBuyDay)} － 架上 ${fmt(g.casArtNpcShelfMax())} ≥ 單筆 ${fmt(A.npcCollectorMax)}`],
  ];
}

// 規則面的全部檢查包成函式：只有「跑規則」才執行；--ledger 帳面模式不跑（省約 7 秒，test/tools/econ_check.test.cjs 會開 12 次帳面）
const W = C.world, grow = W.growBase, npcDay = C.npcSpend.dayCap * (1 + C.npcSpend.extPct / 100); // 帳面也要用（W、npcDay），所以放在函式外面
function runRules() {
// ---------- 規則面 ----------
const round = 2 * C.stock.feePct + C.stock.holdPct; // 館外股票來回成本（%）：手續費 ×2 ＋ 持有成本
const S = C.stockIn, K = S.k * 100; // 跳空倍率（換成 % 的係數）
const margin = 0.8; // 期望報酬要小於來回成本的 80%（留餘裕）

check("館內股：預告活動預先進場的期望報酬 K×p×b ＜ 來回成本", K * S.festP * (S.festMin + S.festMax) / 2 < round * margin, `K×p×b ＝ ${pct(K * S.festP * (S.festMin + S.festMax) / 2)}；來回成本 ${pct(round)}（留 20% 餘裕）`);
check("館內股：劇情日（確定發生）最大跳空 K×b 上限 ＜ 來回成本", K * S.npcBoostMax < round, `K×${S.npcBoostMax} ＝ ${pct(K * S.npcBoostMax)}；來回成本 ${pct(round)}`);
check("館內股：突發大事件的期望 K×機率×b 遠小於成本", K * (S.npcBurstPct / 100) * S.npcBurstMax < round * 0.1, `${pct(K * (S.npcBurstPct / 100) * S.npcBurstMax)}`);
check("館內股：營收項——館友自己多去壹次＋砸滿 revCap，預期多推的跳空 ＜ 來回成本（營收也看，館友自己砸錢仍賺不到）", K * (1 - S.revWeight) / S.minPeople + K * S.revWeight * S.revCap / S.revMinAvg < round * margin, `${pct(K * (1 - S.revWeight) / S.minPeople + K * S.revWeight * S.revCap / S.revMinAvg)}；來回成本 ${pct(round)}（權重 ${S.revWeight}、封頂 ${S.revCap}、平均營收至少 ${S.revMinAvg}）`);
check("館內股：NPC 占壹家店人數的上限 ≤ 50%（不讓機器人決定股價）", S.npcShareMax <= 50, `${S.npcShareMax}%`);
check("館內股：NPC 保底人數（館友少的店也有人氣）：壹位多來的人預期跳空 K÷minPeople ＜ 來回成本（少數館友靠自己的人數賺不到）", K / S.minPeople < round * margin, `${pct(K / S.minPeople)}；來回成本 ${pct(round)}；保底 ${S.npcBase} 位、散客每家每天平均 ${S.npcWalk}`);
{ const D = C.stock.div, yr = C.stock.holdPct * 365; check("配股息：股利所得稅率在 0～100%、持有成本壹年（每天 × 365）高於壹般殖利率（8%）——抱著領股息不會賺（決定 0112）", D.taxTw >= 0 && D.taxTw < 100 && D.taxUs >= 0 && D.taxUs < 100 && yr > 8, `持有成本壹年約 ${yr.toFixed(1)}%；稅率 台股 ${D.taxTw}%、美股 ${D.taxUs}%`); }
{ const K = C.stockIn.mkt; if (K && K.on) check("館內股真的市場：合理價每天最多動 jumpCap ≤ 每天漲跌停 dayLim；每個價漲跌停 tickLim ≤ dayLim；館友單筆要動 tickLim 就得買 depth×ln(1+tickLim) 股（上限 cap 以內才推得動）、來回成本（價差＋手續費＋證交稅）≥ 2%（拉高出貨賺不到）", C.stockIn.jumpCap / 100 <= K.dayLim && K.tickLim <= K.dayLim && 2 * (K.half + C.stock.feePct / 100) + C.stock.taxPct / 100 >= 0.02, `jumpCap ${C.stockIn.jumpCap}% ≤ dayLim ${K.dayLim * 100}%；tickLim ${K.tickLim * 100}%；來回成本 ${((2 * (K.half + C.stock.feePct / 100) + C.stock.taxPct / 100) * 100).toFixed(1)}%；推 tickLim 要 ${Math.round(K.depth * Math.log(1 + K.tickLim))} 股（單人上限 ${C.stockIn.cap}）`); }
{ const L = C.loan, S = L.split, P = L.part; check("借款分期、部分還款（決定 0114）：分期手續費的日利率 ＝ 借款本身的日利率（≥ 才不會比借新的便宜）、延期（每天更貴）不比分期便宜；分期最晚多 ≤ 21 天；部分還最低金額、次數有設", S.gMax * (S.kMax - 1) <= 21 && (C.advisor.feePct / C.advisor.extendDays) >= L.interestPct / L.days && P.minAbs > 0 && P.minPct > 0 && P.max > 0, `分期日利率 ${(L.interestPct / L.days).toFixed(2)}%／天；延期 ${(C.advisor.feePct / C.advisor.extendDays).toFixed(2)}%／天；最晚多 ${S.gMax * (S.kMax - 1)} 天；部分還最低 max(${P.minAbs}, ${P.minPct}%)、最多 ${P.max} 次`); }
check("館外股費用照真實（決定 0136）：台股、美股手續費 ≥ 0 且不高於館內股的 feePct；槓桿台股、美股的利息、借券費、當沖稅 ≥ 0 且不高於預設", C.stock.feeOut && C.stock.feeOut.tw >= 0 && C.stock.feeOut.us >= 0 && C.stock.feeOut.tw <= C.stock.feePct && C.stock.feeOut.us <= C.stock.feePct && C.stock.feeOut.grp >= 0 && C.stock.feeOut.grp <= C.stock.feePct && ["tw", "us"].every(m => { const b = C.stockLev.byMk[m]; return b.interestPct >= 0 && b.interestPct <= C.stockLev.interestPct && b.borrowPct >= 0 && b.borrowPct <= C.stockLev.borrowPct && b.taxPct >= 0; }), `手續費 台股 ${C.stock.feeOut.tw}%／美股 ${C.stock.feeOut.us}%`);
check("館外股票：持有成本、手續費都 ＞ 0（抱著不賺長期漂移）", C.stock.holdPct > 0 && C.stock.feePct > 0, `手續費 ${C.stock.feePct}%、持有成本 ${C.stock.holdPct}%／天`);
if (!C.stock.direct) check("館外股票（舊模型）：開盤拉回每天上限 ＜ 來回成本", G.casStockPullMax() * 100 < round, `${pct(G.casStockPullMax() * 100)}`);
check("館外股票：真實價合理範圍 sane 夾得住（0.5～2 倍之內）", C.stock.sane && C.stock.sane[0] > 0 && C.stock.sane[1] < 3, JSON.stringify(C.stock.sane));
check("館外股票：超過幾分鐘沒新價暫停（staleMin）不超過槓桿的落後上限", C.stock.staleMin <= C.stockLev.maxLagMin, `staleMin ${C.stock.staleMin}、槓桿 ${C.stockLev.maxLagMin} 分鐘`);

// 利率順序：活存 < 定存 < 館債最低壹週 < 借款（都換成壹週）
const save7 = C.bank.savePct * 7, term7 = (C.bank.terms.find(t => t.days === 7) || C.bank.terms[C.bank.terms.length - 1]).pct, bondMin = Math.min(...C.bond.tiers.map(t => t.pct)), loan7 = C.loan.interestPct * 7 / C.loan.days;
check("利率順序：活存 ＜ 定存 ＜ 館債（最低壹週）＜ 借款", save7 < term7 && term7 <= bondMin && bondMin < loan7, `壹週：活存 ${pct(save7)}、定存 ${pct(term7)}、館債最低 ${pct(bondMin)}、借款 ${pct(loan7)}`);
check("文化部補助新玩家（不設人數上限）：壹位的補助 ≤ 已知世界起始的 1%（池子至少撐 100 位；吃緊時只補付得出的）", !C.culture.on || C.startChips <= C.world.start * 0.01, `${fmt(C.startChips)} ＝ 池子起始 ${fmt(C.world.start)} 的 ${pct(C.startChips / C.world.start * 100)}；每天成長 ${fmt(C.world.growBase)} 約 ${(C.world.growBase / C.startChips).toFixed(1)} 位`);
{ // 限定帽子（決定 0085）：每頂的探索加成不超過觸手帽、加起來有上限、館內效果都是小數字（不是新的大來源）
  const L = Object.values(G.LIMITED_FX), tm = Math.max(...L.map(f => f.team || 0)), homeMax = Math.max(0, ...L.map(f => Math.max(...Object.values(f.home || {}), 0)));
  check("限定帽子：單頂全隊強度 ≤ 觸手帽、加起來最多 teamCap ≤ 巫師帽＋觸手帽（地下不會變太簡單）", tm <= N.cellarFx.tentacle && N.limitedFx.teamCap <= N.cellarFx.wizard + N.cellarFx.tentacle, `單頂最多 +${tm}、總共最多 +${N.limitedFx.teamCap}；巫師帽 +${N.cellarFx.wizard}、觸手帽 +${N.cellarFx.tentacle}`);
  check("限定帽子：館內效果每項 ≤ 3（餐車、簽到、換日、過關的小口子；都不是籌碼）", homeMax <= 3, `最大 ${homeMax}`);
}
{ const E = N.events.coopBoost, week = C.world.growBase * 7; // 決定 0236：活動一週最多一兩場，一場一個人一次，莊家出
  check("活動「一起下去」的籌碼（決定 0236）：一個人一次 ≤ 中間那級（三星）大禮包，天天抽得到的一包；一場來 20 個人 ≤ 已知世界一週成長的 20%", E.chips > 0 && E.chips <= G.CAS_PACKS[2].base && E.chips * 20 <= week * 0.2, `一個人 ${fmt(E.chips)}；20 個人 ${fmt(E.chips * 20)}，一週成長 ${fmt(week)} 的 ${pct(E.chips * 20 / week * 100)}`); }
{ const r = G.wuRatios(), s = Object.values(r).reduce((a, b) => a + b, 0), u = G.WORLD_UNITS.filter(x => x.parent == null);
  check("世界分帳：頂層單位的比例加家計加公共 ＝ 1，公共至少 10%（緩衝）；文化部是頂層劇情單位", Math.abs(s - 1) < 1e-9 && r.pub >= 0.1 - 1e-9 && u.some(x => x.id === "u-culture" && x.kind === "story"), `公共 ${pct(r.pub * 100)}、家計 ${pct(r[G.WU_HH] * 100)}、頂層單位 ${u.length} 個`); }
{ const Hh = C.worldDoc.health, M = Hh.mult;
  check("世界連動（W5）：預算倍率 一般 ≥ 減薪 ＞ 緊縮 ＞ 裁員 ≥ 下限，下限 ≥ 0.3（景氣再差 NPC 也不會一夜不花錢）；緊縮要連續幾週、裁員更久", Hh.floor >= 0.3 && M.layoff >= Hh.floor && M.cut > M.squeeze && M.squeeze > M.layoff && M.cut < 1 && Hh.squeezeWeeks >= 2 && Hh.layoffWeeks > Hh.squeezeWeeks && Hh.squeeze < Hh.cut && Hh.cut <= 1, `×${M.cut}／×${M.squeeze}／×${M.layoff}、下限 ×${Hh.floor}；緊縮 ${Hh.squeezeWeeks} 週、裁員 ${Hh.layoffWeeks} 週`);
  check("世界連動（W5）：健康值的範圍包得住「景氣 ±1 × 行業係數」（最敏感的往下到 min、最防禦的往上到 max 不被夾掉）", Hh.min <= 1 - Math.max(...Object.values(C.worldDoc.sectorCoef)) && Hh.max >= 1 - Math.min(...Object.values(C.worldDoc.sectorCoef)), `範圍 ${Hh.min}～${Hh.max}`); }
{ const Wc = C.worldDoc.wallet, dir = require("path").join(__dirname, "..", "..", "content", "npc"), fsx = require("fs");
  const B = fsx.readdirSync(dir).filter(x => x.endsWith(".json")).map(x => JSON.parse(fsx.readFileSync(require("path").join(dir, x), "utf8"))).filter(n => n.kind !== "trace" && n.budget);
  const save = B.reduce((a, n) => a + (n.budget.save || 0), 0), week = B.reduce((a, n) => a + (n.budget.week || 0), 0);
  check("旅客存款和週薪（決定 0240）：全部存款（第一次從公共搬）≤ 已知世界起始的 15%、壹週薪水合計 ≤ 起始的 0.05%", save <= C.world.start * 0.15 && week <= C.world.start * 0.0005, `存款 ${(save / 1e8).toFixed(1)} 億、週薪合計 ${(week / 1e4).toFixed(0)} 萬、起始 ${(C.world.start / 1e8).toFixed(0)} 億`);
}
check("NPC 理智（決定 0090）：低理智的預算倍率乘上 W5 的倍率仍 ≥ 下限 0.3；初始值在「低」門檻之上；每天最多變動小於全距；去地下的懲罰至少和休息一樣大（不會一直往上飄）", (() => { const S = C.worldDoc.san, H = C.worldDoc.health; return S.budgetMult * H.mult.layoff >= 0 && Math.max(H.floor, S.budgetMult * H.mult.layoff) >= 0.3 && S.start > S.lowRoute && S.start > S.lowStars && S.daily < 100 && S.cellarMax < 0 && -S.cellarMax >= S.rest; })(), `初始 ${C.worldDoc.san.start}、低於 ${C.worldDoc.san.lowRoute} 不去地下、低於 ${C.worldDoc.san.lowStars} 星數 −1、低於 ${C.worldDoc.san.lowBudget} 預算 ×${C.worldDoc.san.budgetMult}`);
check("集團不安和展廳氣氛（決定 0091）：不安每天回落 ≥ 1 且換狀態的推力 > 回落（才看得到）；氣氛的最大偏移（景氣、理智、減薪集團）不會單獨把它推出 0～100 兩端太遠；氣氛不動錢（沒有 tickets 倍率設定）", (() => { const U = C.worldDoc.unrest, M = C.worldDoc.mood; return U.back >= 1 && U.layoff > U.back && U.slow < U.reverse && M.base - M.b - Math.abs(M.trouble) * 7 >= -100 && M.base + M.b + M.weekend <= 100 + 30; })(), `不安：平常 ${C.worldDoc.unrest.start}、每天回落 ${C.worldDoc.unrest.back}、裁員 +${C.worldDoc.unrest.layoff}；氣氛：底 ${C.worldDoc.mood.base}、景氣 ±${C.worldDoc.mood.b}`);
check("散客類型權重（決定 0092）：氣氛高、低兩種權重下，散客人數的期望值跟平常差 ≤ 20%（門票總額不會被氣氛大幅改變）；倍數都 > 0", (() => { const Cr = C.worldDoc.crowd, K = G.CROWD_KINDS, ev = m => { const w = G.crowdKindWeights(m), t = w.reduce((a, b) => a + b, 0); return K.reduce((a, k, j) => a + w[j] / t * (k.n[0] + k.n[1]) / 2, 0); }; const b = ev(null); return Math.abs(ev(Cr.high) / b - 1) <= 0.2 && Math.abs(ev(Cr.low) / b - 1) <= 0.2 && [...Object.values(Cr.mult.high), ...Object.values(Cr.mult.low)].every(x => x > 0); })(), `高氣氛 ${(function () { const K = G.CROWD_KINDS, w = G.crowdKindWeights(C.worldDoc.crowd.high), t = w.reduce((a, c) => a + c, 0), w0 = K.length; return (K.reduce((a, k, j) => a + w[j] / t * (k.n[0] + k.n[1]) / 2, 0) / (K.reduce((a, k) => a + (k.n[0] + k.n[1]) / 2, 0) / w0) * 100 - 100).toFixed(1); })()}%`);
check("賣出上限（決定 0093；決定 0154 起 sellDay 0 ＝ 壹人壹天不限，館內股的全館淨賣出上限照舊）：倍數隨等級不減；最高級的壹人壹天上限 ≤ 已知世界起始的 10%（翊文 11-16 放寬：10 億；持股的賣出本來就是買進時付進去的，上限擋的是多頭時壹口氣兌現的獲利，館外股壹天最多漲跌 outCap%、槓桿獲利另有 profitCap）；館內股全館淨賣出上限不放寬（守住莊家）；0～1 級還是原本的上限", (() => { const St = C.stock, t = St.sellMultByCredit, mono = t.every((x, i) => i === 0 || x[1] >= t[i - 1][1] && x[0] > t[i - 1][0]), top = Math.max(1, ...t.map(x => x[1])); return (St.sellDay === 0 || mono && St.sellDay * top <= C.world.start * 0.1) && St.netSellPct <= 5 && St.netSellFlat <= 5000000 && St.sellDay <= 20000000 && t.every(x => x[0] >= 2); })(), `${C.stock.sellMultByCredit.map(x => `${x[0]} 級 ×${x[1]}`).join("、")}；最高 ${fmt(C.stock.sellDay * Math.max(1, ...C.stock.sellMultByCredit.map(x => x[1])))}（池子起始的 ${pct(C.stock.sellDay * Math.max(1, ...C.stock.sellMultByCredit.map(x => x[1])) / C.world.start * 100)}）`);
check("還款專員延期（決定 0093 第 3 件）：手續費換成每天的利率 ≥ 借款本身每天的利率（延期不會比不延划算）；每筆最多延 1 次、手續費 > 0、門檻 > 0", (() => { const A = C.advisor; return A && A.feePct > 0 && A.maxExt <= 1 && A.minOwe > 0 && A.extendDays > 0 && A.feePct / A.extendDays >= C.loan.interestPct / C.loan.days; })(), `延期每天 ${C.advisor ? (C.advisor.feePct / C.advisor.extendDays).toFixed(2) : "?"}% ≥ 借款每天 ${(C.loan.interestPct / C.loan.days).toFixed(2)}%`);
{ // 新牌桌遊戲（決定 0150）：轉盤、差壹畫——每種押法機率×賠率不超過 1−優勢（所以不可能有必賺的組合）、優勢不低於 2%（純運氣的遊戲要比 21 點高手的 0.2% 貴）、單轉最多贏 ≤ 莊家健康線的 1/6
  const SB = [["轉盤", G.WHEEL_DEF, C.wheel], ["差壹畫", G.casMiscountDef(), C.miscount]];
  SB.forEach(([nm, def, cfg]) => {
    const ts = G.casSbTypes(def, cfg.edge), worst = Math.max(...ts.map(t => t.p * t.mult)), edgeMin = Math.min(...ts.map(t => 1 - t.p * t.mult));
    check(nm + "（決定 0150）：每種押法機率×賠率 ≤ 1−優勢（任何組合都沒有必賺的結果）；實際最小優勢 ≥ 2%", worst <= 1 - cfg.edge + 1e-9 && edgeMin >= 0.02, "最大回收 " + pct(worst * 100) + "、最小優勢 " + pct(edgeMin * 100));
    check(nm + "（決定 0150）：單轉最多贏 maxWin ≤ 莊家健康線 health.low 的 1/6（壹轉不會讓莊家吃緊）；壹轉最多 " + cfg.maxBets + " 種", cfg.maxWin <= C.health.low / 6 && cfg.maxBets >= 1, "maxWin " + cfg.maxWin + "、health.low " + C.health.low);
  });
}
{ // 佩佩賽跑（決定 0265）：全館同一場，大家會一起中，一場、一個人、一天的上限都要跟莊家健康線比
  const Rc = C.race, low = C.health.low, ps = Array.from({ length: 2000 }, (_, i) => (i + 1) / 2000), worst = Math.max(...ps.map(p => p * G.casRaceMult(p)));
  check("佩佩賽跑（決定 0265）：任何機率下 機率×賠率 ≤ 1−優勢、優勢 ≥ 2%（沒有必賺的押法）", worst <= 1 - Rc.edge + 1e-9 && Rc.edge >= 0.02, "最大回收 " + pct(worst * 100) + "、優勢 " + pct(Rc.edge * 100));
  check("佩佩賽跑（決定 0265）：一場館友合計最多贏 hallWin ≤ health.low 的 1/3、一個人（× share）≤ 1/6、最多押 maxBet ≤ hallWin、一天淨賠 dayStop ≤ health.low", Rc.hallWin <= low / 3 && Rc.hallWin * Rc.share <= low / 6 && Rc.maxBet <= Rc.hallWin && Rc.dayStop <= low, "hallWin " + fmt(Rc.hallWin) + "、share " + Rc.share + "、maxBet " + fmt(Rc.maxBet) + "、dayStop " + fmt(Rc.dayStop));
  check("佩佩賽跑（決定 0265）：停損以後改收小注（stopped）的上限要比平常小", !Rc.stopped || (Rc.stopped.hall < Rc.hallWin && Rc.stopped.one < Rc.hallWin * Rc.share), JSON.stringify(Rc.stopped));
}
{ // 德州撲克（決定 0150）：抽水 > 0 且每手都抽、封頂；買入上限 ≤ 單注上限 的 5 倍；壹天對同壹人上限 ≤ 買入上限（壹手最多搬 pairDay）；新帳號起始籌碼壹天搬不出超過 pairDay
  const H = C.holdem;
  check("德州撲克（決定 0150）：抽水 5%～10%、封頂 ≥ 1 個大盲（沒有抽水＝免費轉帳，抽太多沒人玩）；底池 ≤ 2 個大盲不抽", H.rakePct >= 5 && H.rakePct <= 10 && H.rakeCapBB >= 1, "抽水 " + H.rakePct + "%、封頂 " + H.rakeCapBB + " 個大盲");
  check("德州撲克（決定 0150）：壹天對同壹人淨輸上限 pairDay ≤ 買入上限 buyMax，且 ≥ 10 個最大的大盲（上限太小最高級的桌子打不起來）", H.pairDay <= H.buyMax && H.pairDay >= 10 * Math.max(...H.levels.map(l => l[1])), "pairDay " + H.pairDay + "、buyMax " + H.buyMax + "、最大的大盲 " + Math.max(...H.levels.map(l => l[1])));
  check("德州撲克（決定 0150）：每人每步 turnMs ≤ 60 秒、連續超時 maxTimeouts ≥ 1（不能讓壹個人卡住桌子）；桌子至少 2 個座位", H.turnMs <= 60000 && H.maxTimeouts >= 1 && H.seats >= 2, "turnMs " + H.turnMs + "、maxTimeouts " + H.maxTimeouts + "、seats " + H.seats);
}
if (C.fx) fxRules(C.fx, C.stockLev).forEach(([name, ok, detail, level]) => check(name, ok, detail, level)); // 外匯（決定 0171）
if (C.fx && C.fxa) fxaQuietRules(C.fxa, C.fx).forEach(([name, ok, detail]) => check(name, ok, detail)); // 沒有新報價照最後的匯率換（決定 0188）
copyRules(C.copy, C.stock.fracMin).forEach(([name, ok, detail]) => check(name, ok, detail)); // 跟單（決定 0169）
check("館內股盤中跟著人數走（決定 0094）：ramp 在 0～1 之間（1 ＝ 照跳空的斜率全部反映；超過 1 會變成反向可以套）", C.stockIn.ramp >= 0 && C.stockIn.ramp <= 1, `ramp ${C.stockIn.ramp}`);
check("世界文件：搬錢預設關閉（gateway ＝ 0）；要開之前 casBookSnap 必須把備用池算進總量，不然對帳差不是 0（W3 才做）", !(C.worldDoc && C.worldDoc.gateway > 0), `gateway ${C.worldDoc && C.worldDoc.gateway}`);
check("文化部館債：利率（每天）＜ 已知世界貸款利率（每天）", C.houseLoan.cultureInterestPct < C.houseLoan.interestPct, `${C.houseLoan.cultureInterestPct}% ＜ ${C.houseLoan.interestPct}%`);

// 畫：賣回只拿現價的 sellPct%（短線必虧）
check("藝術市場：館方賣回只拿現價的壹部分（買了馬上賣必虧）", N.art.sellPct < 100, `sellPct ${N.art.sellPct}%`);
check("藝術市場拍賣：NPC 出價不超過現價、玩家自己的畫底價 ≥ 現價 80%", N.auction.floorPct >= 80 && N.auction.npcJoinPct <= 100, `floorPct ${N.auction.floorPct}%`);

// 槓桿：強平線在保證金內，壹天最大跳空（漲跌停）穿過強平線也不會賠超過保證金
const maxLev = Math.max(...Object.entries(C.stockLev.maxLev).filter(([k]) => k !== "fx").map(([, v]) => v)), /* 外匯沒有漲跌停，跳空另外檢查（決定 0171） */ band = Math.max(C.stock.tw.band, C.stock.us.band);
check("槓桿：強平線在保證金內（forcePct ＜ 100）", C.stockLev.forcePct > 0 && C.stockLev.forcePct < 100, `${C.stockLev.forcePct}%`);
check("槓桿：強平後再跳空壹天的漲跌停也不會賠光保證金（無壞帳）", (C.stockLev.forcePct / 100) * (100 / maxLev) + band <= 100 / maxLev + 1e-9, `${maxLev} 倍：強平 ${pct((C.stockLev.forcePct / 100) * (100 / maxLev))} ＋ 漲跌停 ${band}% ≤ ${pct(100 / maxLev)}`);
{ const T = C.worldDoc.trade, ids = new Set(G.WORLD_UNITS.filter(u => u && u.parent == null).map(u => u.id).concat(["u-household"])), net = {}, gross = {}; let bad = [];
  for (const f of T.flows || []) { if (!ids.has(f.from) || !ids.has(f.to)) { bad.push(f.k + " " + f.from + "→" + f.to + " 不在名單上"); continue; } const sh = id => id === "u-household" ? C.worldDoc.household : ((G.WORLD_UNITS.find(x => x.id === id) || {}).share || 0), a = sh(f.from) * f.pct; net[f.from] = (net[f.from] || 0) - a; net[f.to] = (net[f.to] || 0) + sh(f.from) * f.pct; gross[f.from] = (gross[f.from] || 0) + a; }
  const worst = Object.keys(gross).map(id => [id, Math.abs(net[id] || 0) / Math.max(1e-9, gross[id])]).sort((a, b) => b[1] - a[1])[0];
  check("集團往來表（決定 0127）：付款方、收款方都在名單上；每個單位名目上收＝付（淨額 ≤ 付出的 25%，不然會被掏空或暴漲）；銀行利率 存款 < 放款", bad.length === 0 && (!worst || worst[1] <= 0.25) && T.bank.depRate < T.bank.loanRate, bad.length ? bad.join("、") : worst ? `最不平衡的 ${worst[0]} 淨額 ${Math.round(worst[1] * 100)}%（付出的）；存款 ${T.bank.depRate}% ＜ 放款 ${T.bank.loanRate}%／天` : "沒有往來表"); }
check("佩佩銀行跟賭場分開（決定 0130）：準備率 ＞ 0、集團存款留 ≥ 50%、莊家水位上繳 ＞ 莊家領回線、領回每天 ≤ 50%、盈餘給莊家 0～100%、存款利率 ＜ 館友借款日利率", (() => { const S = C.bankSplit; return !S.on || (S.reservePct > 0 && S.gdepKeepPct >= 50 && S.hdepW > S.hdepLow && S.hdepOutPct <= 50 && S.sweepHousePct >= 0 && S.sweepHousePct <= 100 && S.hdepRate < C.loan.interestPct / C.loan.days); })(), `準備率 ${C.bankSplit.reservePct}%、集團存款留 ${C.bankSplit.gdepKeepPct}%、水位 ${fmt(C.bankSplit.hdepW)}／領回線 ${fmt(C.bankSplit.hdepLow)}、每天領回 ${C.bankSplit.hdepOutPct}%、盈餘給莊家 ${C.bankSplit.sweepHousePct}%`);
check("槓桿：全館壹天淨賺上限、部位上限有設", C.stockLev.profitCap > 0 && C.stockLev.posLimit > 0, `淨賺 ${fmt(C.stockLev.profitCap)}、部位 ${fmt(C.stockLev.posLimit)}`);

// 已知世界的池子和各種流量
for (const r of npcArtRules(G, require("../release/art_data.cjs").artData(), npcFiles())) check(...r);
check("散客逛店：每家店每天平均 ≤ 店保底人數的 75%（npcBase×0.75，決定 0104）；NPC＋散客合計占店人數上限不變；散客門票＋店內花費上限 ≤ 已知世界每天成長的 40%（決定 0102）", C.npcSpend.crowd.shop.perStore <= S.npcBase * 0.75 && S.npcShareMax <= 50 && C.npcSpend.crowd.dayCap + C.npcSpend.crowd.shop.dayCap <= grow * 0.4, `每店 ${C.npcSpend.crowd.shop.perStore} ≤ ${S.npcBase * 0.75}；占店上限 ${S.npcShareMax}%；上限 ${fmt(C.npcSpend.crowd.dayCap)}＋${fmt(C.npcSpend.crowd.shop.dayCap)} ≤ ${fmt(grow * 0.4)}`);
{ const EV = C.econEvent, foreignAuc = G.casArtNpcAucCap({ econ: { b: 1 } }, Math.max(...EV.foreignPct)), foreignDay = npcDay + G.casArtNpcShelfMax() + foreignAuc; check("劇情經濟事件：外資加成 ≤ 30%、凍結 ≤ 7 天、簽收窗口 ≤ 3 天且莊家壹天最多付超過準備金的 50%、提早還貸款 ≤ 20%（且還完仍在健康線以上）", Math.max(...EV.foreignPct) <= 30 && EV.freezeMax <= 7 && EV.windowMax <= 3 && EV.redeemPct <= 50 && Math.max(...EV.repayPct) <= 20 && C.health.low * 2 > 0, `外資 ＋${Math.max(...EV.foreignPct)}%、凍結 ${EV.freezeMax} 天、窗口 ${EV.windowMax} 天（莊家付 ${EV.redeemPct}%）、還貸款 ${Math.max(...EV.repayPct)}%；每週動錢的 ${EV.perWeek} 個`); check("劇情經濟事件：外資加成、景氣最好那天，旅客花的（來館＋架上＋拍賣）仍 ≤ 已知世界每天成長的 3 倍（同旅客最多的一天那條）", foreignDay <= grow * 3, `來館 ${fmt(npcDay)} ＋ 架上 ${fmt(G.casArtNpcShelfMax())} ＋ 拍賣 ${fmt(foreignAuc)} ＝ ${fmt(foreignDay)}；成長 ${fmt(grow)}`, "warn"); }
check("掛畫加展廳評分：總加分上限不大、壹幅最多加的分 ≤ 上限；靈感每日上限擋得住；買最便宜的畫刷評分不划算（賣回只拿壹部分）", N.hallArt.cap <= 10 && Math.max(...N.hallArt.pts) <= N.hallArt.cap && N.visitorInspDay <= 100 && N.art.sellPct < 100, `上限 +${N.hallArt.cap} 分；稀有度加分 ${N.hallArt.pts.join("／")}；靈感每日上限 ${N.visitorInspDay}；評分 +5 最多讓每次到訪多 1 靈感（visitorStep ${N.visitorStep}）；最便宜的畫（${fmt(N.art.tiers[0].base)}）賣回只拿 ${N.art.sellPct}%，每加 0.5 分要放 ${fmt(N.art.tiers[0].base * (1 - N.art.sellPct / 100))} 的價差`);
{ const NC = C.npcCas; check("邀請 NPC 去賭場：壹注有上限、旅客留著存款不上桌、壹桌的客人至少留壹個座位給館友（一天輸贏沒有上限，決定 0257；11-17 翊文壹位館友最多帶 3 位）", NC.betMax <= 100000 && NC.lossKeepPct >= 50 && NC.perNpcDay <= 5 && NC.tableMax <= C.seats - 1 && (NC.perHost || 1) <= NC.tableMax, `壹注 ≤ ${fmt(NC.betMax)}；存款留 ${NC.lossKeepPct}%；壹天 ${NC.perNpcDay} 次；壹桌 ${NC.tableMax} 位`); }
check("展廳門票：玩家分紅池比例 ≤ 票的博物館資金份額（分紅是從博物館資金搬給玩家，池子永遠不會超過博物館資金收到的）", C.ticket.ownerPct <= C.npcSpend.ticketBudgetPct && C.ticket.firstPct <= 100, `分紅池 ${C.ticket.ownerPct}% ≤ 博物館資金份額 ${C.npcSpend.ticketBudgetPct}%；先領的拿剩下的 ${C.ticket.firstPct}%`);
check("已知世界：吃緊線（lowPct）和賣出上限（lowPayPct）合理", W.lowPct > 0 && W.lowPct < 50 && W.lowPayPct > 0 && W.lowPayPct <= 5, `低於 ${W.lowPct}%；吃緊時壹天最多付 ${W.lowPayPct}%`);
check("已知世界：每年成長占起始 ≤ 30%（不是印錢機）", grow * 365 / W.start <= 0.3, `${pct(grow * 365 / W.start * 100)}`);
check("已知世界（決定 0117）：一次性擴充 ≥ 0；成長 ＝ max(growBase, 池子 × GDP 年增率)，年增率照 content/world/economy.json（沒有或負的就是 growBase）；成長只進已知世界，NPC、玩家的錢不跟池子大小走", W.expand >= 0 && W.growBase > 0 && (!W.growYoy || W.growBase >= 1), `擴充 ${fmt(W.expand || 0)}；growYoy ${!!W.growYoy}；下限 ${fmt(W.growBase)}／天`);
check("館方投資：持股成本上限 ≤ 超過部分的 50%；每天投 ≤ 10%", C.invest.holdCapPct <= 50 && C.invest.dailyPct <= 10, `holdCap ${C.invest.holdCapPct}%、daily ${C.invest.dailyPct}%`);
check("館方投資：保留金 ≥ 莊家借款的準備金（不動到重開的底）", C.invest.reserve >= C.houseLoan.reserve, `${fmt(C.invest.reserve)} ≥ ${fmt(C.houseLoan.reserve)}`);
check("借款額度上限 ≤ 莊家壹開始的錢（壹個人借光不會讓莊家破產）", C.loan.capMax <= C.houseStart, `capMax ${fmt(C.loan.capMax)}、莊家 ${fmt(C.houseStart)}`);
{ // 拚經濟小遊戲「追加預算」（決定 0200）：期望值用算的，不跑模擬
  const K = C.econCard, E = C.econ;
  if (K && K.on) {
    // 卡的特殊規則（perk）照最有利的情況算：中卡跟風 +crowdMax、穩卡追加爆掉有保底、險卡最後壹關倍數 topMult、成功率 +topOdds
    const ev = (t, stop) => { const b = t.perk === "crowd" ? t.crowdMax : 0, fl = t.perk === "floor" ? Math.floor(t.a1 * t.mult * t.floorPct / 100) : 0; let p = t.p1 / 100, a = t.a1, extra = 0; for (let k = 2; k <= stop; k++) { const q = Math.max(5, Math.min(95, t.q[k - 2] + b + (t.perk === "top" && k === K.stages ? +t.topOdds || 0 : 0))) / 100; if (k >= 3) extra += p * (1 - q) * fl; p *= q; a = Math.min(K.runCap, Math.floor(a * (t.perk === "top" && k === K.stages ? t.topMult : t.mult))); } return p * a + extra; };
    const best = K.tiers.map(t => Math.max(...Array.from({ length: K.stages }, (_, i) => ev(t, i + 1))));
    const oldEv = (() => { let s = 0; for (let r = E.winAbove + 1; r <= E.rMax; r++) s += r * E.winPer; return s / (E.rMax + 1); })();
    check("拚經濟卡：每張卡最好的收法，期望撥款 ≤ 舊簡單版的 1.25 倍（不變成灌博物館資金的捷徑）", best.every(b => b <= oldEv * 1.25), `最好 ${best.map(fmt).join("、")}；舊的 ${fmt(oldEv)}`);
    check("拚經濟卡：拚到底不划算（最後壹關收的期望 < 最好的收法）", K.tiers.every((t, i) => ev(t, K.stages) < best[i]), K.tiers.map(t => fmt(ev(t, K.stages))).join("、"));
    check("拚經濟卡：險卡「翻身」到第 4 關時再追加壹次是賺的（成功率 × 倍數 > 1；12-18 審查：只拉倍數時是裝飾）", K.tiers.filter(t => t.perk === "top").every(t => (t.q[K.stages - 2] + (+t.topOdds || 0)) * t.topMult > 100), K.tiers.filter(t => t.perk === "top").map(t => `${t.q[K.stages - 2] + (+t.topOdds || 0)}% × ${t.topMult}`).join("、"));
    { // 12-18 拚經濟接上外面的世界經濟（翊文：「這是拚經濟的重點」「防套利少壹點」）：只擋明顯的漏洞
      // 1 壹個人壹天推得動的（往上只算 1/push.full，往下要 downPeople 人）讓集團股動的 < 買賣壹趟的成本：自己推、自己先買，不會穩賺
      // 2 全館壹起推的可以比成本大（要大家都拚，而且集團股 23:30 收盤、拚經濟到 05:00，收盤時結果還沒定）；景氣和拚經濟都推到頂最多 ≤ 70%，不會壹直衝
      // 3 畫價壹天最多動的 < 賣回少拿的
      const Mk = C.worldDoc.market.econ, Gs = C.gstock, fee = (C.stock.feeOut && C.stock.feeOut.grp != null ? C.stock.feeOut.grp : C.stock.feePct), hc = Gs.healthW * Math.max(...Object.values(C.worldDoc.sectorCoef || {}).map(x => Math.abs(+x) || 0), 0), dayF = p => ((1 + Gs.marketW * p) * (1 + hc * p) * (1 + Mk.grpW * p) - 1) * 100, day = dayF(K.push.max), one = dayF(K.push.max / K.push.full), /* 健康值那項取最大的行業係數（科技）；12-18 晚補：原本漏算，壹個人其實是 1.8% 不是 1.33% */ cost = 2 * Gs.half * 100 + 2 * fee, art = Mk.artPct * K.push.max, top = dayF(1);
      check("拚經濟推外面：壹個人壹天推得動的集團股 < 買賣壹趟的成本；景氣和拚經濟都推到頂最多 ≤ 70%；畫價壹天最多 < 賣回少拿的", one < cost && top <= 70 && art < 100 - N.art.sellPct && K.push.downPeople >= 2, `壹個人 ${one.toFixed(2)}%、全館 ${day.toFixed(2)}%、成本 ${cost.toFixed(2)}%、累積最多 ${top.toFixed(0)}%；畫價壹天 ${art.toFixed(1)}%、賣回少拿 ${100 - N.art.sellPct}%`);
    }
    { // 12-18 博物館資金回補（決定 0202）：莊家滿了先補回博物館資金，補到 refillTo；低於 tightAt 撥款照剩多少打折。tightAt 要低於 refillTo（不然補滿了還在打折），freezeKeep 是打折的底
      const B = C.bankSplit || {}, E = C.econ;
      check("博物館資金回補：refillPct 0～100；tightAt < refillTo ≤ 起始的兩倍；打折的底 freezeKeep 1～100", B.refillPct >= 0 && B.refillPct <= 100 && E.tightAt > 0 && E.tightAt < B.refillTo && B.refillTo <= 2 * E.budgetStart && E.freezeKeep >= 1 && E.freezeKeep <= 100, `refillPct ${B.refillPct}%、tightAt ${E.tightAt}、refillTo ${B.refillTo}、freezeKeep ${E.freezeKeep}%`);
    }
    { // 12-20（決定 0205）：對世界的效果 ＝ 收手算全部、爆掉算爆掉前那筆的 bustWorld%。以前爆掉算 0，拚得越多反而把市場往下推
      const wv = (t, stop) => { let p = t.p1 / 100, a = t.a1, s = 0; for (let k = 2; k <= stop; k++) { const q = Math.max(5, Math.min(95, t.q[k - 2] + (t.perk === "top" && k === K.stages ? +t.topOdds || 0 : 0))) / 100; s += p * (1 - q) * a * (+K.bustWorld || 0) / 100; p *= q; a = Math.min(K.runCap, Math.floor(a * (t.perk === "top" && k === K.stages ? t.topMult : t.mult))); } return p * a + s; };
      const w1 = K.tiers.map(t => wv(t, 1)), w2 = K.tiers.map(t => wv(t, 2)), w5 = K.tiers.map(t => wv(t, K.stages)), avg = x => x.reduce((s, v) => s + v, 0) / x.length, mid = K.push.mid;
      check("拚經濟卡：有追加的，平均對世界的效果比第壹關就收多，而且平均不會把市場往下推（> push.mid）；第壹關就收平均也不往下推", K.tiers.every((t, i) => w2[i] > w1[i] && w5[i] > w1[i] && w2[i] > mid && w5[i] > mid) && avg(w1) >= mid, `第 1 關 ${w1.map(fmt).join("、")}；第 2 關 ${w2.map(fmt).join("、")}；拚到底 ${w5.map(fmt).join("、")}；中間 ${fmt(mid)}`);
    }
    check("拚經濟卡：每關成功率 ≤ 95%、單次撥款上限 ≤ 博物館資金起始的 5%", K.tiers.every(t => t.p1 <= 95 && t.q.length >= K.stages - 1 && t.q.every(q => q <= 95)) && K.runCap <= E.budgetStart * 0.05, `runCap ${fmt(K.runCap)}`);
    check("拚經濟卡：失敗沉到海底的上限跟舊的壹樣（油水壹天最多不變）", K.sinkR <= E.winAbove, `sinkR ${K.sinkR}、舊的失敗最多 r=${E.winAbove}`);
    check("拚經濟卡：推市場景氣壹天最多 ≤ 0.1、壹週好壞推共同因子 ≤ 0.05、往下推至少 3 人", K.push.max <= 0.1 && K.week.cPush <= 0.05 && K.push.downPeople >= 3 && K.week.good > K.week.bad, `push ${K.push.max}、cPush ${K.week.cPush}、downPeople ${K.push.downPeople}`);
  }
}
const grants = (C.grants || []).reduce((s, g) => s + g.amt, 0);
{ // 文化部館債分期：單靠現金撐得住嗎？撐不住的部分由博物館資金墊（墊到保留金為止），再不夠要靠莊家的收入
  const days = C.houseLoan.cultureDue ? Math.max(1, Math.round((Date.parse(C.houseLoan.cultureDue) - Date.parse("2026-11-13")) / 86400000)) : 1, owed = grants * Math.pow(1 + C.houseLoan.cultureInterestPct / 100, days / 2) , cash = C.houseStart + grants, padRoom = Math.max(0, C.budgetStart !== undefined ? C.budgetStart : C.econ.budgetStart) - C.invest.budgetKeep;
  const needIncome = Math.max(0, owed - C.houseStart - padRoom) / days;
  check("文化部館債：每天分期 ≤ 博物館資金起始的 20%（壹天墊得起）", !C.houseLoan.cultureDue || grants === 0 || owed / days <= C.econ.budgetStart * 0.2, `${days} 天，平均每天約 ${fmt(owed / days)}；博物館資金起始 ${fmt(C.econ.budgetStart)}`);
  check("文化部館債：墊付保留金（cultureKeep）≥ 館方投資的博物館資金保留金；到期日有展延壹次（不再設第二個到期日）", C.houseLoan.cultureKeep >= C.invest.budgetKeep && C.houseLoan.cultureExtDays > 0 && C.houseLoan.cultureExtDays <= 60, "保留 " + fmt(C.houseLoan.cultureKeep) + "、展延 " + C.houseLoan.cultureExtDays + " 天");
  check("文化部館債：現金加博物館資金可墊的部分（保留 " + fmt(C.invest.budgetKeep) + "）夠還；不夠的要靠莊家收入", needIncome === 0, `${days} 天；莊家現金 ${fmt(C.houseStart)}＋博物館資金可墊 ${fmt(padRoom)} 不夠時，莊家每天至少要賺 ${fmt(needIncome)}（最壞情況：館債全額、莊家沒有別的收入；實際看日報的莊家現金）`, "warn");
}

// 小模擬（固定種子，幾秒）：預告活動預先進場、NPC 來館花錢的總量
(function sims() {
  const add = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
  const pois = (r, l) => { const L = Math.exp(-l); let k = 0, p = 1; do { k++; p *= r(); } while (p > L); return k - 1; };
  let sum = 0; const Q = !!process.env.ECON_CHECK_QUICK, M = Q ? 300 : 1500, D =  "2026-11-12";
  for (let i = 1; i <= M; i++) {
    const h = G.casHouseFix(G.casHouseNew(), "2026-11-01").house, H = G.casInHouseFix(h);
    let s = (i * 2654435761) >>> 0; const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    for (let d = 12; d >= 1; d--) { H.use[add(D, -d)] = { food: pois(r, 10) }; G.casInNpcFor(H, add(D, -d), "h" + i, {}, {}); } // 前幾天的 NPC 也用真的算法（含保底），不然活動那天的人數對不上平均
    H.use[D] = { food: pois(r, 10) };
    G.casInNpcFor(H, D, "c" + i, {}, { fest: { [D]: [{ store: "food", name: "x" }] } });
    sum += G.casInJump(H, "food", add(D, 1), 0, "c" + i).m;
  }
  const mean = sum / M * 100;
  check("模擬：預告活動隔天的平均跳空（館友 10 位／店）＜ 來回成本", mean < round, `${pct(mean)}（${M} 次）；來回成本 ${pct(round)}`);
  const list = fs.readdirSync(__dirname + "/../../content/npc").filter(f => f.endsWith(".json")).map(f => JSON.parse(fs.readFileSync(__dirname + "/../../content/npc/" + f, "utf8")));
  const h = G.casHouseFix(G.casHouseNew(), "2026-11-16").house; let tot = 0; const days = 120;
  for (let i = 0; i < days; i++) tot += G.casNpcSpend(h, add("2026-11-16", i), "n" + i, list, null).total;
  { // 展廳有人嗎（翊文 11-14：延長停留＋多加 NPC；目標展廳平均 ≥ 2 位、0 人的時間 < 20%）；用現在 content/npc 的名單，每 10 分鐘看壹次
    let hs = 0, hz = 0, n = 0; const DAYS = Q ? 12 : 40;
    for (let d = 0; d < DAYS; d++) { const v = G.npcVisitsToday(add("2026-11-16", d), "p" + d, list, null); for (let m = 0; m < 1110; m += 10) { const k = v.filter(x => x.place === "hall" && x.start <= m && m < x.end).length; hs += k; if (!k) hz++; n++; } }
    const CR = C.npcSpend.crowd; let cs = 0, cn = 0, cz = 0; for (let d = 0; d < DAYS; d++) { const day = add("2026-11-16", d), v = G.npcVisitsToday(day, "p" + d, list, null), g = G.crowdVisitsToday(day, "p" + d); for (let m = 0; m < 1110; m += 10) { const k = v.filter(x => x.place === "hall" && x.start <= m && m < x.end).length + g.filter(x => x.start <= m && m < x.end).reduce((a, x) => a + x.n, 0); cs += k; if (!k) cz++; cn++; } }
    check("模擬：含散客，展廳平均 ≥ 2 位、0 人的時間 < 20%", cs / cn >= 2 && cz / cn < 0.2, `平均 ${(cs / cn).toFixed(2)} 位；0 人 ${pct(cz / cn * 100)}`);
    check("散客門票：壹天上限 ≤ 已知世界每天成長的 25%（決定 0102）", CR.dayCap <= grow * 0.25, `${fmt(CR.dayCap)} ≤ ${fmt(grow * 0.25)}`);
    check("模擬：展廳平均 ≥ 2 位、0 人的時間 < 20%（只算有名字的 NPC）", hs / n >= 2 && hz / n < 0.2, `平均 ${(hs / n).toFixed(2)} 位；0 人 ${pct(hz / n * 100)}`);
  }
  check("模擬：NPC 來館花錢的平均每天 ≤ 全館上限，且 ≤ 已知世界每天成長的 20%", tot / days <= npcDay && tot / days <= grow * 0.2, `平均每天 ${fmt(tot / days)}；上限 ${fmt(npcDay)}；成長 ${fmt(grow)}`);
})();
}

// ---------- 帳面 ----------
function econCrc(s) { let c = 7; for (let i = 0; i < s.length; i++) c = (Math.imul(c, 31) + s.charCodeAt(i)) >>> 0; return c.toString(16).padStart(8, "0"); }
function readLedger(file) {
  const text = fs.readFileSync(file, "utf8");
  // 固定動作 econ-status 的輸出（整份 log 存成檔也行）：ECON_B64 H|R 第幾份/共幾份 base64（GitHub 的 log 每行前面有時間，所以不從行首比）；舊的 ECON_*_JSON 兩行也讀
  const parts = { H: [], R: [] }, hx = { H: [], R: [] };
  for (const m of text.matchAll(/ECON_HEX ([HR]) (\d+)\/(\d+) (\d+) ([0-9a-f]{8}) ([0-9a-f*]*)/g)) hx[m[1]][+m[2] - 1] = { n: +m[3], len: +m[4], crc: m[5], s: m[6] };
  const decHex = k => {
    const a = hx[k]; if (!a.length) return undefined;
    const name = k === "H" ? "莊家" : "日報", n = a[0].n, got = Array.from({ length: n }, (_, i) => a[i]);
    if (got.some(x => !x)) throw new Error("econ-status 的輸出（" + name + "）少了幾行（共 " + n + " 行，只有 " + got.filter(Boolean).length + " 行）：log 被截斷了？");
    const hex = got.map(x => x.s).join("");
    if (hex.includes("*")) throw new Error("econ-status 的輸出（" + name + "）有 *** ：GitHub 把某段遮掉了（有祕密的值剛好出現在輸出裡），請回報這壹次的 run");
    if (hex.length !== a[0].len || econCrc(hex) !== a[0].crc) throw new Error("econ-status 的輸出（" + name + "）長度或檢查碼對不上：被改過或截斷");
    return JSON.parse(Buffer.from(hex, "hex").toString("utf8"));
  };
  const hexH = decHex("H"), hexR = decHex("R");
  if (hexH !== undefined || hexR !== undefined) {
    const house = hexH || null, rep = hexR || null;
    return house ? Object.assign({}, house, { day: house.day, __gap: rep ? rep.gap : null, __repDay: rep ? rep.day : null, __repWorld: rep && rep.house ? rep.house.world : null, __fix: rep ? rep.openingFix : null }) : (rep ? Object.assign({}, rep.house, { day: rep.day, __gap: rep.gap, __repDay: rep.day, __repWorld: rep.house ? rep.house.world : null }) : null);
  }
  for (const m of text.matchAll(/ECON_B64 ([HR]) (\d+)\/(\d+) ([A-Za-z0-9+/=]+)/g)) parts[m[1]][+m[2] - 1] = { n: +m[3], s: m[4] };
  const dec = k => { const a = parts[k]; if (!a.length) return undefined; if (a.length < a[0].n || Array.from({ length: a[0].n }, (_, i) => a[i]).some(x => !x)) throw new Error("econ-status 的輸出 " + (k === "H" ? "莊家" : "日報") + " 少了幾行（共 " + a[0].n + " 行，只有 " + a.filter(Boolean).length + " 行）：log 被截斷了？"); return JSON.parse(Buffer.from(a.map(x => x.s).join(""), "base64").toString("utf8")); };
  const b64h = dec("H"), b64r = dec("R");
  if (b64h !== undefined || b64r !== undefined) {
    const house = b64h || null, rep = b64r || null;
    return house ? Object.assign({}, house, { day: house.day, __gap: rep ? rep.gap : null, __repDay: rep ? rep.day : null }) : (rep ? Object.assign({}, rep.house, { day: rep.day, __gap: rep.gap, __repDay: rep.day }) : null);
  }
  const hm = /ECON_HOUSE_JSON (.*)$/m.exec(text), rm = /ECON_REPORT_JSON (.*)$/m.exec(text);
  if (hm || rm) {
    const house = hm ? JSON.parse(hm[1]) : null, rep = rm && rm[1] !== "null" ? JSON.parse(rm[1]) : null;
    return house ? Object.assign({}, house, { day: house.day, __gap: rep ? rep.gap : null, __repDay: rep ? rep.day : null }) : (rep ? Object.assign({}, rep.house, { day: rep.day, __gap: rep.gap, __repDay: rep.day }) : null);
  }
  return JSON.parse(text);
}
function ledger(file) {
  const raw = readLedger(file);
  const doc = raw && raw.data && typeof raw.data === "string" ? JSON.parse(raw.data) : raw;
  const isReport = doc && doc.snap;
  const h = isReport ? Object.assign({}, doc.snap.house, { led: { world: doc.snap.house.wflow || {}, ext: doc.snap.house.xflow || {} }, npcs: doc.snap.house.npcs, inv: doc.snap.house.inv, debt: doc.snap.house.debt, cul: doc.snap.house.cul, cultureLate: doc.snap.house.culLate }) : doc;
  const out = [], bad = [];
  const flag = (cond, msg) => { if (cond) bad.push(msg); };
  out.push(`莊家 ${fmt(h.bankroll)}　博物館資金 ${fmt(h.budget)}　修繕基金 ${fmt(h.museum)}　政府帳 ${fmt(h.gov)}　海底 ${fmt(h.sea)}　已知世界 ${h.world == null ? "（還沒有帳）" : fmt(h.world)}　海外 ${h.ext == null ? "（還沒搬出）" : fmt(h.ext)}`);
  if (isReport) out.push(`日報 ${doc.day}　對帳差 ${fmt(doc.gap)}（0 才對）`);
  const D = h.debt || {};
  if (h.wu && h.wu.r) { const r = h.wu.r, adj = h.wu.adj || {}, w = Math.floor(+h.world || 0); let s = 0; Object.keys(r).filter(k => k !== "pub").forEach(k => { s += Math.floor(w * +r[k]) + (Math.floor(+adj[k]) || 0); }); const pub = w - s; out.push(`已知世界的帳上分類：公共 ${fmt(pub)}、文化部 ${fmt(Math.floor(w * (+r["u-culture"] || 0)) + (Math.floor(+adj["u-culture"]) || 0))}　（總和一定等於已知世界；公共要 ≥ 0）`); flag(pub < 0, `公共（已知世界扣掉各單位）是負的 ${fmt(pub)}：有單位被指名多扣了`); }
  out.push(`莊家欠：博物館資金 ${fmt(D.budget)}、文化部館債 ${fmt(D.culture)}、已知世界 ${fmt(D.world)}　借出去沒收回 ${fmt(h.loansOut)}`);
  if (!isReport && doc.__gap != null) { out.push(`最新日報 ${doc.__repDay}　對帳差 ${fmt(doc.__gap)}（0 才對）`); const known = doc.__repWorld != null && doc.__gap === -(doc.__repWorld - W.start); // 11-14 已知世界上線那天快照多算了池子當天進出（casBookOpeningNext 在下壹份日報校正）
    if (known) out.push(`  （這是已知的過渡期假差額：等於 −(已知世界 ${fmt(doc.__repWorld)} − 起始 ${fmt(W.start)})，下壹份日報會校正，不是錢不見）`); else flag(doc.__gap !== 0, `對帳差不是 0：${fmt(doc.__gap)}（有壹條動籌碼的路沒記到帳上）`); }
  if (isReport) flag(doc.gap !== 0, `對帳差不是 0：${fmt(doc.gap)}（有壹條動籌碼的路沒記到帳上）`);
  flag(h.bankroll < 0, "莊家破產中（< 0）");
  if (h.world != null) flag(h.world < Math.floor(W.start * W.lowPct / 100), `已知世界資金吃緊：${fmt(h.world)} ＜ 起始的 ${W.lowPct}%`);
  if (D.culture > 0) {
    const due = (h.cul && h.cul.due) || C.houseLoan.cultureDue, day = (doc.day || h.day || null), left = day && due ? Math.max(1, Math.round((Date.parse(due) - Date.parse(day)) / 86400000) + 1) : null;
    if (left) { const need = Math.ceil(D.culture / left); out.push(`文化部館債：剩 ${fmt(D.culture)}，${left} 天後到期（${due}），平均每天要還 ${fmt(need)}`); flag(h.bankroll < D.culture && h.budget < D.culture - h.bankroll, "莊家現金加博物館資金都不夠還文化部館債"); flag(h.bankroll < need, `莊家現金 ${fmt(h.bankroll)} 小於今天這期 ${fmt(need)}（要博物館資金墊）`); }
    flag(h.cultureLate > 0, `文化部館債逾期累計 ${fmt(h.cultureLate)}`);
  }
  if (h.npcs && h.npcs.total != null) { out.push(`NPC 昨天帶進館 ${fmt(h.npcs.total)}（門票 ${fmt(h.npcs.ticket)}、店裡 ${fmt(h.npcs.shop)}、${h.npcs.people} 位）`); flag(h.npcs.total > npcDay, `NPC 帶進館 ${fmt(h.npcs.total)} 超過上限 ${fmt(npcDay)}`); }
  const inv = h.inv && (h.inv.sum || null);
  if (inv) { out.push(`館方投資：持有 ${(inv.hold || []).map(x => x.name + " " + fmt(x.n)).join("、") || "（沒有）"}　累計賺賠 ${fmt(inv.pnl)}`); flag(h.world != null && inv.pnl < -Math.floor(C.invest.reserve * 0.3), `館方投資累計虧 ${fmt(-inv.pnl)}`); }
  const wl = (h.led && h.led.world) || {};
  const srcs = Object.entries(wl).filter(([, v]) => v).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  if (srcs.length) { out.push("已知世界的來源（正＝進已知世界）："); srcs.forEach(([k, v]) => out.push(`    ${k}　${fmt(v)}`)); if (h.world != null) srcs.forEach(([k, v]) => flag(Math.abs(v) > h.world * 0.25 && !isReport, `來源 ${k} 的累計 ${fmt(v)} 超過池子的 25%`)); }
  const xl = (h.led && h.led.ext) || {}, xs = Object.entries(xl).filter(([, v]) => v).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  if (xs.length) { out.push("海外的來源（正＝進海外；extSplit 是上線那次從已知世界搬出來的）："); xs.forEach(([k, v]) => out.push(`    ${k}　${fmt(v)}`)); }
  return { out, bad };
}

// 帳面模式：回傳 { status, stdout }（讀不起來會丟錯，由呼叫的人處理）。測試直接呼叫它，不用每次都開子行程重載 shared（11-20 加速）
function ledgerCli(f) {
  const r = ledger(f), out = ["== 經濟帳面摘要 =="];
  r.out.forEach(l => out.push(l));
  out.push(r.bad.length ? "\n異常：" : "\n沒有異常。"); r.bad.forEach(m => out.push("  ✗ " + m));
  return { status: r.bad.length ? 1 : 0, stdout: out.join("\n") + "\n" };
}
module.exports = { ledgerCli, copyRules, fxRules, fxaQuietRules, npcArtRules, npcFiles };
const i = process.argv.indexOf("--ledger");
if (require.main !== module) { /* 被測試 require：只給 ledgerCli，不跑規則 */ }
else if (i >= 0) {
  const f = process.argv[i + 1];
  if (!f || !fs.existsSync(f)) { console.error("用法：node tools/check/econ_check.cjs --ledger 檔案.json"); process.exit(2); }
  const o = ledgerCli(f);
  process.stdout.write(o.stdout);
  process.exit(o.status);
} else main();
function main() {
runRules();
let failN = 0, warnN = 0;
console.log("== 經濟規則自我檢查（NUM）==");
for (const r of rows) {
  const mark = r.ok ? "✓" : r.level === "warn" ? "！" : "✗";
  console.log(`${mark} ${r.name}\n    ${r.detail}`);
  if (!r.ok) { if (r.level === "warn") warnN++; else failN++; }
}
console.log(`\n${rows.length} 項：${rows.length - failN - warnN} 過、${warnN} 警告、${failN} 沒過`);
process.exit(failN ? 1 : 0);
}
