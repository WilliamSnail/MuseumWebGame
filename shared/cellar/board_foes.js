// 地下重造（決定 0207）：十五隻怪物在小地圖上怎麼動。純資料；名字、招式的字沿用 cellar/text.js 的 FOE_TEXT，心情沿用 config.js 的 CELLAR_FOES。
// hp：三種難度（hard 1～3）的不安；big：大的，只有力氣大的撞得動；mv：每回合走幾格；paper：怕水（掉進水裡會泡軟）
// hits：會用的招（k 種類、n 打掉幾格體力、san 扣幾點理智、w 多常用）
//   pounce 撲旁邊壹格　topple 倒向三格內的人，旁邊也會砸到　line 往壹個方向連三格　ring 自己周圍壹圈　stare 盯住四格內的壹個人（只扣理智）　spawn 多壹個小的　heal 自己變得更不安
// trait：跟舊的個性同壹套名字，意思改成地圖上看得到的
//   shell 看懂以前，推只有壹半　thick 每回合第壹下推少 n　grow 每 every 回合多壹個小的（沒有 minion 就是更不安 n）　steal 每 every 回合拿走壹個人還沒用的招
//   mark 每 every 回合記壹個人，兩回合後扣 san 理智，安撫牠就塗掉　veil 看懂以前，看得到打哪裡、看不到多重　blur 前 n 回合看不到牠要打哪裡　slippery 要靠近兩格內才看得懂　stubborn 說話比較難 mod
export const BD_FOES = {
  f1a: { hp: [9, 12, 16], mv: 3, paper: true, hits: [{ k: "pounce", n: 1, w: 1 }], trait: { kind: "shell" } },
  f1b: { hp: [23, 30, 38], mv: 2, hits: [{ k: "stare", san: 1, w: 2 }, { k: "pounce", n: 1, w: 1 }], trait: { kind: "steal", every: 2 } },
  f1g: { hp: [20, 24, 28], mv: 2, big: true, paper: true, minion: "f1a", hits: [{ k: "topple", n: 2, w: 1 }], trait: { kind: "grow", every: 3 } },
  f2a: { hp: [23, 30, 38], mv: 3, hits: [{ k: "pounce", n: 1, w: 2 }, { k: "stare", san: 1, w: 1 }], trait: { kind: "veil" } },
  f2b: { hp: [14, 18, 23], mv: 2, hits: [{ k: "line", n: 1, w: 1 }], trait: { kind: "slippery" } },
  f2g: { hp: [30, 36, 42], mv: 1, big: true, hits: [{ k: "line", n: 2, w: 1 }, { k: "stare", san: 2, w: 1 }], trait: { kind: "thick", n: 1 } },
  f3a: { hp: [21, 27, 33], mv: 3, paper: true, hits: [{ k: "pounce", n: 2, w: 1 }, { k: "stare", san: 1, w: 1 }], trait: { kind: "stubborn", mod: 20 } },
  f3b: { hp: [30, 38, 49], mv: 1, paper: true, hits: [{ k: "line", n: 1, w: 1 }], trait: { kind: "grow", every: 2, n: 2 } },
  f3g: { hp: [22, 27, 32], mv: 3, big: true, paper: true, hits: [{ k: "line", n: 3, w: 1 }, { k: "ring", n: 2, w: 1 }], trait: { kind: "thick", n: 1 } },
  f4a: { hp: [30, 38, 46], mv: 3, hits: [{ k: "pounce", n: 2, w: 1 }], trait: { kind: "slippery" } },
  f4b: { hp: [18, 25, 32], mv: 3, hits: [{ k: "ring", n: 1, w: 1 }], trait: { kind: "grow", every: 2, n: 2 } },
  f4g: { hp: [36, 44, 51], mv: 1, big: true, paper: true, hits: [{ k: "topple", n: 2, w: 1 }, { k: "stare", san: 2, w: 1 }], trait: { kind: "mark", every: 2, san: 3 } },
  f5a: { hp: [34, 46, 57], mv: 2, hits: [{ k: "pounce", n: 2, w: 1 }, { k: "stare", san: 2, w: 1 }], trait: { kind: "blur", n: 1 } },
  f5b: { hp: [30, 39, 48], mv: 2, hits: [{ k: "stare", san: 2, w: 1 }, { k: "ring", n: 2, w: 1 }], trait: { kind: "veil" } },
  f5g: { hp: [39, 47, 54], mv: 2, big: true, minion: "f5a", hits: [{ k: "topple", n: 2, w: 1 }, { k: "line", n: 2, w: 1 }, { k: "stare", san: 2, w: 1 }], trait: { kind: "blur", n: 2 } },
};
