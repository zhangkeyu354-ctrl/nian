/** 162 张自制地形，每种玩法 54 张，不是原版牌库。对抗的来自用户给的交接包 V2；入门、标准由 scripts/landmarks-art/maps.ts 排，险度照原版量出来的来。
每张 37 格，次序同 hex.ts。. 空地，s 起始，g 宝藏，j 绿队宝藏，b 蓝队宝藏，w 水源，t 陷阱，c 诅咒，a 护身符，x 出口。
只给服务器发牌用，网页代码不要引用，免得答案跟着打包出去。 */
export const MAPS = {
  easy: [
    ".g.c...t.....a.w.wt....ssgt.cscxt..gw", "..t....ss.txws..c...wgc.g.....cgta.wt", "..g...ct....wwt.g...wcx..ssca..sg..tt",
    ".at..w.ctwc.css..g.tstw..g....x....g.", ".tc..gx...s...t.ssa.cww.t..g.t.cw.g..", "wt...g...w.ss.t...s....xttw..cgcg.c.a",
    ".s.t.ssw..a...c.c.t...txggt..c..w.gw.", ".gcxw..tg.......t..ss..wt.sa.c...tgcw", "g.cs.ctss.g.gt..aw.x....w...ct.w....t",
    "...tw.c..twtc...xg..wtgc...g.s..ass..", "w.c.wg..xw..t.c..t..s..g.css..tga..t.", "..twgx...cc.g....t..c.t.gw..ss.aws.t.",
    "wgxga..t...w..w..s..t..ss.t..ctc.g.c.", "s.a.ssc...gtgcgwtwxwc.t.......t......", ".gs..tss..xa...wg.tc.wc.....g...cwtt.",
    "tg.w.tx.......a.tssg...cs.cwtwc.g....", "...gc.at..g.c..gtwss..c..st.x....t.ww", "gtt..awc....gss...twsc......w.gtxc...",
    ".....wcgta.xw...g......tc.c.sstgwst..", "wss.wgscxt...w....t..c.ag..gc.t...t..", ".ss..wsc.g..tw...g.....cwxtgc...a..tt",
    ".t...gg..c.c.gtat...w.wc..tx..s.w.ss.", "cxg..gt..tca....cw..gwtss..t.s...w...", "cttg....w.xa....wgg....cw...tst..ssc.",
    ".c..c..wg...tactw.s.xgt.ssw....g....t", "tg...t..........aw.t.ctw..ss.wgcsc.xg", "....gxtwg.t.wc..ss.gt..s...c....c.wat",
    "g.....w....t...t..cwtxa...gcgss.c.stw", "...x..w..t.ss.c..csgtg.a.w....c.tgw.t", "t..t.w.g..x..w..c.g..wc...g.ss.c.stat",
    ".wx.......wss....gs....tcc..wa.gcgttt", "g.wcwt...x..s.....ss.t....ac...ctwtgg", ".tt..g....wwgx.....g....acw..csst.tsc",
    ".wc...t..g..gt.ctww......css..xgs..ta", "w...t.wsc..gss..t.w....g.txcac..t.g..", ".a....c.wsstcg..swg..t...twcx...tg...",
    ".tgc..tscxwwss.t.........tw..g.a...gc", "....aw.ct...xg......wc.gtw.g.tst..ssc", "txt.....g.w.ss.c..as..tt.c..g.ww..cg.",
    "a.stg.sscc.w..cw..w...g..xg...t.t..t.", "..sstw.scc...gx.wt..tc.g..agt.w......", ".gtg.c.a..x..ss..c..sww.gc.w...t...tt",
    "...g.x...w.a.ccw...tcw.tsstg..s..gt..", ".t...wgcg......tt...ccag.s..w.sstx..w", ".g...wtc....a..gc.ss..xt.s.w..ttw.cg.",
    "g...c.w.ttt....gx.w.w...ss.ca.stg...c", "c...gc..g.xt.....wcwssa...gsttw.t....", "cg.t.w..g.g..t...sct.c.ssa.tw...w.x..",
    "wwcc.ttgsgwgcss..........x...tt.....a", "t.gt.x.w..w.c..a..g.t....c.gwssct.s..", "t..w...tsg...ss...xc.g..t..ta.wg.w.cc",
    "a.stx.ss.tg...w..t.g..t..cw.c.wcg....", ".....acw..x....g.ttgc..gcw..t.ss..tsw", "ssc.ws.g...w.c.gx.t..a..cwt..g...tt..",
  ],
  standard: [
    "w.tc.cg..wcgtat.gcwts..c..sswg..tx..t", ".wt..s.c..ssctw.gcw.tgtwt...xt.agc.cg", "wt.x...wgw.s..cc.sscct...atgwtc..gttg",
    ".t..w.sstt..sa..t..tc.wccgw.xgcc.twgg", "..w..gttwxttcssg..g.st.ccw.g..tacc.w.", "gtg....ctcw.t.tgwa.s.cct.ss..wg..tcwx",
    "..gc.c.w.tcw.w.wgga...xcctst.g.ssttt.", ".twcg..ss..t.stc.gwcgtwx..ct.t..wagc.", "wg.twt...cc..wg.tssctct.s.cg.a.wg.t.x",
    "twx.g..tttc.st..w.ssgc.c...wgw..atgcc", ".twtc.tgcw...cwwxa...g.gttt.c.ss.g.sc", "tss.t.s.w.g.cwg.c.t.c..w.gxcwtagt..ct",
    "t.cgws..wass.w.cttcctwg.gtg.c.t.....x", "wt..gcwtttwa.g..gc.xc..tcg.t..ssw..sc", "..tt.swc.cssw..wgc.ttcaw...gc.t.txgg.",
    ".ttws.twtssgc..c.w.t.c..x.cgt.ga.gwc.", "gw.c.twss.c.ast.gcgtcw..w.g.tt..x.ct.", "ct..cttg.a.gxgwss.cwc.st.tw.cg.wt....",
    "xcc.gttw.t..w...wassc.gttsg.tcwc.g...", "ttg.w.c.tssctgtas.xcw.cg....wtwgc....", "w.w..sst..cs..attt.t...gwt..wcgcgxccg",
    "c.ccg..sgwt.ss.tgtw..xcttt.a...w.wcg.", "cwssgwws.w.xcgtg.t.....tt..ta.cgtc..c", "ccx...gwt.st...css.t.gwtc.ga.tgc.tw.w",
    ".c..gct.tatw.xtt.c..wg.ssw.c.scg..wtg", "..w...ts.tttss.x.t..cwa.gww..ccgtgcgc", "cacgtgcwt.t.wtgcss...xwsg..tc...t..w.",
    "..xctgwt..cw.g.tss..gt.swtc...wtcac.g", "t.wtcwssc.tgs...wtcw....ac.t..g.ggtcx", "c..ag..gw..ccx.t.c..g.t.tssttg.sctwww",
    "ccwt.x..gt...wt.agcss..ctts.g.wt..gcw", "w.w...sswtcas.ct..t.tcg...gc.t.xtcgwg", ".cx.g.a.tc.w.s.wwcgss.t.twt.gtg.tcc..",
    "ca.cw..gtsw..g.ssgwt.ctt.txg.wctc....", "wgt.ss.tc.s.t...t.w.w.axcgctctw..g.cg", "..w.atg.c..c..tggcwt.c.x.wcttwts..gss",
    ".gc.cwt..wcgt.t...tx.w.wt.gcgss.tcs.a", "sstcgs..tcw.xt.tagt.cw.....gwc.wc.gt.", "wx..g.g.wct...wssw.c.cstg.t.tcct.t.ga",
    ".g.wgtt.tw.gcwcx.c.....wtsa.ttss.ccg.", "..ss.gtscwtcctgw.w.gtwtac.....gx.t.c.", ".sawcssgxgw.tct.twc...ct.c..g..g.t.wt",
    "wtacsg...ssw...wct.tgcw.tc.t...ggxtc.", ".ctx.w..gtcagtg..tw.cwsswtc.s...t.cg.", "xtwg.g.c.t..g.w.wsctcw.ssc.gct..tat..",
    "tw.gggc.tcxt.s.c.t.ssat...tw.w.cw.c.g", "..c..cgt..twss.gtctswtx.a...wtcwcgg..", "twgc...x..gcgw.t.tc.t..ctstg.wss.ac.w",
    "t.wgc...tgx.wwgtagtwt..c..ccc.ss.t.s.", "atttw.cg.w..ctg..t.w.x.ctgc.wss..cs.g", "cc.w.wtg.sstwcc.st.gg.tacx.t...gtw...",
    "c.atw.swc..ssg.cw..tx.gc.tt..wtctg.g.", "a..ct.wxcgss.gt.tsc....w.t.gtcwwt.cg.", "gwx.tcgc..w.tt.t.wws.g.t.sstc..c.ga.c",
  ],
  versus: [
    "c..g.c..bc.jbj..bassg...cs.jcb....c.j", "...ccb.bc.jg.j.abssc.cgjsc..b.......j", "..cabj.jb...bss.cc.jsgjc...cc.g.....b",
    "..cajc.j.b..b.j..c...cggbcsc...ssbj..", ".....j.j.c.g..c..j.ssc.jbasbcbc.c.g.b", "cjc.j.b..b.b..sg..jass......gccbjc.c.",
    "ca.jj...sc.g.sscj.j..b..b...bcbgc..c.", "bjccb..c......a..g.j...j.ccjc.bs.bgss", "..gc.ssa.bjs.cjgbcc..bc....c.j.....jb",
    "g.jbcb...cs....bss....ca.g.c..jccjb.j", "....c..j.j.j..c..gcj.bab..b.bs.ccsscg", "j.j..a..s..j.ssbg.g.b...cbb..cccj..cc",
    "..a.g.jb.g..cb...c.b..cjjcj.cb.ss.c.s", ".j.gj.c...s.bcc.ssb.j....jc.bag..c.bc", "cccba...j.jc..cj..c...ggjss.bb.s..b..",
    "b.j..gc.c.jcc..bjsacj..ss..c..b..b.g.", "c.c.b.jcjc.ac..gb..sbg.c.ss..j.b..j..", ".b.c..jc.jg..jcj..as..cc.ss...g.c.bbb",
    "b.c.c.b..cja..c.s.b...ssgjjccbj.....g", ".....c..jbga...ss.cjgcsjcj...cc.b.bb.", "c.j.c...gcj.jb.cc..j.bb.b..assc..sg..",
    "g.bj......jcjbcbcss.gca.s....cb.j...c", "..b.g....c.cbjcc..j.abc.c.g....ssjbjs", "c...bcg.jbjc.b.gajbs.....ssc.c.c...j.",
    "c...b...bcjg..j.ab.cbcg.....j.sscc.sj", ".c.cb..j.cjb...jssgb.a.s.c.c.g.b.j..c", "c.bc..bcj.g..........jbj.cs.bagssjc.c",
    "..c.jc..b.ssajb..sc.gc..bg.j...cbj..c", "cjc..jg....b..c.b.jcssj...as..c.cbbg.", "b...bbssjcc.s.g...c...g.cj.cbc...ja.j",
    "j...j...g.a.b.cb...gj.c...sccccssb.bj", ".gs..css.g.a...b..bcj.ccj..jc.cb..j.b", "j.b....gcsabb.gss..cc..bc...jj.j...cc",
    "gc......c.j.cjbc.ssb.cb.sj.aj.g....cb", "c.j.a.jc..cbccbb....g...jb...gjsc..ss", "..jg..gbjb.c...cjss.j.a.s.ccc.c..b.b.",
    "..c....cc.gbssjj..js..c...b.bjgbcac..", ".b..b.c.a....jj..cb.cjg..cc.bsj..ssgc", ".s...ss.cc..cjcg.b.g..bja..cj.c.b.jb.",
    "..s.cgssb...jb.jc..c..bjbc.a..jgc..c.", "c.c.c...j.bsscb...s..j.jja..cgbbg..c.", "a....j.j.bss.cj..sc.c.g.jbb.cb.cg...c",
    "ss.c.s.bjg.b...cj..ccca..g....jbcb..j", "j.bb....cjcs.g.jcssg...b.c..j..cabc..", "..c.c.c..bsccjajss.b...cj..g..bjb.g..",
    "cb.jcc.s.c..ssab..b..cg..j.jjc..b.g..", "c.gca...b..c.gbj..csjc..bss...jjcb...", "..bs.j.ssbc.gc..ag..jbj..c......jcccb",
    "ccj.cg.aj..c.c...ss...j.scbbb..g.j..b", "c.gc.a..j..bcg.ss...cbsjj.c.b.j.b..c.", "....j.gb.ccjb..g.c.c..ss..casb.b..cjj",
    "s..gssc..j...j.bb.j.....cac.c.cbjg.cb", "j.b.ssb..cs.jbc.g.j....c.g..cc.j.c.ba", "cj.j..c....jg.sb.bb.ssj..gcacc....c.b",
  ],
} as const;

