// 模擬共用的載入處：伺服器祕密在這裡設好。沒設到的話價和景氣都不會動，模擬會安靜地空跑，所以直接丟錯。
const L = require("../../load_shared.cjs");
function ready(G) {
  if (typeof G.casInSecret === "function") G.casInSecret("模擬用的祕密");
  if (!(typeof G.casInSecretOk === "function" && G.casInSecretOk())) throw new Error("模擬沒有設到祕密：價和景氣不會動，等於空跑");
  return G;
}
module.exports = { ...L, load: extra => ready(L.load(extra)), ready };
