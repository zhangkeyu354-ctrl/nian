/** Original, quietly synthesized table sounds. Nothing is downloaded or recorded. */
export type CounterSound = "tap" | "route" | "pour" | "water" | "serve" | "close" | "reject";
const timbres: Record<CounterSound, ReadonlyArray<readonly [number,number,number,number,OscillatorType]>>={
 tap:[[590,430,0,.075,"sine"]],
 route:[[340,210,0,.082,"triangle"],[460,300,.07,.105,"sine"]],
 pour:[[860,660,0,.091,"sine"],[590,450,.028,.09,"sine"]],
 water:[[850,540,0,.064,"sine"],[770,570,.033,.074,"sine"],[620,420,.071,.10,"sine"]],
 serve:[[680,640,0,.12,"sine"],[940,880,.075,.17,"sine"]],
 close:[[460,440,0,.14,"sine"],[560,530,.11,.15,"sine"],[700,650,.19,.21,"sine"]],
 reject:[[280,210,0,.095,"triangle"]],
};
export function playCounterSound(a:AudioContext,kind:CounterSound) {
 if(a.state!=="running")return;
 for(const [hz,end,delay,duration,wave] of timbres[kind]){
  const t=a.currentTime+delay,osc=a.createOscillator(),gain=a.createGain();
  osc.type=wave;osc.frequency.setValueAtTime(hz,t);osc.frequency.exponentialRampToValueAtTime(end,t+duration);
  gain.gain.setValueAtTime(.001,t);gain.gain.linearRampToValueAtTime(kind==="tap"?.023:.042,t+.012);
  gain.gain.exponentialRampToValueAtTime(.001,t+duration);
  osc.connect(gain);gain.connect(a.destination);
  osc.onended=()=>{osc.disconnect();gain.disconnect();};
  osc.start(t);osc.stop(t+duration);
 }
}
