// 畫廊的牆（12-25）：gallery_hang.js 用 parseFloat 讀這幾個數字，算畫能掛多大。寫成 calc() 或別的單位會讀成 0，畫就撐到標題上面
const assert = require("assert"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..", "..", "web", "src"), read = f => fs.readFileSync(path.join(root, f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const names = [...new Set([...read("rooms/gallery/gallery_hang.js").matchAll(/px\("(--[a-z]+)"\)/g)].map(m => m[1]))];
assert.ok(names.includes("--cap") && names.includes("--least"), "gallery_hang.js 不再讀 --cap、--least：這支檢查要跟著改");
const bad = [];
["css/rooms/gallery_wall.css", "css/rooms/gallery_plate.css"].forEach(f => names.forEach(n => [...read(f).matchAll(new RegExp(n + ":\\s*([^;}]+)", "g"))].forEach(m => { if (!/^\d+(\.\d+)?px$/.test(m[1].trim())) bad.push(`${f}：${n}: ${m[1].trim()}`); })));
assert.deepStrictEqual(bad, [], "掛畫要讀的數字只能寫死成 px：" + bad.join("；"));
// 名冊的列：.map(row) 會把第幾筆當成第二個參數，第二幅開始買下的鈕就不見了（12-25）
const book = read("rooms/gallery/gallery_book.js"), two = [...book.matchAll(/(?:const|function) (\w+)\s*=?\s*\((\w+), \w+/g)].map(m => m[1]);
assert.ok(two.includes("row"), "名冊的 row 不再有第二個參數：這支檢查要跟著改");
assert.deepStrictEqual(two.filter(f => new RegExp("\\.map\\(" + f + "\\)").test(book)), [], "這幾個有第二個參數，要寫成 .map(x => 名字(x))");
console.log("畫廊的牆：4 passed, 0 failed");
