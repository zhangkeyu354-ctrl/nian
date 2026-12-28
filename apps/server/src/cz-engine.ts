import { CZ_ROUNDS, CZ_DEFAULT_TIMING, isCzHan, type CzTiming, type CzCommand, type CzGuess, type CzPair, type CzPhase, type CzResult, type CzRoundLog } from "../../../packages/shared/src/cz-protocol.ts";
export type CzCard={id:string;center:string;seats:string[]};
export type CzState={
  phase:CzPhase; round:number; deadline:number|null; card:CzCard;
  clues:Array<CzPair|null>; guesses:Array<CzGuess|null>; continued:boolean[];
  totals:number[]; result:CzResult|null;
  /** Public per-round score summary for the final screen; absent in rooms saved before it existed. */
  log?:CzRoundLog[];
  /** Optional for older room files. A match locks its timing at start. */
  timing?:CzTiming;
};
/** With fewer than 6 players one unused hidden letter is revealed to everyone as a public clue (user ruling 2026-12-16: follow the rules video, not the rulebook's "fewer than 5"). */
export const czOpenLetter=(card:CzCard,n:number):string|null=>n<6?card.seats[n]??null:null;
export const CZ_TIME={ CLUES:CZ_DEFAULT_TIMING.clueSeconds*1000, GUESS:CZ_DEFAULT_TIMING.guessSeconds*1000, ROUND_END:30000 } as const;
export function validateDeck(input:unknown): CzCard[] {
  if(!Array.isArray(input)||input.length!==200) throw Error("猜字解底：题库必须有 200 张");
  const ids=new Set<string>(), centers=new Set<string>();
  for(const c of input){
    if(!c||typeof c.id!=="string"||!/^CZ\d{3}$/.test(c.id)||ids.has(c.id)||
      !isCzHan(c.center)||centers.has(c.center)||!Array.isArray(c.seats)||c.seats.length!==6||
      c.seats.some((x:unknown)=>!isCzHan(x)||x===c.center)||new Set(c.seats).size!==6) throw Error("猜字解底：题卡不合法 "+String(c?.id));
    ids.add(c.id); centers.add(c.center);
  }
  return input as CzCard[];
}
export function newCzRound(card:CzCard,round:number,totals:number[],now:number,log:CzRoundLog[]=[], timing:Readonly<CzTiming>=CZ_DEFAULT_TIMING):CzState{
  return {card,round,totals:[...totals],log:[...log],timing:{...timing},phase:"CLUES",deadline:now+timing.clueSeconds*1000,
    clues:totals.map(()=>null), guesses:totals.map(()=>null), continued:totals.map(()=>false),result:null};
}
function settle(s:CzState,now:number){
  const n=s.totals.length, gained=s.totals.map(()=>0), letters=s.card.seats.slice(0,n);
  const matches:CzResult["matches"]=[], centerHits:number[]=[];
  for(let from=0;from<n;from++){
    const g=s.guesses[from];
    if(!g)continue;
    for(const letter of g.letters){
      const to=letters.indexOf(letter);
      // Only authors who supplied both public clues can earn or give seat-match points.
      if(to<0||to===from||!s.clues[to])continue;
      gained[from]++;gained[to]++;matches.push({from,to,letter});
    }
    if(g.center===s.card.center){gained[from]+=3;centerHits.push(from);}
  }
  s.totals=s.totals.map((t,i)=>t+gained[i]);
  s.result={center:s.card.center,letters,open:czOpenLetter(s.card,n),guesses:s.guesses,gained,matches,centerHits};
  (s.log??=[]).push({gained:[...gained],
    made:gained.map((_,i)=>matches.filter(m=>m.from===i).length),
    given:gained.map((_,i)=>matches.filter(m=>m.to===i).length),
    center:gained.map((_,i)=>centerHits.includes(i))});
  s.phase="ROUND_END";s.deadline=now+CZ_TIME.ROUND_END;
}
function advance(s:CzState,now:number,draw:()=>CzCard):CzState{
  if(s.phase==="CLUES"){s.phase="GUESS";s.deadline=now+(s.timing??CZ_DEFAULT_TIMING).guessSeconds*1000;}
  else if(s.phase==="GUESS"){settle(s,now);}
  else if(s.phase==="ROUND_END"){
    if(s.round<CZ_ROUNDS)return newCzRound(draw(),s.round+1,s.totals,now,s.log,s.timing??CZ_DEFAULT_TIMING);
    s.phase="FINISHED";s.deadline=null;
  }
  return s;
}
export function timeoutCz(s:CzState,now:number,draw:()=>CzCard):CzState{
  return s.deadline!==null&&now>=s.deadline ? advance(s,now,draw) : s;
}
export function actCz(s:CzState,seat:number,cmd:CzCommand,now:number,draw:()=>CzCard):CzState{
  if(!Number.isInteger(seat)||seat<0||seat>=s.totals.length)throw Error("请先入座。");
  if(cmd?.round!==s.round||s.deadline===null||now>=s.deadline)throw Error("阶段已变化，请查看牌桌。");
  if(s.phase==="CLUES"&&cmd.type==="CLUES"){
    if(s.clues[seat])throw Error("提示已锁定。");
    const a=cmd.clues;
    if(!Array.isArray(a)||a.length!==2||!a.every(isCzHan)||a[0]===a[1]||a.includes(s.card.seats[seat]))throw Error("请输入两个不同的汉字，不能包含你自己的隐藏字。");
    s.clues[seat]=[a[0],a[1]];
    if(s.clues.every(Boolean))return advance(s,now,draw);
  }else if(s.phase==="GUESS"&&cmd.type==="GUESS"){
    if(s.guesses[seat])throw Error("猜测已锁定。");
    const g=cmd.guess;
    if(!g||!Array.isArray(g.letters)||g.letters.length>s.totals.length-1||
      !g.letters.every(isCzHan)||new Set(g.letters).size!==g.letters.length||
      g.letters.includes(s.card.seats[seat])||
      !(g.center===null||(isCzHan(g.center)&&g.center!==s.card.seats[seat])))throw Error("请检查猜测：每项只能填一个字，其他玩家的字不能重复，也不能填自己的隐藏字。");
    s.guesses[seat]={letters:[...g.letters],center:g.center};
    if(s.guesses.every(Boolean))return advance(s,now,draw);
  }else if(s.phase==="ROUND_END"&&cmd.type==="CONTINUE"){
    s.continued[seat]=true;
    if(s.continued.every(Boolean))return advance(s,now,draw);
  }else throw Error("现在不能执行这个操作。");
  return s;
}
export function viewCz(s:CzState,seat:number){
  return { phase:s.phase, round:s.round, deadline:s.deadline, mine:s.card.seats[seat]??null, open:czOpenLetter(s.card,s.totals.length),
    locked:s.phase==="CLUES"?s.clues.map(Boolean):s.phase==="GUESS"?s.guesses.map(Boolean):[...s.continued],
    clues:s.phase==="CLUES"?null:s.clues, mineClues:s.clues[seat]??null, totals:[...s.totals],result:s.result, log:s.log??[] };
}