/** 公开照片和规则书里能看清的 49 张原版地形（交接包 V2 到 V6 抄录，按 12 种摆法去重）。原版整副 150 张没有公开，凑不齐。只用地形，起始词另抽。 */
export const SAMPLES = {
  easy: [
    "....ccag..t.wwg.t.tt...ss.g..scx..w..", // official-de-setup-green
    "w..c.t.s....ssgg.x.tc..wtagt.c.w.....", // cn-photo-green
    ".cg..gx.t..wawt.ss..g..stct....c..w..", // gbg-2025-physical-green
    "....gtg.t..cx...ta.cw..s..w.sstgc.w..", // dt-2025-physical-green
    ".....cws..a.ss.g.xtcgttc...w.wgt.....", // fr-photo-green-niveau
    "..tg.xt..g.wcg..catstw.c.ws....s.....", // pl-photo-green-maszyna
    "wxg....twss.ta..s..wt..cg.c..t.g...c.", // gug-vote
    ".c...g....tta..sssc....wtwgc..w.t.xg.", // bgq-canteen
    "gs...ssw...at.t.tc.cwx.gc.wt...g.....", // bgq-ship
    "ws...s.g..cs..w.tcwtt.g.xac...g....t.", // bgq-pope
    "......cg..wst....assttg.wccwx..t..g..", // bgq-laundry
    "..gww.cw..t.ta.ss.c.c..s.t..g.xg.t...", // bgq-swamp
    ".s.wg.ss....ct.wg.ttw..x.at..ccg.....", // mana-spider
    "...c.wtg.ssgc..w.scx...t.a..t.wg...t.", // jp-german-heat
    "s....ss..c...t..wtwtgtc.cx..wgga.....", // talk-zone
    "..w..t.cg..gtc.xg.w.w..tat...css...s.", // italy-dente
    "ww..gg.c..x..tc.ta.ss...cst.wgt......", // italy-phon
    ".c.g..x...cttt.cga.wgw.wst...ss......", // italy-cuscino
    "....g.t.w.ctga..w.cx..ctt...wgss....s", // family-curling
    ".c.w.g....cxw..tt.t.s..cg.ssw.ta....g", // pl-earth
    "g.....tw..ss.t..wsca...tcctg.gwx.....", // de-graben
    ".wa..tg...tcc...xt.w.g.wsct..ss....g.", // de-asteroid
    ".g.s.tws..t.scc..c.t...t.xw...a..g.gw", // de-kalender
    "..t..gwx..ctt...ss.ct..swac..wg.....g", // de-bonbon
    "w...wg.g..s.xcgss..a.t.t.cw..tt.....c", // nl-beer
  ],
  standard: [
    "gt.ggw.x..cwctc.act.g.t.wts.w.ss.ct..", // cn-photo-yellow
    "ss...s.agctttg.wg.wxcc.wwtt.ct.g...c.", // gug-mammoth
    "t..wg.cc.w..xgtc.gcaw.cttt....wssgt.s", // og-shoelace
    ".t.t.w.ssxw.cs.tcgct.twgcga.wc...tg..", // mana-editor
    "c...twww...ccssgctgts.wa.ttg.c....xgt", // italy-bene
    "..c.wtgt..gtts.tacwsstw..w.c.gccgx...", // italy-coccinella
    "swc..st.g.stwx...t..t.ctatgwc.gc..wgc", // pl-calculator
    ".g.x.ct.t.twgs..cwc.sscta.c.gwtgw...t", // pl-strap
    ".ctg.gxtgtc.t.c.watc....t.w.wgssc.ws.", // de-fehler
    "g.txgtaw.cwtg.cctc....t...cg.stw.ss.w", // de-tuer
    "..gctgw.w..x.tccgc.awg.s..ttss.tw..ct", // de-universum
    "g..ctt.tc.w.a.ggtst..c.ssgwtwcwx..c..", // dt2025-music
    "g...c.wwt.wg.ttcw.tgxcc.s.cgssta..t..", // gbg2025-trousers
  ],
  versus: [
    "gbbsc..ss..jcc..cjbj..ba.g....c...j.c", // official-de-components-red
    "b.cc.jg.cgba.c..b..j..jjc...c.ss...sb", // cn-photo-red
    ".j.s..ss.abcj..bj...cgbg..bc....ccjc.", // pl-photo-red-rog
    "...ccajc.s.bb.css.....b..jgbj.j.g.cc.", // gug-office
    "....bbccjbj..c.c...ss.g.c.s.g..jbc.ja", // italy-attore
    ".ac..bbb.s....bssc.jcjcc.jg.....c..gj", // de-flor
    "..cgj.b.gc.a.cbjjccc...s..jbss.b.....", // talk-network
    "...gj.sb...css.cb.cjjc.b..c...cb..gja", // pl-zgoda
    "j.cjcbs.bccs......scg.g.cj...a.b.j.b.", // pl-brokul
    ".gjjc.b.a.bj..b...c.sb....ss.gcjc..cc", // dt2025-sandwich
    "cgb....cj.c.c.cj.b...bb.ssc...sjgj..a", // gbg2025-course
  ],
} as const;
