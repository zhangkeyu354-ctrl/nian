/** 162 张原创地形，每种玩法 54 张，来自用户给的《神秘导语》交接包 V2，不是原版牌库。
每张 37 格，次序同 hex.ts。. 空地，s 起始，g 宝藏，j 绿队宝藏，b 蓝队宝藏，w 水源，t 陷阱，c 诅咒，a 护身符，x 出口。
只给服务器发牌用，网页代码不要引用，免得答案跟着打包出去。 */
export const MAPS = {
  easy: [
    "a..tw..w......t.....t.cxcgss...tsgwgc", ".t....c..ss.txt.sc..c...g.waw.w.g.tg.", ".......gx...t.a..ct.ct..g.wcss.gws.wt",
    ".gw.x.tag..wc...tgw.t..tss.c..s....c.", ".t.gtgsw.cwss.gt....wt......x.c...a.c", "tc..cgt..ct.wgx.t.....wsswa..s...g...",
    "..tt.c.a...cw....w.gtcts...xssg....wg", ".w..t.t....t.c.gwt.....ssa...swc.gcgx", ".cxc.w......g.s.tt.wss.ctg.g......awt",
    "t.ct.t.c...tww..sagw.xss...g.g....c..", ".t...cac..t.wx...c....t.g.g.g.swtwss.", "..t.ctwc.......gww..ctxgt.ag...ss...s",
    "g..g..ww...ssg.t.ts.ax...t.c.c...t.cw", "tta.gs....ss.t..w..tc.g.wcc.w......xg", "..twx.g.gca.tw....ssgwc..s.tt.c......",
    ".....t.t....wag..tcw....css.gc.stx.wg", "..xt..g..t..wt..gsww..css..ac..g..tc.", ".....tw.ca..c...xg..tgt....wt.csswg.s",
    "..att..c........sww.ttss..gc.wg.xgc..", ".....wc.wt..g.t.c.twa.x.g.g....ss.tcs", "a..xc.g..s.cwg.sstg.w..w....ctt...t..",
    ".wwwca....t.tg.......g..g.sscxt.s.tc.", "gxt.w..twg...t.c.ss.w.g.sc......c.ta.", ".....t.ssc...sg..xgwtw..cwag.t.t....c",
    "sscw.s...g.gt.ax.c.wt.gwt.t......c...", "......t....tct.g..w.ss.agwgs.x.c.wt.c", "tcg.c.w...tgss.ac..s.wt..t...x..g...w",
    ".c..xc....wg....ga..t..wsstt.cs...wgt", ".tgw.....ct..ss..ct.s...a.wg.c.gwt.x.", "t.x..wg...g....gt.c...wssccw.st..at..",
    "s.ttss...g....wwtc..wg...xgat....c..c", "..g..wsswgwcs....t....t..g..txta...cc", "cwg.t..ss.gw.s.t.a.tw..gx.t.....cc...",
    "ssww.s..gc.g.x.t...g.t.c..w...ctt..a.", "wt.c..g.....tsa....ss...w.c.ttg..cxwg", ".a.sg.css...w....tgwc.txt...t.wgc....",
    "s.gxsswtwg..t.......c.cg.t...wat...c.", ".t.w......tcx.t...cg..t..ww.g.ss.cgsa", ".tc....x..ttag.....ww...g.sc.wtssc.g.",
    "..c....tt.t.g..sscaw..sgw..cw.gx..t..", "tt..cc.t...c.ss..xa.s..w.g..w..wg..gt", "wtc.tc...ac.g.t....tss.xgw.s.w.g.....",
    "..t.t...cxg.tg.t.w.w..c.g.a...ss.cws.", ".gcgw...t.xc.sg.tc.ssatw...w.....t...", "....xtgws.g.wss.a..g.t...t.c..w.cct..",
    ".ws...ss..wg..gcctw..tt..g.a.t.x....c", "wg.gt.t.s...tssc....a..xgwc...w.t..c.", "tt..cagc.t.ss..xg.s......t...cww.g..w",
    "sgt.ss..c....ct.gac..w.w.....g.ttx.w.", "w....xg.wtt..cg....w.cac.s.t..ssg.t..", "c...xac..gtw.wt..wgt..g.s....ss...ct.",
    "t.tt...t.wx.....gc.wc.c..ag...s.w.ssg", ".t...stw..ssw..cgw.gtc......gxtac....", "....a.x.t.g..t..cw..cwtgs.g.tss...c.w",
  ],
  standard: [
    "ct..wa.c.s.tgcwss..tct.g.wt...gxtgw.c", ".cc.ct.g.tt.t.scaxgwsswt.w.gc...wtg..", "tt.w.tgxctac...t..wwgccctg.wss...sg..",
    ".wttss.g..s.w.c.g.g.cc.wc.xtc..gttwat", "..wa..t.cgswcc.wsswtct...g.x.gttgc.t.", ".sgt.sswtg.twctw.ctgt...c.ca..gxc.w..",
    ".wctt.t.xacctt.c.w.g.g.tssw..ws..gc.g", "ssw..s..ctc.g.xtwaw.g..ttgw.tc.cgtc..", "ca..tgcsstt..sg.tww..wtt.wg.c.g..c.xc",
    "w.c.g.cwc.s.gx..ss.t.c.tc.ttg.ta.wgtw", ".g.tw.c.tss.wct.sgtg.cw...xc.g.atwc.t", "sgatssww...ttg..w.c..cgtt..wccxc.g..t",
    "g.w..w.ssxg.gs.c..acwgtctttt...wt..cc", "wg.ggccw.tw..txc.gs.tttwss.....tacc..", "tgca.t.cs.w..sstccg.g..ttc.w.w..wtx.g",
    "...w.ts.wgwss.twc.cgtttc.tag.cgc....x", "...t..ss.xwtswg.c...wactttgwctgc.c..g", "cctg.wct.t..g.s.cxt.ssa.g.w.w..gtt.wc",
    "cct.tgc.t...wss.cwg.st..wwgttcx...ag.", "c.t.ctc..gxct..w.tw.g.cg.w.w.a.sgttss", "c.cwc.ctgwa....tt.wsgtt..sstx....cgwg",
    "ttt..ccgwtxc..tcg..ssgtwgws.w..c...a.", "tw.tt.ccc..g.sg..twss.cct.w.t..ag.gwx", "ccttss.w.cstt.t..tg......awgcgx.cwwg.",
    "ctc.tccg..ss..gwws..w.w..t.gac.g.ttxt", "ct..cxwg.ttg..wat.cg...tg.ss..twsccw.", ".wx.gtgtcct.c....tss.gc.cswwtta.g.w..",
    "ccss..gsa.cwtwg...t.c.tttgw.w...gt.cx", "ccg.at.wtctwst.t.gssc.c.w..gt.....xgw", ".ct..x.cta.g.w..cc.gt..sgwwcsstgt..wt",
    "cg...w.g.ats.wgc.ss.wtwcc..gt.ct.t.tx", ".wg.ac..gcg.css.cx..s.t.tw.twtt.gt.cw", ".gt.sw.g.ssttccwgw...w...g.x..cattctc",
    "g..tx.tt.gwcttcc.g.tc.ww...cw.s..gssa", ".ct.c...w.ttx.g..ctga.wstt.wsscg.wg.c", ".wxtc.ctt..c.w..t.ssat..gscgt.w.c.gwg",
    "..ws.gtssg.awtccw..cttcc.wx.g...t.tg.", "ss...swgwc....gagwg.cx.t.tc.wttctt..c", "gwgc.t.tx.gw.gc...ctt.ss.c.wswat..t.c",
    "ct.w..g.c.gwcgwc.....ttx.watct.sst.gs", "tg.gc..s.a.css.cct..tttw.cwtwgx..w..g", "g..gxwcs....ss.cw..w.ttgtgctt.wt..cca",
    "cg.cc.ss.cgws.wtt....gctaww.t...tx.gt", "cww.x..t.tgctct.wcgc.....a.t..ssggwst", "gtacw.g..t...w.cgcsstc..ts.ww.gt.x.tc",
    ".g.wt.ws.g.css...wgct.g.ta.tw.x.tccct", "gss...s.gtgw..tw.tgtc.ca..cc.ww.ttx.c", "ass.c.sg.c.t.wt.t.twgtcxg.w.c..tc.w.g",
    ".gw...scgg.ss.tww.wccat.gct..cxtt..t.", "sc.gssw..w...gwt.g...tt..tcgccatwct.x", "ga..t.ccw.wtctcg.c...xw.t..g.ssw.tsgt",
    "sg..ss.cww.cg.tc...t.cgww.ttatcgt...x", ".ctxctc.gatt...t.ss.wwcgswgwt....c.g.", "...txagwgttc.c.t.t..ccwg.ss.cw.sg..wt",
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
