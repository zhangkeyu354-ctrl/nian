import { feel as haptic, soundOn, setSoundOn, type Cue } from "../drawing/feel.ts";

const clips = ["cast0","cast1","paper0","paper1","place0","place1","deal","tap","tick","bid","open","slam","glass","safe","loss","win"] as const;
type Clip = typeof clips[number] | "call";
type Action = Clip | "roll" | "paper" | "place";
const variants = { roll: ["cast0","cast1"], paper:["paper0","paper1"], place:["place0","place1"] } as const;
const next = {roll:0,paper:0,place:0};
const buffers = new Map<Clip,Promise<AudioBuffer>>();
let ctx: AudioContext | undefined;
let mix: GainNode | undefined;
let quietUntil = 0;
let lastTap = -100;
let generation = 0;
let activeVoice: AudioBufferSourceNode | undefined;

function load(c: AudioContext, key: Clip) {
  const path = key==="call" ? "call.wav" : "sound/"+key+".wav";
  if (!buffers.has(key)) {
    buffers.set(key,fetch("/assets/lt/"+path).then(r=>{
      if (!r.ok) throw new Error(path);
      return r.arrayBuffer();
    }).then(data=>c.decodeAudioData(data)).catch(err=>{
      buffers.delete(key);
      throw err;
    }));
  }
  return buffers.get(key)!;
}

export function unlockTableAudio() {
  if (!window.AudioContext) return;
  try {
    if (!ctx) {
      ctx = new AudioContext();
      mix = ctx.createGain();
      mix.connect(ctx.destination);
      if(soundOn()) for(const key of clips) void load(ctx,key).catch(()=>{});
    }
    if(ctx.state==="suspended") void ctx.resume().catch(()=>{});
  } catch { /* 音频不可用时仍可正常操作 */ }
}

export function setTableSound(enabled:boolean) {
  setSoundOn(enabled);
  generation++;
  if(!enabled) {
    activeVoice?.stop();
    mix?.gain.cancelScheduledValues(0);
    if(mix) mix.gain.value=0;
  } else {
    unlockTableAudio();
    quietUntil=0;
    if(mix) mix.gain.value=1;
    tableSound("tap");
  }
}

export function tableSound(action:Action) {
  const c=ctx, bus=mix;
  if(!soundOn() || !c || !bus || c.state==="closed") return;
  const start=performance.now();
  if(action!=="call" && start<quietUntil) return;
  if(action==="tick" || action==="tap") {
    if(start-lastTap<85) return;
    lastTap=start;
  }
  const key = action==="roll" || action==="paper" || action==="place"
    ? variants[action][next[action]++ % 2] : action;
  const id=generation;
  if(key==="call") quietUntil=start+730;
  void load(c,key).then(buffer=>{
    if(id!==generation || !soundOn() || c.state!=="running") return;
    if(key!=="call" && (performance.now()<quietUntil || performance.now()-start>320)) return;
    const source=c.createBufferSource();
    source.buffer=buffer;
    if(key==="call") {
      if(performance.now()-start>1200) return;
      const t=c.currentTime;
      bus.gain.cancelScheduledValues(t);
      bus.gain.setTargetAtTime(.12,t,.012);
      bus.gain.setTargetAtTime(1,t+buffer.duration-.03,.032);
      quietUntil=performance.now()+buffer.duration*1000-30;
      activeVoice=source;
      source.onended=()=>{ if(activeVoice===source) activeVoice=undefined; };
      source.connect(c.destination);
    } else source.connect(bus);
    source.start();
  }).catch(()=>{ /* 加载失败不影响服务端回合；下一次重新请求 */ });
}

export function feel(cue:Cue) {
  haptic(cue,{sound:false});
  if(cue==="tap" || cue==="tick") tableSound(cue);
  if(cue==="select") tableSound("paper");
}

