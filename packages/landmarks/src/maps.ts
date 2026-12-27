/** 162 张自制地形，每种玩法 54 张，不是原版牌库。都由 scripts/landmarks-art/maps.ts 排：入门、标准的险度照原版，对抗的诅咒比原版更贴近宝藏，两队远近和风险差不多。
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
    "cb..b....b.....cgcgc..ss.ajbs.c.j.jcj", "..bj......acgcb.....cjcj...bb.sscjcsg", "...bbcacj.c..gj.....b.bssj..csccg..j.",
    ".cb......a..bbcb.jjcss.g.gjsc.c..jc..", ".bjgb..cjgcjc.jc.cs..b.bss.c........a", ".cb....jc....bj..s...basscc.bcj.ggc.j",
    "bgc.cj.bcjcb.......cg..b.ss..j.s..jca", ".ja..b..cgcc.j...b.c.bcj..s..bcss.jg.", "bc.j..bb.bagc......j...s.c..ssc.ccgjj",
    "bj..ba.b.cg.jc.sscjc..sg...j....c.cb.", "jc......cg.g.js...j.ss.bcbcbc.bjc.a..", "...acsbc.jss.cg.c..jb....c.jb.gcb...j",
    "gjbgjcac.c..c..b.cb....jss.b.cs.j....", ".jcbj..acjb...gjc......s.b..ss.b.cgcc", "j.bb.jcgj..c..c.cg..j.bcss..a.sc....b",
    "cgbjj....bbcgc.jc.ss..c..s......abcj.", ".jcjacb..jc....ss.jbc.sc..g.bc.b.g...", "jb.jgcj..b.c.bcgc.sc...assj...b.c....",
    ".ca..b...jcgcbcgc...s...bcss..jj..b.j", "cja....g..j.bcbssbbjc.sc....cg.j....c", ".ssc..sjjc.cb.agjb..b..cg......ccj..b",
    "jbcs.ccss..bg...jb..cj..jg..a.c....bc", ".gc...cjg..b.bc.j...baccs..j.ssc..bj.", "....j.jcgcb..s.g.jcss.cbc.a..b.b.c.j.",
    "..c.jcaj.b..s....css..gcbc..j.g..bcbj", "bcssj.jscccg.bg...........cj..abc.jb.", "jca....js..bcss.jbjbc...c...b..g..gcc",
    "b..b.b.c.scj..gssg.j.c.cbj....ca..jc.", "gb.j.c..b...gcj.asscjb..s...bc.c...cj", "jcbb.cj.ja...cc..s..b.css...g.c...bgj",
    "bjg.jac.g..bj.c.ccb..b.jss.c.cs......", "j.....b.abc...c.j.g.jgc.bccb.cjss...s", ".b.c.j.sg.g.ssc.c.....ba.ccj..bb..jcj",
    ".ssccbsj.bb.cgc....jc........jacjb.g.", ".....gcg....c..jbjcajc.cjbss..bcsb...", "gcbjjj...bc....b.gs..jacss.c..c...bc.",
    ".cgjbbca..j.gc..jc.s.....ss.jc.c.b.b.", "...bcss..gas..j..gc..cj.bc.c..jjb.bc.", "b..scj.ssa..cgc.bjgc.bc..j...b....jc.",
    "bcjb..g.....b..j..cbcj..ss.gajs.ccc..", "..a.b.jg...gc..jc..cbj.bb.ss.cjcs..c.", "...jc.jccjsc.bg.ss.aj.b...b....cg.bc.",
    ".ss..csjjjcbc...babgc..........gccjb.", "j.gc.cbc..cj.s..jb.ss.b..gc..c..ab.j.", "scb.ss..j.gca..j.j....cb.bb...cg.cjc.",
    "....a.jc..j....cg.bj.b..cc.bssgbcsc.j", ".b.sj..ssc.bgcc.a.c.g...jj.c.jb....cb", "b.cb...jc.cj.cs.j..bss.gcbj..ac...g..",
    "c..jgsscg..s..ca....bccjc.bjb.b...j..", "....cgs..jcss...bc.ajb..bc.ccj...gj.b", "b..bgc.ac.c..jjjgcbb.c..s....ss...jc.",
    "...jb.b...jc....b.a.cgcb.cjc.ssj..scg", "cbj.gb.cgc.j...abcc....s....ss.b.cj.j", "b.cjbccgb..ga.cj.sc..j.ss.....cjb....",
  ],
} as const;

/** 公开照片和规则书里能看清的 54 张原版地形（交接包 V2 到 V9 抄录，按 12 种摆法去重）。原版整副 150 张没有公开，凑不齐。只用地形，起始词另抽。 */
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
    "g....tcs..a.ss.wtwtt...wg.g..ccx.....", // nez-dirty
    "..gc.g...xwttt..w.assc.c.w.s.gt......", // pl-palec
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
    "..gw.gcw.tctt.ctcc...gwas.wgts.x..s.t", // nez-rain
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
    "bj.cj...b.j...gccb..cacs....ssj.g.b.c", // nez-care
    ".c..c..bcb.c.sbjg..csj....sj.abjcg...", // zx-kohle
  ],
} as const;
