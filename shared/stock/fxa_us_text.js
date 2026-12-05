// 美股改用美金的字（決定 0177）。草稿，Yuga 可以改。共用的錯誤訊息在 fxa_text.js 的 CAS_FXA。
export const CAS_FXA_US = {
  buyShort: "{name}：換到的美金不夠買，這張單取消，籌碼退回。",
  buyDone: "買進「{name}」{n} 股，每股 {px}，用了 {chips} 籌碼（手續費在內），剩下的 {back} 籌碼退回。",
  divPay: "「{name}」除息：你除息前持有的 {n} 股，每股配 {each}，共 {got}，扣股利所得稅 {tax}，實拿 {net} 進美金帳戶。",
  divAcct: "「{name}」除息：帳戶除息前持有的 {n} 股，每股配 {each}，共 {got}，扣股利所得稅 {tax}，實拿 {net}，大約壹到兩分鐘換回籌碼。",
  pegSplit: "「{name}」改成照真實股價的比例：你的 {from} 股換成 {to} 股，市值不變，零頭 {rem} 進美金帳戶；這支的掛單已經取消，鎖住的錢退回。",
  migStart: "美股改用美金計價了：價格換成美元，股數不變。",
  migOrder: "「{name}」改用美金計價：掛著的單取消了，鎖住的籌碼退回。",
  keptUsd: "換回籌碼沒排成，賣到的美金留在美金帳戶。",
  notEnough: "你這支能賣的只值約 {v}，賣不到這麼多。",
  dust: "{name} 不到 0.01 美元的零頭（{n} 股）清掉了，沒有拿回錢。",
  levQueued: "「{name}」用籌碼付保證金：大約壹到兩分鐘後換匯開倉。",
  levDropped: "「{name}」沒等到匯率就收盤或停盤了，這張槓桿單取消，籌碼退回。",
  levShort: "「{name}」換到的美金不夠開這張槓桿單，籌碼退回。",
};
