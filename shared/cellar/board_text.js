// 地下重造（決定 0207）：小地圖上給玩家看的字。純資料（最下面的 bdTip 把數字填進去）。都是草稿，Yuga 可以改。
// why：動作不能按的原因（畫面直接寫在按鈕上，8 個字以內）。不寫「倒下」「打」（劇情定的）：蹲著不動、推回去
import { NUM } from "../core/config.js";

// 地下怎麼玩，全館只寫在這裡：大廳的提示、設定頁的「怎麼玩」、入口的卷軸都讀這份（12-22：散在四個地方，換新玩法時漏改了三個）
export const CELLAR_HOW = {
  hint: "地下收藏庫：往下的樓梯。帶幾隻佩佩，去看看牠們缺什麼。", // 大廳滑過去
  team: "1～3 隻佩佩",
  ways: [["push", "推到安靜", "把牠的不安推到 0。"], ["use", "還給牠", "找到牠缺的東西，拿去還牠。"], ["talk", "跟牠說話", "先看懂牠，再開口問。"]],
  parts: [["稀有度", "力氣"], ["心情", "主要的本事"], ["帽子", "壹趟用幾次的招"], ["姿勢", "壹直有的小特點"], ["顏色", "在哪裡佔便宜"]],
  invite: ["▼ 壹起下地下", "到樓梯口邀，送禮比較容易答應"], // 大廳「邀旅客」
  foes: "推過、還過東西、或說過話，就會記下來。", // 怪物圖鑑
};
// 木箱上去哪裡的名字：順序跟小銅章 place.webp 壹樣（crate_ui.js 的 WHEN），別的句子要提到也讀這裡
const CRATE_WHEN = { today: "今天", week: "這週", trial: "試煉", gate: "守門", base: "直接探索" };
export const BD_TEXT = {
  when: CRATE_WHEN,
  // 借一隻佩佩（決定 0224）
  lend: {
    head: "館友的佩佩", or: "找人或借", say: "館友最近帶下去的，壹天借壹次，自己帶兩隻。牠不會受傷，走完就還。", none: "館友走完壹場，他帶的佩佩就借得到。這幾天還沒有。", done: "今天借過了，明天再來。", row: "{nick}{when}帶牠走過 B{floor}", what: "{role}・力氣 {n}",
    take: "借牠", back: "還他", all: "還有 {n} 隻", plate: "借{nick}的", tag: "借來的", party: "有人壹起下去，借來的先還了。", room: "這裡要看你自己的三隻，牠先回{nick}那裡了。再按壹次就下去。",
    home: "借來的「{t}」回{nick}那裡了。牠說：「{line}」", news: "{nick}借了你的「{t}」，走過 B{floor}{how}。牠回來了。", more: "還有 {n} 位也借過。", mine: "有人借過你的：{nick}{when}帶「{t}」走過 B{floor}{how}。",
    how: { push: "，用推的", find: "，把東西還了回去", talk: "，用說的" }, owner: "{nick}的",
    // 借來的那隻：剛下去說一句、要回去說一句，照牠的心情（草稿，Yuga 可以改）
    enter: { 生氣: "{nick}叫我來的。快走。", 傷心: "{nick}會來接我吧？", 虔誠: "{nick}要我好好照顧你。", 開心: "{nick}說我可以跟你走！", 微醺: "咦，{nick}呢？算了，走吧。", "俄國8+9": "{nick}的朋友，就是我的朋友。" },
    bye: { 生氣: "跟{nick}說，我很行。", 傷心: "我要回{nick}那裡了。你會再來嗎？", 虔誠: "平安就好。我去跟{nick}說壹聲。", 開心: "好好玩！我要回去講給{nick}聽。", 微醺: "{nick}那邊往哪走？", "俄國8+9": "有事就跟{nick}說，我馬上到。" },
  },
  owe: "上次從地下上來，還沒喘過氣。", // 停在結果卡就關掉網頁的：下次進館才扣理智
  // 一個人走到一半，重新整理或分頁被手機收掉以後（crate_keep.js；草稿，Yuga 可以改）
  keep: { head: "那場還沒走完", turn: "「{t}」，走到第 {n} 回合。", walk: "「{t}」，你還在裡面逛。", go: "接著走", up: "先上來", upSay: "蹲下的佩佩要休息，掉的理智照扣。", room: "這間先放著，下次再下來。", over: "你剛剛走完了", see: "看結果", back: "你回到剛剛的地方", lost: "這台裝置把畫面收走了。再打開，就從剛剛那裡接著走。", done: "你上來了", bill: "這場算下來", none: "沒有佩佩要休息，理智也沒掉。", ok: "知道了", gone: "那壹場已經在別的地方走完了。", bad: "那壹場接不回來了，這次不算。", old: "昨天那場沒走完，過了夜就不算了。", hint: "有壹場走到壹半，早上 5 點以前都能接著走。", hintGo: "回去接著走", later: "等等" },
  beenBy: { push: "推過牠", find: "還過東西", talk: "說過話", not: "還沒", more: "換壹種，多 {n} 靈感", all: "三種都走過了" }, // 入口頁：這場的牠你怎麼過的
  you: "你",
  acts: { deck: "拉・兩次", deck1: "拉・壹次", cart: "推車", walk: "走", push: "推", big: "大力推", shove: "撞開", look: "看懂", talk: "說話", calm: "安撫", cheer: "鼓舞", help: "扶起", give: "遞給", use: "還給牠", see: "看看", rally: "全隊鼓勁", cap: "擋壹下", lamp: "放燈", encore: "再動壹次", seeds: "丟瓜子", ask: "真的嗎", item: "道具", machine: "拉・壹次", tip: "推倒" },
  // 道具（決定 0208）：[名字, 按鈕上的壹句（10 個字以內）, 要點什麼]
  items: { cocoa: ["熱可可", "回 2 點體力", "點要給誰"], crib: ["小抄", "下次成功 +30%", ""], bucket: ["水桶", "那壹格變成水", "點要丟哪壹格"], umbrella: ["舊傘", "擋下壹次", "點要替誰擋"], sewing: ["針線包", "蹲著的站起來", "點要扶誰"], nightlight: ["小夜燈", "放燈，亮處不掉理智", "點要放哪壹格，燈照 {n} 格"],
    glove: ["單隻手套", "拉到你旁邊", "點要拉誰", "{t}要站哪壹格？"], torch: ["手電筒", "牠下回合看影子", "點要照哪壹格"], bell: ["閉館鈴", `全隊再走 ${NUM.cellarBoard.item.bell} 步`, ""] },
  // 收著的那幾樣（草稿，Yuga 可以改）：[全名, 拿到時的壹句]。拆布包也讀這裡，只留這壹份
  finds: { glove: ["單隻手套", "裡面還是暖的。"], torch: ["警衛的手電筒", "還亮著。照到哪裡，哪裡就多出壹個很小的影子。"], bell: ["閉館鈴", "很小，拿起來很重。"] },
  // 壹起下去的時候可以說的話（按順序，最後壹句要再點壹格）。只加在中間，不要改順序：伺服器和畫面都用第幾句
  say: ["我來擋", "壹起推", "先別動", "我去撿", "快扶人", "等我壹下", "按結束吧", "看這裡"],
  // 不指揮的短句（決定 0254）：旅客接一句，不影響他要做的事。順序就是送到伺服器的編號，只能加在後面
  mood: ["做得好", "你很勇喔", "笑死", "太扯了", "好險", "我怕怕的"], moodTab: ["心情", "指揮"],
  // 理智低的人說出去，別人聽到的（順序跟 say 一樣；草稿，Yuga 可以改）
  sayLow: ["牠說牠來擋", "壹起…推誰？", "牠先別動", "我撿到我了", "快扶…我？", "等我們壹下", "結束過了吧", "我剛在那裡"],
  // 旅客聽到短句回什麼（hear 是 board_party.js 決定的；草稿，Yuga 可以改）
  hear: { guard: "好，你小心。", push: "好，我去推。", nopush: "我不想推牠。", hold: "好，我不動。", pick: "好，我不撿。", help: "好，我去扶。", up: "沒有人要扶啊。", wait: "好，我等你。", stuck: "我過不去。", end: "我等你們。", go: "好，我過去。", here: "我就在這裡。", walk: "嗯，我跟著你。", see: "我看到了。", odd: "你剛剛…算了，好。", lost: "你剛剛說了兩次。", praise: "謝謝啦。", laugh: "哈哈。", fear: "我也是。" },
  why: { noroll: "這邊推不動", soon: "說慢壹點", over: "這場結束了", none: "沒有對象", owner: "這是隊友的", down: "蹲著不動", moved: "走過了", used: "這回合用過", far: "走不到", near: "要站旁邊", high: "太高了", heavy: "太重撞不動", far2: "要隔兩格內", far3: "要隔三格內", closer: "再靠近壹點", trick: "這趟用完了", lit: "這裡很亮了", fed: "牠吃飽了", later: "還用不到", nextRound: "下回合才行", guarded: "已經擋著了", pepe: "佩佩才推得動", you: "你才會", calm: "傷心的才會", cheer: "開心的才會", still: "牠沒有要動", fresh: "牠還沒做事", cheered: "鼓舞過了", fine: "大家都好", known: "看懂了", look: "先看懂牠", deaf: "牠不聽了", empty: "手上沒有", locked: "牠動了，不能換了", hatout: "帽子壞了", hatused: "用過招不能換", stuckhat: "這頂關不掉", samehat: "本來就戴著", toomany: "帶太多樣了", onefind: "收著的只能帶壹樣", rung: "這回合搖過了", pulled: "拉過了", toppled: "倒過了", notip: "那邊沒地方倒", noroom: "旁邊沒有空格", shaded: "已經有影子了", busy: "牠還在鬧", wait: "下回合才行", wild: "先降到{n}", mute: "牠不會說話" },
  // 牠下壹招（紅底那壹行）；{n} 打掉幾格體力、{s} 扣幾點理智
  hits: { pounce: "要撲過來", topple: "要垮下來", line: "要衝過來", ring: "要轉壹圈", stare: "盯著你看", spawn: "要多出壹個", none: "愣住了，這回合不動" },
  // 按下去會怎樣（按鈕的第二行，8 個字以內）
  // 按鈕上的小字最多四個字：360 寬的手機放五個就折行，凸出按鈕（12-23）
  byHat: { act: "帽子的招", aid: "帽子幫忙", re: "重擲", left: "剩 {n} 次", out: "用完了", broke: "壞了，沒有本事" }, // 哪些是帽子給的（翊文 12-24）
  note: { deckOwn: "打牠的同伴", deckSafe: "打不到你們", deckCloth: "布蓋住牠", deckFewer: "少挨打", deckDizzy: "轉暈牠", deckHurt: "你們會挨打", deckNone: "現在沒有差", cart: "推車滑過去", cartHit: "撞到{t} −{n}", cartStop: "{t} −{n} 招沒了", cartBoth: "{t} −{n} 你們 −{m}", cartUs: "會撞到你們", dare: "再按壹次就拉", dareTip: "再按壹次就推", push: "不安 −{n}", done: "牠就安靜", wet: "掉水裡 −{n}", drape: "蓋住牠", frame: "框住這招", frameOff: "還沒要動手", frameUsed: "這隻用過了", bump: "撞到 −{n}", bumpUs: "撞到自己人", later: "下回合能還", slide: "退壹格", chance: "成功 {n}%", talkTwice: "{n}% 要兩次", talkAgain: "{n}% 再壹次", look: "推多 {n}", calm: "下招變輕", cheer: "再做壹次", up: "站起來", rally: "推多 {n}", cap: "擋下壹次", capKnock: "擋下推開", lamp: "照亮腳邊", encore: "讓隊友做", seeds: "停下來吃", seedsBig: "牠走不動", ask: "重想壹招", use: "牠就安靜", heldBy: "在{t}手上", see: "走近看看", item: "有 {n} 樣", machine: "影子裡沒有牠", machineBoth: "牠 −{n} 你們 −{m}", tipStop: "牠 −{n} 招沒了", tipRoot: "牠 −{n} 推多 {a}", smallHit: "小的 −{n}", smallBoth: "小的 −{n} 你們 −{m}", rowIn: "撞完能連著倒", shadeIn: "撞進影子", shadeOut: "撞出影子", machineUs: "會壓到你們", tip: "壓不到牠" },
  // 看懂牠以後多了什麼（shared/cellar/board.js 的 bdKnowGain）；mad 是擲骰沒過：照樣看懂，只是牠生氣了
  ways: { twice: "大的要說兩次。", useWait: "打起來，拿到的下回合才能還。", useCalm: "大的要先把不安降到{n}。", short: { push: "推牠", use: "還東西", talk: "說話" }, btn: "{n} 種過法", head: "怎麼讓牠安靜：選壹種就好", shut: "這條路不行了" }, // 牠動起來以後，最上面那排的鈕和打開的紙條。每種怎麼做讀 CELLAR_HOW
  know: { head: "看懂了：{t}", tag: "看懂了", push: "大家推牠，每下多 {n}", shell: "硬殼擋不住了，推多少算多少", veil: "看得到牠下壹招多重", blur: "看得到牠要打哪裡", talk: "可以跟牠說話了，成功 {n}%", mad: "牠發現你在看，下壹招重 1", ok: "沒被牠發現", no: "看懂了，但是被牠發現" },
  // 撞到空畫框前面：滑鼠指著、手機長按「撞開」時，下面那行寫的
  framed: { on: "撞到空畫框前面，這招被框住，牠不會出手", off: "牠還沒要動手，撞到框前面也沒用", used: "這隻已經用過壹次，再撞到框前面也沒用" },
  // 大機關：手指按住、滑鼠指著「拉」的時候，下面那行寫的
  machine: { hit: "框會壓到牠：這招沒了，下回合走不動", us: "你們也在影子裡，拉完先走開", none: "影子裡現在沒有牠，拉了會落空", sure: "影子裡沒有牠，整場只能拉壹次。再按壹次才拉", sureSmall: "影子裡只有小的，整場只能拉壹次。再按壹次才拉", here: "框會掉這裡", by: "{t}拉了拉桿，框要掉了", inside: "影子裡", out: "站在金框裡：框要掉下來了，先走開", outFree: "隊友拉了拉桿：可以再走壹次，快走開", outOther: "{t}在金框裡，先走開", next: "框要壓到牠，這招出不來" },
  // 書架：指著「推倒」的時候寫的
  shelf: { pick: "點金色箭頭，選往哪邊倒・再按推倒就取消", choose: "選往哪邊倒", chooseHit: "選邊・可扣 {n}", sureRow: "會連倒好幾座又壓不到牠，倒了不能復原。再點壹次才推", hit: "壓到扣 {n}：這回合大家推多 {a}，牠的招還在", row: "連著倒：壓到扣 {n}，牠那壹招也沒了", heavy: "連著倒：壓到扣 {n}", soon: "下回合起，站在這裡推得倒書架", tap: "按下面的「推倒」就推。{t}", drop: "{t}會被壓到蹲下", dropSure: "{t}會被壓到蹲下，再按壹次才推", us: "也會壓到你們，每隻體力 −{m}", sure: "會壓到你們，再按壹次才推", mate: "會壓到隊友，再按壹次才推", next: "書架壓到牠，這招出不來", cut: "現在推：−{n}。留著連著倒：−{m}、招沒了", burn: "兩座壹起倒，只有 −{n}，之後連不起來", burnSmall: "只壓到小的，推了之後就連不起來", burnNone: "壓不到牠，推了就少掉兩座", cutNow: "派壹隻去腳印那格推：連著倒 −{m}，招沒了", cutMate: "隊友走得到腳印那格：他推會連著倒 −{m}", cutNone: "壓不到牠，推了就連不起來", after: "書上是高處：往下推多 {a}，把牠撞下來多摔 {b}", into: "撞到那裡，再推書架會連著壓到牠", ways: "站在腳印那格推，就往這邊倒。再點壹次看別邊", way1: "站在腳印那格推，就往這邊倒", none: "壓不到牠；倒過的地方會變高" },
  // 做完還有效的（shared/cellar/board.js 的 bdLasting），牠腳邊的牌子
  last: { known: "看懂了", calm: "安撫過", rooted: "走不動", pinned: "壓住了：推多 {n}", dizzy: "轉暈了：推多 {d}", guard: "擋著", rally: "全隊推多 {n}", crib: "小抄 ＋{n}%" },
  // 點到地上，告訴你那壹格是什麼（第壹次遇到的時候在旁邊教）
  // 滑鼠移到東西上寫的（board_ui.js 的 about）。decor 的名字照 SCENE_ART 的圖
  what: { deck: ["轉台", "machine｜拉｜站旁邊按「拉」，能轉兩次\nbig｜轉牠｜這回合推牠多 1\ncap｜注意｜牠的招方向不變"], cart: ["推車", "machine｜推｜站旁邊按「推車」，往對面滑到底\nbig｜撞到牠｜不安 −{cart}，招沒了（每隻壹次）\ncap｜撞到你們｜體力 −{cart}"], take: "走上去就拿起來，可以還給牠", takeTurn: "走上去就拿起來。下回合起能還給牠", takeCalm: "走上去就拿起來。下回合起能還給牠；不安先降到{n}", takeBig: "走上去就拿起來，可以還給牠。大的要先降不安", heldCalm: "在{t}手上。不安先降到{n}，再站到牠旁邊還", heldBoth: "在{t}手上。不安先降到{n}，下回合起能還", heldWait: "在{t}手上。下回合站到牠旁邊就能還", heldNow: "在{t}手上，現在就能還", held: "在{t}手上，走到牠旁邊就能還", hold: "在{t}手上", go: "按壹下，走過去看", see: "站到旁邊按壹下，可以看", only: "擺著的，沒有作用", frame: "see｜躲｜站框印那格，兩格外找不到你\nbig｜撞牠｜撞進那格，那壹招沒了\ncap｜注意｜紅線照打，每隻限壹次", mine: "你的佩佩",
    lever: ["拉桿", "machine｜拉｜站旁邊按「拉」，兩支共用壹次\nbig｜壓到牠｜不安 −{n}、招沒了、走不動\ncap｜壓到你們｜體力 −{us}"], soon: { deck: "machine｜拉｜第 {from} 回合起，站旁邊能拉", cart: "machine｜推｜第 {from} 回合起，旁邊能推車", lever: "machine｜拉｜第 {from} 回合起，站旁邊能拉", shelf: "machine｜推｜第 {from} 回合起，旁邊能推倒" }, pulled: "拉過了", calm: "牠安靜了，不用拉了", calmShelf: "牠安靜了，不用推了",
    shelf: ["書架", "machine｜推｜站旁邊按「推倒」選往哪倒，最多{reach}格\nbig｜壓到牠｜不安 −{shelf}，下回合走不動\ncap｜壓到你們｜體力 −{us}"], shade: "大畫框的影子",
    lampName: { lamp: "提燈", night: "小夜燈" }, lamp: "照 {n} 格。暗處會掉理智，亮的地方不會", // 場上的燈：擺好的、自己放的
    decor: { hatstand: "衣帽架", umbrella: "雨傘", sewing: "針線盒", bucket: "水桶", shoes: "鞋子", lostbox: "失物箱", machine: "號碼機", stand: "展台", broken: "裂掉的展台", carpet: "捲起來的地毯", oval: "空畫框", wide: "空畫框", tall: "空畫框", archive: "檔案盒", binders: "檔案夾", carton: "紙箱", cabinet: "檔案櫃", chair: "椅子" } },
  tile: { deck: "轉台：拉桿壹拉，上面的順時針轉壹格", cart: "推車：站到旁邊可以推，往對面滑到底", fall: "金色箭頭：書架推倒會倒到這裡", wait: "等壹回合框會更重，但牠會自己走。看牠下壹招要去哪，再決定。", touch: "走到這裡就推得到牠", water: "水：推牠下去 −{n}，走進去多花壹步", wax: "打蠟地板：撞牠壹下，滑到底", cloth: "白布：兩格外的牠找不到你，撞牠進來就不動", frame: "空畫框：兩格外的牠找不到你，撞牠進去沒招", high: "高處：往下推多 1，壹次爬壹階", dark: "暗處：回合結束每隻扣 {n} 理智，最多 {m}", hit: "紅線：回合結束站著會被打，牠也會", stare: "紫線：會掉理智，不會受傷。", wall: "牆。撞上去會痛。", far: "這壹步走不到。", lamp: "燈照得到，站在這裡不掉理智。", carry: "現在有人照著，走開就暗了。", machine: "big｜壓到牠｜不安 −{n}、招沒了、走不動\ncap｜壓到你們｜體力 −{us}\nend｜多等｜每回合重 {up}，最多 {max}", armed: "big｜壓到牠｜不安 −{n}、招沒了\nwalk｜你們｜動手以前走出影子", shelf: "big｜壓到牠｜不安 −{shelf}，下回合走不動\ncap｜壓到你們｜體力 −{us}\nwalk｜倒過｜地方變高，蓋住水和蠟" },
  // 結果卡：這次拿到什麼（shared/cellar/pay.js 的 crateGot）
  // 機關房的寶箱照房間標題放壹句（決定 0296，延伸劇情世界寫的）：[大寶箱, 小寶箱]，打開時接在原本那句前面
  chestRoom: {
    "晾不乾的那塊布": ["箱蓋摸起來還是濕的。", "束口袋在滴水，走完再擰開。"],
    "蓋錯東西的布": ["箱子上蓋著壹塊小布。", "束口袋也蓋著布，走完再掀。"],
    "還沒刻字的銅牌": ["箱扣是壹塊空白銅片。", "束口袋上掛著空牌，走完再看。"],
    "掛歪的那塊牌": ["箱蓋歪歪的，扶正才打得開。", "束口袋掛歪了，走完再取。"],
    "裝不到畫的框": ["箱口剛好是壹個框的大小。", "束口袋卡在框角，走完再拿。"],
    "量錯尺寸": ["箱蓋比箱子大了壹號。", "束口袋小了壹號，走完再拆。"],
    "畫裡的燈": ["箱蓋上畫著壹扇小窗。", "束口袋暖暖的，走完再打開。"],
    "沒乾的簽名": ["打開時，指頭沾到顏料。", "束口袋繩子沒乾，走完再解。"],
    "少蓋壹張的床": ["箱底鋪得像壹張小床。", "束口袋睡在箱裡，走完再叫。"],
    "掛錯牆的門牌": ["箱蓋上釘著別人的門牌。", "束口袋寫錯房號，走完再看。"],
    "合不起來的紙箱": ["這個箱子倒是很好開。", "束口袋口合不攏，走完再看。"],
    "找不到蓋子的木箱": ["蓋子還在，你多看了壹眼。", "束口袋沒綁緊，走完再看。"],
    "貼錯標籤的紙箱": ["標籤寫著「箱子」，沒貼錯。", "束口袋貼著兩張標籤，走完再看。"],
    "少了壹頁的紀錄": ["箱蓋翻開，像翻了壹頁。", "束口袋夾在紙堆裡，走完再抽。"],
    "算不平的那壹筆": ["箱扣喀啦壹聲，像撥算珠。", "束口袋沉沉的，走完再清點。"],
    "蓋不下去的章": ["箱蓋上有半個紅印。", "束口袋口蓋了封印，走完再拆。"],
    "忘了排到哪的那位": ["箱子上立著「請稍候」的牌。", "束口袋別著號碼紙，走完再領。"],
    "少了壹隻襪子的那位": ["箱子裡鋪著壹層軟布。", "束口袋長得像襪子，走完再掏。"],
    "擦不到盡頭的那位": ["箱蓋擦得照得出人影。", "束口袋洗得很乾淨，走完再開。"],
  },
  got: { head: "這次拿到的", todayGiven: "「今天的場景」壹天壹份，剛才那場拿過了", todayTaken: "「今天的場景」壹天壹份，今天拿過了。", trial: "正式打開以後，這場會拿到", lose: "這次的結果", trialLose: "正式打開以後，這場會扣這些", loseTip: "推不動，就找牠缺什麼；或先看懂牠，再開口問。", none: "這次沒有拿到東西。", insp: "靈感", floor: "第壹次走過 B{n}", unlock: "解開「{t}」", key: { bg: "「背景」的鑰匙", hold: "「手上拿的東西」的鑰匙", any: "壹把鑰匙" }, book: "壹本禁書", foe: "怪物圖鑑", drop: "守門掉的東西", line: "看懂了壹句", san: "理智", hurt: "{n} 隻要休息", days: "{n} 天", chips: "從海底撈到的籌碼", chipsMaybe: "有時候會從海底撈到籌碼", deck: "德州的賭神版可以用", deckFull: ["道具都滿了","口袋塞不下，原樣放回去了","身上滿了，束口袋又綁好了"], deckDone: ["今天的道具拿完了","今天的拿完了，束口袋下班了","袋口打了死結，明天再解"], deckNone: ["束口袋裡只有棉絮","袋子翻過來，掉下壹點灰","袋子裡是壹團舊線頭","袋子裡空空的，只有很舊的空氣"], deckSeen: "這個束口袋今天看過了", deckNoHome: "束口袋裡是牌桌用的東西，去過賭場才帶得走", deckName: { choco: "朱古力", regret: "後悔眼鏡", west: "隱形眼鏡", ink: "隱形藥水" },
    chestAgain: "寶箱：今天的靈感拿過了", left: { again: "寶箱的道具：今天帶回過壹樣了", full: "寶箱的道具：家裡存滿了，留在那裡" },
    why: { first: "第壹次過", way: "新的過法", today: "今天的場景", again: "再走壹次", mate: "有人壹起", chest: "寶箱", full: "道具滿了", dup: "守門掉的你有了", win: "今天第壹次走贏", odd: "怪的寶箱", event: "寶箱裡多給的", parcel: "布包裡" }, tag: "活動", missed: "帽布還在箱子裡", missedS: "走完才帶得走" },
  // 寶箱箱底的布包（shared/cellar/parcel.js）。roam 找到了、tight 牠還沒安靜的時候接在後面、odd 怪箱子的帽布；keep 沒過、next 今天拆過了、walk 今天的場景不拆；home 入口那句；use 拿來做什麼
  parcel: { head: "布包裡", roam: "箱底還有壹層，壓著壹個布包。", tight: "繩結很緊，走完再拆。", odd: "角落剩壹塊帽布。", oddTight: "走完才帶得走。", oddSee: "角落剩壹塊帽布。布的下面還有壹層，壓著壹個布包。", keep: "布包先收著，下次走完再拆。", next: "還有壹個布包，明天再拆。", walk: `布包要到「${CRATE_WHEN.base}」那場才拆。`, home: "越下面的箱子，越容易有布包。", homeWeek: "這週第壹次開箱，最容易有布包。", homeHeld: "手上有壹個布包，走過這場就拆。", tonight: `${CRATE_WHEN.base}開箱：`, tonightMore: "布包多壹倍", tonightHeld: `${CRATE_WHEN.base}：拆手上的布包`, nth: "第 {n} 樣", rule: "箱底偶爾有，越下面越常，走完才拆", use: { tool: "下次下去可以帶：", stand: "展廳可以擺", art: "展廳可以換" }, mats: "壹頂帽子的料",
    line: { stand: "箱蓋打開著，剛好坐得下壹隻。", art: "四個角的葉子，擦壹擦還會亮。" } },
  // 限時活動「壹起下去」（決定 0236；規則 shared/cellar/treat.js，畫面 web/src/rooms/cellar/crate_gift.js）。home：找人出發的那頁
  gift: { head: "活動送的", tonight: "今晚跟{w}壹起走完", that: "那晚跟{w}壹起走完", again: "這場活動的份你拿過了", chips: "籌碼", chipsLate: "籌碼還沒送到，下次來地下再補給你", insp: "靈感", pick: "挑 {n} 份，可以重複", tip: "已經放進背包了。點下面的，換掉亮的那份", slot: "第 {n} 份：{t}，點壹下換掉它", have: "有 {n}", full: "滿了", max: "最多 {n} 份", inspN: "靈感 {n}", used: "{t}已經用掉了，不能換", paid: "活動的籌碼補給你了：+{n}",
    home: "今晚活動", rule: "跟館友壹起走完就送，哪壹層都算，旅客不算。三人以上多挑壹份", tight: "跟館友走完就送，旅客不算。三人起多挑壹份", done: "今晚的拿過了" },
  // 走完在燈下休息（shared/cellar/chest.js）。line：坐下來以後那壹句，照樓層
  rest: { talk: "燈下", talkNext: "下壹句", talkSkip: "跳過", talkDone: "看拿到什麼", head: "在燈下坐壹會（今天壹次）", napHead: "在燈下坐壹會（睡覺帽說今天可以兩次）", san: "回理智 +{n}", heal: "照顧{t}", both: "回理智 +{n}，也照顧{t}", healed: "{t}站起來了。", take: "牠安靜了就帶得走", took: "今天的份拿過了", took2: "帶走了", odd: "你忽然看懂牠了", back: "回去的時候，理智會多回 {n}。",
    line: { 1: ["燈芯燒得很穩。失物架上沒有東西在動。", "有隻佩佩把別人的圍巾摺好，放回架上。"], 2: ["你數了壹遍雕像。這次數目是對的。", "雕像的影子也蹲下來了。"], 3: ["畫框都是空的。大家靠著牆，誰也沒說話。", "燈光照在牆上，剛好是壹張畫的大小。"], 4: ["檔案櫃關好了。紙的味道慢慢淡下去。", "有人在桌角留了位子，剛好坐得下你們。"], 5: ["白的地方很安靜。大家靠得更近。", "燈放下來，地上才看得出大家坐在哪裡。"] } },
  // 劇情的房間、試煉（web/src/rooms/cellar/crate_room.js）
  room: { goto: "走到「{t}」旁邊，按「看看」", power: "全隊出力 {p}%", san: "理智 {t}", safe: "安全", powerT: "全隊出力", powerS: "全隊出力 {n}，再加擲出的 1～10，要 ≥ {t}", again: "（皇冠號令重擲過）", trial: "試煉過了", myth: "佩佩神話", hurt: "{t}要休息", head: "這次的結果", ok: "你們過去了。", no: "不太順利。", back: "回到地面", help: "有館友在旁邊，比較好過（已經算進機率）", watch: "這次是陪朋友來的：{t}" },
  // 樓梯口的帽盒（shared/cellar/hatbox.js）：都是自己有的帽子，所以寫「換」「戴」，不寫「借」（借是館友的佩佩）
  hat: { name: "帽盒", btn: "換帽子", now: "盒裡 {n} 頂可以戴", on: "{t}戴著", tip: "都是你有的帽子，每天最多擺三頂。挑壹頂給壹隻戴，上去就放回盒子。", who: "給誰戴", own: "原本：{t}", broke: "（壞了）", bare: "原本沒戴", stop: "{t}的好處和代價，這場都先不算。", move: "{t}會戴回原本的。", keep: "壹趟戴壹頂。開打、或靠它做了事以後，就不能再換，這頂今天也不能再戴。", used: "今天戴過了", stuck: "這頂關不掉，換不了", go: "給{t}戴上", back: "戴回原本的", close: "先不換", did: "{t}戴上{h}", undid: "戴回原本的帽子", spent: "這頂已經用到了，這場就戴它", left: "那場沒走完。用過的帽子照樣會磨：{t}。", leftPct: "{t}剩 {n}%", leftOut: "{t}壞了" },
  // 第壹次遇到的時候教壹句（隊員下面那壹行，手機壹行放得下：22 個字以內）
  tip: { deck: "轉台：現在拉有好處。指著「拉」先看會轉成怎樣", cart: "推車：站到旁邊按「推車」，往對面滑到底", touch: "金色圈圈：走到那裡就推得到牠", hit: "紅線：等壹下會被打到，先走開", stare: "紫線：會掉理智，不會受傷", dark: "暗處：回合結束還站著，每隻扣 {n} 理智", lamp: "亮的地方：燈照 {n} 格，站著不掉理智", high: "▲ 高處：站上去往下推，多推 1", water: "水：把牠推下去，紙做的最怕", wax: "打過蠟：撞牠會壹路滑到底", cloth: "白布：躲進去，遠的牠找不到你", frame: "空畫框：前面能躲，撞牠進去就沒招", machine: "拉桿：拉了框掉在影子上，可以撞牠進去", wait: "牠會不會走開，看牠下壹步去哪", armed: "金框：框要掉下來了，別站在裡面", shelf: "書架：站旁邊推倒。第二座壓到牠，那招就沒了", fall: "金色箭頭：書架推倒會倒到這幾格" },
  // 開寶箱拿到道具。now 牠還沒安靜（這場就能用）、roam 走完再逛；後面照帶不帶得回去
  found: { now: "拿到{t}，這場就能用", roam: "拿到{t}", mate: "{w}拿到{t}", box: "寶箱拿的", hat: "廚師帽帶的", chef: "廚師帽幫你帶了壹杯熱可可，只有這場能喝", tip: { "": "沒用掉的話，牠安靜了就帶回去（壹天壹樣）", again: "今天帶回過壹樣了，這場用掉吧", full: "家裡存滿了，這場用掉吧" }, end: { "": "帶回去了", again: "今天帶回過壹樣了，留在箱子裡", full: "家裡存滿了，留在箱子裡" } },
  ui: { deckOwn: "轉了，牠會打到牠的同伴", deckSafe: "轉了，牠打不到你們", deckCloth: "轉了，牠會被布蓋住", deckFewer: "轉了，少幾隻挨打", deckDizzy: "轉了牠會暈：這回合推牠多 1", deckTouch: "再按壹次才拉", deckHurt: "轉了，你們會挨打", deckNone: "現在轉，沒有差", deckSure: "現在轉沒有差，再按壹次才拉", deckSureHurt: "轉了你們會挨打，再按壹次才拉", deckNotYet: "還沒轉", deckAgain: "再按就拉", deckFoe: "轉了打到牠", deckUs: "會挨打", deckLamp: "燈轉到這", deckThing: "東西到這", cartHit: "推過去撞得到牠", cartMove: "車停到那裡，擋牠的路", cartPick: "推車：往你的對面推", talkNo: "說話沒成：牠沒聽進去", aimAt: "對這隻", nearFar: "走不到牠旁邊：還差 {n} 步", nearNo: "牠旁邊沒有站得上去的格子", nearGone: "走過了：下回合再靠近牠", foeGo: "牠多半先追拿著牠東西的，不然追最近的", minionGo: "這隻小的，不理牠也能過關", leave: "上去", undo: "復原", end: "結束回合", sure: "再按壹次就結束", left: "還有 {n} 個能動", todo: "待命", walked: "走過了", job: "任務：", fetched: "找到了：{t}", talk: "說", point: "點壹格，大家都看得到", waitFor: "等 {t}", flank: "你和別人都站在牠旁邊：推多 {n}，大的也撞得動", unend: "按壹下：我還要動", hurry: "剩 {n} 秒", rest: "還有 {n} 個", gone: "上去了", along: "跟著你們", along2: "跟著", roam: "在逛", after: "等你們做完", after2: "等著", rest2: "剩 {n}", helps: "{t}來幫忙", obeys: "{t}照你說的做", holds: "{t}聽你的，沒有動", offs: "{t}斷線了，他的佩佩先自己動", offMe: "你剛剛不在，佩佩先自己動了", offWait: "{t}好像斷線了，等壹下就先走", hears: "旅客聽得懂，這回合會照做", moods: "說說心情，旅客會回你", left1: "{t}先上去了", slow: "連線有點慢，再試壹次", full: "先放下壹樣", bagTip: "只有你能用。走進去看過場地，牠還沒動以前都能換。沒帶也過得了。", swap: "換道具", swapNow: "現在可以換", swapTip: "只有你能用，用壹樣算做壹件事。沒用掉的不會少。牠還沒動以前，換幾次都可以。", swapAll: "有的都帶了", swapDaily: "每天補滿", findHead: "收著的：明天又能用，壹趟帶壹樣", findUsed: "收著的壹趟只能用壹樣", swapOnce: "用掉少壹個", swapMate: "{t}帶了：{l}", swapGone: "牠動了，道具和帽子不能再換", swapN: "帶 {n}／{m} 樣", swapGo: "就帶這些", swapNone: "什麼都不帶", swapUsed: "這趟用掉了", swapLate: "牠動了，來不及換", locked: "牠動了，帶的道具不能再換", go: "還能走", fin: "做完", none: "沒事做", noact: "{t}附近沒有能做的事", rested: "歇了壹下，理智回了 {n}。", who: "{t}還能動", next: "換{t}", why: "牠還能動", spare: "{t}做完了", danger: "{n} 隻會被打到", last: "剩 {n} 回合", dim: "暗處", walk: "點哪裡就走到哪裡，隊友會跟上", pick: "點圓點走過去", done: "這隻做完了，換下壹隻", all: "都做完了", bump: "{t}還能撞開", foe: "點牠可以換對象", tip: "書架會倒在金色的格子上", tipTo: "點書架就換成推倒", tipOther: "點另外壹座，換推那座", pull: "框會掉在金線裡，越晚拉越重", pullHit: "框會壓到牠", pullWait: "；下回合拉 −{m}，剩 {n} 回合", pullSmall: "只壓得到小的，主要那隻不在影子裡", pullGo: "牠在影子裡：走到拉桿旁邊，拉下來壓 −{n}", pullNone: "影子裡沒有牠：叫別隻撞牠進來，這隻再拉", pullNoWay: "影子裡沒有牠：等牠走進來再拉", pullFar: "牠在影子裡：這回合走不到拉桿", pullSwap: "牠在影子裡：點拉桿換成拉，壓 −{n}", pullElse: "牠在影子裡：叫別隻去拉，壓 −{n}", fallSoon: "按結束回合，框就掉下來", stepMore: "能再走", pullStop: "現在拉擋這招", into: "撞進影子，再換壹隻去拉", lever: "點拉桿就換成拉", unlever: "點牠就換回撞開", down: "蹲著不動，讓旁邊的隊友扶牠", roamGo: "再逛壹下", roamUp: "逛好了，上去", roamBox: "寶箱還沒開", roamN: "還有 {n} 樣沒看過", roamBoth: "寶箱沒開，還有 {n} 樣沒看", roamNone: "都看過了，想走走也可以", calmed: "牠安靜了", roamSeen: "看過 {n}／{m}", roamTap: "按壹下，走過去看", roamAll: "都看過了", roamTo: "走過去看{t}", more: "又翻到的", moreNone: "要上去了", moreSay: "你提著燈，又多看了幾眼。", settled: "牠安靜了。可以再看看，或往裡面走", san: "理智", round: "第 {n}／{m} 回合", calm: "還沒發現你們", quiet: "安靜了", hp: "不安", need: "要 {n} 以下", again: "用掉壹次重擲", ok: "過了", no: "沒過", back: "先不用", wait: "等牠們演完", sureRoom: "再按壹次就上去，這間下次再來", sureUp: "再按壹次就上去，蹲下的、掉的理智都照算", daily: "明天會補滿", spin: "按住右鍵左右拖，可以轉地圖", unspin: "轉回來" },
};
// 地上的記號那壹句，數字照 NUM 填好（第壹次遇到教的那行、入口的卷軸都用這支）
export const bdTip = k => BD_TEXT.tip[k].split("{n}").join(String({ dark: NUM.cellarBoard.darkSan, lamp: NUM.cellarBoard.lampLight }[k]));
// 說明卡的內文：一行一件事「圖示｜標籤｜字」。卡片照這個畫成三欄；手機下面那行用 bdPlain 拿掉圖示代號
export const bdCardRows = t => (t.includes("｜") ? t.split("\n").map(l => l.split("｜")) : null);
export const bdPlain = t => (bdCardRows(t) ? bdCardRows(t).map(r => r.slice(1).join("　")).join("\n") : t);
// 大機關的說明（滑鼠移過去、手機點壹下）：[名字, 壹句話]，數字照 NUM
// n：現在拉會少幾點（board.js 的 bdMachHit）
export const bdMachTip = (k, n = NUM.cellarBoard.machine.hang, early = false) => (k === "lever" || k === "shelf" || k === "cart" || k === "deck" ? BD_TEXT.what[k] : k === "fall" ? [BD_TEXT.what.shelf[0], BD_TEXT.tile.shelf] : [BD_TEXT.what.shade, BD_TEXT.tile[k]]).map((t, i) => (early && i && BD_TEXT.what.soon[k] ? [BD_TEXT.what.soon[k], ...t.split("\n").slice(1)].join("\n") : t)).map(t => t.split("{n}").join(String(n)).split("{us}").join(String(NUM.cellarBoard.machine.us)).split("{up}").join(String(NUM.cellarBoard.machine.hangUp)).split("{max}").join(String(NUM.cellarBoard.machine.hangMax)).split("{from}").join(String(NUM.cellarBoard.machine.from)).split("{reach}").join(String(NUM.cellarBoard.machine.reach)).split("{shelf}").join(String(NUM.cellarBoard.machine.shelf)).split("{cart}").join(String(NUM.cellarBoard.machine.cart)).split("{pin}").join(String(NUM.cellarBoard.machine.pin)).split("{row}").join(String(NUM.cellarBoard.machine.shelf + NUM.cellarBoard.machine.row)));
