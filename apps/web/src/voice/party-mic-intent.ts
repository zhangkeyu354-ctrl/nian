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
  }, e => ({stream:null, error:e instanceof Error ? e.name : "Error"}));
  return { result, cancel() { cancelled=true; held?.getTracks().forEach(t=>t.stop()); held=null; } };
}
