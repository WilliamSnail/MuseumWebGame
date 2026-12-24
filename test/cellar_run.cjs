// 測試和模擬共用：把隊伍擺進某壹層的房間，讓 cellarResolve、cellarApply、cellarAdvance 有地方走。
// 遊戲裡只有劇情的房間（story/core.js）和試煉（core/shop.js）會自己擺；整層壹間壹間走的是舊的地下，12-22 起走不到。
exports.startCellar = (G, P, floor, keys) => { const can = G.canStartCellar(P, floor, keys); if (can.ok) P.cellar.run = { floor, idx: 0, team: keys.slice(), used: {}, log: [] }; return can; };
