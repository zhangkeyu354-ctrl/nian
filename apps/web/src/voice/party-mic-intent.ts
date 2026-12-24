/** One gesture, one capture. Until an authenticated voice seat adopts it, its tracks stay muted. */
export interface MicIntent {
  result: Promise<{stream: MediaStream | null; error?: string}>;
  cancel(): void;
}
export function requestPartyMic(): MicIntent {
  let cancelled = false, held: MediaStream | null = null;
  let requested: Promise<MediaStream>;
  try {
    if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection !== "function") throw new DOMException("这个浏览器不能获取麦克风", "NotSupportedError");
    // Must execute in the actual click stack, before any await, navigation, or socket round trip.
    requested = navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
  } catch (error) { requested = Promise.reject(error); }
  const result = requested.then(stream => {
    if (cancelled) { stream.getTracks().forEach(t=>t.stop()); return { stream: null }; }
    held = stream; stream.getAudioTracks().forEach(t=>{ t.enabled=false; });
    return { stream };
  }, e => ({stream:null, error:e && typeof e.name === "string" ? e.name : "Error"}));
  return { result, cancel() { cancelled=true; held?.getTracks().forEach(t=>t.stop()); held=null; } };
}

/** Permission settings do not help when a different app owns the capture device. */
export function micFailureHint(name: string, wechat: boolean, ios: boolean): string {
  switch (name) {
    case "NotAllowedError": case "SecurityError":
      return wechat && ios ? "没拿到麦克风，现在只能听。去 iPhone「设置 → 微信 → 麦克风」打开，回来点「重试开麦」。"
        : wechat ? "没拿到麦克风，现在只能听。请在弹窗里允许微信使用麦克风，或到手机设置里给微信打开麦克风权限。"
        : "未取得麦克风权限，当前只能听。请在浏览器里允许麦克风后重试。";
    case "NotReadableError": case "AbortError": case "TrackStartError":
      return "麦克风正被其他应用占用（比如微信通话），先挂断或改用只听";
    case "NotFoundError": return "没有找到麦克风";
    // 浏览器没给网页麦克风接口：重试、挂断重进都没用，只能换浏览器
    case "NotSupportedError":
      return wechat ? "这里不能用麦克风，现在只能听。先更新微信；还不行就点右上角 ··· 选「在浏览器打开」。"
        : `这个浏览器不能用麦克风，现在只能听。想说话请复制房间链接，换 ${ios ? "Safari" : "Edge 或 Chrome"} 打开。`;
    case "TrackEnded": return "麦克风断开了，现在只能听。检查一下麦克风或耳机，再点「重试开麦」。";
    // 代号留给玩家截图反馈时查原因
    default: return `麦克风没打开，现在只能听。可以再试一次，或换个浏览器。（错误代号：${name}）`;
  }
}
