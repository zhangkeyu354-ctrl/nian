/**
 * 全站声音总开关（「我的」页）。只在关着时介入：把各游戏的音效接到不出声的节点上，
 * 不用逐款改 50 多个游戏自己的静音设置。好友语音和麦克风试听不受影响。
 * 开关只在大厅里改，进游戏是整页打开，所以每个页面启动时读一次就够。
 */
const KEY = "feel:sound";
export function getSiteSound(): boolean {
  try { return localStorage.getItem(KEY) !== "off"; } catch { return true; }
}
export function setSiteSound(on: boolean): void {
  try { localStorage.setItem(KEY, on ? "on" : "off"); } catch { /* 隐私模式下只影响本次 */ }
}
export function installSiteSound(): void {
  if (getSiteSound() || typeof AudioContext === "undefined") return;
  // 接了麦克风或好友声音的 AudioContext 属于语音，照常出声
  const voice = new WeakSet<BaseAudioContext>();
  const silent = new WeakMap<BaseAudioContext, AudioNode>();
  const mic = AudioContext.prototype.createMediaStreamSource;
  AudioContext.prototype.createMediaStreamSource = function (stream) { voice.add(this); return mic.call(this, stream); };
  const connect = AudioNode.prototype.connect as (...args: unknown[]) => AudioNode;
  AudioNode.prototype.connect = function (this: AudioNode, target: unknown, ...rest: unknown[]) {
    if (target === this.context.destination && !voice.has(this.context)) {
      if (!silent.has(this.context)) silent.set(this.context, this.context.createGain());
      connect.call(this, silent.get(this.context), ...rest);
      return target as AudioNode;
    }
    return connect.call(this, target, ...rest);
  } as typeof AudioNode.prototype.connect;
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    if (!this.srcObject && !this.src.startsWith("blob:")) this.muted = true;
    return play.call(this);
  };
}
