// Local rules-engine audit only. Does not create network rooms or call production.
import {createGame,applyAction,chooseAutoAction,publicView,type CaConfig} from '../packages/shared/src/ca/engine.ts';
import {BASE_CATALOG} from '../packages/shared/src/ca/ca-catalog.ts';
const results=[];
for(const mode of ['standard','family'] as const)for(const n of [1,2,3,4]){
 let seed=100*n+(mode==='family'?11:2);const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const config:CaConfig={mode};let state=createGame(Array.from({length:n},(_,i)=>'玩家'+(i+1)),config,BASE_CATALOG,rng);
 while(state.phase==='playing')state=applyAction(state,state.activeSeatId!,chooseAutoAction(publicView(state)),rng);
 results.push({mode,人数:n,完成落子:state.turn,玩家回合数:state.players.map(p=>p.turns),终局:state.results,获胜:state.winners});
}
console.log(JSON.stringify(results,null,2));
