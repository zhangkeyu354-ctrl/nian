import { describe, expect, it } from "vitest";
import { canFillWithBots, canSeatHumans, humanFit, matchPartyTitle, seatRange, supportsSeatFilter, type PartyPickerGame } from "../src/party-picker-model.ts";

const game = (id:string,min:number,max:number,bots=true):PartyPickerGame=>({game:id,min,max,bots});

describe("房间选游戏：真实人数与候场信息", () => {
  it("默认全部；精确人数既不补人机也不算候场", () => {
    const four=game("ba",4,4);
    expect(supportsSeatFilter(four,"all",1)).toBe(true);
    expect(supportsSeatFilter(four,"here",1)).toBe(false);
    expect(supportsSeatFilter(four,2,4)).toBe(false);
    expect(supportsSeatFilter(four,4,1)).toBe(true);
    expect(humanFit(four,1).note).toBe("可加人机");
    expect(humanFit(four,5).note).toBe("余 1 人候场");
    expect(seatRange(four)).toBe("4 人");
  });
  it("5 人+ 包含最低 6 人的项目，不把 4 人项目放进来", () => {
    expect(supportsSeatFilter(game("six",6,9),"many",1)).toBe(true);
    expect(supportsSeatFilter(game("four",2,4),"many",6)).toBe(false);
  });
  it("卡斯卡迪亚按运行中的扩展上限；多人玩法不冒充默认标准", () => {
    const base=game("ca",1,4), full=game("ca",1,6);
    expect(supportsSeatFilter(base,"many",6)).toBe(false);
    expect(humanFit(full,5).note).toBe("需开扩展地块");
    expect(humanFit(full,4).note).toBe("人数合适");
    expect(humanFit(full,7).kind).toBe("limited");
    expect(humanFit(game("ll",2,8),7).note).toBe("自动选多人版");
    expect(humanFit(game("rk",2,6),5).note).toBe("自动选扩展版");
    expect(humanFit(game("hw",3,12,false),9).note).toBe("自动选双票玩法");
  });
  it("卡里巴湖 7 人不能开，6/8 人队战；黎明杀机 2 人不能用人机补位", () => {
    const kb=game("kb",2,8), dbd=game("dbd",3,5);
    expect([5,6,7,8].map(n => canSeatHumans(kb,n))).toEqual([true,true,false,true]);
    expect(supportsSeatFilter(kb,"here",7)).toBe(false);
    expect(humanFit(kb,6).note).toBe("需玩组队模式");
    expect(canFillWithBots(dbd,1)).toBe(true);
    expect(canFillWithBots(dbd,2)).toBe(false);
    expect(humanFit(dbd,2).note).toBe("还差 1 人");
    expect(canFillWithBots(game("cn",4,16,false),2)).toBe(false);
  });
  it("能用发行名、站内简称和用户常用的中文顺序找到对应游戏", () => {
    for (const [id,title,query] of [
      ["xb","瞎掰王","9 Upper"], ["dbd","黎明杀机","Dead by Daylight"], ["ll","情书","情書"],
      ["pkm","璀璨宝石：宝可梦","宝可梦版璀璨宝石"], ["tp","传情画意","傳情畫意"],
      ["sd","璀璨宝石·对决","璀璨宝石对决版"],
    ]) expect(matchPartyTitle(game(id,2,4),{title},query),query).toBe(true);
    expect(matchPartyTitle(game("gm",2,4),{title:"璀璨宝石"},"宝可梦版璀璨宝石")).toBe(false);
  });
  it("搜中英文、带重音或空格的名称、已有代号及扩展别名", () => {
    const pkm=game("pkm",2,4);
    const name={title:"璀璨宝石：宝可梦"};
    for (const q of ["宝可梦","pokemon","ＰＯＫÉＭＯＮ","Splendor Pokémon","pkm"])
      expect(matchPartyTitle(pkm,name,q),q).toBe(true);
    expect(matchPartyTitle(pkm,name,"不存在")).toBe(false);
    expect(matchPartyTitle(pkm,name,"!!!")).toBe(false);
    expect(matchPartyTitle(pkm,name," ")).toBe(true);
    expect(matchPartyTitle(game("mock",2,4),{title:"甲",en:"A & B",aliases:["乙丙"]},"a b")).toBe(true);
    expect(matchPartyTitle(game("mock",2,4),{title:"甲",aliases:["乙丙"]},"丙")).toBe(true);
  });
});
