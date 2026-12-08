// 外資帳戶的字（決定 0177）。給畫面的欄位和動作在 docs/規劃/經濟/外資帳戶規劃.md 第十一節。
// 四種錢：TWD 就是籌碼。dp 是畫面和動作用的小數位（伺服器裡面用最小單位的整數記：美分、日圓、歐分）。
// sym 是畫面金額前面的記號（翊文 12-05：「用每個國家的幣值單位記號」），籌碼不加；unit 留給句子裡用。
export const CAS_FXA_CURS = [
  { id: "TWD", name: "台幣", unit: "籌碼", sym: "", dp: 0 },
  { id: "USD", name: "美金", unit: "美元", sym: "$", dp: 2 },
  { id: "JPY", name: "日圓", unit: "日圓", sym: "¥", dp: 0 },
  { id: "EUR", name: "歐元", unit: "歐元", sym: "€", dp: 2 },
];
// 六組匯率：rate ＝ 壹個 base 值多少 quote
export const CAS_FXA_PAIRS = [["USD", "TWD"], ["JPY", "TWD"], ["EUR", "TWD"], ["USD", "JPY"], ["EUR", "USD"], ["EUR", "JPY"]];
export const CAS_FXA = {
  off: "外資帳戶還沒開放。",
  bad: "看不懂要換什麼。",
  same: "兩邊是同壹種錢。",
  halt: "外匯現在休市（週六、週日休息）。",
  stale: "這幾分鐘匯率沒有更新，先暫停換匯；用籌碼買美股也要先換匯，等匯率更新再試。", // 超過 NUM.casino.fx.staleMin 分鐘才會看到（12-07；原本單壹分鐘就擋，字也只講換匯，買股票的人看不懂）
  owe: "欠錢的時候不能換外幣。",
  min: "壹次最少換值 {n} 籌碼的量。",
  poorTwd: "籌碼不夠，最多 {n}。",
  poorFx: "{cur}不夠，最多 {n}。",
  cap: "外幣持有上限值 {limit} 籌碼，現在還能換進 {left}。",
  rateBad: "掛單的匯率看不懂。",
  rateSide: "掛單的匯率要比現在的划算（等到了才換）；要現在換就直接換。",
  daysBad: "掛單有效天數要在 1 到 {n} 天之間。",
  none: "找不到這筆。",
  queued: "換匯排好了，用下壹分鐘的匯率成交。",
  queuedQuiet: "換匯排好了。匯率現在沒有新報價：下壹分鐘還是沒有，就照最後的匯率成交，價差 {pct}%。", // 決定 0188
  quietNote: "匯率現在沒有新報價：下壹分鐘還是沒有，就照最後的匯率換，價差 {pct}%。",
  quietSoon: "匯率這幾分鐘沒有新報價：超過 {min} 分鐘還是沒有，就照最後的匯率換，價差 {pct}%。",
  quietFill: "這壹筆換匯沒等到新報價：照最後的匯率成交，價差 {pct}%。",
  quietHint: "匯率現在沒有新報價：照最後的匯率換，價差 {pct}%（平常 {norm}%）。",
  swapDone: "{paid} {from}換成 {got} {to}。",
  orderOk: "掛好了，有效到 {exp}。",
  orderCancel: "掛單會在下壹分鐘取消（這壹分鐘碰到的照樣成交），沒有收費。",
  orderFill: "換匯掛單成交了：{paid} {from}換成 {got} {to}。",
  orderExp: "換匯掛單到期沒成交，取消了，沒有收費。",
  payBad: "要選用美金付還是用籌碼付。",
  buyQueued: "{name}：用籌碼付，大約壹到兩分鐘後換匯成交。",
  buyDropped: "{name}：沒等到匯率就收盤或停盤了，這張單取消，籌碼退回。",
  sellBackQueued: "賣到的美金排進換匯了，大約壹到兩分鐘換回籌碼。",
  sellDropped: "{name}：沒換到匯率，賣到的美金留在外資帳戶。",
  buyOwe: "{name}：欠錢的時候不能換外幣，這張單取消，籌碼退回。",
  fillOwe: "換匯沒成交：欠錢的時候不能換外幣，籌碼退回。",
  liquidated: "欠款要還：{paid} {cur}照現在的匯率換回 {got} 籌碼。",
  lockBack: "欠款要還：排著的換匯退回 {n} 籌碼。",
};
export const CAS_FXA_UI = {
  tab: "外資帳戶", spot: "現貨", lev: "槓桿",
  spotNote: "1 倍、沒有過夜費，大約壹到兩分鐘成交。",
  swap: "換匯", order: "掛單", queue: "等成交", hist: "換匯紀錄",
  total: "外幣合計（約合籌碼）", cap: "還能換進", gain: "已實現匯兌賺賠",
  payUsd: "用美金付", payTwd: "用籌碼付", sellBack: "賣了換回籌碼",
  backSell: "賣到的美金", backClose: "平倉拿回的美金", backOn: "換回籌碼", backOnSub: "約壹到兩分鐘", backOff: "留美金", backOffSub: "放在外資帳戶",
  backOnNote: "拿到美金後馬上排隊換回籌碼（收壹次匯差），大約壹到兩分鐘。", backOffNote: "拿到的美金留在外資帳戶，籌碼不會增加。要用的時候到「外匯」的「現貨」換回來。",
  approx: "約 {n} 籌碼",
  // 股票槓桿平倉的確認框（12-08；台股、館內股、美股共用，最後壹行只有美金部位有）
  closeTitle: "確認平倉", closeOk: "確認", closeStock: "股票", closePos: "部位", closePx: "進場 → 現價", closePnl: "現在的賺賠（約）", closeAt: "成交價", closeAtV: "按確認當時的價",
  closeGet: "實際拿回", closeGetV: "保證金加賺賠，再扣費用", closeBack: "拿回的美金", closeBackOn: "換回籌碼（約壹到兩分鐘）", closeBackOff: "留在外資帳戶，籌碼不會增加",
  hintHave: "外資帳戶有", hintMany: "{n} 種外幣", hintWorth: "約", hintGo: "去看 ›", // 外匯頁最上面那壹行（12-08）
  levUsd: "美股槓桿用美金：保證金從美金付，賺賠進美金。",
  levCopy: "帶單帳戶、跟單帳戶裡的美股槓桿還是用籌碼。",
  levOld: "改制前開的單，用籌碼算到平掉。",
};
