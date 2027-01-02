export interface Entry {
  section: "base" | "variant" | "house";
  name: string;
  kind: "official" | "physical" | "community" | "secondary" | "site" | "unverified";
  note: string;
  sources: Array<{ title: string; url: string; locator?: string }>;
}

export type Catalog = Record<string, Entry[]>;

// 键与 GameHall.GAMES 保持一致。每项引用只说明其对应的版本或变体，不代表其他裁定也来自这个来源。
export const catalog: Catalog = {
  rose: [
    { section: "base", name: "血与刃的白蔷薇 · 2023 标准水晶版", kind: "official", note: "5–10 人。水晶 5 和 11 只能指定他人，6 可选先手或末位。未混用骰子版、赛季及新版魔法。", sources: [{ title: "Moaideas 日本正式规则书", url: "https://www.jp.moaideas.net/_files/ugd/7f318b_673d49360d42434d9e44b53b66492053.pdf", locator: "第 3–7、11 页" }] },
    { section: "house", name: "线上开局", kind: "site", note: "首枚金币由服务器随机分配，空位可以用电脑陪练补足。", sources: [] },
  ],
  avalon:[{section:"base",name:"抵抗组织：阿瓦隆（2012）",kind:"physical",note:"本站采用原盒基础、四名可选角色和湖中仙女。未列入的大盒模块、赠卡和兰斯洛特不是本模式的一部分。",sources:[{title:"初版英文印刷规则",url:"https://avalon.fun/pdfs/rules.pdf",locator:"第 2–8 页：组队、投票、任务、结局、可选角色与湖中仙女"}]}],
  quest:[{section:"base",name:"亚瑟传奇 · 标准零售版",kind:"physical",note:"普通预设、四人备用版图，及六人以上可选推荐猎杀预设。导演剪辑版和众筹赠角另计，未合并。",sources:[{title:"标准版英文印刷规则",url:"https://www.sutherlandshire.nsw.gov.au/__data/assets/pdf_file/0015/121515/Quest-Rulebook.pdf",locator:"第 4–10 页"},{title:"中文发行方规则答疑",url:"https://2plus.com.tw/product/q085-quest-avalon/"},{title:"德文印刷规则",url:"https://www.brettspielversand.de/mediafiles/spieleanleitungen/indiegames/111-0002_Quest_Anleitung.pdf",locator:"第 5 页：魔法令牌交给出征队员之一"}]}],

  rt: [
    { section: "base", name: "大富翁 · 2–8 人", kind: "secondary", note: "传统大富翁玩法，买地、盖楼、公司、神仙、道具等以电脑游戏《大富翁4》为参照。没有找到官方规则书，依据的是玩家整理的攻略；地图、画面和文字是本站自己做的。", sources: [{ title: "网易 · 大富翁4 道具介绍", url: "https://www.163.com/dy/article/GNQGK1010546O9E5.html", locator: "开局自带的道具、百货售价" }, { title: "cr173 · 大富翁4 道具表", url: "https://www.cr173.com/html/15938_1.html", locator: "卡片价钱" }] },
    { section: "house", name: "为一局时长做的调整", kind: "site", note: "原作按天数算月，本站改成 10 轮算一个月；一次租金最多收 4,000 元；酒店随机住 1 到 3 晚；流氓造成的损失、怪兽卡和恶魔卡的效果都比原作轻。", sources: [] },
    { section: "house", name: "小游戏、任务和联机", kind: "site", note: "三十多款小游戏、接任务、秘密任务、两人一队和角色技能是本站加的。联机时掷骰和逛店限时 90 秒，其他决定多数限时 60 秒，超时由电脑代走。", sources: [] },
  ],
  ab: [
    { section: "base", name: "出包魔法师（2014）· 2–5 人", kind: "official", note: "36 颗法术石、八种法术、左右方向、三种结束和计分，照英文规则书核对。", sources: [{ title: "FG Bradley’s · 英文规则书", url: "https://fgbradleys.com/wp-content/uploads/rules/Abracada%20what%20-%20rules.pdf", locator: "全文" }] },
    { section: "variant", name: "简易玩法、最后幸存", kind: "official", note: "规则书里的两种变化，房主开局前可以打开，也能一起开。", sources: [{ title: "FG Bradley’s · 英文规则书", url: "https://fgbradleys.com/wp-content/uploads/rules/Abracada%20what%20-%20rules.pdf", locator: "Variants" }] },
    { section: "house", name: "规则书没写到的地方", kind: "site", note: "骰子 1、2、3 的机会一样大；秘密石拿完后猫头鹰照样算念对，只是没有石头可拿；同一次法术既念光又放倒人，算念光；最后幸存里，左右跳过已经倒下的人；几个人同时到塔顶，先比这一轮爬了几层，再比剩下的生命，还一样就一起赢。", sources: [] },
    { section: "house", name: "界面上的帮忙", kind: "site", note: "从小到大的顺序由界面拦住，不会误扣生命；每种法术还有几颗没露面由网站数好，只用你看得见的石头算。", sources: [] },
  ],
  aw: [
    { section: "base", name: "Abraca Who?（2026）· 3–6 人", kind: "secondary", note: "六种身份、猜和决斗、三种结束和宝石，照网上的规则整理做。没有找到官方规则书原文，找到后会再核对一遍。", sources: [{ title: "Rulespal · Abraca Who? 规则整理", url: "https://www.rulespal.com/abraca-who/rulebook", locator: "全文" }] },
    { section: "house", name: "规则没写到的地方", kind: "site", note: "幽灵翻开后先洗回牌堆再补牌；决斗后挑战的人先补；补到最后一张这一轮马上结束；新一轮从上一轮最后行动的人开始；几个人同时到 7 颗，多的赢，一样多就一起赢。", sources: [] },
    { section: "house", name: "界面上的帮忙", kind: "site", note: "每种身份还有几张没露面由网站数好，只用你看得见的牌算。", sources: [] },
  ],
  ag: [
    { section: "base", name: "本体、5–6 人、单人", kind: "official", note: "照 2016 年修订版规则书和附录。", sources: [{ title: "Lookout Games · 农场主规则书下载", url: "https://www.lookout-spiele.de/", locator: "Agricola Revised Edition 规则书、附录、5–6 人扩展" }] },
    { section: "variant", name: "沼泽农夫、父母、四季", kind: "official", note: "沼泽农夫和父母牌照官方扩展规则书，可以和本体任意搭配。", sources: [{ title: "Lookout Games · 扩展规则书下载", url: "https://www.lookout-spiele.de/", locator: "Farmers of the Moor、Consul Dirigens" }] },
    { section: "base", name: "规则程序", kind: "community", note: "在开源项目 Open Agricola 上改成联机版，按 Apache-2.0 许可使用，作者 titanxxh 和各位贡献者。", sources: [{ title: "Open Agricola", url: "https://github.com/titanxxh/open-agricola" }] },
    { section: "base", name: "中文卡文", kind: "community", note: "来自 Open Agricola 的中文翻译，少量词句由本站统一。", sources: [{ title: "Open Agricola 中文翻译", url: "https://github.com/titanxxh/open-agricola-i18n" }] },
  ],
  pq: [
    { section: "base", name: "各选各的 · 3–6 人", kind: "official", note: "45 张肖像、五张加一个问号、五轮 1、1、1、2、2 分、同分一起赢，照出版社规则书。", sources: [{ title: "Oink Games · Petiquette 官方页面", url: "https://oinkgames.com/en/games/analog/petiquette/", locator: "玩法介绍" }, { title: "Gigamic · Petiquette 法文规则书", url: "https://www.gigamic.com/jeux-de-voyage/1515-petiquette-3421277852517.html", locator: "规则书 PDF" }] },
    { section: "variant", name: "一起猜 · 2–6 人", kind: "official", note: "一个人先选，其他人合起来交一张，三样全同才算对上，照规则书的合作玩法。", sources: [{ title: "Gigamic · Petiquette 法文规则书", url: "https://www.gigamic.com/jeux-de-voyage/1515-petiquette-3421277852517.html", locator: "合作玩法" }] },
    { section: "house", name: "网上的安排", kind: "site", note: "选牌和看答案有倒计时，时间到了还没交就空着。一起猜默认每人主答一次，房主可以改成 1 到 9 轮。交牌由一个人点，他能交给别人。", sources: [] },
    { section: "house", name: "亮牌后的「规律」和画", kind: "site", note: "规律是网站按看得见的动物、帽子、数字数出来的，只给大家聊天用，不影响得分。肖像取自 19 世纪的动物书，帽子和画廊由本站制作，没有用原版的图。", sources: [] },
  ],
  tt: [
    { section: "base", name: "基础 40 关 · 2–4 人", kind: "official", note: "流程、判定和十章钟面照出版社规则书。「苏醒」「限制」「幻影」是官方章名，其他章名是本站起的。", sources: [{ title: "Libellud · Take Time 英文规则书", url: "https://cdn.svc.asmodee.net/production-libellud/uploads/2025/09/TT_RULES_EN_WEB.pdf", locator: "全文" }, { title: "Libellud · Take Time 简体中文规则书", url: "https://cdn.svc.asmodee.net/production-libelludv2/uploads/2026/08/TT_RULES_CNS_20250408_compressed.pdf", locator: "全文" }] },
    { section: "variant", name: "幻影 4 关", kind: "official", note: "会动的沙影雀，和一枚重生标记。每面钟的数字按实物照片和试玩录像核对。", sources: [{ title: "Libellud · Take Time: Mirage", url: "https://www.libellud.com/game/take-time-mirage/", locator: "扩展介绍" }] },
    { section: "variant", name: "重生标记", kind: "official", note: "打过全部 40 关以后，可以给任何一关加难度。盘面放不下的组合会自动关掉。", sources: [{ title: "Libellud · Take Time 英文规则书", url: "https://cdn.svc.asmodee.net/production-libellud/uploads/2025/09/TT_RULES_EN_WEB.pdf", locator: "Rebirth" }] },
    { section: "house", name: "会动的指针", kind: "site", note: "翻开以后，只要有一个起点能让钟打开，指针会自己走过去。", sources: [] },
    { section: "house", name: "参考目标", kind: "site", note: "商量时点「参考」给出的六个数，是本站按概率算的，不是官方攻略，照着放也不保证过关。", sources: [] },
    { section: "house", name: "自动重发", kind: "site", note: "少数几关光看牌背就知道不可能完成，网上会直接重新发牌。", sources: [] },
  ],
  fc: [
    { section: "base", name: "4–7 人", kind: "official", note: "照 Cosmodrome Games 2018 年的英文规则书。词、需求图和语言表照实物照片核对过，物品、星文和画面都是本站重画的。", sources: [{ title: "Cosmodrome Games · First Contact 英文规则书", url: "https://cs.uwaterloo.ca/~dtompkin/archive/dtlib/base/First%20Contact.pdf", locator: "全文" }] },
    { section: "base", name: "2–3 人", kind: "official", note: "默认照后来的 9 次机会找 8 件；早期的 10 次机会找 5 件也能选。", sources: [{ title: "First Contact 德文规则书", url: "https://berndwinkler.de/pdfs/FirstContact-Spielanleitung.pdf", locator: "第 6 页起" }] },
    { section: "house", name: "说明书没写清的", kind: "site", note: "各国说明书有出入的几条做成开房选项，默认值是本站定的。", sources: [] },
    { section: "house", name: "网上怎么记、怎么看", kind: "site", note: "当面问来的字自动记好。一个词最多记三个字。字幕照自己的笔记翻，结束后放真正的意思。画面和声音是本站原创。", sources: [] },
  ],
  bw: [
    { section: "base", name: "2024 新版 · 3–9 人", kind: "official", note: "5 轮、先到 50M，照 Grail Games 英文规则书。十个目标的数值来自实物牌面照片，其中「威尼斯赌场」「玛丽·安托瓦内特怀表」照中文版牌面。", sources: [{ title: "Grail Games · Millions of Dollars 英文规则书", url: "https://www.grailgames.games/s/RulesRole-S_MoD_EN.pdf", locator: "全文" }] },
    { section: "base", name: "2016 旧版 · 3–8 人", kind: "official", note: "8 轮、先到 20M，照 Matagot 英文规则书。十个地点里，「拉斯维加斯赌场」「乡村银行」的数值来自实战视频里念的牌面，没见到清晰照片。", sources: [{ title: "Matagot · Millions of Dollars 英文规则书", url: "https://ilo307.com/public/pdf/MT-MILLIONS-002_RULES_EN.pdf", locator: "全文" }, { title: "No Rolls Barred 实战视频", url: "https://www.youtube.com/watch?v=RWChk1oqBFU", locator: "20:53、31:52、49:59" }] },
    { section: "variant", name: "不能连着用同一个身份", kind: "official", note: "旧版说明书印出的可选玩法，推荐 4–8 人。", sources: [{ title: "Matagot 英文规则书", url: "https://ilo307.com/public/pdf/MT-MILLIONS-002_RULES_EN.pdf", locator: "第 4 页" }] },
    { section: "house", name: "说明书没写清的", kind: "site", note: "钱不够、并列最穷、没人留下等几条，没有找到官方答复。做成开房选项，默认值是本站定的。", sources: [] },
    { section: "house", name: "网上谈判", kind: "site", note: "出价先记着，对方点收下才付钱，付完就退出；开了价，几个人凑够就成交。大家的钱数都公开。画面和声音是本站原创。", sources: [] },
  ],
  mq: [
    { section: "base", name: "2021 年新版 · 4–12 人", kind: "official", note: "17 张面具、官方 A/B 配置、13 枚金币赢，照 Repos Production 英文规则书。", sources: [{ title: "Repos Production · Mascarade 英文规则书", url: "https://cdn.svc.asmodee.net/production-rprod/storage/games/mascarade-v2/mas-en02-rules-1626341519Kzvpd.pdf", locator: "全文" }] },
    { section: "variant", name: "玩家（Gamer）", kind: "official", note: "官方宣传卡，只在自选里出现。拿 3 枚，藏 1 到 3 枚让人猜，照出版社的单页规则。", sources: [{ title: "Repos Production · Gamer 宣传卡规则", url: "https://cdn.svc.asmodee.net/production-rprod/storage/downloads/games/mascarade-v2/mas-en02-goodie-gamer-rules-a4-1630998491lmOTj.pdf", locator: "全文" }] },
    { section: "house", name: "本站定的", kind: "site", note: "限时、提前表态、掉线由电脑代打，公开记录默认不写亮过的面具。面具、客人和声音是本站原创。", sources: [] },
  ],
  mz: [
    { section:"base", name:"基础版", kind:"official", note:"Kasper Lapp 设计，Ravensburger 出版。收礼、质疑和三张罚牌结束。", sources:[{title:"That's Not a Hat · 规则书",url:"https://bghub.org/r/thats-not-a-hat.pdf",locator:"英文第 2–11 页"}]},
    { section:"variant",name:"流行文化与隐姓埋名",kind:"official",note:"流行文化有 30 张万向牌，隐姓埋名用名字传递。",sources:[{title:"流行文化规则书",url:"https://product-files.ravensburger.cloud/manuals/663871.pdf"},{title:"隐姓埋名规则书",url:"https://product-files.ravensburger.cloud/manuals/664240.pdf"}]},
    { section:"house",name:"本站定的",kind:"site",note:"牌面和箭头分配为本站原创，蓝版万向数量为本站设定。别名、投票、超时和电脑接手按本站规则。",sources:[]},
  ],
  hg: [
    { section: "base", name: "经典 · 2–6 人", kind: "official", note: "56 张水果牌，正好 5 个按铃，按错每人赔一张，剩两人时最后一次铃，照 AMIGO 德文规则书 3.1 版。每种数量各几张，规则书没写，另按评测文章核对。", sources: [{ title: "AMIGO · Halli Galli 德文规则书", url: "https://blog.amigo-spiele.de/content/ap/rule/01700-DE-AmigoRule.pdf", locator: "全文" }, { title: "Brettspiele-Report · Halli Galli", url: "https://www.brettspiele-report.de/halli-galli/", locator: "牌的张数" }] },
    { section: "variant", name: "小丑 · 2–4 人", kind: "official", note: "8 种颜色，每色 6 张笑脸 1 张哭脸，两张同色笑脸按铃，照 AMIGO 英文规则书 3.0 版。", sources: [{ title: "AMIGO · Halli Galli Junior 英文规则书", url: "https://blog.amigo-spiele.de/content/ap/rule/07790-GB-AmigoRule.pdf", locator: "全文" }] },
    { section: "variant", name: "极限 · 2–6 人", kind: "official", note: "三种能按的情况、动物讨厌的水果、牌压到铃下面，照 AMIGO 德文规则书 2.0 版。64 张水果牌每种几张，是按玩家拍的实物数出来的，不是官方表格。", sources: [{ title: "AMIGO · Halli Galli Extreme 德文规则书", url: "https://blog.amigo-spiele.de/content/ap/rule/05700-DE-AmigoRule.pdf", locator: "全文" }, { title: "玩家实物照片", url: "https://ecomap.tistory.com/88", locator: "全部牌面" }] },
    { section: "variant", name: "音乐派对 · 2–4 人", kind: "official", note: "两张牌有两样相同就按，唱歌的李子也按，照 AMIGO 德文规则书 1.0 版。每种各两张是从开箱视频数的。", sources: [{ title: "AMIGO · Halli Galli Party 德文规则书", url: "https://www.mikes-gaming.net/anleitungen/amigo/Halli_Galli_Party_Anleitung.pdf", locator: "全文" }, { title: "开箱视频", url: "https://www.youtube.com/watch?v=MvgyKlWR7hg", locator: "牌面展示" }] },
    { section: "house", name: "规则书没写清的地方", kind: "site", note: "牌不够赔时从左边第一位起一人一张，赔完为止。按完铃要等下一张翻开才能再按。同一时刻几个人都按错，只罚最先的。谁都没牌翻又没人按，等 5 秒各自收回重翻，连着三次就数牌。两个人玩固定打到一个人拿光。", sources: [] },
    { section: "house", name: "网上加的地方", kind: "site", note: "比的是看见新牌到按下去用了多久，不看谁的信号先到。没按的话几秒后替你翻牌，也可以选自动翻。可以设时间上限，到点后下一次按铃结束。", sources: [] },
  ],
  clever: [
    { section: "base", name: "初代经典、四代经典、四代挑战、红狐混合 · 1–4 人", kind: "official", note: "2026-12-26 拿出版社的德文规则书和印刷盘面逐条、逐格对过。选骰、银盘、各区填法、奖励和计分都照原版。", sources: [{ title: "Schmidt Spiele · Ganz schön clever Deluxe 德文规则书", url: "https://www.schmidtspiele.de/files/Retail/72dpi_PNG/49443_Ganz%20sch%C3%B6n%20clever_Deluxe_DE.pdf", locator: "第 2–10 页（初代经典），第 11–16 页（红狐混合）" }, { title: "Schmidt Spiele · Clever 4Ever 德文规则书", url: "https://www.schmidtspiele.de/files/Produkte/4/49203%20-%20Kniffel%C2%AE/49424_Clever_4ever_DE.pdf", locator: "全文" }, { title: "Schmidt Spiele · Clever 4Ever Challenge I 德法文规则", url: "https://www.schmidtspiele.de/files/Retail/72dpi_PNG/49441_Clever_4ever_Challenge_I_DE-FR.pdf", locator: "全文，盘面另对照官网商品图" }] },
    { section: "base", name: "初代挑战、二代经典、三代经典、三代挑战 · 1–4 人", kind: "official", note: "2026-12-27 拿出版社的规则书、挑战纸和印刷盘面逐条、逐格对过，没有发现不一致。初代挑战照 2020 年修订版。", sources: [{ title: "Schmidt Spiele · Ganz schön clever Challenge I 德法文双面纸", url: "https://www.schmidtspiele.de/files/Produkte/5/49363%20-%20Ganz%20sch%C3%B6n%20clever%20%E2%80%93%20Challenge%20I%20Block%2012%20Stk/49363_Ganz_schoen_clever_Challenge_I_DE-FR.pdf", locator: "正反两面" }, { title: "Schmidt Spiele · Twice as Clever 英文规则书", url: "https://www.schmidtspiele.de/files/Retail/72dpi_PNG/88234_Twice_as_clever_GB.pdf", locator: "全文，盘面在第 1 页" }, { title: "Schmidt Spiele · Clever hoch drei 德文规则书", url: "https://www.schmidtspiele.de/files/Retail/300dpi_JPG/49384_Clever_Hoch_Drei_DE.pdf", locator: "全文" }, { title: "Schmidt Spiele · Clever hoch drei Challenge I 德法文规则", url: "https://www.schmidtspiele.de/files/Retail/72dpi_PNG/49401_Clever_Hoch_Drei_Challenge_I_DE-FR.pdf", locator: "全文，盘面另对照官网商品图" }] },
    { section: "base", name: "二代挑战 · 1–4 人", kind: "secondary", note: "绿区先填左右都行，照出版社的补充纸。盘面每一格对照过玩家拍的实体计分纸，没有发现不一致。", sources: [{ title: "Schmidt Spiele · Doppelt so clever Challenge I 德法文补充", url: "https://www.schmidtspiele.de/files/Produkte/5/49364%20-%20Doppelt%20so%20clever%20%E2%80%93%20Challenge%20I%20Block%2012%20Stk/49364_Doppelt_so_clever_Challenge_I-DE_FR.pdf", locator: "第 2 页" }, { title: "Brettspiele-Report · 挑战纸实拍", url: "https://www.brettspiele-report.de/doppelt-so-clever-challenge-1/", locator: "计分纸照片" }] },
    { section: "house", name: "资料没写清的地方", kind: "site", note: "三代经典蓝区不能连续写 7；四代挑战灰区从左侧入口进；四代挑战用 3 个抛光换的额外骰，和普通额外骰一样在选完骰以后用；最低区是负分时狐狸也按负分算；总分一样先比最高的一区，再一样就并列。", sources: [] },
    { section: "house", name: "单人分档", kind: "site", note: "挑战盘借用经典盘的分档作参考，资料里没列的分数会写明。", sources: [] },
    { section: "house", name: "网上加的地方", kind: "site", note: "落笔前先预演加几分、领什么奖励。联机时有人掉线 45 秒，由电脑先代走，回来能接着玩。插画全部原创。", sources: [] },
  ],
  dy: [
    { section: "base", name: "基础规则、两两一队 · 2–5 人", kind: "official", note: "八种动物的本事、三种凑法、放回重翻、半冠和整冠、4 人两两一队，照出版社英文规则书 V1.2，再和日文规则书对过。中文名是本站译的，插画全部重画。", sources: [{ title: "CMON · Collect! 英文规则书 V1.2", url: "https://www.cmon.com/wp-content/uploads/2026/04/Collect-Rulebook_WebVersion1-2.pdf", locator: "全文" }] },
    { section: "variant", name: "扩展：孔雀、螳螂", kind: "official", note: "孔雀替掉鳄鱼，螳螂替掉变色龙，能只换一种，也能都换。螳螂必须拿掉自己一张。", sources: [{ title: "CMON · Sharp & Shimmer 扩展说明 V2", url: "https://www.cmon.com/wp-content/uploads/2026/12/CLT002_Rules_Leaflet_v2_Web.pdf", locator: "第 1 页" }] },
    { section: "house", name: "规则书没写清的地方", kind: "site", note: "鳄鱼不能叼走刚打出的自己，螳螂可以拿掉自己。平局后由这一轮先手的下一家先来。六种动物加一张百搭，算凑齐七种。别人的回合里你被凑成了，要等到你自己的回合结束时还在才算。最后一张翻完，先用完本事再判平局。", sources: [] },
    { section: "house", name: "网上加的地方", kind: "site", note: "每一步有时间，到点由电脑代走。会标出谁差一张、谁已经凑成。聊天换成几句短话。", sources: [] },
  ],
  fn: [
    { section: "base", name: "标准规则 · 2–5 人", kind: "official", note: "110 张牌的张数、成群门槛、放鸟、补排、摸牌、重新发牌和三种结束方式，照出版社规则书。牌名是本站译的，插画全部重画。", sources: [{ title: "Pandasaurus Games · CuBirds 英文规则书", url: "https://pandasaurusgames.com/products/cubirds", locator: "规则书全文" }, { title: "Catch Up Games · CuBirds 法文原书", url: "https://catchupgames.com/media/cubirds/regles_cubirds.pdf", locator: "全文" }] },
    { section: "variant", name: "高手：开局没有收藏", kind: "official", note: "照俄文版规则书。只改开局，其余和标准一样。", sources: [{ title: "Эврикус · CuBirds 俄文规则书", url: "https://images.firma-gamma.ru/files/instructions-pr/G/9/3/d/0/40037539872/BG-11039_instruction_rus.pdf", locator: "第 12 页" }] },
    { section: "variant", name: "抢收藏", kind: "official", note: "设计师 Stefan Alexander 本人写的变体：先出完手牌的人，从手牌最多的对手那里拿一只收藏。", sources: [{ title: "Board Game Circus · 设计师答复", url: "https://boardgamecircus.com/wp-content/uploads/2019/07/CuBirdsVariante.jpg", locator: "整张图" }] },
    { section: "variant", name: "单人对罗宾", kind: "official", note: "照荷兰发行商的单人规则。罗宾每回合给每一排各翻一张牌，哪头夹得多放哪头。", sources: [{ title: "Tabletopia · CuBirds 荷兰文规则书", url: "https://c.tabletopia.com/games/cubirds/rules/nl/oth", locator: "单人玩法" }] },
    { section: "house", name: "规则书没写清的地方", kind: "site", note: "打到一半牌堆和弃牌加起来不够两张，就不能摸牌。该补的那一排先空着，等有弃牌了再补。抢收藏时手牌一样多，由抢的人选。", sources: [] },
    { section: "house", name: "网上加的地方", kind: "site", note: "每一步有时间，到点由电脑代走。放之前会先告诉你能带走几只。聊天换成几句短话。", sources: [] },
  ],
  ds: [
    {section:"base",name:"深海任务",kind:"physical",note:"合作方提供的英文规则书第 3–22 页及航海日志第 8、10、15、16、18、21 页。",sources:[]},
    {section:"house",name:"本站开放范围",kind:"site",note:"航海日志 32 关和自由练习都能玩，派对从第 1 关开始，再开一局就接着打。96 种任务的文字与难度依据网友整理的资料，与规则书、日志或实物冲突时以后者为准。双人由船长操作托诺娅，规则书没写清双人怎么求救换牌，暂不开放。",sources:[]},
  ],
  wft: [
    { section: "base", name: "竞争和组队 · 2–6 人", kind: "official", note: "90 张移动牌、九座塔、进城、装药水、8 个基础法术、大师玩法、两人一队，照德国出版社的英文规则书和答疑核对。画面和文字都是本站自己做的。", sources: [{ title: "ABACUSSPIELE · 英文规则书", url: "https://abacusspiele.de/wp-content/uploads/2023/11/WandelndeTuerme_Regel_EN__Korr210623_low.pdf", locator: "第 2–7 页" }, { title: "ABACUSSPIELE · 官方答疑", url: "https://abacusspiele.de/wp-content/uploads/2022/07/WandelndeTuerme_FAQ_EN.pdf", locator: "第 1–2 页" }] },
    { section: "variant", name: "单人和合作", kind: "official", note: "整副牌用完之前全员进城，可以带药水和 3 个法术，也可以不带。", sources: [{ title: "ABACUSSPIELE · 单人和合作规则", url: "https://abacusspiele.de/wp-content/uploads/2022/07/WandelndeTuerme_SoloGame_EN.pdf", locator: "全文" }] },
    { section: "variant", name: "奇妙魔塔和几套小法术", kind: "official", note: "喷泉、蛛网、女巫、渡鸦、魔法塔，还有迷你法术包、两个赠品和波兰第二包，一共 29 个法术，开房时各自打开。2026 年的第二扩展还没有公开规则，没有做。", sources: [{ title: "ABACUSSPIELE · The Magic Tower 英文规则书", url: "https://abacusspiele.de/wp-content/uploads/2025/08/WT_TheMagicTower_Rules_EN.pdf", locator: "全文" }, { title: "Capstone Games · 迷你法术包规则", url: "https://capstone-games.com/cdn/shop/files/Spell_Packs_Rulebook_75mmx225mm_JR03_CMYK.pdf?v=12145310115623808938", locator: "全文" }, { title: "Rebel · 第二包规则（波兰文）", url: "https://files.rebel.pl/files/instrukcje/Instrukcja_Wedrujace-wieze-Zestaw-2.pdf", locator: "全文" }] },
    { section: "house", name: "规则书没写清的地方", kind: "site", note: "第二张牌能不能弃掉、替别人送人进城算不算结束回合、两个人一起进城城堡挪几次、骰子掷一颗还是两颗，各版写法不同，由房主选。组队时满瓶合着用、猜错会看到那一层底下是谁、打满 60 轮按进度算，是本站定的。", sources: [] },
  ],
  moa: [
    { section: "base", name: "拍卖版 · 3–5 人", kind: "official", note: "70 张画、五种拍卖、四季、发牌张数、第五幅收场、前三名加 30、20、10 万、累计价钱，照英文规则书核对。画家、画和文字都是本站自己做的。这是拍卖版，和后来 95 张的卡牌版是两款游戏。", sources: [{ title: "CMON · Modern Art 英文规则书", url: "https://www.cmon.com/wp-content/uploads/2023/06/MA_Rulebbok_Artbook_v18-low.pdf", locator: "第 2–5、28 页" }, { title: "Mayfair 波兰授权版规则", url: "https://repository.rebel.pl/files/instrukcje/ModernArt.pdf", locator: "第 4、7–8 页" }] },
    { section: "variant", name: "双拍分钱、最后一张", kind: "official", note: "两个人合卖双拍时归后配的人还是平分，所有人手牌打光的最后一张拍不拍，各版规则书写法不同，房主开局前选。", sources: [{ title: "CMON · Modern Art 英文规则书", url: "https://www.cmon.com/wp-content/uploads/2023/06/MA_Rulebbok_Artbook_v18-low.pdf", locator: "第 4、28 页" }, { title: "Fractal · 西班牙文规则书", url: "https://fractaljuegos.com/wp-content/uploads/2025/11/Arte-moderno.pdf", locator: "第 12 页" }] },
    { section: "variant", name: "三人局加一份没人的牌", kind: "official", note: "规则书里的三人变化，由卖家决定翻不翻。「由买到的人决定」是玩家间的另一种说法，也能选。", sources: [{ title: "CMON · Modern Art 英文规则书", url: "https://www.cmon.com/wp-content/uploads/2023/06/MA_Rulebbok_Artbook_v18-low.pdf", locator: "第 5 页" }] },
    { section: "variant", name: "两人局", kind: "community", note: "多数规则书写的是 3–5 人。两人局是玩家想出来的玩法，DiceTree 版的规则书收录过：多两个没人的席位，轮到时自动翻一张，只算张数。", sources: [{ title: "DiceTree · Modern Art 英文规则书", url: "https://dicetreegames.com/home/web/products/ma_rulebook_3rd_EN.pdf", locator: "第 5 页" }] },
    { section: "house", name: "规则书没写清的地方", kind: "site", note: "只剩 0 万又轮到定价时，可以标 0 万，也可以让画直接归自己，由房主选。没人出价白拿、双拍没配上以后能不能翻没人的牌，也由房主选。双拍问谁有画可配时，大家同时悄悄交，再按座位顺序算。最后钱一样多就并列。", sources: [] },
    { section: "house", name: "网上加的地方", kind: "site", note: "公开拍卖有人加价后等 8 秒，没人再加就落槌，快慢能选。现金默认只有自己看得到。掉线 45 秒后由电脑代打，回来接着玩。", sources: [] },
  ],
  sky: [
    { section: "base", name: "基本流程 · 2 人", kind: "official", note: "讨论、掷骰、轮流放骰子、仪表盘每个位置的作用、降落条件和失败条件，照出版社英文规则书。插图是本站自己做的，说明文字是本站自己写的。", sources: [{ title: "Sky Team · 英文规则书", url: "https://www.scorpionmasque.com/sites/scorpionmasque.com/files/st_rules01_en_06jun2023.pdf", locator: "全文" }] },
    { section: "variant", name: "基础盒 21 条航线", kind: "official", note: "燃油、漏油、风、冰面、实习生、限时和能力牌，照出版社的飞行日志，每条航线逐格对过。", sources: [{ title: "Sky Team · 英文飞行日志", url: "https://www.scorpionmasque.com/sites/scorpionmasque.com/files/st_rules02_en_06jun2023.pdf", locator: "全文" }] },
    { section: "variant", name: "湍流扩展", kind: "official", note: "低能见度、颠簸、警报、通讯中断和引擎停机，照扩展规则书。", sources: [{ title: "Sky Team: Turbulence · 英文规则书", url: "https://www.scorpionmasque.com/sites/scorpionmasque.com/files/st-ex_rules_en_21aug2024.pdf", locator: "全文" }] },
    { section: "variant", name: "重飞和明信片航线", kind: "official", note: "航线照出版社的可打印文件。明信片航线里有几条官方文件没有逐格写清，参考了网友整理的数据，出处在下面。", sources: [{ title: "Sky Team · 可打印航线", url: "https://www.scorpionmasque.com/Skyteam/documents/ST_Print%26Play_EN.pdf", locator: "全文" }, { title: "sky-team-flight-bag（CC BY-SA 4.0，jackyko1991）", url: "https://github.com/jackyko1991/sky-team-flight-bag", locator: "航线数据" }] },
    { section: "house", name: "网上加的地方", kind: "site", note: "掷骰前的商量换成几句短话，掷完就不能发。放下骰子前会先告诉你结果，马上会输的走法会提醒。每一步有时间，可以关掉。掉线后由电脑代飞，回来接着玩。", sources: [] },
    { section: "house", name: "规则书没写清的地方", kind: "site", note: "同一颗骰子既触发天气又触发同步时，先算天气。湍流扩展的南极航线只有 6 只企鹅可放。燃油用到 0 还能飞，再少才输。", sources: [] },
  ],
  ed: [
    { section: "base", name: "基本流程和自然之星 · 1–4 人", kind: "official", note: "放牌、河、宝石、复苏、爱心、圆片和胜负，照英文规则书第四版。", sources: [{ title: "Eternal Decks 英文规则书第四版", url: "https://drive.google.com/file/d/1y6KHGb29apmAuTZL5P1xxDg3jdSlEylW/view", locator: "第 4–27 页" }] },
    { section: "variant", name: "幽灵镇、迷宫、守门人、静默、龙", kind: "official", note: "六章各自的目标、难度和进阶玩法，照规则书后半本。每副牌的数字和颜色照规则书上的图逐张对过。", sources: [{ title: "Eternal Decks 英文规则书第四版", url: "https://drive.google.com/file/d/1y6KHGb29apmAuTZL5P1xxDg3jdSlEylW/view", locator: "第 30–54 页" }] },
    { section: "variant", name: "单人和练习", kind: "official", note: "一个人玩时操作两三副手牌，用圆片换抽牌次数。练习模式拿掉能力牌，叫醒九个族就过关。", sources: [{ title: "Eternal Decks 英文规则书第四版", url: "https://drive.google.com/file/d/1y6KHGb29apmAuTZL5P1xxDg3jdSlEylW/view", locator: "练习、单人两节" }] },
    { section: "house", name: "规则书没写清的地方", kind: "site", note: "同一回合又赢又输时算赢；能力牌没有东西可选也能打出去；双色牌放下以后，左右颜色不再变。迷宫的谜题不能转，可以整块平移。", sources: [] },
    { section: "house", name: "网上加的地方", kind: "site", note: "每一步有时间，可以关掉。掉线后由电脑代打，回来能接着玩。聊天换成几句短话。故事模式还没有做。", sources: [] },
  ],
  gd: [
    { section: "base", name: "升级赛 · 4 人", kind: "official", note: "牌型大小、逢人配、升级、过 A、进贡还贡、抗贡和接风，照国家竞技掼蛋规则的转载全文，再用几所高校的赛事规则逐条对过。", sources: [{ title: "竞技掼蛋规则（转载全文）", url: "https://guanjunzhilu.com/2024/07/25/", locator: "2024-07-25 刊出的规则全文" }, { title: "掼蛋玩法和各地差异", url: "https://www.theworldatplay.com/zh-CN/games/guandan", locator: "全文" }] },
    { section: "variant", name: "团团转 · 4 人", kind: "secondary", note: "搭档每副由明牌决定，各算各的分，固定打 2，不进贡。", sources: [{ title: "团团转玩法说明", url: "https://hy.lingti.com/guide/tuantuanzhuan", locator: "全文" }] },
    { section: "variant", name: "六人局 · 三副牌", kind: "secondary", note: "六人掼蛋没有统一的竞赛规则，计分和抗贡照两份网上流传的打法整理。", sources: [{ title: "六人掼蛋规则", url: "https://www.tractorcardgame.com/2026/03/6人掼蛋", locator: "六人掼蛋" }] },
    { section: "house", name: "可以改的规矩", kind: "site", note: "打 A 三次不过退回 2、双下升 4 级是一些地方的打法，默认不开。「不洗牌」怎么收牌、切牌、发牌是本站自己定的。", sources: [] },
  ],
  ct: [
    { section: "base", name: "基本规则、固定地图、随机地图 · 3–4 人", kind: "official", note: "地块、数字、港口、造价、发展牌张数和回合流程，照出版社 2025 年英文规则书逐条对过。插图是本站自己做的，说明文字是本站自己写的。", sources: [{ title: "CATAN · 英文规则书（2025）", url: "https://www.catan.com/sites/default/files/2025-03/CN3081%20CATAN%E2%80%93The%20Game%20Rulebook%20secure%20%281%29.pdf", locator: "全文" }] },
    { section: "base", name: "5–6 人", kind: "official", note: "更大的岛、多出来的牌，还有每回合后隔两位的人可以顺便建造，照 5–6 人扩展的英文规则书。", sources: [{ title: "CATAN 5–6 · 英文规则书（2025）", url: "https://www.catan.com/sites/default/files/2025-03/CN3082%20CATAN%20%E2%80%93%205-6%20Rulebook%202025%20reduced.pdf", locator: "全文" }] },
    { section: "variant", name: "航海家 · 3–6 人", kind: "official", note: "驶向新海岸、四座岛屿、迷雾群岛、穿越沙漠、被遗忘的部落、卡坦的布匹、海盗群岛、卡坦奇观、新世界，地图和获胜条件照英文规则书逐图对过。", sources: [{ title: "CATAN Seafarers · 英文规则书（2025）", url: "https://www.catan.com/sites/default/files/2025-03/CN3083%20CATAN%E2%80%93Seafarers%20Rulebook%202025%20secured%20reduced.pdf", locator: "全文" }, { title: "CATAN Seafarers 5–6 · 英文规则书（2025）", url: "https://www.catan.com/sites/default/files/2025-03/CN3084%20CATAN%20%E2%80%93%20Seafarers_%205-6%20Player_%20Rulebook.pdf", locator: "全文" }] },
    { section: "variant", name: "城市与骑士 · 3–6 人", kind: "official", note: "骑士、商品、进步牌、大都会和蛮族攻城照英文规则书。进步牌和城市建筑的中文名是本站先用的叫法。", sources: [{ title: "CATAN Cities & Knights · 英文规则书（2025）", url: "https://www.catan.com/sites/default/files/2025-03/CN3087%20CATAN%E2%80%93Cities%26Knights_%20Rulebook.pdf", locator: "全文" }, { title: "CATAN Cities & Knights 5–6 · 英文规则书（2025）", url: "https://www.catan.com/sites/default/files/2025-03/CN3088%20CATAN%E2%80%93Cities%20%26%20Knights%205-6_%20Rulebook.pdf", locator: "全文" }] },
    { section: "variant", name: "商人与蛮族 · 2–6 人", kind: "official", note: "五个剧本，加上好心强盗、卡坦港口、事件牌和两人卡坦，照英文规则书。规则书没说清的几处，本站先按说明里写的来。", sources: [{ title: "CATAN Traders & Barbarians · 英文规则书（2025）", url: "https://www.catan.com/sites/default/files/2025-04/CN3089%20CATAN%20%E2%80%93%20T%26B%20Rulebook.pdf", locator: "全文" }, { title: "CATAN Traders & Barbarians 5–6 · 英文规则书（2025）", url: "https://www.catan.com/sites/default/files/2025-04/CN3090%20CATAN%20%E2%80%93%20T%26B%205-6%20Expansion%20Rulebook.pdf", locator: "全文" }] },
    { section: "variant", name: "探险家与海盗 · 2–6 人", kind: "official", note: "五个剧本、三项任务照英文规则书和任务册。陆地在望最多 4 人。", sources: [{ title: "CATAN Explorers & Pirates · 英文规则书（2025）", url: "https://www.catan.com/sites/default/files/2025-04/CN3085%20CATAN%20%E2%80%93%20E%26P%20Rulebook.pdf", locator: "全文" }, { title: "CATAN Explorers & Pirates · 任务册（2025）", url: "https://www.catan.com/sites/default/files/2025-04/CN3085%20CATAN%20%E2%80%93%20E%26P%20Missions.pdf", locator: "全文" }, { title: "CATAN Explorers & Pirates 5–6 · 英文规则书（2025）", url: "https://www.catan.com/sites/default/files/2025-04/CN3086%20CATAN%20%E2%80%93%20E%26P%205-6%20Expansion%20Rules.pdf", locator: "全文" }] },
    { section: "house", name: "网上改的地方", kind: "site", note: "基础岛默认 10 分获胜；房主可以改成 8 分或 12 分，这两档规则书里没有。先手由系统随机抽，代替掷骰子比大小。", sources: [] },
  ],
  mb: [
    { section: "base", name: "基本规则 · 2 人", kind: "official", note: "回合、夺心魔虫、攻击和挡、五种本领的结算，照出版社「初遇」英文规则书和官方问答。", sources: [{ title: "Nerdlab · Mindbug First Contact 英文规则书", url: "https://mindbug.me/wp-content/uploads/2022/02/mindbug_rulebook-V6.pdf", locator: "全文" }, { title: "Nerdlab · 官方问答", url: "https://mindbug.me/faq/", locator: "剧毒、坚韧、猎手" }] },
    { section: "base", name: "先手、同时阵亡的先后", kind: "official", note: "力量大的先手、几个效果同时发生由当前回合的人排先后，照出版社后来的合订规则书。", sources: [{ title: "Nerdlab · Mindbug Battlefruits 英文规则书", url: "https://mindbug.me/wp-content/uploads/2025/08/mindbug-rulebook-BATTLEFRUITS-KINGDOM-AND-GALAXY-ENGLISH-120x170mm.pdf", locator: "第 8–11、20–27 页" }] },
    { section: "base", name: "44 种生物：初遇 32 种、新仆从 12 种", kind: "community", note: "每张牌的力量和效果照玩家整理的牌表，和资料包逐张对过。中文牌名和说明是本站写的，插图是本站自己做的。", sources: [{ title: "Ryan Ascherr · Mindbug 牌表", url: "https://ryanascherr.github.io/mindbug/", locator: "First Contact、New Servants" }] },
    { section: "house", name: "网上改的地方", kind: "site", note: "生命可以选 3 或 5，夺心魔虫可以选 1–3 只，牌也可以只用初遇。默认是规则书的 3 条命、2 只，两包一起洗。", sources: [] },
  ],
  mt: [
    { section: "base", name: "基本规则 · 2–8 人", kind: "official", note: "布 1 张陷阱、摸牌或出牌、正好 10 张喊「松饼时间」，照出版社 2019 年英文规则书。中文牌名和效果是本站自己写的。", sources: [{ title: "Big Potato · Muffin Time 英文规则书（2019）", url: "https://www.ehgaming.com/wp-content/uploads/2020/10/Muffin-Time-card-game-rules.pdf", locator: "全文" }] },
    { section: "base", name: "230 张牌：基础 120、派对 40、彩虹 40、众筹 30", kind: "community", note: "每张牌的效果照玩家对着实物整理的牌表。几版写法不一样的，按最早的英文版。2026 年黄盒新加的 50 张没有完整牌面，没有放进来。", sources: [{ title: "RTenjo · 实物盘点牌表", url: "https://www.reddit.com/r/TomSka/comments/hrjq1h/asdf_movie_muffin_time_card_game_card_list_facts/", locator: "全表" }] },
    { section: "house", name: "网上改的地方", kind: "site", note: "比身高、比脚大这类牌，换成不涉及隐私的小问题。干瞪眼、抢东西改成按钮抢按。要抓别人说话、动作的陷阱，靠自己点开指认，对方不认就全桌投票。开局可以关掉这些真人互动牌。", sources: [] },
  ],
  tg: [
    { section: "base", name: "基础规则、挑战牌、专家牌 · 3–6 人", kind: "official", note: "筹码、亮牌、金库、警报、10 张挑战和 10 位专家，照出版社英文规则书。中文牌名是本站译的。", sources: [{ title: "KOSMOS · The Gang 英文规则书", url: "https://cdn.shopify.com/s/files/1/0104/6331/3977/files/683887_TheGang_Manual-Web_051624.pdf?v=1780594213", locator: "全文" }] },
    { section: "base", name: "7–10 人和撤退筹码", kind: "official", note: "0 星筹码、撤退筹码的枚数和放法，照出版社多人扩充的规则书。", sources: [{ title: "KOSMOS · The Gang 7–10 人规则书", url: "https://cdn.shopify.com/s/files/1/0104/6331/3977/files/683891-TheGang710-Manual.pdf?v=1780594137", locator: "全文" }] },
    { section: "variant", name: "小丑、特殊金库、荷官、奥马哈、七张梭哈、香蕉船、换牌投票", kind: "official", note: "照豪华版英文规则书。单副牌不够发的人数会直接关掉，不会偷偷加牌。", sources: [{ title: "Thames & Kosmos · The Gang Deluxe Edition", url: "https://thamesandkosmos.com/products/the-gang-deluxe-edition", locator: "规则书第 12–19 页" }] },
    { section: "variant", name: "6 种秘密工具", kind: "official", note: "照 2025 年单独出的工具包，最多 6 人用。豪华版的 10 张工具有 4 张没有公开牌面，没有放进来。", sources: [{ title: "IELLO · The Gang 工具与金库", url: "https://iello.fr/jeux/the-gang-equipements-et-coffres/", locator: "组件说明" }, { title: "Undécent · 实物评测", url: "https://undecent.fr/2026/06/16/test-the-gang/", locator: "工具牌照片" }] },
    { section: "house", name: "网上改的地方", kind: "site", note: "最后一枚筹码被拿走，这一轮马上定下来，按钮会提前变红提醒。每一步有时间，到点由电脑代拿。聊天换成几句不会泄密的话。请专家要全员同意，半分钟没回应算同意。", sources: [] },
    { section: "house", name: "规则书没写清的地方", kind: "site", note: "0 星和 1 星的牌完全一样大时，按平手算对。一起猜的时候没猜成一致，按票数最多的算。撬棍一次开到两座带锁的金库，两道锁都在下一场生效。", sources: [] },
    { section: "house", name: "没有做的部分", kind: "site", note: "对抗版 The Gang: Rivals，和玩家自己写的两人玩法。人不够可以加电脑。", sources: [] },
  ],
  bb: [
    { section: "base", name: "基本规则、装备、角色 · 2–5 人", kind: "official", note: "剪线、提示、引爆盘、18 件装备和 5 种随身装备，照出版社规则书；说不清的地方照官方问答。", sources: [{ title: "Cocktail Games · Bomb Busters 英文规则书", url: "https://www.cocktailgames.com/wp-content/uploads/2023/10/BombBusters_rules_EN.pdf", locator: "全文" }, { title: "Cocktail Games · 官方问答（2026-10-30 版）", url: "https://www.cocktailgames.com/nos-jeux/bomb-busters-faq/", locator: "各关问答" }] },
    { section: "variant", name: "第 1–66 关", kind: "official", note: "61 关照任务卡一张张核对过，关名是本站起的。第 19、30、42、54、66 关要边听官方录音边玩，没有做。", sources: [{ title: "Cocktail Games · Bomb Busters", url: "https://www.cocktailgames.com/jeu/bomb-busters/", locator: "任务卡" }] },
    { section: "variant", name: "第 67–71 关", kind: "official", note: "出版社后来免费送的五关。第 72 关是 12 到 30 人的大型活动玩法，没有做；另卖的 Pro 扩展 11 关没有公开卡面，也没有做。", sources: [{ title: "第 67 关", url: "https://www.cocktailgames.com/wp-content/uploads/2023/10/Mission67_cite.pdf" }, { title: "第 68–70 关", url: "https://www.cocktailgames.com/wp-content/uploads/2023/10/Mission686970.pdf" }, { title: "第 71 关", url: "https://www.cocktailgames.com/wp-content/uploads/2023/10/Mission71_stvalentin.pdf" }] },
    { section: "house", name: "网上改的地方", kind: "site", note: "每一步有时间，到点由电脑代做。发言改成五个表情，不会说漏手里的线。抢着剪的几关，电脑会等真人一会儿。第 25 关说没说数字，由队长自己按。", sources: [] },
  ],
  wl: [
    { section: "base", name: "基础版 · 2–5 人", kind: "official", note: "开局、拿牌、出牌、付费、能力、奖励、三场雪和算分，照出版社 2026 年 2 月的英文规则书。", sources: [{ title: "Lookout · Forest Shuffle 英文规则书", url: "https://www.lookout-spiele.de/upload/en_forrestshuffle.html_Forest_Shuffle_175_Rules_EN_WEB_260209.pdf", locator: "全文" }] },
    { section: "base", name: "57 种动植物", kind: "official", note: "每一种的费用、住哪一面、张数、能力、奖励和得分，照出版社 2026 年 5 月的牌表。中文说明是本站重写的。", sources: [{ title: "Lookout · Forest Shuffle 牌表", url: "https://www.lookout-spiele.de/upload/en_forrestshuffle.html_Forest_Shuffle_175_Appendix_EN_WEB_260518.pdf", locator: "基础版部分" }] },
    { section: "variant", name: "高山、林缘", kind: "official", note: "各 36 张。每一种的费用、位置、张数、能力、奖励和得分，照出版社 2026 年 5 月的牌表。", sources: [{ title: "Lookout · Forest Shuffle 牌表", url: "https://www.lookout-spiele.de/upload/en_forrestshuffle.html_Forest_Shuffle_175_Appendix_EN_WEB_260518.pdf", locator: "高山、林缘部分" }, { title: "Lookout · Alpine 官方页面", url: "https://www.lookout-spiele.de/en/games/forestshufflealpine.html" }] },
    { section: "variant", name: "珍稀牌、特殊山洞", kind: "official", note: "15 张珍稀牌和 5 个山洞，照《探索》的英文规则书。鹳和槲寄生按牌表收 1 张，个别印次不一样。", sources: [{ title: "Lookout · Exploration 英文规则书", url: "https://www.lookout-spiele.de/upload/en_exploration.html_Mischwald_Entdeckungen_Regeln_EN_V7.pdf", locator: "全文" }] },
    { section: "house", name: "圣诞冷杉提前定", kind: "site", note: "第三场雪翻出来时，圣诞冷杉默认挡下。主人想让它结束，点开那棵树改掉就行，不用全桌停下来等。", sources: [] },
    { section: "base", name: "哪两种印在同一张牌上", kind: "secondary", note: "每张牌印着哪两种、带什么叶子，照玩家整理的实体牌表逐张抄下来。基础版 161 张里有 49 张和官方图例对得上，其余没有和实体牌逐张核对。", sources: [{ title: "玩家整理的逐张牌表", url: "https://github.com/Augustine-C/forest-shuffle/blob/3f7981ec6c73838e593ed12b69a36a3fad25ca50/server/src/game/data/cardsData.json", locator: "全文" }] },
    { section: "house", name: "能力和奖励可以不用", kind: "site", note: "免费放牌、藏牌、一次放几张这类能力，可以少做或不做；摸牌的能力自动生效，手满 10 张就停。", sources: [] },
    { section: "house", name: "没有做的部分", kind: "site", note: "先选牌再开局的玩法、单人模式和促销牌没有做。沼委陵菜的叶子颜色没有找到资料，是本站定的。", sources: [] },
  ],
  gc: [
    { section: "base", name: "基础版 · 4–8 人", kind: "official", note: "底细、枪、装备、受伤和胜负照出版社第四版英文规则书。4 到 7 人用几张底细，来自较早版本的说明，第四版没有逐张核对过。", sources: [{ title: "Overworld Games · Good Cop Bad Cop 第四版英文规则书", url: "https://pullthepingames.com/images/rules/goodcopbadcop/gcbc_4th_edition_rules_english.pdf", locator: "全文" }] },
    { section: "variant", name: "潜伏战线", kind: "official", note: "13 张卧底牌照第二版规则书，走私客是官方单独发行的一张。只加了看得清牌面的 3 种装备，另外 7 种没有放进来。", sources: [{ title: "Undercover 第二版英文规则书", url: "https://pullthepingames.com/images/rules/gcbcuc/undercover_2nd_edition_rules_english.pdf", locator: "全文" }] },
    { section: "variant", name: "晋升", kind: "official", note: "勋章、22 张晋升牌和 10 种装备，照第二版规则书。", sources: [{ title: "Promoted 第二版英文规则书", url: "https://pullthepingames.com/images/rules/gcbcpt/promoted_2nd_edition_rules_english.pdf", locator: "全文" }] },
    { section: "variant", name: "僵尸", kind: "official", note: "照第一版规则书。装备「闹钟」的图和说明互相矛盾，没有放进来。", sources: [{ title: "Zombies 英文规则书", url: "https://pullthepingames.com/images/rules/gcbczom/zombies_1st_edition_rules_english.pdf", locator: "全文" }] },
    { section: "house", name: "用装备的时间", kind: "site", note: "桌上可以随时喊停用装备，网上改成别人宣布行动后等一会儿：开枪 14 秒，其他 7 秒。只问用得上的人，也可以打开「不是开枪就别问我」。", sources: [] },
    { section: "house", name: "规则书没写清的地方", kind: "site", note: "头盔挡下的那一枪也算用掉行动，枪放回桌上。污染和栽赃落在同一张上就抵消。军火贩子叫的人可以不拿枪。输血要两位首领都翻开。朝僵尸开枪，枪能留着。勋章和晋升牌只跟着这间房。", sources: [] },
    { section: "house", name: "没有做的部分", kind: "site", note: "扩展一次只能开一种。「炸弹客与叛徒」、三人局和旧版的牌没有做。", sources: [] },
  ],
  ld: [
    { section: "base", name: "合作玩法（入门、标准）· 2–10 人", kind: "official", note: "水壶 7 格、三个出发词、宝藏和出口、陷阱、诅咒和护身符，照出版社规则书。", sources: [{ title: "Floodgate · Landmarks 英文规则书", url: "https://cdn.shopify.com/s/files/1/2319/3985/files/Landmarks_-_Rulebook.pdf?v=1723060511", locator: "合作模式全文" }] },
    { section: "variant", name: "双队对抗 · 4–10 人", kind: "official", note: "两位向导看同一张地图，先拿到 4 份宝藏的队赢。后出手的队多一枚护身符。", sources: [{ title: "Floodgate · Landmarks 英文规则书", url: "https://cdn.shopify.com/s/files/1/2319/3985/files/Landmarks_-_Rulebook.pdf?v=1723060511", locator: "对抗模式" }] },
    { section: "house", name: "地图和出发词", kind: "site", note: "原版几百张地图卡没有全部公开。这里的地图是照原版的格子数量和规则新编的，每张都验算过走得通；另有 54 张抄自原版的公开照片。每局随机转个方向，三个出发词从本站词库另抽。", sources: [] },
    { section: "house", name: "拍板、提异议和换人", kind: "site", note: "规则书只说大家商量。本站每一步轮流由一名探险者拍板，其他人点格子表态。觉得词犯规，翻开前可以提出来，由向导决定换不换，收回不多扣水。有人掉线 45 秒，或者 3 分钟没动，同伴可以替他。", sources: [] },
  ],
  lv: [
    { section: "base", name: "豪华版 Royale（2019）· 2–5 人", kind: "official", note: "三轮、大骰、筹码、中立骰和 16 种特别玩法，照出版社英文规则书；写得不清楚的地方再看德文版。", sources: [{ title: "Ravensburger · Las Vegas Royale 英文规则书", url: "https://product-files.ravensburger.cloud/manuals/664467.pdf", locator: "全文，第 5–8 页是特别玩法" }, { title: "Ravensburger · 德文规则书", url: "https://www.ravensburger.org/spielanleitungen/ecm/Spielanleitungen/26918%20anl%202362054.pdf", locator: "第 5–8 页" }] },
    { section: "base", name: "经典版（2012）· 2–5 人", kind: "official", note: "四轮、每人 8 颗骰子、每家凑够 5 万，照出版社英文规则书。6–8 人照林荫大道扩展。", sources: [{ title: "Ravensburger · Las Vegas 英文规则书", url: "https://www.ravensburger.org/spielanleitungen/ecm/Spielanleitungen/26938_Vegas_EN.pdf", locator: "全文" }] },
    { section: "base", name: "新版（2025）· 2–6 人", kind: "official", note: "三轮、每家两张钞票、可加老虎机。英文和德文规则书对下一轮谁先手写法不同，照德文版往左传一位。", sources: [{ title: "Ravensburger · 新版英文规则书", url: "https://product-files.ravensburger.cloud/manuals/691322.pdf" }, { title: "Ravensburger · 新版德文规则书", url: "https://product-files.ravensburger.cloud/manuals/691302.pdf" }] },
    { section: "variant", name: "林荫大道扩展", kind: "official", note: "大钞和彩虹钞、大骰子、踢人骰、老虎机、目标钞票、行动牌，可以任意搭配。照德文规则书。", sources: [{ title: "Las Vegas Boulevard 德文规则书", url: "https://www.spiele4us.de/wp-content/uploads/2022/10/las-vegas-boulevard-erweiterung-n000700180.pdf", locator: "全文" }] },
    { section: "variant", name: "行动牌用在豪华版", kind: "community", note: "港版豪华版多带十张行动牌，效果和林荫大道的十张对应，照实物照片和中文转写核对。", sources: [{ title: "栢龙玩具 · 港版商品页", url: "https://www.broadwaygamesonline.com/products/las-vegas-royale" }] },
    { section: "house", name: "规则书没写清的地方", kind: "site", note: "掷出的点数全放不了，就免费跳过。老虎机按骰子点数算总和，大骰不加倍，完全一样就一起出局。关进酒吧先扣小骰。中立骰和灰骰不会成为倒霉鬼。豪华版最后几家第一名是中立骰时，往前一家找先手。被挤下座位的骰子，如果原来那家挂着禁止牌，就回到主人手里。踢人骰可以选择不踢，也不能踢别的踢人骰。包场牌一被追平就收回。", sources: [] },
    { section: "house", name: "没有做的部分", kind: "site", note: "单人变体、隐藏双色骰、法国版扩展、每人两张行动牌没有做。赌场中文名和说明是本站写的。", sources: [] },
  ],
  mi: [
    { section: "base", name: "规则 · 2–5 人", kind: "official", note: "掷骰、串水果、划叉、买牌和结束都照出版社规则书和常见问题。", sources: [{ title: "KYF Edition · Miams 规则和常见问题", url: "https://kyf-edition.com/miams/", locator: "规则书全文、网页常见问题" }, { title: "Pegasus · 德文规则书", url: "https://www.pegasus.de/", locator: "Miams，2026 年版" }] },
    { section: "base", name: "六张记分纸", kind: "official", note: "每格的爱心和奖励，照出版社公开的记分纸逐格核对。", sources: [{ title: "KYF Edition · 记分纸", url: "https://kyf-edition.com/miams/", locator: "MI_NotePad_Front，6 页" }] },
    { section: "base", name: "42 张能力牌", kind: "secondary", note: "照牌面图鉴整理，部分牌再和实物照片、出版社常见问题对过。中文牌名和说明是本站写的。", sources: [{ title: "Kuribodo · 42 张牌图鉴", url: "https://kuribodo.com/bga_miams/" }, { title: "Board Game Arena · 规则说明", url: "https://ja.doc.boardgamearena.com/Gamehelpmiams" }] },
    { section: "variant", name: "一个人玩 · 和亚瑟比", kind: "official", note: "三档难度照规则书的单人玩法。", sources: [{ title: "KYF Edition · Miams 规则书", url: "https://kyf-edition.com/miams/", locator: "单人模式" }] },
    { section: "house", name: "规则书没写清的地方", kind: "site", note: "红骰和重掷标记各只有 12 枚，拿完就没有。牌堆抽完不重洗。抽到或捡回的牌马上能用，市场买的下回合生效。盲抽也能打折，但不算黄牌或粉牌免费。“六个同”有 6 个以上就算。“捡粉牌”不能捡回自己。“纸上加倍”也算首列奖和安慰奖。用粉牌数水果时，数进去的棉花糖就定下来了。", sources: [] },
    { section: "house", name: "界面上的帮忙", kind: "site", note: "棉花糖和能变的水果由网站自动安排，先保证串得成，再让黄牌拿得最多。60 秒没划叉由电脑代划。", sources: [] },
  ],
  gh: [
    { section: "base", name: "基础版 · 2–4 人", kind: "official", note: "56 位客人、48 名员工、骰子行动、皇帝和目标，照 2022 年修订的英文规则书。", sources: [{ title: "Lookout Games · 2022 英文规则书", url: "https://www.lookout-spiele.de/upload/en_grandaustriahotel.html_GAH_Retail21_Rules_152_EN_WEB.pdf", locator: "全文，员工附录" }] },
    { section: "variant", name: "华尔兹：舞会、名人、各家酒店、万能钥匙等五个模块", kind: "official", note: "五个模块可以任意搭配，照扩展规则书。", sources: [{ title: "Lookout Games · Let's Waltz 英文规则书", url: "https://www.lookout-spiele.de/upload/en_gah_letswaltz.html_GAH_Lets_Walz_Retail_Rules_163_EN_WEB.pdf", locator: "模块 1–5、员工附录" }] },
    { section: "base", name: "客人、员工、酒店版图的数字", kind: "community", note: "点单、分数、颜色、费用和版图逐张对过实物卡图；员工、目标、皇帝效果再和规则书对过。", sources: [{ title: "Grand Austria Hotel 卡牌目录", url: "https://www.ludex.dev/grand-austria-hotel/cards/" }, { title: "BoardGameGeek · 全卡列表", url: "https://boardgamegeek.com/filepage/253887/gha-complete-list-of-cards" }] },
    { section: "house", name: "本站裁定", kind: "site", note: "多瑙河船长每轮只算一次（卡面印的是「永久」，和规则书矛盾，按规则书）；公共目标只有前三个完成的人得分；大家都付不起任何骰子时，可以拿走 1 颗当作废。", sources: [] },
    { section: "house", name: "没有做的内容", kind: "site", note: "官方单人模式和众筹赠送的客人卡资料不全，没有放进来。一个人玩可以加电脑。", sources: [] },
  ],
  lc: [
    { section: "base", name: "La Cuenta · 3–8 人", kind: "official", note: "100 张牌、开局的钱、红酒计价、买单和分账都照英文规则书。", sources: [{ title: "La Cuenta 英文规则书（RulesPal 存档）", url: "https://www.rulespal.com/rulebooks/la-cuenta.pdf", locator: "第 1–4 页" }] },
    { section: "base", name: "菜名和价格", kind: "secondary", note: "从评测里的牌面照片读出。每种菜 2 张、第 8 张「烧焦了」是 −70，是按总张数推算的。", sources: [{ title: "Tabletopping 评测", url: "https://tabletopping.games/2025/09/14/la-cuenta/" }, { title: "El Club Dante 评测", url: "https://www.elclubdante.es/la-cuenta-resena-by-gixmo/" }] },
    { section: "base", name: "特殊牌答疑", kind: "secondary", note: "升级叠加、厕所里能做什么、小费怎么算等，参考第三方整理的设计师答复，没有核对原帖。", sources: [{ title: "RulesPal · La Cuenta 答疑", url: "https://www.rulespal.com/la-cuenta/faq" }] },
    { section: "house", name: "本站裁定", kind: "site", note: "平摊向上取整，一人一半多出的 1 归喊买单的人；钱不够扣到 0；几个人同时喊，以先收到的为准；先手随机。加小费最多等 10 秒。", sources: [] },
    { section: "house", name: "只能自己回合买单", kind: "site", note: "房主可选，默认关闭。规则书是牌数够了谁都能随时买；选了这项，只有轮到的人能主动买单，牌数同样要够人数。没牌可出仍然必须买单。", sources: [] },
    { section: "house", name: "短局、盲账单", kind: "site", note: "本站自创的可选玩法，默认关闭。", sources: [] },
  ],
  az: [
    { section:"base",name:"花砖物语 · 2–4 人",kind:"official",note:"彩色墙面与自由墙面；工厂、中央、地板线、终局加分照规则书。",
      sources:[{title:"Next Move Games · 规则书",url:"https://cdn.svc.asmodee.net/production-nextmove/uploads/sites/4/2024/06/EN-Azul-Rules-Next-Move-web.pdf",locator:"设置、拿砖、贴墙、终局"}] },
    { section:"base",name:"夏日行宫、双人对决、彩绘玻璃、女王花园",kind:"official",note:"四款都按各自的规则书单独实现，互不混用。",
      sources:[{title:"夏日行宫规则书",url:"https://cdn.svc.asmodee.net/production-nextmove/uploads/sites/4/2024/06/EN-Azul-SP-Rules-2019-12-16_compressed.pdf"},{title:"双人对决规则书",url:"https://cdn.svc.asmodee.net/production-nextmove/uploads/sites/4/2025/02/EN_AzulDuel_Rulebook_compressed2.pdf"},{title:"彩绘玻璃规则书",url:"https://cdn.svc.asmodee.net/production-nextmove/uploads/sites/4/2024/06/EN-Azul-Sintra-Rules_2024_compressed.pdf"},{title:"女王花园规则书",url:"https://cdn.svc.asmodee.net/production-nextmove/uploads/sites/4/2026/09/EN-AZUL-QG-Rulebook-2025_compressed.pdf"}] },
    { section:"variant",name:"水晶镶嵌、特殊工厂、琉璃亭",kind:"official",note:"水晶镶嵌两面、五种特殊工厂和琉璃亭两面都可单独选。",
      sources:[{title:"水晶镶嵌规则",url:"https://cdn.svc.asmodee.net/production-nextmove/uploads/sites/4/2024/06/EN-Azul-CB-Rules_2024_compressed.pdf"},{title:"特殊工厂规则",url:"https://cdn.svc.asmodee.net/production-nextmove/uploads/sites/4/2024/06/EN-Azul-chocolate-rulebook-V2-May27_compressed.pdf"},{title:"琉璃亭规则",url:"https://cdn.svc.asmodee.net/production-nextmove/uploads/sites/4/2024/06/EN-Azul-Glazed-Rules_compressed.pdf"}] },
    { section:"variant",name:"赠品模块",kind:"official",note:"百搭砖、翻倍色标、赠品工厂、彩虹工厂、大工厂、目标奖励、花园奖励牌。没有说明能混用的组合不开放。",
      sources:[{title:"2026 赠品合集规则",url:"https://cdn.svc.asmodee.net/production-nextmove/uploads/sites/4/2026/11/EN-azul_Promo-Collection_2026_Rules_REV_2026-11-05.pdf"},{title:"2018 特殊工厂规则",url:"https://frostedgames.de/wp-content/uploads/2018/12/DSP18_AZUL_RULES.pdf"},{title:"百搭砖说明（第三方转录）",url:"https://ultraboardgames.com/azul/joker-tiles.php"}] },
    { section:"house",name:"本站的联机处理",kind:"site",note:"每一手限时 2 分钟，超时系统代走；规则书没写清的地方在游戏内规则页末尾逐条列出。砖和板的图案为自绘。",sources:[] },
  ],
  hm: [
    { section:"base",name:"自然和弦基础版 · 1–4 人",kind:"official",note:"每回合拿中央一格 3 枚标记全部放下，可拿 1 张动物卡、放动物方块；按树、山、田野、建筑、水和动物计分。布袋不足或有人空格 ≤2 时打完本轮结束。",
      sources:[{title:"Libellud · 英文规则书（2024）",url:"https://cdn.svc.asmodee.net/production-libellud/uploads/2024/12/HARMONIES_Rules_EN.pdf",locator:"设置、回合、堆叠、计分、单人模式、自然之灵"},
        {title:"Libellud · 官方 FAQ",url:"https://www.libellud.com/game/harmonies/",locator:"河流按两端最短路径计；动物方块不限量"}] },
    { section:"base",name:"32 张动物卡与 10 张自然之灵",kind:"community",note:"逐张图案和分值由三份独立转录互相对照（含一份实卡转录），分值一致；站内卡面为自绘图示，不使用原版插画。",
      sources:[{title:"实卡转录卡表",url:"https://github.com/ducktapegirl/game-scorer/blob/main/planning/harmonies-cards-reference.md"},
        {title:"BGA 卡牌数据与卡图",url:"https://github.com/miles2542/harmonies-bot/tree/main/docs"},
        {title:"独立实现的卡表",url:"https://github.com/a-poor/game-room/blob/main/src/game_room/_harmonies_data.py"}] },
    { section:"variant",name:"白鹳灵 6 分",kind:"official",note:"旧版印刷的 4 分为错印，按 6 分计。",
      sources:[{title:"Hobby Japan · 官方勘误",url:"https://hobbyjapan.co.jp/game/?p=21145"}] },
    { section:"house",name:"本站的联机处理",kind:"site",note:"随机先手；回合结束前可整回合撤回；手上剩余标记在版图上已无处可放时允许弃掉以免卡死。",sources:[] },
  ],
  ca: [
    { section:"base",name:"卡斯卡迪亚基础版",kind:"official",note:"每人二十回合；拼接栖息地、安置野生动物，结算动物、地形、自然标记及适用的多数奖励。",
      sources:[{title:"AEG · 基础版规则书",url:"https://www.alderac.com/wp-content/uploads/2025/02/Cascadia-Rulebook.pdf",locator:"组件、设置、回合与五种动物计分卡"}] },
    { section:"variant",name:"单人和家庭玩法",kind:"official",note:"单人按规则移出远端供应；家庭玩法统一按相邻同类动物群计分。可在建房时选择是否计算地形多数奖励。",
      sources:[{title:"AEG · 官方规则书",url:"https://www.alderac.com/wp-content/uploads/2025/02/Cascadia-Rulebook.pdf",locator:"Solo Mode；Family Variant"}] },
    { section:"house",name:"鲑鱼 D · 失格鲑鱼算不算另一群的邻居",kind:"site",note:"本站只把非鲑鱼邻居计入 D 奖励。分岔个体失格有设计师说明，但作为另一条鱼群邻居的交叉情形未找到官方明示，待核实。",sources:[{title:"设计师答疑：分岔鲑鱼如何处理",url:"https://boardgamegeek.com/thread/2512694/clarification-on-scoring-salmon-run"}] },
    { section:"house",name:"本站的联机处理",kind:"site",note:"练习搭档、掉线后的九十秒等待及座位托管都是本站做法，并非实体版规则。",sources:[] },
  ],
  pkm: [
    { section: "base", name: "韩版本体 · 90 张", kind: "official", note: "2–4 人。和原版《璀璨宝石》不是同一套牌；取球、捕捉、可选进化，18 分触发等轮结算。",
      sources: [
        { title: "韩国发行商：实体版商品页", url: "https://www.koreaboardgames.com/product/detail?prdCd=PD2024002338EAXR", locator: "人数、版次" },
        { title: "英译规则 v1.1（玩家译本）", url: "https://boardgamegeek.com/filepage/286584/splendor-pokemon-english-rulebook-print-bifold", locator: "规则全文" },
        { title: "英译规则 v1.1 文字存档", url: "https://cunlema.cn/rules/197_406291_seupeulrendeo-pokemon-splendor-pokemon.html", locator: "第二份资料" },
      ] },
    { section: "base", name: "逐张卡牌事实", kind: "community", note: "社区两份卡表的 90 张本体逐张对应，费用、胜点、折扣与进化一致。未逐张验看原版实体；站内牌面为原创示意。",
      sources: [
        { title: "玩家卡表一", url: "https://github.com/LeonJoeeee/splendor-pokemon/blob/8393c8cd081e8e9ffd96554850153d8c8d79192c/src/data/cards.ts" },
        { title: "玩家卡表二", url: "https://github.com/Ethan9123/pokemon-splendor/blob/17670cb7d2fc04e8862f9e9930e9d7a3c297441f/data/cards.json" },
      ] },
    { section: "house", name: "本站联机流程", kind: "site", note: "线上用房主确认最年轻真人先手，不收集年龄。行动 90 秒、还球和进化 30 秒；超时走合法的服务器默认动作。没有任何合法主动作才自动续回合。三个官方比较项完全相同则并列。", sources: [] },
  ],
  ek: [
    {
      section: "base", name: "基础版 56 张", kind: "official",
      note: "2–5 人。每人 1 张拆除加 7 张手牌，剩余拆除最多放回 2 张，炸弹猫放人数减 1 张。2–3 人可选先抽掉约三分之一牌堆的短局。",
      sources: [{ title: "Exploding Kittens 官方 2025 英文说明书", url: "https://cdn.shopify.com/s/files/1/0345/9180/1483/files/ekoe-instructions-english.pdf", locator: "第 1–2 页" }],
    },
    {
      section: "variant", name: "独立双人版 32 张", kind: "official",
      note: "只能两人。牌量按双人盒配，每人 1 张拆除加 7 张。",
      sources: [{ title: "Exploding Kittens 官方双人版说明书", url: "https://cdn.shopify.com/s/files/1/0345/9180/1483/files/EKG-2PLAY_Instructions_21FEB2023_3.pdf", locator: "第 1–2 页" }],
    },
    {
      section: "variant", name: "现行派对版 120 张", kind: "official",
      note: "2–10 人，按牌角爪印挑牌：2–3 人只用有爪印的，4–7 人只用没爪印的，8–10 人全用。",
      sources: [{ title: "Exploding Kittens 官方派对版说明书", url: "https://cdn.shopify.com/s/files/1/0345/9180/1483/files/ekpp-instructions-english.pdf", locator: "第 1–2 页" }],
    },
    {
      section: "variant", name: "旧派对版 122 张（三种印次）", kind: "physical",
      note: "早期派对版有带反转、无反转、普通攻击三种印次，牌量各不相同；只有这三档能用五张不同牌的组合。",
      sources: [{ title: "Asmodee 加拿大 派对版说明书（普通攻击印次）", url: "https://cdn.svc.asmodee.net/production-asmodeeca/uploads/2023/04/EK_Party_Pack-Rules_wAttack.pdf" }],
    },
    {
      section: "variant", name: "内爆扩展", kind: "official",
      note: "基础版加内爆扩展，2–6 人。第一次摸到内爆猫不用拆除，翻成正面放回；再被摸到直接出局，不能拆除或否决。",
      sources: [{ title: "Exploding Kittens 官方内爆扩展说明书", url: "https://cdn.shopify.com/s/files/1/0345/9180/1483/files/imploding-english.pdf", locator: "第 1–2 页" }],
    },
    {
      section: "variant", name: "2024 同规则盒", kind: "official",
      note: "玩法与基础版相同，只是另一盒的牌量；本站用统一的原创牌面。",
      sources: [{ title: "Exploding Kittens 官方 2024 说明书", url: "https://cdn.shopify.com/s/files/1/0345/9180/1483/files/EKG-NSFW_Instructions_01FEB2024_Web.pdf", locator: "第 1–2 页" }],
    },
    {
      section: "variant", name: "独立复归盒 2025", kind: "official",
      note: "2–5 人。出局的人保留手牌，别人用复归牌可以把他带回来。",
      sources: [{ title: "Exploding Kittens 官方复归版说明书", url: "https://cdn.shopify.com/s/files/1/0345/9180/1483/files/ek-zomb-english.pdf", locator: "第 1–2 页" }],
    },
    {
      section: "variant", name: "2024 第四小扩", kind: "official",
      note: "只和基础 56 张一起用，2–5 人；短局只开 2–4 人，五人牌不够不硬补。",
      sources: [{ title: "Exploding Kittens 官方第四扩展说明书", url: "https://cdn.shopify.com/s/files/1/0345/9180/1483/files/EKG-4EXP_Instructions_14MAR2024_6c86c310-f4b6-4a4e-9da6-f3c03096027c.pdf", locator: "第 1–2 页" }],
    },
    {
      section: "variant", name: "独立善恶盒 2025", kind: "physical",
      note: "2–5 人，加入神猫和魔猫，以及双方盲选的对决。",
      sources: [{ title: "善恶版 2025 年 4 月说明书（零售商存档）", url: "https://pakufuda.store/wp-content/uploads/2025/05/EKG-GVSE_Instructions_V1-4_04APR2025_Web2.pdf" }],
    },
    {
      section: "variant", name: "灾祸配方（三种）", kind: "official",
      note: "只开三份已核对的配方：双人全内爆、2–4 人追加攻击、2–4 人闪电局。",
      sources: [{ title: "Exploding Kittens 官方配方页：闪电局", url: "https://www.explodingkittens.com/pages/recipes?name=lightning-kittens" }],
    },
    {
      section: "house", name: "空手的人也能被索要或偷", kind: "site",
      note: "说明书没写。本站允许选空手的人，结果什么也拿不到。",
      sources: [],
    },
    {
      section: "house", name: "否决等待时间", kind: "site",
      note: "每次可被否决的出牌后，所有人都等同样 15 秒，不管手里有没有否决牌，不会泄露谁有。有人否决就重新计时。",
      sources: [{ title: "BGA 论坛关于否决询问泄露手牌的讨论", url: "https://forum.boardgamearena.com/viewtopic.php?p=200437" }],
    },
    {
      section: "house", name: "操作超时", kind: "site",
      note: "轮到谁超过 90 秒没操作，服务器替他走默认：摸一张、随机放回、随机给一张。",
      sources: [],
    },
  ],
  ll: [
    {
      section: "base", name: "现代标准", kind: "official",
      note: "2–6 人使用 21 张牌，含间谍和大臣。结算好感时按人数确定获胜门槛。",
      sources: [
        { title: "Z-Man Games《Love Letter》英文规则", url: "https://cdn.svc.asmodee.net/production-zman/uploads/2026/04/LL_Rulebook_with_Bag.pdf#page=2", locator: "第 2–13 页" },
      ],
    },
    {
      section: "variant", name: "官方经典", kind: "official",
      note: "2–4 人移去两张间谍、两张大臣和一张侍卫；余下 16 张仍按现代版计分。",
      sources: [
        { title: "Z-Man Games《Love Letter》英文规则", url: "https://cdn.svc.asmodee.net/production-zman/uploads/2026/04/LL_Rulebook_with_Bag.pdf#page=14", locator: "第 14 页 · Classic Version" },
      ],
    },
    {
      section: "variant", name: "多人版", kind: "physical",
      note: "5–8 人按人数调整牌量。本站采用八轮后比较好感的玩法，不另加轮。",
      sources: [
        { title: "Pegasus《Big Love Letter》多人规则卡（存档）", url: "https://die-besten-familienspiele-gesellschaftsspiele.de/wp-content/uploads/2017/03/Love-Letter-Big-Love-letter.pdf#page=2", locator: "第 2 页 · 牌量表及 Spielende" },
        { title: "Pegasus《Love Letter》德文规则（存档）", url: "https://www.mikes-gaming.net/anleitungen/pegasus/Love_Letter_Anleitung.pdf#page=4", locator: "第 4–7 页 · 基础流程" },
      ],
    },
    {
      section: "variant", name: "豪华版", kind: "official",
      note: "2–4 人用豪华版的 16 张基础牌，5–8 人用 32 张。牌面点数、角色及胜利门槛独立于现代版。",
      sources: [
        { title: "AEG《Love Letter Premium》英文规则", url: "https://alderac.com/wp-content/uploads/2017/11/Love-Letter-Premium_Rulebook.pdf#page=3", locator: "第 3–7 页 · 两套牌组与胜利条件" },
      ],
    },
    {
      section: "house", name: "先手与豪华版判例", kind: "site",
      note: "需要按年龄等条件定先手时由房主点选。豪华版主教不能选自己或猜 1；并列决胜沿用原牌组，仅并列者继续。",
      sources: [],
    },
  ],
  cr: [
    {
      section: "base", name: "基础版", kind: "official",
      note: "按路线取料、分杯、出单、分派新单及结算。已进杯的原料不能直接换到另一杯。",
      sources: [
        { title: "Korea Boardgames《Coffee Rush》英文规则", url: "https://cdnfile.koreaboardgames.com/_data/QR/Rules_EN/CoffeeRush_Rules_EN_web.pdf#page=2", locator: "第 2–7 页" },
      ],
    },
    {
      section: "base", name: "订单配方", kind: "community",
      note: "基础配方参考玩家整理的桌游模拟器模组，意式浓缩另对照规则书卡图。个别特色标记尚未逐张核实。",
      sources: [
        { title: "Steam 创意工坊 · Coffee Rush + Expansion", url: "https://steamcommunity.com/sharedfiles/filedetails/?id=3218783580", locator: "玩家模组 3218783580" },
        { title: "Korea Boardgames《Coffee Rush》英文规则", url: "https://cdnfile.koreaboardgames.com/_data/QR/Rules_EN/CoffeeRush_Rules_EN_web.pdf#page=7", locator: "第 7 页 · 卡图" },
      ],
    },
    {
      section: "variant", name: "双人规则", kind: "official",
      note: "每人两名店员，回合结束还要给自己补单。",
      sources: [
        { title: "Korea Boardgames《Coffee Rush》英文规则", url: "https://cdnfile.koreaboardgames.com/_data/QR/Rules_EN/CoffeeRush_Rules_EN_web.pdf#page=8", locator: "第 8 页 · 2 Player Rules" },
      ],
    },
    {
      section: "variant", name: "公平起手", kind: "official",
      note: "开局第一格用芮斯崔朵或意式浓缩，减少首单的难度差。",
      sources: [
        { title: "Korea Boardgames《Coffee Rush》英文规则", url: "https://cdnfile.koreaboardgames.com/_data/QR/Rules_EN/CoffeeRush_Rules_EN_web.pdf#page=7", locator: "第 7 页 · Optional Rules" },
      ],
    },
    {
      section: "variant", name: "蛋糕扩展", kind: "official",
      note: "加入蛋糕订单、蛋糕卡和三种新升级。可选 4 或 5 个升级格，默认大家使用同一组随机升级。",
      sources: [
        { title: "Korea Boardgames《Piece of Cake》扩展规则", url: "https://cdnfile.koreaboardgames.com/_data/QR/Rules_EN/Coffee%20Rush%20Piece%20Of%20Cake_Rules_EN_web.pdf", locator: "第 1–3 页 · Setup、Activate Upgrades" },
      ],
    },
    {
      section: "variant", name: "两杯一蛋糕", kind: "official",
      note: "第一格接到第 2、4、6 张订单时放蛋糕，不再按牌堆顶判断。",
      sources: [
        { title: "Korea Boardgames《Piece of Cake》扩展规则", url: "https://cdnfile.koreaboardgames.com/_data/QR/Rules_EN/Coffee%20Rush%20Piece%20Of%20Cake_Rules_EN_web.pdf#page=4", locator: "第 4 页 · A Cake for 2 Drinks" },
      ],
    },
    {
      section: "variant", name: "长局", kind: "official",
      note: "开局不按人数抽掉部分订单，蛋糕订单出现得更少。",
      sources: [
        { title: "Korea Boardgames《Piece of Cake》扩展规则", url: "https://cdnfile.koreaboardgames.com/_data/QR/Rules_EN/Coffee%20Rush%20Piece%20Of%20Cake_Rules_EN_web.pdf#page=4", locator: "第 4 页 · Long Game" },
      ],
    },
    {
      section: "variant", name: "自选升级", kind: "official",
      note: "每位玩家自行选择升级。轮流暗选、选齐一起揭晓是本站的线上流程。",
      sources: [
        { title: "Korea Boardgames《Piece of Cake》扩展规则", url: "https://cdnfile.koreaboardgames.com/_data/QR/Rules_EN/Coffee%20Rush%20Piece%20Of%20Cake_Rules_EN_web.pdf#page=4", locator: "第 4 页 · Different Upgrades" },
      ],
    },
    {
      section: "house", name: "开局、补单与蛋糕卡", kind: "site",
      note: "落棋时立即取料；三四人局全桌无单且牌堆有牌时，当值玩家补一张。蛋糕卡用完不洗回，终点加倍只算最后停下的一步。",
      sources: [],
    },
  ],
  scout: [
    {
      section: "base", name: "标准局", kind: "official",
      note: "3–5 人在开局决定整手方向，之后不能重排。从相邻牌中选组合演出，或从舞台两端挖角。",
      sources: [
        { title: "Oink Games《SCOUT》游戏介绍与勘误", url: "https://oinkgames.com/en/games/analog/scout/", locator: "SCOUT for the show!、Errata Notice" },
        { title: "One More Game《SCOUT!》日文规则 v3.0", url: "https://onemoregame.cloud-line.com/files/SCOUT%21_v3%2C0_Japanese_20210427.pdf", locator: "第 1 页 · 组牌与挖角" },
      ],
    },
    {
      section: "variant", name: "双人局", kind: "official",
      note: "共两幕，每人每幕有三张挖角券。挖角要用自己的券，未用的券可计分。",
      sources: [
        { title: "One More Game《SCOUT!》日文规则 v3.0", url: "https://onemoregame.cloud-line.com/files/SCOUT%21_v3%2C0_Japanese_20210427.pdf", locator: "第 1–2 页 · 双人准备、挖角及得分计算" },
      ],
    },
    {
      section: "house", name: "断线与幕间", kind: "site",
      note: "在线行动不限时。有真人在线时，轮到离线席满 90 秒才代操作一次；幕间由房主推进。",
      sources: [],
    },
  ],
  di: [
    {
      section: "base", name: "经典局的玩法参考", kind: "official",
      note: "大家同时画同一题，内鬼只看到部分提示。讨论投票后进入夜晚；内鬼达到存活人数的一半就获胜。",
      sources: [
        { title: "开发团队在 Steam 发布的《Drawing Impostor Demo》", url: "https://store.steampowered.com/app/5711670/Drawing_Impostor_Demo/", locator: "About This Demo · Everyone draws、Spot the fake" },
      ],
    },
    {
      section: "variant", name: "身份揭晓与题库", kind: "site",
      note: "可选淘汰时亮身份或局末揭晓。本站使用中文题库，支持自拟题；出题者当内鬼时排除其题目。",
      sources: [],
    },
    {
      section: "house", name: "露字和票数", kind: "site",
      note: "画到 40% 和 72% 时追加提示。日间最高票须唯一且至少两票；夜间平票从并列者中随机选一人，连续两轮无人出局则平局。",
      sources: [],
    },
  ],
  we: [
    {
      section: "base", name: "流程、标记和胜负", kind: "official",
      note: "按官方标准版和豪华版规则：是 / 不是用完或时间到就投票，猜中后狼人找先知，最高票并列都翻牌，每人正好一票时狼人赢。",
      sources: [
        { title: "Bézier Games · Werewords Rules", url: "https://werewords.com/rules.php?ver=2", locator: "Day Phase、Voting" },
        { title: "Bézier Games · Werewords Deluxe Rules", url: "https://werewords.com/rules.php?ver=3", locator: "Endgame、Whoops" },
      ],
    },
    {
      section: "variant", name: "特殊身份", kind: "official",
      note: "算命师、爪牙、魔眼、学徒、石匠、夜行怪、分身怪都来自豪华版，最多 20 人。",
      sources: [{ title: "Bézier Games · Werewords Deluxe Rules", url: "https://werewords.com/rules.php?ver=3", locator: "Special Roles" }],
    },
    {
      section: "variant", name: "极速局和双人局", kind: "official",
      note: "极速局时间减半，狼人公开一个字。双人局用三张牌，扣一张在桌上，输赢按个人算。",
      sources: [{ title: "Bézier Games · Werewords Deluxe Rules", url: "https://werewords.com/rules.php?ver=3", locator: "Speedwords、Two-Player Game" }],
    },
    {
      section: "variant", name: "双人局：一人出题一人猜", kind: "physical",
      note: "按德文版说明书的双人规则，可在房间里和互相找狼的玩法切换。村长一定是好人；没猜中时由村长判断对方是不是狼人。",
      sources: [],
    },
    {
      section: "variant", name: "小丑、长老、变异者、低语者", kind: "community",
      note: "玩家自己加的身份，不是官方规则，默认关闭。小丑并列最高票也算赢；狼人指到长老、低语者不算指中先知。",
      sources: [{ title: "Somewherewords 身份说明", url: "https://words.aroma1997.org/roles.html", locator: "Roles" }],
    },
    {
      section: "house", name: "分身怪当村长、极速局的中文词", kind: "site",
      note: "官方没写分身怪抽到村长怎么办：本站让他先偷看再选词。极速局公开一个汉字，所以只用 3 个字以上的词；双人局狼人牌在桌上时，由系统随机公开一个字。",
      sources: [],
    },
    {
      section: "house", name: "中文词和线上时间", kind: "site",
      note: "词库是本站自己写的。算命师看到每个字的拼音首字母；一只狼指认有 20 秒，两只以上 30 秒。时间刚到就猜中，村长可在投票开始 20 秒内补判。",
      sources: [],
    },
  ],
  uc: [
    {
      section: "base", name: "标准版的玩法参考", kind: "official",
      note: "拿相近词的两方轮流描述，再投票找出异类。拿到词时不会直接知道自己是哪一方。",
      sources: [
        { title: "Undercover™ 开发团队 · Game Rules", url: "https://www.yanstarstudio.com/undercover-how-to-play", locator: "Gameplay、Description、Elimination" },
      ],
    },
    {
      section: "variant", name: "白板反击", kind: "official",
      note: "参考 Mr. White：白板没有词，被投出后可猜一次平民词。本站从 5 人起可开，猜中则白板单独获胜。",
      sources: [
        { title: "Undercover™ 开发团队 · Game Rules", url: "https://www.yanstarstudio.com/undercover-how-to-play", locator: "Mr. White、Elimination、Victory" },
      ],
    },
    {
      section: "house", name: "阵营胜利与平票", kind: "site",
      note: "本站把白板作为独立身份。卧底人数追平其余存活者即胜；卧底全出局后，白板与一人独处也能赢。平票复投一次，仍平则无人出局。",
      sources: [],
    },
    {
      section: "house", name: "房主换词", kind: "site",
      note: "首轮发言前可以换一次词，保留身份和座位。词库和主题由本站整理。",
      sources: [],
    },
  ],
  cz: [
    {
      section: "base", name: "游卡零售版", kind: "physical",
      note: "依据游卡零售版说明书「游戏玩法」页。3–6 人各给两个能与自己隐藏字组词的提示，再猜别人的字和中心字。",
      sources: [
        { title: "B 站 · HALA 新德里桌游《猜字解底》教学", url: "https://www.bilibili.com/video/BV1v9SnB6Ezu/", locator: "第 447 期 · 基础玩法参考" },
      ],
    },
    {
      section: "house", name: "不足 6 人时的公开字", kind: "site",
      note: "纸本写少于 5 人；小红书「桌游鼠王」教学中的流程卡写不足 6 人。本站采用后者：3–5 人公开一个辅助字，猜它不得分。",
      sources: [],
    },
    {
      section: "house", name: "线上题库与计时", kind: "site",
      note: "本站用自编题卡，每场五轮。提示 90 秒、猜字 120 秒；超时按未提交处理，结算 30 秒后继续。",
      sources: [],
    },
  ],
  sd: [
    {
      section: "base", name: "双人基础版", kind: "official",
      note: "在棋盘上连线取宝石、用特权、购买或保留牌。回合末达到 20 声望、10 皇冠或单色 10 声望，任一即可获胜。",
      sources: [
        { title: "Space Cowboys《Splendor Duel》英文规则", url: "https://cdn.svc.asmodee.net/production-spacecowboys/uploads/2025/11/SCSPL2P01EN_Rules_Planche_BD.pdf#page=2", locator: "第 2–5 页 · Game Setup、End of the Game" },
      ],
    },
    {
      section: "variant", name: "赝品商", kind: "official",
      note: "加入玻璃、17 张赝品商卡与 8 张新皇室卡。出版社列明扩展内容，具体卡效另参考数字版。",
      sources: [
        { title: "Space Cowboys《Los Falsificadores》西语扩展规则", url: "https://cdn.svc.asmodee.net/production-asmodeees/uploads/2026/05/SCSPL2P02ES-reglamento.pdf#page=2", locator: "第 2 页 · 组件与强制行动" },
        { title: "Asmodee 西班牙 · Los Falsificadores", url: "https://www.asmodee.es/product/splendor-duel-los-falsificadores/", locator: "Contenido" },
      ],
    },
    {
      section: "variant", name: "卡效与付款换算", kind: "community",
      note: "赝品商和皇室卡参考 thoun 的数字版实现。自动比较可行付法、尽量保留黄金等筹码是本站操作方式。",
      sources: [
        { title: "thoun · Splendor Duel 数字版公开实现", url: "https://github.com/thoun/splendorduel", locator: "CounterfeiterCard 与 Game" },
      ],
    },
  ],
  gm: [
    {
      section: "base", name: "经典版", kind: "official",
      note: "2–4 人收集宝石、买发展卡、吸引贵族。有人达到 15 声望时打完本轮，再比较总分。",
      sources: [
        { title: "Space Cowboys《Splendor》英文规则", url: "https://cdn.svc.asmodee.net/production-asmodeeca/uploads/2022/01/SCSPL01EN_SPLENDOR_RULES_LIGHT.pdf", locator: "第 1–2 页 · Game Overview、End of the Game" },
      ],
    },
    {
      section: "variant", name: "要塞", kind: "physical",
      note: "参考《璀璨宝石：城市》中的要塞模块。在发展卡上部署要塞能限制对手购买或保留，三座集中后可额外征服。",
      sources: [
        { title: "《Cities of Splendor》英文规则（1jour-1jeu 存档）", url: "https://cdn.1j1ju.com/medias/ba/bd/d3-cities-of-splendor-rulebook.pdf", locator: "第 1 页 · Strongholds" },
        { title: "RulesPal · Cities of Splendor 规则转录", url: "https://www.rulespal.com/splendor-cities-of-splendor/rulebook", locator: "Strongholds" },
      ],
    },
    {
      section: "variant", name: "贸易站", kind: "physical",
      note: "满足条件时在回合结束、贵族来访之后放家徽，获得相应能力或加分。本站与要塞二选一。",
      sources: [
        { title: "《Cities of Splendor》英文规则（1jour-1jeu 存档）", url: "https://cdn.1j1ju.com/medias/ba/bd/d3-cities-of-splendor-rulebook.pdf#page=2", locator: "第 2、4 页 · Trading Posts" },
        { title: "RulesPal · Cities of Splendor 规则转录", url: "https://www.rulespal.com/splendor-cities-of-splendor/rulebook", locator: "Trading Posts" },
      ],
    },
    {
      section: "house", name: "自动支付与余量不足", kind: "site",
      note: "付款先用同色宝石再补黄金；可拿的颜色不足三种时，拿剩余颜色。确实无行动可做才允许跳过。",
      sources: [],
    },
  ],
  un: [
    {
      section: "base", name: "经典版", kind: "official",
      note: "按 108 张经典牌组。同色、同数字或同符号可以接牌，剩最后一张时要喊 UNO。",
      sources: [
        { title: "Mattel · UNO 108 张版英文说明书", url: "https://service.mattel.com/instruction_sheets/W2085-Eng.pdf", locator: "第 1–2 页 · 牌组、出牌与计分" },
      ],
    },
    {
      section: "variant", name: "翻转版", kind: "official",
      note: "翻面牌使手牌、抽牌堆和弃牌堆一起翻面，暗面使用另一套功能牌。",
      sources: [
        { title: "Mattel · UNO Flip! 说明书", url: "https://service.mattel.com/instruction-sheets/files/GDR44%20UNO%20Flip%5BEnglish_French_German_Spanish_Portuguese%5D%5B5LG%5D.pdf", locator: "UNO Flip in a Nutshell" },
      ],
    },
    {
      section: "variant", name: "无情版", kind: "official",
      note: "累积罚牌可用不低于上一档的罚牌接续。固定启用 7 换手、0 传手及摸到能出，手牌达到 25 张淘汰。",
      sources: [
        { title: "Mattel · UNO Show ’em No Mercy 英文说明书", url: "https://service.mattel.com/instruction_sheets/HVW18-Eng.pdf", locator: "第 1 页 · Stacking、Mercy 及特殊规则" },
      ],
    },
    {
      section: "variant", name: "罚牌质疑", kind: "official",
      note: "经典版 +4 可质疑出牌者是否有匹配颜色，翻转版另按对应牌面判断。关闭质疑是本站选项。",
      sources: [
        { title: "Mattel · UNO 108 张版英文说明书", url: "https://service.mattel.com/instruction_sheets/W2085-Eng.pdf#page=2", locator: "第 2 页 · Wild Draw Four" },
        { title: "Mattel · UNO Flip! 说明书", url: "https://service.mattel.com/instruction-sheets/files/GDR44%20UNO%20Flip%5BEnglish_French_German_Spanish_Portuguese%5D%5B5LG%5D.pdf", locator: "Wild Draw Two、Wild Draw Color" },
      ],
    },
    {
      section: "variant", name: "同类叠罚（数字版房规）", kind: "official",
      note: "经典版的 +2 接 +2、+4 接 +4 参考 Ubisoft 数字版房规，不是经典纸本的默认规则。",
      sources: [
        { title: "Ubisoft · UNO 数字版可选房规", url: "https://news.ubisoft.com/en-us/article/24Ki6Wct851vIEWkqoKwzy/uno-is-now-compatible-with-playlink-for-ps4", locator: "House Rules · Stacking" },
      ],
    },
    {
      section: "variant", name: "混叠和翻转叠罚", kind: "site",
      note: "经典版可另开 +2 上接 +4。翻转版只能接同种罚牌，这两种组合按本站设置执行。",
      sources: [],
    },
    {
      section: "variant", name: "7 换手、0 传手（数字版房规）", kind: "official",
      note: "经典版参考数字版可选房规。翻转版不启用；无情版按该版规则固定生效。",
      sources: [
        { title: "Ubisoft · UNO 数字版可选房规", url: "https://news.ubisoft.com/en-us/article/24Ki6Wct851vIEWkqoKwzy/uno-is-now-compatible-with-playlink-for-ps4", locator: "House Rules · 7-0" },
        { title: "Mattel · UNO Show ’em No Mercy 英文说明书", url: "https://service.mattel.com/instruction_sheets/HVW18-Eng.pdf", locator: "第 1 页" },
      ],
    },
    {
      section: "variant", name: "抢出（数字版房规）", kind: "official",
      note: "手里有与刚打出的牌完全相同的牌时可插队。参考数字版房规，本站可给不同版本另开。",
      sources: [
        { title: "Ubisoft · UNO 数字版可选房规", url: "https://news.ubisoft.com/en-us/article/24Ki6Wct851vIEWkqoKwzy/uno-is-now-compatible-with-playlink-for-ps4", locator: "House Rules · Jump-In" },
      ],
    },
    {
      section: "variant", name: "摸到能出（数字版房规）", kind: "official",
      note: "没牌可接时持续摸，直到摸到可打的牌。经典版为可选房规，不是默认纸本流程。",
      sources: [
        { title: "Ubisoft · UNO 数字版可选房规", url: "https://news.ubisoft.com/en-us/article/24Ki6Wct851vIEWkqoKwzy/uno-is-now-compatible-with-playlink-for-ps4", locator: "House Rules · Draw-To-Match" },
      ],
    },
    {
      section: "variant", name: "单局与累积分", kind: "site",
      note: "本站可选打一局、500 分或 1000 分。经典说明书使用 500 分，无情版的可选计分目标为 1000 分；跨版本自选是本站设置。",
      sources: [
        { title: "Mattel · UNO 108 张版英文说明书", url: "https://service.mattel.com/instruction_sheets/W2085-Eng.pdf", locator: "Scoring" },
        { title: "Mattel · UNO Show ’em No Mercy 英文说明书", url: "https://service.mattel.com/instruction_sheets/HVW18-Eng.pdf#page=2", locator: "第 2 页 · 计分" },
      ],
    },
    {
      section: "house", name: "默认叠罚与翻面配对", kind: "site",
      note: "经典房默认开启叠罚和混叠。想按经典纸本玩，请先关掉叠罚。翻转房每轮随机配对正反两面，不沿用实体牌的固定背面。",
      sources: [],
    },
  ],
  cb: [
    {
      section: "base", name: "明牌简单版", kind: "secondary",
      note: "以第二版为基础：拿弃牌要明放；喊停者并列最低也记 0 分，否则另罚 10 分。本站人数上限参考五人版。",
      sources: [
        { title: "RulesPal ·《CABO》第二版规则转录", url: "https://www.rulespal.com/cabo/rulebook", locator: "Scoring、Expert Variant" },
        { title: "CABO · 单副牌人数说明", url: "https://www.cabogame.com/how-to-play", locator: "Cabo FAQs · How many players can play?" },
      ],
    },
    {
      section: "variant", name: "记忆版（默认）", kind: "official",
      note: "采用出版社的专家变体，连从弃牌堆换来的牌也扣放。换牌失败或拍错时，本站短暂亮牌再扣回。",
      sources: [
        { title: "Bézier Games · CABO Expert Variant", url: "https://beziergames.com/pages/cabo", locator: "CABO Expert Variant" },
      ],
    },
    {
      section: "variant", name: "固定四局", kind: "official",
      note: "打完四局按累计分比较。出版社列为可选短赛制；本站不触发正好 100 降至 50 分。",
      sources: [
        { title: "Bézier Games · CABO Expert Variant", url: "https://beziergames.com/pages/cabo", locator: "CABO Expert Variant" },
      ],
    },
    {
      section: "variant", name: "两人六张", kind: "secondary",
      note: "只在双人局可选，每人摆六张，看其中三张。参考德语版说明书的可选规则。",
      sources: [
        { title: "Boardgamez · Smiling Monster 德语版规则整理", url: "https://www.boardgamez.de/spiele/cabo", locator: "第 4 页可选规则整理 · Mehr als 4 Karten" },
      ],
    },
    {
      section: "variant", name: "两个对手互换", kind: "secondary",
      note: "三人以上可用 11、12 换两位对手各一张牌，不必涉及自己。",
      sources: [
        { title: "Boardgamez · Smiling Monster 德语版规则整理", url: "https://www.boardgamez.de/spiele/cabo", locator: "第 4 页可选规则整理 · Swap über Kreuz" },
      ],
    },
    {
      section: "variant", name: "抢拍", kind: "community",
      note: "借鉴民间 Cambio 的同点抢拍。本站为抢拍预留 2.5 秒，拍错默认罚一张。",
      sources: [
        { title: "Cambio · Snap 玩法", url: "https://cambio-game.com/rules/", locator: "Snap" },
      ],
    },
    {
      section: "variant", name: "拍别人的牌", kind: "community",
      note: "开启抢拍后可拍对手的同点牌，成功就从自己手里给对方一张补位。",
      sources: [
        { title: "Cambio · Snap 玩法", url: "https://cambio-game.com/rules/", locator: "What a successful snap does" },
      ],
    },
    {
      section: "variant", name: "拍错罚两张", kind: "site",
      note: "把抢拍失败改成罚两张。未核到对应 Kaboo 版本的原说明，按本站设置处理。",
      sources: [],
    },
    {
      section: "variant", name: "喊停锁牌", kind: "community",
      note: "参考 Cambio 的喊停保护。本站保护喊停者的牌不被其他人交换或代拍。",
      sources: [
        { title: "Cambio · How to Play", url: "https://cambiogame.com/instructions", locator: "Calling Cambio" },
      ],
    },
    {
      section: "variant", name: "平局算喊的人输", kind: "community",
      note: "参考玩家版 Cambio 的平局处理。开启后喊停者必须独自最低，和第二版的默认计分不同。",
      sources: [
        { title: "evanbrierton · Cambio 玩家版规则", url: "https://github.com/evanbrierton/cambio", locator: "README · 判胜与平分" },
      ],
    },
    {
      section: "variant", name: "短局 50 分", kind: "site",
      note: "超过 50 分即结束，不再使用正好 100 降到 50 的规则。未把这档短局当作第二版规则。",
      sources: [],
    },
    {
      section: "variant", name: "喊错罚分", kind: "site",
      note: "第二版另加 10 分。本站可改为 5、20 或 25 分，这三档没有统一的出版版依据。",
      sources: [
        { title: "RulesPal ·《CABO》第二版规则转录", url: "https://www.rulespal.com/cabo/rulebook", locator: "Scoring" },
      ],
    },
  ],
  lt: [
    {
      section: "base", name: "经典牌局的玩法参考", kind: "secondary",
      note: "参考《Liar’s Bar》的虚张声势玩法及玩家整理：暗出目标牌，或揭穿上家。小丑算真牌。",
      sources: [
        { title: "Curve Animation · Steam《Liar’s Bar》", url: "https://store.steampowered.com/app/3097560/Liars_Bar/", locator: "About This Game" },
        { title: "Guillaume Fortin-Debigaré · Liar’s Deck 玩法整理", url: "https://www.debigare.com/how-to-play-liars-deck-from-liars-bar-full-rules-and-variants/", locator: "Liar’s Deck" },
      ],
    },
    {
      section: "variant", name: "恶魔牌", kind: "secondary",
      note: "参考玩家整理的 Devil 变体。至少三人在场时，有一张当轮目标牌只能单出，被揭穿会连带其他仍有手牌的玩家。",
      sources: [
        { title: "Guillaume Fortin-Debigaré · Liar’s Deck 玩法整理", url: "https://www.debigare.com/how-to-play-liars-deck-from-liars-bar-full-rules-and-variants/", locator: "Devil variant" },
      ],
    },
    {
      section: "variant", name: "叫骰", kind: "site",
      note: "本站独立玩法：每人暗摇五颗骰子，轮流提高数量或同数量下提高点数，1 只算 1。",
      sources: [],
    },
    {
      section: "house", name: "人数与惩罚", kind: "site",
      note: "纸牌局支持 2–8 人，每轮按剩余人数调整牌组，每人五张正好发完。杯子惩罚、下一轮先手及超时代打均按本站规则。",
      sources: [],
    },
  ],
  wm: [
    {
      section: "base", name: "本站文字麻将", kind: "site",
      note: "摸打和吃牌参考破竹版，牌量参考「以字会友」。整句和按结构组词的思路也见于《胡来！文字麻将》；本站把不同玩法组合成 2–8 人规则。",
      sources: [
        { title: "破竹 · 文字麻将完整规则", url: "https://pozhu.net/games/word-mahjong/rules", locator: "开局与发牌、吃牌、特殊牌、自摸与十四字" },
        { title: "文字麻将 · 以字会友", url: "https://text-mahjong.com/", locator: "文字组词玩法参考" },
        { title: "《胡来！文字麻将》开发者游戏介绍", url: "https://store.steampowered.com/app/5135870/", locator: "More Than One Way to Win" },
      ],
    },
    {
      section: "variant", name: "一句话", kind: "site",
      note: "把 14 字连成一句，可另加不占牌的标点。参考破竹版的整句胡法，本站由其他玩家投票确认。",
      sources: [],
    },
    {
      section: "variant", name: "七小对", kind: "site",
      note: "用 14 张牌拼出七个两字词，其他玩家投票判断。具体分组和分值按本站规则。",
      sources: [],
    },
    {
      section: "variant", name: "三二胡", kind: "site",
      note: "用四个三字词加一个两字词胡牌，不能用左箭头作任一词的开头。",
      sources: [],
    },
    {
      section: "variant", name: "吃牌范围", kind: "site",
      note: "默认只有下家能吃；也能改成谁都能吃，多人要吃时按座次先后，胡牌优先。",
      sources: [],
    },
    {
      section: "variant", name: "特殊牌与主题字库", kind: "site",
      note: "白板替任意字、左箭头重复前一个字的设计参考破竹版。可关闭特殊牌，也可按主题加字。",
      sources: [],
    },
    {
      section: "variant", name: "多人续胡", kind: "site",
      note: "5 人以上可让多位玩家陆续胡牌，名额为人数减三；已胡者仍参与投票。也可改为首位胡牌即结束。",
      sources: [],
    },
    {
      section: "house", name: "计分", kind: "site",
      note: "一句话 2 分，其他两种各 1 分。点炮由出牌者赔；自摸翻倍，由尚在场的其他玩家各赔一次。",
      sources: [],
    },
    {
      section: "house", name: "胡牌表决", kind: "site",
      note: "申请胡牌的人不投票，其他人同意票不少于反对票就通过。平票算通过，20 秒没投也算同意。",
      sources: [],
    },
  ],
  hw: [
    {
      section: "base", name: "经典", kind: "official",
      note: "3–8 人，参考《Dixit》的说书、交图、投票和计分。三人局每人七张手牌，非说书人各交两张。",
      sources: [
        { title: "Libellud《Dixit》英文规则", url: "https://cdn.svc.asmodee.net/production-libellud/uploads/2022/03/DIXIT_REFRESH_RULES_US-UK-AU_BD.pdf", locator: "说书人、投票及三人规则" },
      ],
    },
    {
      section: "variant", name: "双票", kind: "official",
      note: "3–12 人，参考《Dixit Odyssey》。每人可把两票分投两张牌，也可押在同一张上。",
      sources: [
        { title: "Libellud《Dixit Odyssey》英文规则", url: "https://cdn.svc.asmodee.net/production-libellud/uploads/2024/04/ODYSSEY_REFRESH_RULES_EN.pdf#page=2", locator: "第 2 页 · Voting" },
      ],
    },
    {
      section: "variant", name: "派对", kind: "official",
      note: "6–12 人。说书人先给线索再看牌，大家猜哪张图最受欢迎，另有一张陷阱牌。",
      sources: [
        { title: "Libellud《Dixit Odyssey》两种变体", url: "https://cdn.svc.asmodee.net/production-libellud/uploads/2024/07/ODYSSEY_REFRESH_RULES_DECLI_EN.pdf", locator: "第 1–2 页 · Dixit Party" },
      ],
    },
    {
      section: "variant", name: "组队", kind: "official",
      note: "8、10 或 12 人，两人一队。队友分工交牌与投票，共用分数。",
      sources: [
        { title: "Libellud《Dixit Odyssey》两种变体", url: "https://cdn.svc.asmodee.net/production-libellud/uploads/2024/07/ODYSSEY_REFRESH_RULES_DECLI_EN.pdf#page=3", locator: "第 3–4 页 · Dixit for Teams" },
      ],
    },
    {
      section: "house", name: "图库与结束分", kind: "site",
      note: "本站使用自己的图库。原书按 30 分结束，本站可选 20、30 或 40 分；派对模式允许投自己交的图。",
      sources: [],
    },
  ],
  nm: [
    {
      section: "base", name: "经典", kind: "official",
      note: "同时暗出、从小到大接排。放第六张的人收前五张；有人达到 66 个牛头时结束，总牛头最少者获胜。",
      sources: [
        { title: "AMIGO《6 nimmt!》基础规则 04910", url: "https://blog.amigo-spiele.de/content/ap/rule/04910-GB-AmigoRule.pdf", locator: "第 1–2 页" },
      ],
    },
    {
      section: "variant", name: "自定结束分", kind: "official",
      note: "基础说明允许事先约定其他分数。本站可选范围为 10–200。",
      sources: [
        { title: "AMIGO《6 nimmt!》基础规则 04910", url: "https://blog.amigo-spiele.de/content/ap/rule/04910-GB-AmigoRule.pdf#page=2", locator: "第 2 页 · 游戏结束" },
      ],
    },
    {
      section: "variant", name: "固定轮数", kind: "official",
      note: "基础说明允许约定轮数。本站可选 1–20 轮。",
      sources: [
        { title: "AMIGO《6 nimmt!》基础规则 04910", url: "https://blog.amigo-spiele.de/content/ap/rule/04910-GB-AmigoRule.pdf#page=2", locator: "第 2 页 · 游戏结束" },
      ],
    },
    {
      section: "variant", name: "锦标赛", kind: "official",
      note: "采用 2025 赛事的固定三轮，不按 66 分结束。本站只玩单桌，不包含多桌编排和晋级。",
      sources: [
        { title: "AMIGO 2025 锦标赛规则", url: "https://blog.amigo-spiele.de/wp-content/uploads/2025/08/6-nimmt_Turnierregeln_2025.pdf", locator: "第 1 页 · 参赛人数与轮数" },
      ],
    },
    {
      section: "variant", name: "专家", kind: "official",
      note: "2–6 人公开挑牌，使用从 1 到人数乘十加四的牌。谁先挑按本站约定：首轮随机，之后顺延。",
      sources: [
        { title: "AMIGO《6 nimmt!》基础规则 04910", url: "https://blog.amigo-spiele.de/content/ap/rule/04910-GB-AmigoRule.pdf#page=2", locator: "第 2 页 · Pro Variant for 2–6 Players" },
      ],
    },
    {
      section: "variant", name: "传牌", kind: "official",
      note: "来源为 Gigamic《6 qui prend !》法文扩展所附基础变体一。每次出牌前暗传一张给下家，最后一张不传。",
      sources: [
        { title: "Gigamic《6 qui prend !》法文扩展规则", url: "https://www.gigamic.com/index.php?controller=attachment&id_attachment=177#page=2", locator: "第 2 页 · Faites passer !" },
        { title: "Gigamic 官方扩展页", url: "https://www.gigamic.com/plus-de-cinq-joueurs/474-extension-6-qui-prend-3421272101320.html", locator: "Règles & liens utiles" },
      ],
    },
    {
      section: "variant", name: "可变排长", kind: "official",
      note: "Gigamic 法文扩展所附基础变体二：每排首张多牛头牌决定后面还能接几张。",
      sources: [
        { title: "Gigamic《6 qui prend !》法文扩展规则", url: "https://www.gigamic.com/index.php?controller=attachment&id_attachment=177#page=2", locator: "第 2–4 页 · Des rangées à longueur variable" },
        { title: "Gigamic 官方扩展页", url: "https://www.gigamic.com/plus-de-cinq-joueurs/474-extension-6-qui-prend-3421272101320.html", locator: "Règles & liens utiles" },
      ],
    },
    {
      section: "variant", name: "奇偶", kind: "official",
      note: "指定排只能接对应奇偶的牌。若只剩该排可接而奇偶不合，本站按低牌处理。",
      sources: [
        { title: "AMIGO《6 nimmt!》30 周年英文规则 02401", url: "https://blog.amigo-spiele.de/content/ap/rule/02401-GB-AmigoRule.pdf#page=10", locator: "第 10–11 页 · Even/Odd" },
      ],
    },
    {
      section: "variant", name: "登山", kind: "official",
      note: "登山牌所在排改为降序接牌，收排后标记依箭头移动。",
      sources: [
        { title: "AMIGO《6 nimmt!》30 周年英文规则 02401", url: "https://blog.amigo-spiele.de/content/ap/rule/02401-GB-AmigoRule.pdf#page=12", locator: "第 12–13 页 · Mountain Climbing" },
      ],
    },
    {
      section: "variant", name: "跳跃奶牛", kind: "official",
      note: "奶牛占一个位置，往所在排接牌后会跳去另一排，可能连带收排。",
      sources: [
        { title: "AMIGO《6 nimmt!》30 周年英文规则 02401", url: "https://blog.amigo-spiele.de/content/ap/rule/02401-GB-AmigoRule.pdf#page=14", locator: "第 14–15 页 · The Jumping Cow" },
      ],
    },
    {
      section: "variant", name: "数字反转", kind: "official",
      note: "每人有一次机会反转所出牌的两位数字。本站不开放个位数反转。",
      sources: [
        { title: "AMIGO《6 nimmt!》30 周年英文规则 02401", url: "https://blog.amigo-spiele.de/content/ap/rule/02401-GB-AmigoRule.pdf#page=16", locator: "第 16–17 页 · Flippin’ Digits" },
      ],
    },
    {
      section: "variant", name: "合作：击败水牛", kind: "official",
      note: "1–6 人一起用特殊牌对抗水牛。移动牌导致目标排满时，本站把该排记给全队。",
      sources: [
        { title: "AMIGO《6 nimmt!》30 周年英文规则 02401", url: "https://blog.amigo-spiele.de/content/ap/rule/02401-GB-AmigoRule.pdf#page=18", locator: "第 18 页起 · Beat the Buffalo" },
      ],
    },
    {
      section: "variant", name: "行李箱", kind: "official",
      note: "采用 AMIGO 博客的起手和传递方式：洗进最上面 20 张，持有人收排就把箱子传给左边。",
      sources: [
        { title: "AMIGO · 特殊牌介绍", url: "https://blog.amigo-spiele.de/2019/10/11/6nimmt-sonderkarten/", locator: "Einzelne Sonderkarte · Kofferkarte" },
      ],
    },
    {
      section: "house", name: "行李箱的计分差异", kind: "site",
      note: "本站每轮持箱者固定多算 10 个牛头，下轮重新洗入。独立规则书则让整轮没收排的持箱者得 10 正分，下轮把箱子传给左边。",
      sources: [
        { title: "AMIGO · 行李箱独立规则", url: "https://blog.amigo-spiele.de/wp-content/uploads/2020/10/Kofferkarte_Regel_WEB.pdf", locator: "第 1–2 页 · Spielvorbereitung、Ende eines Durchgangs" },
      ],
    },
  ],
  tp: [
    {
      section: "base", name: "绘画传话", kind: "site",
      note: "以画图、猜句子、继续传给下一人的派对玩法为基础。可对照《Telestrations》了解这类机制，本站不照搬该盒的分组或计分。",
      sources: [
        { title: "The Op · Telestrations 绘画传话玩法", url: "https://theop.games/products/telestrations-8-player-the-original-2nd-edition", locator: "游戏介绍" },
      ],
    },
    {
      section: "variant", name: "主题和自拟题", kind: "site",
      note: "大家先投主题，再各自出题；主题只提供灵感，词库和出题方式按本站设计。",
      sources: [],
    },
    {
      section: "house", name: "逐本揭晓与公开投票", kind: "site",
      note: "每本先投是否传成功，再公开投 MVP 和坑货。判断票平票标为意见不一，未投按弃权算。",
      sources: [],
    },
  ],
  itb: [
    {
      section: "base", name: "棋盘标准版", kind: "physical",
      note: "采用 3–6 人谈判、组建投资团队和分红的棋盘玩法。第十笔成交起检查是否终局，第十五笔后一定结束。",
      sources: [
        { title: "Eagle-Gryphon Games · I’m the Boss!", url: "https://www.eagle-gryphon.com/products/im-the-boss-1", locator: "游戏说明" },
        { title: "《I’m the Boss!》棋盘版英文规则（Gamers HQ 存档）", url: "https://gamers-hq.de/media/pdf/26/0e/cf/ITB-Rules-public.pdf", locator: "第 1–2 页及第 5 页 · End of the Game" },
      ],
    },
    {
      section: "base", name: "中文版棋盘", kind: "physical",
      note: "交易位置、家族和分红份数按中文版实物棋盘与交易牌核对。不是双人或纯卡牌版。",
      sources: [],
    },
    {
      section: "house", name: "停止牌与谈判限时", kind: "site",
      note: "出差、老板或雇佣牌打出后，其他人有 3 秒打停止牌。谈判持续 3 分钟无操作时按谈崩处理。",
      sources: [],
    },
  ],
  sc: [
    {
      section: "base", name: "标准合作", kind: "official",
      note: "每人写四个提示，加入一张干扰卡，其他玩家合作还原摆法。首次全对额外加 2 分；否则有第二次机会。",
      sources: [
        { title: "Repos Production《So Clover!》英文规则", url: "https://cdn.svc.asmodee.net/production-rprod/storage/downloads/games/so-clover/sc-en01-rules-16197761427wP8d.pdf", locator: "第 1–5 页 · Association、Resolution" },
      ],
    },
    {
      section: "variant", name: "两张干扰卡", kind: "official",
      note: "原书允许全桌统一增加干扰卡数量。本站提供一张和两张两档。",
      sources: [
        { title: "Repos Production《So Clover!》英文规则", url: "https://cdn.svc.asmodee.net/production-rprod/storage/downloads/games/so-clover/sc-en01-rules-16197761427wP8d.pdf#page=6", locator: "第 6 页 · Add a Challenge" },
      ],
    },
    {
      section: "house", name: "中文提示与断线", kind: "site",
      note: "中文提示最多 8 字且不能有空格。写提示时离线满 60 秒，房主可跳过该玩家的题板，满分相应减 6 分。",
      sources: [],
    },
  ],
  fv: [
    {
      section: "base", name: "标准 200 分", kind: "official",
      note: "108 张牌的张数、五种行动牌、三张特殊数字和减分牌都按官方规则书。中文牌名是本站译的，没找到官方中文版。",
      sources: [
        { title: "The Op · Flip 7: With a Vengeance 规则书", url: "https://cdn.shopify.com/s/files/1/0611/3958/3198/files/26_FLIP_7_VENGEANCE_RULES_C.pdf?v=1770853609", locator: "牌面说明、行动牌、计分" },
        { title: "The Op · 复仇版官方常见问题", url: "https://theop.games/pages/flip-7-wav-faqs", locator: "由拿到牌的人执行、停牌后仍受影响" },
      ],
    },
    {
      section: "variant", name: "残酷模式", kind: "official",
      note: "本轮分数可以是负的，爆牌的人也能被塞减分牌，凑满 7 张可以改为让别人减 15 分。",
      sources: [
        { title: "The Op · Flip 7: With a Vengeance 规则书", url: "https://cdn.shopify.com/s/files/1/0611/3958/3198/files/26_FLIP_7_VENGEANCE_RULES_C.pdf?v=1770853609", locator: "Brutal Mode" },
      ],
    },
    {
      section: "variant", name: "短局和长局", kind: "site",
      note: "本站可把目标分改为 100 或 300，其他规则不变。",
      sources: [],
    },
    {
      section: "house", name: "规则书没写明的地方", kind: "site",
      note: "最高分并列就加赛一轮。偷来或换来第 7 张也算 FLIP 7。翻四张途中翻到倒霉 7，先放一边的牌也一起弃掉。残酷模式里拿着归零又没凑满 7 张，算 0 分，不再扣减分牌。",
      sources: [],
    },
    {
      section: "house", name: "人数与计时", kind: "site",
      note: "官方写 3 人以上，本站支持 3–10 人。轮到你时超时自动停牌，拿着归零的人自动要牌；挑牌超时由系统代选。",
      sources: [],
    },
  ],
  fl: [
    {
      section: "base", name: "标准 200 分", kind: "official",
      note: "翻到重复数字会爆牌，凑齐七个不同数字另加 15 分。乘二只翻倍数字之和。达到目标分而最高分并列时，全员加赛。",
      sources: [
        { title: "The Op · Flip 7（94 张版）", url: "https://theop.games/products/flip-7", locator: "游戏介绍与组件" },
        { title: "The Op · Flip 7 官方常见问题", url: "https://theop.games/pages/flip-7-faqs", locator: "计分顺序、爆牌与平分" },
      ],
    },
    {
      section: "variant", name: "短局和长局", kind: "site",
      note: "本站可把目标分改为 100 或 300，翻牌和行动牌处理不变。",
      sources: [],
    },
    {
      section: "house", name: "双人桌与计时", kind: "site",
      note: "本站支持 2–10 人。超时未决定要牌或停牌时，系统替该玩家停牌。",
      sources: [],
    },
  ],
  hd: [
    {
      section: "base", name: "爱乐事繁中版", kind: "secondary",
      note: "参考 2016 中文版，犯人牌随手牌转移。神犬指定的玩家自己选择弃一张；不是犯人牌时，神犬转到对方手中。",
      sources: [
        { title: "疯桌游 · 爱乐事繁中版开箱与规则", url: "https://phantasiatw.pixnet.net/blog/posts/7114626111", locator: "卡牌说明 · 神犬" },
        { title: "すごろくや《犯人は踊る》游戏介绍与版次变化", url: "https://sugorokuya.jp/p/hannin-ha-odoru", locator: "日版机制与版次对照" },
      ],
    },
    {
      section: "base", name: "牌组数量", kind: "unverified",
      note: "本站按 32 张基础牌配置，其中情报交换按 4 张处理。中文实物的这项数量仍待核对。",
      sources: [],
    },
    {
      section: "variant", name: "进阶牌「少年」", kind: "secondary",
      note: "替换一张目击者。开局少年与犯人私下互认，打出时没有额外效果。本站未同时加入警部。",
      sources: [
        { title: "疯桌游 · 爱乐事繁中版开箱与规则", url: "https://phantasiatw.pixnet.net/blog/posts/7114626111", locator: "扩充卡 · 少年" },
        { title: "すごろくや《犯人は踊る》游戏介绍与版次变化", url: "https://sugorokuya.jp/p/hannin-ha-odoru", locator: "少年加入的版次说明" },
      ],
    },
    {
      section: "variant", name: "累计计分", kind: "secondary",
      note: "侦探破案得 2 分、神犬破案得 3 分，犯人一方获胜时犯人与共犯各得 2 分。中文版实玩资料有 10 分赛制。",
      sources: [
        { title: "疯桌游 · 爱乐事繁中版开箱与规则", url: "https://phantasiatw.pixnet.net/blog/posts/7114626111", locator: "游戏结束与胜利条件" },
        { title: "高雄庞奇 · 爱乐事繁中版开箱与计分", url: "https://punchboardgame.pixnet.net/blog/posts/9439177456", locator: "计分介绍" },
      ],
    },
    {
      section: "variant", name: "短局与单局", kind: "site",
      note: "房主可选 5 分、10 分或只打一局。本站默认 3–5 人打到 5 分，6–8 人打到 10 分。",
      sources: [],
    },
  ],
  sp: [
    {
      section: "base", name: "基础版", kind: "physical",
      note: "做把戏或给已填满的狗计分；院子里的骰点超过 7 会爆院。最先完成六只狗获胜。",
      sources: [
        { title: "CMYK · Spots 游戏介绍", url: "https://www.cmyk.games/collections/games/products/spots", locator: "游戏介绍" },
        { title: "CMYK《Spots》英文说明书（存档）", url: "https://a.storyblok.com/f/166498/x/e2b57da09a/spelregels-spots.pdf#page=6", locator: "第 6–16 页 · Setup、Rolling and Placing Dice、Scoring" },
      ],
    },
    {
      section: "base", name: "狗卡与把戏判定", kind: "secondary",
      note: "本站按 BGA 数字版整理狗卡和把戏效果，卡面文字用本站中文说明。",
      sources: [
        { title: "Board Game Arena · Spots 数字版规则", url: "https://en.boardgamearena.com/gamepanel?game=spots", locator: "把戏说明及数字版" },
      ],
    },
    {
      section: "variant", name: "新手组合", kind: "physical",
      note: "采用推荐组合：固定嚎叫、打滚，再配散步、奔跑、捡球和讨食。",
      sources: [
        { title: "CMYK《Spots》英文说明书（存档）", url: "https://a.storyblok.com/f/166498/x/e2b57da09a/spelregels-spots.pdf#page=17", locator: "第 17–18 页 · Adoption Event" },
      ],
    },
    {
      section: "variant", name: "随机组合", kind: "physical",
      note: "保留嚎叫和打滚，再从四种颜色各随机选一块把戏板。",
      sources: [
        { title: "CMYK《Spots》英文说明书（存档）", url: "https://a.storyblok.com/f/166498/x/e2b57da09a/spelregels-spots.pdf#page=17", locator: "第 17 页 · 把戏板搭配" },
      ],
    },
    {
      section: "variant", name: "单人模式", kind: "secondary",
      note: "参考 BGA 版的虚拟对手 Aila：掷骰选择把戏板，按板面与骨头数量决定得分。和多人桌添加人机是两种玩法。",
      sources: [
        { title: "Board Game Arena · Spots 数字版规则", url: "https://en.boardgamearena.com/gamepanel?game=spots", locator: "Solo mode" },
      ],
    },
    {
      section: "house", name: "先手与翻板", kind: "site",
      note: "纸本以开局埋骰比较先手，本站随机选先手。单人局若玩家用掉最后一块正面板，全部翻回且不额外放骨头。",
      sources: [
        { title: "CMYK《Spots》英文说明书（存档）", url: "https://a.storyblok.com/f/166498/x/e2b57da09a/spelregels-spots.pdf#page=7", locator: "第 7 页 · 步骤 5" },
      ],
    },
  ],
  dc: [
    {
      section: "base", name: "双队标准局", kind: "official",
      note: "只用 4–8 人分队玩法。每队围绕四个关键词写线索，从第二轮起可尝试截获对方密码。两次截获获胜，两次失误落败。",
      sources: [
        { title: "Le Scorpion Masqué《Decrypto》英文规则", url: "https://www.scorpionmasque.com/sites/scorpionmasque.com/files/decrypto_en_rules_20sep2019.pdf", locator: "第 1–3 页 · 分队、线索、截获和终局" },
        { title: "Le Scorpion Masqué · Decrypto 玩法与规则下载", url: "https://www.scorpionmasque.com/en/decrypto", locator: "游戏说明与 Download the rules" },
      ],
    },
    {
      section: "variant", name: "进阶词库", kind: "site",
      note: "本站另编的中文词库，加入抽象概念、成语和典故。不属于实体扩展。",
      sources: [],
    },
    {
      section: "variant", name: "混合词库", kind: "site",
      note: "把标准词和进阶词放在一起抽取，获胜规则不变。",
      sources: [],
    },
    {
      section: "house", name: "同步解码", kind: "site",
      note: "原书分队依次处理；本站两队同时写线索，随后同步提交本队解码和对手截获答案。",
      sources: [],
    },
  ],
  tw: [
    {
      section: "base", name: "图片配对", kind: "official",
      note: "对应 Stephen Glenn 的《Qui paire gagne》。每轮用 90 秒把 11 张图配成五对，剩下一张是烂苹果；共四轮。",
      sources: [
        { title: "Le Scorpion Masqué《Qui paire gagne》官方介绍", url: "https://www.scorpionmasque.com/fr/qui-paire-gagne", locator: "11 张照片与 90 秒配对" },
        { title: "《Qui paire gagne》法文规则", url: "https://www.scorpionmasque.com/sites/scorpionmasque.com/files/qpg_reglesv5_logo2016.pdf", locator: "Déroulement、Points、Pomme pourrie" },
      ],
    },
    {
      section: "house", name: "烂苹果与超时", kind: "site",
      note: "本站至少两人选中同一张烂苹果才按人数双倍给分。时间到保留已配好的对；未完成五对时没有烂苹果分。",
      sources: [],
    },
    {
      section: "house", name: "本站图库", kind: "site",
      note: "使用本站整理的图片池，不把本站图片数量或题材分类当作原盒配置。",
      sources: [],
    },
  ],
  dd: [
    {
      section: "base", name: "标准抢画", kind: "official",
      note: "3–7 人，猜词者选号，其余人同时画。四人以上先后完成的两人分拿圆柱和骰子，按组揭画。",
      sources: [
        { title: "Asmodee 西班牙《Doodle Dash》规则书", url: "https://cdn.svc.asmodee.net/production-asmodeees/uploads/2023/06/Doodle_Dash_Reglamento_ES.pdf", locator: "第 1–3 页 · 准备、作画与猜词" },
      ],
    },
    {
      section: "base", name: "绘画限制", kind: "official",
      note: "按西语说明书，不能写文字或数字，可以画箭头、音符和数学符号。",
      sources: [
        { title: "Asmodee 西班牙《Doodle Dash》规则书", url: "https://cdn.svc.asmodee.net/production-asmodeees/uploads/2023/06/Doodle_Dash_Reglamento_ES.pdf#page=4", locator: "第 4 页 · Símbolos" },
      ],
    },
    {
      section: "variant", name: "三人局", kind: "official",
      note: "不用圆柱。第一名画完的玩家直接拿骰子，掷出停止面就停笔。",
      sources: [
        { title: "Asmodee 西班牙《Doodle Dash》规则书", url: "https://cdn.svc.asmodee.net/production-asmodeees/uploads/2023/06/Doodle_Dash_Reglamento_ES.pdf", locator: "第 1–2 页 · Partidas de 3 jugadores" },
      ],
    },
    {
      section: "variant", name: "家庭模式", kind: "official",
      note: "把原书建议的跳过星号难词做成开关，开启后不能选星号词。",
      sources: [
        { title: "Asmodee 西班牙《Doodle Dash》规则书", url: "https://cdn.svc.asmodee.net/production-asmodeees/uploads/2023/06/Doodle_Dash_Reglamento_ES.pdf#page=2", locator: "第 2 页 · 面向低龄玩家的提示" },
      ],
    },
    {
      section: "house", name: "先后次序与判词", kind: "site",
      note: "首位猜词者随机，同时抢物件按服务器收到顺序。写法不同的答案由画手投票，过半才算猜中。",
      sources: [],
    },
  ],
  nn: [
    {
      section: "base", name: "标准局", kind: "official",
      note: "4–11 人轮抽忍者牌，按阶段行动。每轮存活者中位阶最高的一方获胜，荣誉累计到 10 分触发终局。",
      sources: [
        { title: "Brotherwise Games《Night of the Ninja》英文规则", url: "https://www.brotherwisegames.com/s/NightoftheNinjaCoreRulebook.pdf", locator: "第 1–4 页 · Setup、夜晚流程与计分" },
        { title: "Brotherwise Games · Night of the Ninja", url: "https://www.brotherwisegames.com/night-of-the-ninja", locator: "游戏介绍与 Rulebook" },
      ],
    },
    {
      section: "base", name: "隐士与百变者", kind: "official",
      note: "隐士遇到对手有两张未出忍者牌时随机看一张；被百变者换牌后，不能随意偷看新的流派。",
      sources: [
        { title: "Brotherwise Games · 官方常见问题", url: "https://www.brotherwisegames.com/s/NightOftheNinjaFAQ.pdf", locator: "第 1 页 · Mystic、Shapeshifter" },
      ],
    },
    {
      section: "variant", name: "奇数人数的浪人", kind: "official",
      note: "奇数人数加入浪人，不隶属两派。通常只要撑过本轮就能拿一枚荣誉标记。",
      sources: [
        { title: "Brotherwise Games《Night of the Ninja》英文规则", url: "https://www.brotherwisegames.com/s/NightoftheNinjaCoreRulebook.pdf", locator: "第 1、4 页 · Ronin" },
        { title: "Brotherwise Games · Night of the Ninja", url: "https://www.brotherwisegames.com/night-of-the-ninja", locator: "Rulebook" },
      ],
    },
    {
      section: "house", name: "亮牌和反应", kind: "site",
      note: "同一阶段大家同时决定是否亮牌，统一揭晓后按数字结算。被选中时无论有没有反应牌都要确认，避免泄露手牌。",
      sources: [],
    },
  ],
  ps: [
    {
      section: "base", name: "奥秘小队 · 4–6 人", kind: "official",
      note: "按《Présages》分组和出牌。回合结束时有队员只剩一张手牌，其队有机会赢下这一轮；先赢两轮的小队获胜。",
      sources: [
        { title: "Spiral Éditions · Présages", url: "https://www.spiraleditions.com/jeux/presages/", locator: "Les règles de Présages → 法文说明书，第 1–2 页" },
      ],
    },
    {
      section: "variant", name: "人数与分队", kind: "official",
      note: "4 人各拿 5 张；5 人局三人队各 5 张、两人队各 4 张；6 人配成三队，各 4 张。含起始的「绝对」牌。",
      sources: [
        { title: "Spiral Éditions · Présages", url: "https://www.spiraleditions.com/jeux/presages/", locator: "第 1 页 Mise en place、Distribuez un nombre de cartes" },
      ],
    },
    {
      section: "house", name: "5 号「宴会」", kind: "secondary",
      note: "有蓝牌在场时弃掉宴会。依据英文评测对牌效的说明，未以这篇评测的人数分牌表为准。",
      sources: [
        { title: "GeekDad · Omens 评测", url: "https://geekdad.com/2026/11/master-your-fate-in-omens/", locator: "Feast 牌例" },
      ],
    },
    {
      section: "house", name: "16 号「正义」", kind: "unverified",
      note: "牌面未完整核实。本站按同系列牌的规律，暂作弃掉数值最低的黄色牌处理。",
      sources: [],
    },
    {
      section: "house", name: "指定出牌与交换", kind: "site",
      note: "「梦」只指定尚未出牌且有手牌的人；「愤怒」不能退掉别人放到你面前的牌；「嫉妒」换位置不换所有者。",
      sources: [],
    },
  ],
  camel: [
    {
      section: "base", name: "骆驼大赛 · 第二版", kind: "official",
      note: "默认玩法，3–8 人。多了两只倒着走的骆驼和观众牌，六颗骰子掷出五颗算一段。",
      sources: [
        { title: "Camel Up 第二版英文规则书（1jour-1jeu 存档）", url: "https://cdn.1j1ju.com/medias/8b/c6/82-camel-up-rulebook.pdf", locator: "全部" },
      ],
    },
    {
      section: "variant", name: "2014 初版", kind: "official",
      note: "2–8 人。初版五色竞赛骆驼，赛段票为 5、3、2。",
      sources: [
        { title: "Camel Up 英文初版规则书（1jour-1jeu 存档）", url: "https://cdn.1j1ju.com/medias/33/c8/d5-camel-up-rulebook.pdf", locator: "第 1–4 页" },
      ],
    },
    {
      section: "variant", name: "超级杯、裁判骆驼、撒哈拉大奖赛", kind: "official",
      note: "都加在 2014 初版上，由房主打开。超级杯四项全开时可以 9、10 人玩。",
      sources: [
        { title: "Camel Up: Supercup 英文规则书（1jour-1jeu 存档）", url: "https://cdn.1j1ju.com/medias/9d/e1/9b-camel-up-supercup-rulebook.pdf", locator: "全部" },
        { title: "Referee Camel 规则页", url: "https://www.rulespal.com/rulebooks/camel-up-referee-camel.pdf", locator: "全部" },
        { title: "Grand Prix of the Sahara 规则文字稿", url: "https://www.rulespal.com/camel-up-grand-prix-of-the-sahara/rulebook", locator: "全部" },
      ],
    },
    {
      section: "variant", name: "2016 纸牌版和追赶奖杯", kind: "official",
      note: "2–6 人。用手牌左右比赛，跑道会变短也会变长。",
      sources: [
        { title: "Camel Up Cards 英文规则书（1jour-1jeu 存档）", url: "https://cdn.1j1ju.com/medias/ea/45/54-camel-up-cards-rulebook.pdf", locator: "全部" },
        { title: "Catch-Up Trophies 规则文字稿", url: "https://www.rulespal.com/camel-up-cards-catchup-trophies/rulebook", locator: "全部" },
      ],
    },
    {
      section: "variant", name: "2023 纸牌版", kind: "secondary",
      note: "只开放 4 人，其他人数的设置卡没有找到。",
      sources: [
        { title: "Camel Up: The Card Game 玩法整理（Geeky Hobbies）", url: "https://www.geekyhobbies.com/camel-up-the-card-game-rules/", locator: "玩法和 4 人设置卡照片" },
      ],
    },
    {
      section: "variant", name: "淡季商队", kind: "official",
      note: "3–5 人，抢市场进货再卖掉，和赛跑无关。原版各种拍卖条件有几张牌没有查到，这里八种机会均等。",
      sources: [
        { title: "Camel Up: Off Season 英文规则书（1jour-1jeu 存档）", url: "https://cdn.1j1ju.com/medias/2b/a8/de-camel-up-off-season-rulebook.pdf", locator: "第 1–6 页" },
        { title: "乌克兰语规则书", url: "https://bville.com.ua/userfiles/files/Manual/UA-Off_Season_Rulebook.pdf", locator: "第 7–8 页，特殊拍卖和市场能力" },
      ],
    },
  ],
  tc: [
    {
      section: "base", name: "巨嘴鸟 · 2–4 人", kind: "official",
      note: "从三列中整列拿牌，按水果组合计分。巨嘴鸟只在牌堆后半段出现；只剩一列时结束。",
      sources: [
        { title: "Helvetiq · Tucano 英文说明书（1jour-1jeu 存档）", url: "https://cdn.1j1ju.com/medias/76/15/93-tucano-regle.pdf", locator: "第 1 页，准备、回合、终局和计分示例" },
      ],
    },
    {
      section: "house", name: "万能牌与水果分值", kind: "secondary",
      note: "各类水果的计分表及万能牌处理参考 BGA 数字版。万能牌可加入尚未收集的品种，不能加入已集满的品种。",
      sources: [
        { title: "Board Game Arena · Tucano", url: "https://boardgamearena.com/gamepanel?game=tucano", locator: "教学与牌面；万能牌、计分表" },
      ],
    },
    {
      section: "house", name: "先手与暗牌", kind: "site",
      note: "本站随机先手。翻成暗牌后连本人也不能查看，终局一起揭开计分。",
      sources: [],
    },
  ],
  ww: [
    {
      section: "base", name: "一智千金 · 2007 年第二版", kind: "official",
      note: "七题数字估算。答案不超过正确值且最接近者胜出；全部过大时由对应的特殊格胜出。按版面赔率结算，写中胜出答案另得 3 分。",
      sources: [
        { title: "North Star Games · Wits & Wagers（规则书镜像）", url: "https://world-of-board-games.com.sg/docs/Wits-Wagers.pdf", locator: "第 1–3 页，答题、下注与结算" },
      ],
    },
    {
      section: "house", name: "个人赛、三人局与计时", kind: "site",
      note: "本站为 3–7 人个人赛，3 人是本站扩展（2007 年版标示 4–20 人，可组队）。采用中文题库，作答与下注各 60 秒；终局同分并列。作答阶段每人每局最多换两题，换题后所有人重新作答。",
      sources: [],
    },
  ],
  md: [
    {
      section: "base", name: "喵电感应 · 3–6 人", kind: "official",
      note: "选秘密词，争取在指定的第几条提示让人猜中。提前猜中只给猜中者分；每人轮流出题两次。",
      sources: [
        { title: "Cocktail Games · Maudit Mot Dit", url: "https://www.cocktailgames.com/wp-content/uploads/2022/02/Maudit_mot_dit_regles_0122_BD.pdf", locator: "法文说明书，第 1–4 页" },
      ],
    },
    {
      section: "variant", name: "猜测名额与特殊标记", kind: "official",
      note: "5–6 人时每条提示最多 3 人猜。一条提示命中的奖励、霉运和诅咒，按说明书的特殊情形处理。",
      sources: [
        { title: "Cocktail Games · Maudit Mot Dit", url: "https://www.cocktailgames.com/wp-content/uploads/2022/02/Maudit_mot_dit_regles_0122_BD.pdf#page=2", locator: "第 2–4 页，猜测、特殊符号和诅咒" },
      ],
    },
    {
      section: "house", name: "打字或语音", kind: "site",
      note: "打字时同时揭晓，字面相同自动判对，同义答案由出题人判断；语音时由出题人点选答对者。选「不猜」不占名额。",
      sources: [],
    },
    {
      section: "house", name: "中文词库与投票", kind: "site",
      note: "本站另配中文词库、提示条数和霉运标记。「提示跑题」在揭晓后投票，每题一次；「想太久」可在题中提出。出题人挑词时可更换两个候选词，每人每局最多两次。",
      sources: [],
    },
  ],
  jx: [
    {
      section: "base", name: "JinxO · 九宫格", kind: "official",
      note: "三个话题各填三个答案，轮流喊答案。恰好两个人相同有额外奖励，整行或整列还能加分。",
      sources: [
        { title: "Tabletoys · JinxO", url: "https://games.tabletoys.id/products/jinxo", locator: "Download Rulebook JinxO；原盒标示 4–7 人" },
        { title: "RulesPal · JinxO 规则转录", url: "https://www.rulespal.com/jinxo/rulebook", locator: "Game Start、Bonus Points、Game End" },
      ],
    },
    {
      section: "house", name: "第八人和中文题卡", kind: "site",
      note: "原盒标示 4–7 人，本站可到 8 人。标准题库 308 张，另有 99 张进阶题卡，每卡三题。默认轮流三选一，每人每局可换卡两次；房主也能开启全员十选一，最高票入选，并列时抽签。",
      sources: [],
    },
    {
      section: "house", name: "同义答案判定", kind: "site",
      note: "字面相同自动算。新局所有人工认领都由认领人以外的玩家表决；须超过有票权人数的一半赞成才算，平票或赞成不足都不算。更新前已开局的旧存档仍按原规：被质疑才表决，平票算相同。",
      sources: [],
    },
  ],
  ba: [
    {
      section: "base", name: "四人版 · V1.1 Final", kind: "site",
      note: "按本站《双黑A五十K V1.1 Final》规则稿。四人使用 52 张无王牌，持 ♦3 的人首出。默认首手必须含 ♦3，房主也可允许该玩家任意首出。",
      sources: [],
    },
    {
      section: "variant", name: "两队与独狼", kind: "site",
      note: "两张黑 A 分属两人，黑 A 队的最终分须比对方高至少 30 分。两张都在一人手中时为独狼，须至少得 30 分且不能末游。独狼默认看最终分，也可改看基础分。",
      sources: [],
    },
    {
      section: "house", name: "结算、连续局与计时", kind: "site",
      note: "末游向头游缴 30 分。连续局默认开启抽牌交换，可关闭；按上局结果抽 2 张，输方基础分为 0 时抽 4 张，再等量还牌。独狼获胜时先抽完三家再依次还。出牌倒计时可关闭或设 15、30、45、60 秒，默认 45 秒。",
      sources: [],
    },
  ],
  "crime-scene": [
    {
      section: "base", name: "犯罪现场 · 4–12 人", kind: "official",
      note: "参考 Deception: Murder in Hong Kong。鉴证专家用场景板给提示，调查员从公开牌中锁定一张线索和一张手段，最多三轮。",
      sources: [
        { title: "Grey Fox Games · Deception", url: "https://greyfoxgames.com/collections/current-games/products/deception-murder-in-hong-kong", locator: "角色及游戏概述" },
        { title: "Deception: Murder in Hong Kong 英文规则书（RulesPal 存档）", url: "https://www.rulespal.com/rulebooks/deception-murder-hong-kong.pdf", locator: "准备、调查、简报及胜负" },
      ],
    },
    {
      section: "variant", name: "帮凶与目击者", kind: "official",
      note: "原版 6 人起可加入帮凶和目击者。本站 4–5 人不加，6–12 人固定两者都加；破案后凶手方仍可指认目击者。",
      sources: [
        { title: "Grey Fox Games · 身份说明", url: "https://greyfoxgames.com/collections/current-games/products/deception-murder-in-hong-kong", locator: "The Accomplice、The Witness" },
      ],
    },
    {
      section: "variant", name: "每类发 3、4 或 5 张", kind: "official",
      note: "标准各发 4 张，改为 3 张对调查员更容易，改为 5 张更难。",
      sources: [
        { title: "Deception: Murder in Hong Kong 英文规则书（RulesPal 存档）", url: "https://www.rulespal.com/rulebooks/deception-murder-hong-kong.pdf#page=5", locator: "第 5 页 · Adjusting the Difficulty" },
        { title: "RulesPal · 犯罪现场英文规则转录", url: "https://www.rulespal.com/deception-murder-hong-kong/rulebook", locator: "Adjusting the Difficulty" },
      ],
    },
    {
      section: "variant", name: "六块特殊事件板", kind: "official",
      note: "默认关闭。开启后，在第一轮搜证后把事件板洗入场景牌堆，第二、三轮才可能出现。",
      sources: [
        { title: "Deception: Murder in Hong Kong 英文规则书（RulesPal 存档）", url: "https://www.rulespal.com/rulebooks/deception-murder-hong-kong.pdf#page=5", locator: "第 5 页 · Event Tiles" },
        { title: "RulesPal · 犯罪现场英文规则转录", url: "https://www.rulespal.com/deception-murder-hong-kong/rulebook", locator: "Components 与 Event Tiles" },
      ],
    },
    {
      section: "variant", name: "六种事件效果", kind: "secondary",
      note: "秘密证供、有据可寻、扭转局势、错误信息、证据排除、倒数计时可对照中文玩家整理。扭转局势的额外机会给上局破案者；倒数计时仍允许本轮简报时破案。",
      sources: [
        { title: "童教桌遊研究院 · 犯罪現場", url: "https://mj9981168.pixnet.net/blog/posts/8229053053", locator: "特殊事件图板效果；具体线上执行另按本站裁定" },
      ],
    },
    {
      section: "house", name: "专家、夜晚与反杀", kind: "site",
      note: "房主可指定鉴证专家。无帮凶时凶手选牌限 60 秒；有帮凶时限 3 分钟，两人可私聊并推荐牌，由凶手确认。反杀限 60 秒。",
      sources: [],
    },
    {
      section: "house", name: "简报与破案机会", kind: "site",
      note: "从专家左侧顺时针简报，每人 120 秒，可延长一次 30 秒。好人徽章用完立即结束；被排除的线索不能指认，坏人提交真实答案会被私下拦截。",
      sources: [],
    },
  ],
  ma: [
    {
      section: "base", name: "魔法运动员 · 四场赛", kind: "official",
      note: "按 CMYK 新版规则蛇形选秀、掷骰移动、结算选手能力和名次，四场后比较总分。",
      sources: [
        { title: "CMYK · Magical Athlete 英文说明书（玩家站镜像）", url: "https://johnnlds.github.io/Magical-Athlete-Racers/officialrules.pdf#page=11", locator: "第 11–19、22–27 页" },
        { title: "CMYK · Magical Athlete", url: "https://www.cmyk.games/products/magical-athlete", locator: "基础版介绍及人数" },
      ],
    },
    {
      section: "variant", name: "一代、二代与混合选手池", kind: "official",
      note: "Second Wind 可独立玩，也能和一代合用。本站可选仅一代、仅二代或混合，每代 36 名。",
      sources: [
        { title: "CMYK · Second Wind", url: "https://www.cmyk.games/products/magical-athlete-second-wind", locator: "组合说明" },
        { title: "CMYK · Magical Athlete 英文说明书（玩家站镜像）", url: "https://johnnlds.github.io/Magical-Athlete-Racers/officialrules.pdf#page=20", locator: "第 20 页 Combining Boxes" },
      ],
    },
    {
      section: "variant", name: "二代选手能力", kind: "community",
      note: "二代角色的技能文字依据玩家整理的 Second Wind 分类，疑难互动另按本站裁定。未将玩家自创 Extra Mile 算进二代。",
      sources: [
        { title: "Magical Athlete Racers · 选手资料库", url: "https://johnnlds.github.io/Magical-Athlete-Racers/?v=13", locator: "Second Wind 分类" },
      ],
    },
    {
      section: "variant", name: "扭扭赛道与螺旋世界", kind: "physical",
      note: "赛道名称和组合方式见说明书；格位、捷径与 13 张扭扭事件另按实物照片及本站逐项裁定。可在开局前自选四场地图，也可重复。",
      sources: [
        { title: "CMYK · Magical Athlete 英文说明书（玩家站镜像）", url: "https://johnnlds.github.io/Magical-Athlete-Racers/officialrules.pdf#page=20", locator: "第 20 页，组合赛道示例" },
      ],
    },
    {
      section: "variant", name: "同时到达的能力", kind: "community",
      note: "项目按设计师在 BGG 发布的 2026 年 8 月修订处理：多名选手同时到达时，不触发特定的停格能力。",
      sources: [
        { title: "Alex Hague · 规则更新（BGG 论坛）", url: "https://boardgamegeek.com/thread/3754599/a-couple-august-2026-rules-updates/page/1", locator: "首帖第 1 项及补充回复；原站可能要求验证或登录" },
      ],
    },
    {
      section: "variant", name: "双人、扩至八人和随机发选手", kind: "site",
      note: "实体版标示 2–6 人。本站支持 2–8 人，每人每场只派一名，双人也如此；不开放两人及三人双选手规则。可跳过选秀，随机发每人四名不同选手。",
      sources: [
        { title: "CMYK · Magical Athlete 英文说明书（玩家站镜像）", url: "https://johnnlds.github.io/Magical-Athlete-Racers/officialrules.pdf#page=28", locator: "第 28 页，双人与三人双选手规则对照" },
      ],
    },
    {
      section: "variant", name: "随机赛程和自定奖牌分值", kind: "site",
      note: "四场可以随机安排，允许重复赛道。每场默认金牌 3 分、银牌 1 分。房主可在开局前逐场调整，金银牌均可设为 0–20 分。",
      sources: [],
    },
    {
      section: "house", name: "连锁与事件裁定", kind: "site",
      note: "扭扭事件按本局牌堆不放回；多名军师各自预测。后退经过香蕉也会触发香蕉，不套用到其他选手的经过能力。僵局只在完整状态重复且没有可解选择时结束，保留已得分和已冲线者名次。",
      sources: [],
    },
  ],
  sk: [
    {
      section: "base", name: "骷髅王 · 经典计分", kind: "official",
      note: "按 2021 版规则，每轮先报墩数，再按吃到的墩和奖励计分。标准赛程从每人 1 张增至 10 张。",
      sources: [
        { title: "Grandpa Beck’s Games · Skull King", url: "https://www.grandpabecksgames.com/pages/skull-king", locator: "Rulebooks → English；Card Hierarchy、Bonus Points" },
      ],
    },
    {
      section: "variant", name: "双人及 7–8 人", kind: "official",
      note: "双人多发一手给灰胡子幽灵，不计它的分。多人局牌不够时，用能平均发出的最大张数继续。",
      sources: [
        { title: "Grandpa Beck’s Games · Skull King", url: "https://www.grandpabecksgames.com/pages/skull-king", locator: "英文规则书，Two Players、7–8 Players" },
      ],
    },
    {
      section: "variant", name: "无赖计分与霰弹／炮弹", kind: "official",
      note: "无赖计分另有差一墩的规则；开启炮弹后每轮可选霰弹或炮弹。战利品奖励仍要求双方都猜中。",
      sources: [
        { title: "Grandpa Beck’s Games · Skull King", url: "https://www.grandpabecksgames.com/pages/skull-king", locator: "Rascal Scoring 与 FAQ 的 Loot、Cannonball 条目" },
      ],
    },
    {
      section: "variant", name: "克拉肯、白鲸、战利品", kind: "official",
      note: "三种牌可分别启用。两只巨兽同墩以后出的为准；战利品按结盟规则结算。",
      sources: [
        { title: "Grandpa Beck’s Games · Skull King", url: "https://www.grandpabecksgames.com/pages/skull-king", locator: "Advanced Rules；FAQ 巨兽相遇、战利品" },
      ],
    },
    {
      section: "variant", name: "五名海盗的专属能力", kind: "official",
      note: "用指定海盗赢墩后才能立即发动。最后一墩按出版社 FAQ，只允许巨人哈利发动。",
      sources: [
        { title: "Grandpa Beck’s Games · Skull King", url: "https://www.grandpabecksgames.com/pages/skull-king", locator: "Pirate Abilities 与 FAQ 第一问" },
      ],
    },
    {
      section: "variant", name: "另外五种赛程", kind: "official",
      note: "四平八稳、直接开打、速战速决、全舷齐射、漩涡分别调整每轮发牌数与轮数，来自规则书的替代赛程。",
      sources: [
        { title: "Grandpa Beck’s Games · Skull King", url: "https://www.grandpabecksgames.com/pages/skull-king", locator: "英文规则书，Even Keeled 至 Whirlpool" },
        { title: "2021 版规则书存档（第三方托管）", url: "https://www.scribd.com/document/748148182/Sk-Rulebook-Optimized-1", locator: "Even Keeled / Skip to the Brawl / Swift-n-Salty Skirmish / Broadside Barrage / Whirlpool" },
      ],
    },
    {
      section: "house", name: "边界判定", kind: "site",
      note: "白鲸生效时只保留 14 号奖励；幽灵领牌后由本轮先手再出。终局同分并列，不加赛。",
      sources: [],
    },
  ],
  du: [
    {
      section: "base", name: "反转王牌 · 3–5 人", kind: "official",
      note: "按人数选牌，组合被压时收回并转向。先出完者得 2 分，第二名得 1 分；标准目标是 4 分。",
      sources: [
        { title: "Asmodee · dnup 意大利语说明书", url: "https://cdn.svc.asmodee.net/production-asmodeeit/uploads/2026/05/Dnup_ITA.pdf", locator: "第 1–2 页，按人数选牌、行动及结算" },
        { title: "dnup · 官方教学与问答", url: "https://www.dnup.game/en/how-to-play/", locator: "How to play、FAQ 终局" },
      ],
    },
    {
      section: "variant", name: "双人对局", kind: "official",
      note: "使用 26 张，每人 13 张，两个区域共用一手牌。依次处理两个区域，先赢两轮者胜。",
      sources: [
        { title: "Asmodee · dnup 意大利语说明书", url: "https://cdn.svc.asmodee.net/production-asmodeeit/uploads/2026/05/Dnup_ITA.pdf#page=2", locator: "第 2 页，Partite con 2 giocatori" },
      ],
    },
    {
      section: "variant", name: "六人局与短局", kind: "site",
      note: "六人局沿用四人牌组，36 张每人 6 张。3–6 人可把目标改为 3 分；六人和 3 分目标都是本站加的。",
      sources: [],
    },
    {
      section: "house", name: "出完后的牌与朝向", kind: "site",
      note: "每张牌发出时独立随机朝向。出完者留下的组合若被压就直接弃掉，不回到本轮；有人达标立即结束。",
      sources: [],
    },
  ],
  bf: [
    {
      section: "base", name: "魔王试炼 · 2–4 人合作", kind: "official",
      note: "按 Boss Fighters QR 基础盒的战斗和战役流程。教学关后还有 10 关；本站没有把扩展和季节魔王算入基础盒。",
      sources: [
        { title: "Pegasus Spiele · Boss Fighters QR 英文规则书", url: "https://pegasus.de/en/NetiMedia/download?mediaId=01992eb4634a7c1393b36968b0944a73", locator: "第 1–3 页，战役开始；第 4–9 页，战斗与物品" },
      ],
    },
    {
      section: "variant", name: "战役", kind: "official",
      note: "通关后解锁下一关，升级英雄并选战利品。本站以冒险团存档码延续战役。",
      sources: [
        { title: "Pegasus Spiele · Boss Fighters QR 英文规则书", url: "https://pegasus.de/en/NetiMedia/download?mediaId=01992eb4634a7c1393b36968b0944a73", locator: "战役进展、战斗间准备与战利品章节" },
      ],
    },
    {
      section: "variant", name: "自由挑战与难度", kind: "site",
      note: "自由挑战可直接选关。新手、进阶、专业、疯狂四档在本站分别调整生命、攻击和护盾；倍率是本站平衡设置。",
      sources: [],
    },
    {
      section: "house", name: "魔王数值与卡牌细节", kind: "unverified",
      note: "实体版需要配套应用。部分生命值依据实玩画面，其他伤害、护盾、部分卡牌与技能按本站测试调整或尚未核全，不等同原应用。",
      sources: [
        { title: "Pegasus Spiele · Boss Fighters QR 英文规则书", url: "https://pegasus.de/en/NetiMedia/download?mediaId=01992eb4634a7c1393b36968b0944a73", locator: "第 3 页，配套应用说明" },
      ],
    },
  ],
  ta: [
    {
      section: "base", name: "我们之中的威胁 · 4–8 人", kind: "official",
      note: "按英文规则书的飞船资源、暗置行动、结算、放逐和胜负流程。伤害牌使用规则书所列的 15 张，不沿用中文模组的重复牌。",
      sources: [
        { title: "The Menace Among Us · 英文规则书 v1（BGG 存档）", url: "https://boardgamegeek.com/filepage/179652/menace-rulebook-v1", locator: "第 3–8 页；原站可能要求验证或登录" },
        { title: "Steam 创意工坊 · 中文卡牌及脚本翻译", url: "https://steamcommunity.com/sharedfiles/filedetails/?id=2632676385", locator: "玩家整理的 TTS 模组，仅用于交叉核对" },
      ],
    },
    {
      section: "variant", name: "身份与角色配置", kind: "community",
      note: "4 人有一名内鬼，5–8 人有两名；6 人起加入圣人，7 人起再加入胆小鬼。各人数的起始氧气不同，角色和伤害牌另对照中文模组。",
      sources: [
        { title: "The Menace Among Us · 英文规则书 v1（BGG 存档）", url: "https://boardgamegeek.com/filepage/179652/menace-rulebook-v1", locator: "第 3–8 页；原站可能要求验证或登录" },
        { title: "Steam 创意工坊 · 中文卡牌及脚本翻译", url: "https://steamcommunity.com/sharedfiles/filedetails/?id=2632676385", locator: "玩家整理的 TTS 模组，仅用于交叉核对" },
      ],
    },
    {
      section: "variant", name: "基础与进阶", kind: "community",
      note: "基础按阵营结算；进阶还要核对身份牌上的个人目标。胆小鬼的目标变化按身份卡与本站裁定处理。",
      sources: [
        { title: "The Menace Among Us 中文模组", url: "https://steamcommunity.com/sharedfiles/filedetails/?id=2632676385", locator: "身份牌个人目标；英文规则书第 8 页胜负条件另作对照" },
        { title: "The Menace Among Us · 英文规则书 v1（BGG 存档）", url: "https://boardgamegeek.com/filepage/179652/menace-rulebook-v1", locator: "第 3–8 页；原站可能要求验证或登录" },
      ],
    },
    {
      section: "house", name: "伤害与冲突结算", kind: "site",
      note: "第二处伤的应对先结算，轮末再按顺序判定死亡。脑震荡由本人选弃至两张；辐射灼伤仅在持有者担任领袖时触发。",
      sources: [],
    },
  ],
  kb: [
    {
      section: "base", name: "卡里巴湖 · 个人战", kind: "official",
      note: "桌面同种动物达到三张时赶走最接近的较小动物，老鼠只赶大象。本站按单局比较收牌数，不打建议的三局累计赛。",
      sources: [
        { title: "Helvetiq · Kariba 英文规则书（镜像）", url: "https://majlis-shabab.qa/wp-content/uploads/2024/11/Kariba_Rules_EN.pdf", locator: "第 1 页，个人战" },
        { title: "Helvetiq · Kariba", url: "https://helvetiq.com/products/kariba", locator: "当前商品页标示 2–4 人" },
      ],
    },
    {
      section: "variant", name: "五人个人战", kind: "secondary",
      note: "人数资料有差异：现行商品页标 2–4 人，另一份规则整理标 2–5 人。本站采用后者上限。",
      sources: [
        { title: "RulesPal · Kariba 规则转录", url: "https://www.rulespal.com/kariba/rulebook", locator: "Game Info：2–5 人" },
        { title: "Helvetiq · Kariba", url: "https://helvetiq.com/products/kariba", locator: "Key facts" },
      ],
    },
    {
      section: "variant", name: "4、6、8 人组队", kind: "site",
      note: "本站双人一队，队友交叉入座，4、6、8 人分别用 64、96、128 张牌。队友合计分，终局补完当前一圈。5 人只能个人战，7 人无对应配置。",
      sources: [],
    },
    {
      section: "house", name: "计时与平分", kind: "site",
      note: "可选不限时、30 秒或 60 秒。超时自动打出数值最小的一张，最高分相同者并列获胜。",
      sources: [],
    },
  ],
  nd: [
    {
      section: "base", name: "脑洞量表 · 合作玩法", kind: "official",
      note: "按法语版 Top Ten 基础规则，4–8 人每人有一个秘密数字，按主题作答并排序。全队合玩五轮，不排个人名次。",
      sources: [
        { title: "Cocktail Games · Top Ten 法文规则", url: "https://www.cocktailgames.com/wp-content/uploads/2020/01/Top_ten_regles_BD.pdf", locator: "第 1–3 页，基础规则和例子" },
      ],
    },
    {
      section: "base", name: "点名翻牌", kind: "official",
      note: "原版的翻法：队长点一个人，这个人翻开数字，看过再点下一个，自己那张也要点到。开局时选；默认的「排好再翻」是本站改的。15 秒没翻自动翻开也是本站加的。",
      sources: [
        { title: "Cocktail Games · Top Ten 法文规则", url: "https://www.cocktailgames.com/wp-content/uploads/2020/01/Top_ten_regles_BD.pdf", locator: "第 1 页，一轮的第 4 步" },
      ],
    },
    {
      section: "variant", name: "九人规则", kind: "official",
      note: "仍用 8 枚标记；队长不拿数字、不作答，只判断其余八人的顺序。",
      sources: [
        { title: "Cocktail Games · Top Ten 法文规则", url: "https://www.cocktailgames.com/wp-content/uploads/2020/01/Top_ten_regles_BD.pdf#page=3", locator: "第 3 页 Règle à 9 joueurs" },
      ],
    },
    {
      section: "variant", name: "专家变体", kind: "official",
      note: "队长改猜每位队友的确切数字，最后队友一起猜队长的数字。本站仅为 4–8 人提供，默认关闭。",
      sources: [
        { title: "Cocktail Games · Top Ten 法文规则", url: "https://www.cocktailgames.com/wp-content/uploads/2020/01/Top_ten_regles_BD.pdf#page=4", locator: "第 4 页 Variante experts" },
      ],
    },
    {
      section: "house", name: "先排序再揭晓", kind: "site",
      note: "纸面规则逐个指定、立即翻开。本站基础玩法先锁定完整顺序，再依次揭晓，不能根据上一张结果重新排序。",
      sources: [
        { title: "Cocktail Games · Top Ten 法文规则", url: "https://www.cocktailgames.com/wp-content/uploads/2020/01/Top_ten_regles_BD.pdf", locator: "第 1 页，第 4 步对照" },
      ],
    },
    {
      section: "variant", name: "中文题目、尺度与提醒", kind: "site",
      note: "题库按中文口头作答另编。「普通／放开」是本站筛选方式。房主可指定首任队长，并选择不限时或 60／120 秒提醒，到时仍能操作。队长选题时可一次换掉两道候选题，每人每局最多两次。",
      sources: [],
    },
  ],
  ss: [
    {
      section: "base", name: "汽水走私犯 · 3–8 人", kind: "official",
      note: "按 Bitewing Games 版本秘密装箱、出示贿赂、检查和逮捕。3–4 人每人当两次警长，5–8 人各一次。",
      sources: [
        { title: "Bitewing Games · Soda Smugglers", url: "https://bitewinggames.com/soda-smugglers/", locator: "游戏介绍与 Download the Rulebook Here" },
        { title: "Bitewing Games · Soda Smugglers（零售商存档）", url: "https://gamers-hq.de/media/pdf/6c/4e/7b/Soda_Smugglers_Rules_Small.pdf#page=2", locator: "第 2–7 页" },
      ],
    },
    {
      section: "variant", name: "随机事件", kind: "official",
      note: "可选八张事件牌，默认关闭。开启后每轮一张，仅当轮有效，不放回。",
      sources: [
        { title: "Bitewing Games · Soda Smugglers（规则书镜像）", url: "https://gamers-hq.de/media/pdf/6c/4e/7b/Soda_Smugglers_Rules_Small.pdf#page=7", locator: "第 7 页，随机事件与 FAQ" },
      ],
    },
    {
      section: "variant", name: "八张事件的具体效果", kind: "physical",
      note: "生日礼物、假日狂欢、领导视察、破釜沉舟、贪得无厌、铁面无私、起早贪黑、缉私犬长依据中文版实物卡面；部分例外另参英语说明书。",
      sources: [
        { title: "英文规则书（镜像）", url: "https://gamers-hq.de/media/pdf/6c/4e/7b/Soda_Smugglers_Rules_Small.pdf#page=7", locator: "第 7 页 Birthday、Holiday Season、Sniffer Dog；其余据中文实物卡" },
      ],
    },
    {
      section: "house", name: "支付不足与事件边界", kind: "site",
      note: "瓶盖不够时有多少付多少，不记负分。贪得无厌只能在受贿阶段开始时选；缉私犬长沿用同一旅客只能检查一次的限制。",
      sources: [],
    },
    {
      section: "house", name: "首任警长与计时", kind: "site",
      note: "房主可指定首任警长或随机选，代替现场确认谁最近喝过汽水。可选不限时、60 秒或 120 秒。",
      sources: [],
    },
  ],
  rk: [
    {
      section: "base", name: "拉密 · 经典 106 张", kind: "official",
      note: "2–4 人，首次破冰只用手牌凑足 30 分，之后可以重组桌面。回合末所有牌组必须合法。",
      sources: [
        { title: "Rummikub · 英文规则书", url: "https://rummikub.com/wp-content/uploads/2019/12/2600-English.pdf", locator: "第 1–4 页，Classic 准备、破冰、重组和计分" },
        { title: "Rummikub Classic · 另一版英文说明书", url: "https://rummikub.com/wp-content/uploads/2025/06/4600-0236-0013-EN-_rummikub-Classic.pdf", locator: "破冰与百搭牌章节" },
      ],
    },
    {
      section: "variant", name: "XP · 160 张", kind: "official",
      note: "5–6 人用 XP 牌组，每种数字每色三张，另有四张百搭牌。不是 Twist 版。",
      sources: [
        { title: "Rummikub XP · 官方版本介绍", url: "https://rummikub.com/product/rummikub-xp/", locator: "人数说明" },
        { title: "Rummikub · 英文规则书", url: "https://rummikub.com/wp-content/uploads/2019/12/2600-English.pdf", locator: "第 1 页，Contents for Rummikub XP/Mini XP" },
      ],
    },
    {
      section: "house", name: "回合计时与罚摸", kind: "site",
      note: "可选不限时、100 秒或 200 秒。本站超时或确认非法均还原桌面并罚摸 3 张；纸质版普通超时只摸 1 张。",
      sources: [
        { title: "Rummikub · 英文规则书", url: "https://rummikub.com/wp-content/uploads/2019/12/2600-English.pdf", locator: "第 4 页，Time Limit 与 Penalties 对照" },
      ],
    },
    {
      section: "house", name: "约定局数", kind: "site",
      note: "本站直接按小局数设置赛程，先比较胜局数，再比较累计分。同一回合释放的百搭牌须用回新组合，并打出至少一张自己的手牌。",
      sources: [
        { title: "Rummikub · 英文规则书", url: "https://rummikub.com/wp-content/uploads/2019/12/2600-English.pdf", locator: "第 1、3–4 页，轮次、Joker 与排名" },
      ],
    },
  ],
  xb: [
    {
      section: "base", name: "瞎掰王 · 台湾繁体版", kind: "official",
      note: "参考《9upper 瞎掰王》。一位「想想」负责判断，一位老实人看真实解释，其他人即兴编答案。不采用《看图掰》的玩法。",
      sources: [
        { title: "狗吠火车 · 台湾版发行说明", url: "https://www.zeczec.com/projects/TW-9upper", locator: "「這款遊戲怎麼玩」及步骤图" },
      ],
    },
    {
      section: "variant", name: "初始分与指认得分", kind: "secondary",
      note: "台湾版公开开箱资料记载每人 3 分起步。题目分 1、2、3 分。认出老实人则双方得分；指错则仅被指认的瞎掰人得分。计分依据为玩家整理。",
      sources: [
        { title: "龐奇桌遊 · 9 upper 繁体中文版", url: "https://punchboardgame.blogspot.com/2023/06/9-upper-by.html", locator: "开箱与规则介绍" },
        { title: "2E 愛玩芝麻事 · 瞎掰王", url: "https://joaoio.pixnet.net/blog/posts/17340213389", locator: "指证、得分与质疑" },
      ],
    },
    {
      section: "variant", name: "第十人与局数", kind: "site",
      note: "台湾版资料为 3–9 人，本站扩至 10 人。每人轮流当「想想」一次，房主可改为两圈；并列最高分共同获胜。",
      sources: [
        { title: "龐奇桌遊 · 台湾版开箱", url: "https://punchboardgame.blogspot.com/2023/06/9-upper-by.html", locator: "实体版人数对照；十人和局数设置为本站规则" },
      ],
    },
    {
      section: "house", name: "质疑与禁言", kind: "site",
      note: "每轮仅可质疑一次。猜中瞎掰人，想想加 1、对方减 1；误中老实人，想想减 3。可为负分，和指认分叠加。禁言不公开身份，仍能被指认。",
      sources: [],
    },
    {
      section: "house", name: "题目与提醒", kind: "site",
      note: "房主可选择题目分类。认识词条时可申请换词，由房主确认；身份和积分不变。发言可选不提醒、30 秒或 60 秒提醒；娱乐互动不计分。",
      sources: [],
    },
  ],
  wt: [
    {
      section: "base", name: "女巫镇 · 标准版第 15 次印刷", kind: "official",
      note: "依据 Salem 1692 标准版，不混用豪华版。由系统主持黎明、白天审判、阴谋和夜晚；人物公开，审判牌隐藏。",
      sources: [
        { title: "Façade Games · Salem 1692 标准版", url: "https://www.facadegames.com/files/rulebooks/salem-1692-rulebook-english.pdf#page=3", locator: "第 3–7 页，准备、白天、阴谋及夜晚" },
      ],
    },
    {
      section: "variant", name: "4–12 人配牌", kind: "official",
      note: "4–7 人每人 5 张审判牌，8–9 人各 4 张，10–12 人各 3 张。4–5 人放 1 张女巫牌，6 人起放 2 张；各一张警长牌。",
      sources: [
        { title: "Façade Games · Salem 1692 标准版", url: "https://www.facadegames.com/files/rulebooks/salem-1692-rulebook-english.pdf#page=3", locator: "第 3 页，人数与审判牌配置表" },
      ],
    },
    {
      section: "variant", name: "行动牌的具体配比", kind: "community",
      note: "标准版确认共 59 张行动牌，但书中未逐类列数。本站暂按 2020 年社区整理分配，其中指控 35 张、证据 5 张；不是第 15 印逐项确认值。",
      sources: [
        { title: "Façade Games · Salem 1692 标准版", url: "https://www.facadegames.com/files/rulebooks/salem-1692-rulebook-english.pdf#page=2", locator: "第 2 页，配件总数；第 16 页，情侣牌" },
        { title: "Mafiascum · Salem 1692 论坛整理", url: "https://forum.mafiascum.net/viewtopic.php?f=63&t=84271", locator: "2020 年帖子，行动牌清单" },
      ],
    },
    {
      section: "house", name: "自动主持与身份流转", kind: "site",
      note: "系统随机派一名人物，不开两选一。阴谋时系统从左邻的暗牌中随机取一张；多名玩家同时成为最后感染者时，个人都判负，阵营胜负另计。",
      sources: [],
    },
    {
      section: "house", name: "人物与牌堆裁定", kind: "site",
      note: "裁缝每种能力的限额单独计；女仆保留黑猫或情侣牌但免除其不利效果。牌堆不够时只抽现有牌，夜晚仍照常处理。",
      sources: [],
    },
  ],
  fa: [
    {
      section: "base", name: "纽约伪画家 · 轮流一笔", kind: "official",
      note: "参考 Oink Games 的实体版：每人每次只画一笔，共两圈，之后投票。伪画家被抓后仍可猜题翻盘。",
      sources: [
        { title: "Oink Games · A Fake Artist Goes to New York", url: "https://oinkgames.com/en/games/analog/a-fake-artist-goes-to-new-york/", locator: "5–10 人版，玩法步骤 1–6" },
      ],
    },
    {
      section: "variant", name: "3–10 人自动主持", kind: "site",
      note: "原版为 5–10 人，含真人出题者。本站由大家投票选分类，系统抽词，不设和伪画家同队的真人主持，因而可从 3 人开局。",
      sources: [
        { title: "Oink Games · A Fake Artist Goes to New York", url: "https://oinkgames.com/en/games/analog/a-fake-artist-goes-to-new-york/", locator: "5–10 人版，玩法步骤 1–6" },
      ],
    },
    {
      section: "house", name: "落笔、平票和翻盘", kind: "site",
      note: "每笔限 30 秒，抬手即结束。伪画家必须单独获最高票才算被抓；平票算逃脱。被抓后可先看画，再从备选词中猜题。",
      sources: [],
    },
  ],
  rr: [
    {
      section: "base", name: "眼疾手快 · 2–6 人", kind: "site",
      note: "依据本站 2026 年 10 月 21 日规则稿。先找颜色与物品匹配的目标；没有匹配项时，点颜色和形状都没出现的那个。",
      sources: [],
    },
    {
      section: "variant", name: "目标分与连续抢答", kind: "site",
      note: "房主设置 1–50 分，默认 5 分。每图最多 15 秒，第一个答对者加 1 分；每次点错扣 1 分，可扣到负分并继续抢答。",
      sources: [],
    },
  ],
  dm: [
    {
      section: "base", name: "请留遗言 · 推理流程", kind: "official",
      note: "以心火 GAMES 的 Dying Message 规则及实物说明为依据。通过真、假遗言推理，经过投票、辩解与再投票决定处决对象。实体说明列 4–15 人，本站开放 4–10 人。",
      sources: [
        { title: "心火 GAMES · ダイイングメッセージ 日文规则", url: "https://www.synkagames.jp/_files/ugd/7f318b_121e099419c545d5a0ca7287d2b67f91.pdf", locator: "第 1–5 页，人数、流程与胜负" },
        { title: "心火 GAMES · 游戏介绍", url: "https://www.synkagames.jp/dyingmessage", locator: "盒内组成与说明书" },
      ],
    },
    {
      section: "variant", name: "角色配置与证据牌", kind: "physical",
      note: "本站按实物规则资料及已有牌库配置，房主可在同类中换角色，开局随机分配。本站证据库与日文说明书标示的数量不同，未认定是同一印次。",
      sources: [
        { title: "心火 GAMES · ダイイングメッセージ 日文规则", url: "https://www.synkagames.jp/_files/ugd/7f318b_121e099419c545d5a0ca7287d2b67f91.pdf#page=2", locator: "第 2、5–8 页，配件、角色与问答" },
      ],
    },
    {
      section: "house", name: "人数与阵营名额", kind: "site",
      note: "4–7 人有 1 名杀手，8–10 人有 2 名；6、7、9、10 人局另加 1 名有罪同伙。换角色不能改变杀手和有罪阵营总人数。",
      sources: [],
    },
    {
      section: "house", name: "多人死亡的真遗言", kind: "site",
      note: "连环杀手同轮杀死多人时按顺序分别选，不合选一张。人质与连带死亡的邻座同组，灵魂伴侣连带死亡者不选。",
      sources: [
        { title: "心火 GAMES · ダイイングメッセージ 日文规则", url: "https://www.synkagames.jp/_files/ugd/7f318b_121e099419c545d5a0ca7287d2b67f91.pdf#page=3", locator: "第 3、6–7 页，多人死亡及角色能力对照" },
      ],
    },
    {
      section: "house", name: "同组悄悄话", kind: "site",
      note: "杀手选目标或假遗言、同组死者选真遗言时可私下商量。每人每阶段最多 2 句，每句 20 字。",
      sources: [],
    },
  ],
  dbd: [
    {
      section: "base", name: "黎明杀机 · 实体桌游基础版", kind: "official",
      note: "依据 Level 99 Games 的桌游，非电子游戏。采用人物板上的固有技能与基础版地图，角色和道具另核对中文零售实物。",
      sources: [
        { title: "Level 99 Games · Dead by Daylight 桌游规则", url: "https://cdn.shopify.com/s/files/1/0277/6724/2855/files/DBD_Board_Game_Rulebook.pdf#page=3", locator: "第 3–18 页，组件、准备、行动与问答；第 19 页 Adept" },
        { title: "Level 99 Games · 基础盒", url: "https://www.level99games.com/products/dead-by-daylight-the-board-game", locator: "Standard Edition 组件和人数" },
      ],
    },
    {
      section: "variant", name: "3–5 人兼控", kind: "official",
      note: "始终是一名杀手对四名逃生者。4 人时一位玩家兼控两名；3 人时两位逃生者玩家各控两名。同一玩家兼控的角色共用移动牌。",
      sources: [
        { title: "Level 99 Games · Dead by Daylight 桌游规则", url: "https://cdn.shopify.com/s/files/1/0277/6724/2855/files/DBD_Board_Game_Rulebook.pdf#page=19", locator: "第 19 页，3–4 Player Game" },
      ],
    },
    {
      section: "house", name: "选边、地图与选角", kind: "site",
      note: "房主可指定地图或随机。多人想当杀手时从报名者中抽取，没人报名时全员抽。杀手三选一；每个逃生者名额二选一。",
      sources: [],
    },
    {
      section: "house", name: "开局不预翻道具", kind: "site",
      note: "本站跳过纸质版开局由逃生者依次翻开地图道具的步骤，直接依序掷出生骰。",
      sources: [
        { title: "Level 99 Games · Dead by Daylight 桌游规则", url: "https://cdn.shopify.com/s/files/1/0277/6724/2855/files/DBD_Board_Game_Rulebook.pdf#page=6", locator: "第 6 页 Setup，原版步骤对照" },
      ],
    },
    {
      section: "house", name: "物品响应与技能信息", kind: "site",
      note: "只询问当前能用物品的人。幽灵、妖巫弃掉的移动牌不公开，首次封住移动时才公开封锁颜色。具体技能时点按本站裁定，不当作官方问答。",
      sources: [],
    },
  ],
  cn: [
    {
      section: "base", name: "行动代号 · 经典双队", kind: "official",
      note: "采用 2015 英文版的 25 个词、双队一词加数字提示、身份分布与胜负判断。本站为 4–16 人，每队至少两人；未开放两人和三人玩法。",
      sources: [
        { title: "CGE · Codenames 2015 英文规则书（1jour-1jeu 存档）", url: "https://cdn.1j1ju.com/medias/89/5e/99-codenames-rule.pdf#page=2", locator: "第 2–5 页，开局与回合" },
        { title: "CGE · Codenames", url: "https://www.codenamesgame.com/boardgames/codenames", locator: "实体版概览与规则入口" },
      ],
    },
    {
      section: "variant", name: "0 和无限提示", kind: "official",
      note: "普通数字最多翻 N＋1 张；报 0 表示没有一个己方词符合提示，报 ∞ 不透露数量。这两种都不限制猜测次数，仍须遵守房间计时。",
      sources: [
        { title: "CGE · Codenames 2015 英文规则书（1jour-1jeu 存档）", url: "https://cdn.1j1ju.com/medias/89/5e/99-codenames-rule.pdf#page=7", locator: "第 7 页，Expert Clue: Zero / Unlimited" },
      ],
    },
    {
      section: "variant", name: "随机队长或自选队长", kind: "site",
      note: "本站使用另编中文词库。每队可由系统随机选一名队长，也可由玩家报名；本局固定，再来一局保留队伍、重定队长。",
      sources: [
        { title: "Codenames Online", url: "https://codenames.game/", locator: "线上房间流程参考；两种选队长方式为本站设置" },
      ],
    },
    {
      section: "house", name: "翻牌、计时和加时", kind: "site",
      note: "队员先做标记，由可接任的操作员确认翻牌。提示和猜词各 180 秒；每队每局猜词阶段可加时一次 60 秒，不增加猜测次数。",
      sources: [],
    },
    {
      section: "house", name: "违规提示", kind: "site",
      note: "未翻开的桌面词若出现在提示中，系统先拦截。其他违规由对方猜词者举报，经被举报方猜词者确认后结束回合，不额外翻牌。",
      sources: [
        { title: "CGE · Codenames 2015 英文规则书（1jour-1jeu 存档）", url: "https://cdn.1j1ju.com/medias/89/5e/99-codenames-rule.pdf#page=5", locator: "第 5–6 页，纸质版无效线索对照" },
      ],
    },
  ],
};

export { guides } from "./guides.ts";
