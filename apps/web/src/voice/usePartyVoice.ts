import { useCallback, useEffect, useRef, useState } from "react";
import { requestPartyMic, type MicIntent } from "./party-mic-intent.ts";
import type { Socket } from "socket.io-client";

type Peer = { pc: RTCPeerConnection; memberId: string; sink?: HTMLAudioElement; gain?: GainNode; analyser?: AnalyserNode; speakingTimer?: number; retries: number; timer?: number; candidates: RTCIceCandidateInit[] };
type Signal = { description?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit };
type Member = { id: string; name: string };

const inWeChat = /MicroMessenger/i.test(navigator.userAgent);
const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
/** 能力检测代替 UA 拦截：iOS 14.3+ 的微信内置浏览器、安卓微信 XWeb 都有 getUserMedia + RTCPeerConnection */
const preference = (key: string) => { try { return localStorage.getItem(key) === "1"; } catch { return false; } };
const savePreference = (key: string, value: boolean) => { try { localStorage.setItem(key, value ? "1" : "0"); } catch {} };
const voiceSupported = () => !!navigator.mediaDevices?.getUserMedia && typeof window.RTCPeerConnection === "function";

export function usePartyVoice(socket: Socket | null, code: string, token: string, members: Member[]) {
  const [status, setStatus] = useState<"off" | "connecting" | "connected" | "failed">("off");
  const [muted, setMuted] = useState(() => preference("party-voice-muted")), [pushToTalk, setPushToTalk] = useState(() => preference("party-voice-ptt"));
  const [listenOnly, setListenOnly] = useState(false), [speaking, setSpeaking] = useState(false);
  const [peerStates, setPeerStates] = useState<Record<string, string>>({});
  const [speakingMembers, setSpeakingMembers] = useState<Record<string, boolean>>({});
  const [levels, setLevels] = useState<Record<string, number>>({});
  const [localLevel, setLocalLevel] = useState(0);
  const [unsupported, setUnsupported] = useState(false), [audioLocked, setAudioLocked] = useState(false), [micError, setMicError] = useState("");
  const peers = useRef(new Map<string, Peer>()), stream = useRef<MediaStream | null>(null), context = useRef<AudioContext | null>(null);
  const active = useRef(false), mutedRef = useRef(muted), pttRef = useRef(pushToTalk), held = useRef(false);
  const joinAttempt = useRef(0);
  const identity = useRef<{ code: string; token: string; members: Member[]; tokenMemberId?: string }>({ code, token, members }); identity.current = { ...identity.current, code, token, members };
  const ice = useRef<RTCIceServer[]>([{ urls: "stun:stun.cloudflare.com:3478" }]);
  const [routes, setRoutes] = useState<Record<string, string>>({});
  const reported = useRef(false);
  const recover = useRef<() => void>(() => {});
  const diagnose = (stage: string, route: string) => {
    if (reported.current) return;
    reported.current = true;
    const browser = /(?:CriOS|Chrome)/.test(navigator.userAgent) ? "Chrome" : /Safari/.test(navigator.userAgent) ? "Safari" : "其他";
    void fetch("/api/feedback", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: "bug", game: "", contact: "", page: "/?party=" + identity.current.code, text: `语音诊断：${browser}，微信：${inWeChat}，ICE：${route}，阶段：${stage}` }),
    }).catch(() => {});
  };
  const volumes = useRef<Record<string, number>>({});
  useEffect(() => { (window as Window & { __partyVoicePeers?: Map<string, Peer> }).__partyVoicePeers = peers.current; }, []);
  const applyTrack = useCallback(() => { stream.current?.getAudioTracks().forEach(t => { t.enabled = !mutedRef.current && (!pttRef.current || held.current); }); }, []);
  const emitSignal = useCallback((to: string, data: Signal) => socket?.emit("voice:signal", { to, data }), [socket]);
  const closePeer = useCallback((id: string) => {
    const p = peers.current.get(id); if (!p) return;
    if (p.timer) clearTimeout(p.timer);
    if (p.speakingTimer) clearInterval(p.speakingTimer);
    p.pc.onicecandidate = null; p.pc.ontrack = null; p.pc.close(); p.analyser?.disconnect(); p.gain?.disconnect(); p.sink?.remove(); peers.current.delete(id);
    setPeerStates(prev => { const next = { ...prev }; delete next[id]; return next; });
    setSpeakingMembers(prev => { const next = { ...prev }; delete next[p.memberId]; return next; });
  }, []);
  const makePeer = useCallback((peerId: string, memberId: string) => {
    const existing = peers.current.get(peerId); if (existing) return existing.pc;
    const pc = new RTCPeerConnection({ iceServers: ice.current });
    const peer: Peer = { pc, memberId, retries: 0, candidates: [] }; peers.current.set(peerId, peer);
    if (stream.current) for (const track of stream.current.getAudioTracks()) {
      const sender = pc.addTrack(track, stream.current);
      void Promise.resolve().then(async () => {
        const params = sender.getParameters(); params.encodings ??= [{}]; params.encodings[0].maxBitrate = 32_000;
        try { await sender.setParameters(params); } catch { /* browser codec limits */ }
      });
    } else pc.addTransceiver("audio", { direction: "recvonly" });
    const transceiver = pc.getTransceivers().find(t => t.receiver.track.kind === "audio");
    const codecs = RTCRtpReceiver.getCapabilities?.("audio")?.codecs;
    if (transceiver && codecs) { const opus = codecs.filter(c => c.mimeType.toLowerCase() === "audio/opus"); if (opus.length) transceiver.setCodecPreferences([...opus, ...codecs.filter(c => !opus.includes(c))]); }
    pc.onicecandidate = e => { if (e.candidate) emitSignal(peerId, { candidate: e.candidate.toJSON() }); };
    pc.ontrack = e => {
      if (peer.speakingTimer) clearInterval(peer.speakingTimer);
      peer.analyser?.disconnect(); peer.gain?.disconnect();
      if (!context.current) context.current = new AudioContext();
      const remote = e.streams[0] ?? new MediaStream([e.track]);
      if (isIOS) { peer.sink?.remove(); const sink = document.createElement("audio"); sink.muted = true; sink.autoplay = true; sink.setAttribute("playsinline", ""); sink.srcObject = remote; sink.style.display = "none"; document.body.appendChild(sink); void sink.play().catch(() => undefined); peer.sink = sink; }
      const source = context.current.createMediaStreamSource(remote);
      const gain = context.current.createGain(); gain.gain.value = volumes.current[memberId] ?? 1; source.connect(gain).connect(context.current.destination); peer.gain = gain;
      const analyser = context.current.createAnalyser(); analyser.fftSize = 256; source.connect(analyser); peer.analyser = analyser;
      const buffer = new Uint8Array(analyser.fftSize);
      peer.speakingTimer = window.setInterval(() => { analyser.getByteTimeDomainData(buffer); const level = Math.min(1, Math.sqrt(buffer.reduce((sum, value) => sum + (value - 128) ** 2, 0) / buffer.length) / 32); setLevels(prev => Math.abs((prev[memberId] ?? 0) - level) < .04 ? prev : { ...prev, [memberId]: level }); setSpeakingMembers(prev => prev[memberId] === (level > .13) ? prev : { ...prev, [memberId]: level > .13 }); }, 100);
      void context.current.resume().then(() => setAudioLocked(context.current?.state !== "running"));
    };
    pc.onconnectionstatechange = () => {
      setPeerStates(prev => ({ ...prev, [peerId]: pc.connectionState }));
      if (pc.connectionState === "connected") {
        if (peer.timer) clearTimeout(peer.timer);
        peer.retries = 0;
        setStatus("connected");
        void pc.getStats().then(stats => {
          let pair: RTCStats | undefined;
          stats.forEach(report => { if (report.type === "transport" && report.selectedCandidatePairId) pair = stats.get(report.selectedCandidatePairId); });
          if (!pair) stats.forEach(report => { if (report.type === "candidate-pair" && report.nominated && report.state === "succeeded") pair = report; });
          const selected = pair as (RTCStats & {localCandidateId?: string; remoteCandidateId?: string}) | undefined;
          const left = stats.get(selected?.localCandidateId ?? "")?.candidateType;
          const right = stats.get(selected?.remoteCandidateId ?? "")?.candidateType;
          if (peers.current.get(peerId) === peer) setRoutes(prev => ({ ...prev, [memberId]: left === "relay" || right === "relay" ? "中转 (TURN)" : left && right ? "直连" : "未知" }));
        }).catch(() => {});
      }
      if (pc.connectionState === "failed" || pc.connectionState === "disconnected") {
        if (peer.timer !== undefined) return;
        const retry = () => {
          peer.timer = undefined;
          if (pc.signalingState === "closed" || pc.connectionState === "connected") return;
          if (peer.retries >= 3) { setStatus("failed"); diagnose("ICE 重试", "未建立"); return; }
          peer.retries++;
          pc.restartIce();
          void connectPeer(peerId, memberId);
          peer.timer = window.setTimeout(retry, 4000);
        };
        peer.timer = window.setTimeout(retry, 2000);
      }
    };
    return pc;
  }, [closePeer, emitSignal]);
  const connectPeer = useCallback(async (peerId: string, memberId: string) => {
    const pc = makePeer(peerId, memberId);
    const ours = identity.current.members.findIndex(m => m.id === identity.current.tokenMemberId);
    const theirs = identity.current.members.findIndex(m => m.id === memberId);
    if (ours < 0 || theirs < 0 || ours >= theirs || pc.signalingState !== "stable") return;
    try { const offer = await pc.createOffer(); await pc.setLocalDescription(offer); emitSignal(peerId, { description: pc.localDescription?.toJSON() }); } catch { if (pc.connectionState !== "closed") setStatus("failed"); }
  }, [makePeer, emitSignal]);
  const join = useCallback(async (memberId: string, prepared?: MicIntent) => {
    if (!socket || !code || !token || active.current) { prepared?.cancel(); return; }
    if (!voiceSupported()) { prepared?.cancel(); setUnsupported(true); setStatus("failed"); return; }
    const attempt = ++joinAttempt.current;
    const isCurrent = () => attempt === joinAttempt.current;
    active.current = true; setStatus("connecting");
    identity.current.tokenMemberId = memberId;
    try {
      try {
        const captured = await (prepared ?? requestPartyMic()).result;
        if (!captured.stream) throw new DOMException("无法取得麦克风", captured.error ?? "AbortError");
        const microphone = captured.stream;
        if (!isCurrent()) { microphone.getTracks().forEach(track => track.stop()); return; }
        stream.current = microphone; setListenOnly(false); applyTrack();
      } catch (err) {
        if (!isCurrent()) return;
        stream.current = null; setListenOnly(true); setMicError(err instanceof DOMException ? err.name : "Error");
      }
      try { const response = await fetch("/api/voice/ice"); const body = await response.json() as { iceServers?: RTCIceServer[] }; if (body.iceServers?.length) ice.current = body.iceServers; } catch { /* STUN fallback */ }
      if (!isCurrent()) return;
      const response = await socket.timeout(8000).emitWithAck("voice:join", { code, token }) as { ok: boolean; peers?: { peerId: string; memberId: string }[] };
      if (!isCurrent()) return;
      if (!response.ok) throw Error("语音频道拒绝加入");
      for (const peer of response.peers ?? []) {
        if (!isCurrent()) return;
        await connectPeer(peer.peerId, peer.memberId);
      }
      if (!response.peers?.length) setStatus("connected");
    } catch { if (!isCurrent()) return; active.current = false; stream.current?.getTracks().forEach(t => t.stop()); stream.current = null; setStatus("failed"); }
  }, [socket, code, token, applyTrack, connectPeer]);
  const leave = useCallback(() => { joinAttempt.current++; active.current = false; socket?.emit("voice:leave"); peers.current.forEach((_, id) => closePeer(id)); stream.current?.getTracks().forEach(t => t.stop()); stream.current = null; void context.current?.close(); context.current = null; setStatus("off"); }, [socket, closePeer]);
  useEffect(() => {
    if (!socket) return;
    const onState = (value: { peerId: string; memberId: string; joined: boolean }) => { if (!active.current) return; if (value.joined) void connectPeer(value.peerId, value.memberId); else closePeer(value.peerId); };
    const onSignal = async (value: { from: string; memberId: string; data: Signal }) => {
      if (!active.current) return;
      const memberId = value.memberId;
      if (!memberId) return;
      const pc = makePeer(value.from, memberId);
      try {
        if (value.data.description) { await pc.setRemoteDescription(value.data.description); for (const candidate of peers.current.get(value.from)?.candidates.splice(0) ?? []) await pc.addIceCandidate(candidate); if (value.data.description.type === "offer") { const answer = await pc.createAnswer(); await pc.setLocalDescription(answer); emitSignal(value.from, { description: pc.localDescription?.toJSON() }); } }
        if (value.data.candidate) { if (pc.remoteDescription) await pc.addIceCandidate(value.data.candidate); else peers.current.get(value.from)?.candidates.push(value.data.candidate); }
      } catch { setStatus("failed"); }
    };
    const onMute = () => { mutedRef.current = true; setMuted(true); applyTrack(); };
    socket.on("voice:state", onState); socket.on("voice:signal", onSignal); socket.on("voice:host-mute", onMute);
    return () => { socket.off("voice:state", onState); socket.off("voice:signal", onSignal); socket.off("voice:host-mute", onMute); };
  }, [socket, connectPeer, closePeer, makePeer, emitSignal, applyTrack]);
  recover.current = () => { const id = identity.current.tokenMemberId; if (!id || !socket?.connected) return; leave(); void join(id); };
  useEffect(() => {
    const onVisible = () => {
      if (document.hidden || !active.current) return;
      const audio = context.current;
      if (audio && audio.state !== "running") void audio.resume().then(() => setAudioLocked(audio.state !== "running")).catch(() => setAudioLocked(true));
      peers.current.forEach(peer => { void peer.sink?.play().catch(() => {}); });
      if (stream.current?.getAudioTracks().some(track => track.readyState === "ended")) { setStatus("failed"); } // 不在切回页面时自动索要权限；保留手动重试。
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onVisible);
    return () => { document.removeEventListener("visibilitychange", onVisible); window.removeEventListener("pageshow", onVisible); };
  }, []);
  useEffect(() => {
    if (!stream.current || !active.current) return;
    const audioContext = context.current ??= new AudioContext();
    const source = audioContext.createMediaStreamSource(stream.current), analyser = audioContext.createAnalyser(); analyser.fftSize = 256; source.connect(analyser);
    const buffer = new Uint8Array(analyser.fftSize);
    const timer = window.setInterval(() => { analyser.getByteTimeDomainData(buffer); const level = Math.min(1, Math.sqrt(buffer.reduce((sum, x) => sum + (x - 128) ** 2, 0) / buffer.length) / 32); setLocalLevel(previous => Math.abs(previous - level) < .04 ? previous : level); setSpeaking(previous => previous === (level > .13) ? previous : level > .13); }, 100);
    return () => { clearInterval(timer); source.disconnect(); analyser.disconnect(); };
  }, [status]);
  const setMute = (value: boolean) => { mutedRef.current = value; setMuted(value); savePreference("party-voice-muted", value); applyTrack(); };
  const setPtt = (value: boolean) => { pttRef.current = value; setPushToTalk(value); savePreference("party-voice-ptt", value); applyTrack(); };
  const hold = (value: boolean) => { held.current = value; applyTrack(); };
  const volume = (memberId: string, amount: number) => { const value = Math.max(0, Math.min(1.5, amount)); volumes.current[memberId] = value; for (const peer of peers.current.values()) if (peer.memberId === memberId && peer.gain) peer.gain.gain.value = value; };
  useEffect(() => {
    const unlock = () => { const c = context.current; if (c && c.state !== "running") void c.resume().then(() => setAudioLocked(c.state !== "running")); peers.current.forEach(p => { void p.sink?.play().catch(() => undefined); }); };
    window.addEventListener("pointerdown", unlock, true); window.addEventListener("touchend", unlock, true);
    return () => { window.removeEventListener("pointerdown", unlock, true); window.removeEventListener("touchend", unlock, true); };
  }, []);
  const unlockAudio = () => { const c = context.current ??= new AudioContext(); void c.resume().then(() => setAudioLocked(c.state !== "running")); peers.current.forEach(p => { void p.sink?.play().catch(() => undefined); }); };
  return { status, muted, pushToTalk, listenOnly, speaking, speakingMembers, levels, localLevel, peerStates, routes, retry: () => recover.current(), connectionFor: (memberId: string) => [...peers.current.entries()].find(([, peer]) => peer.memberId === memberId)?.[1].pc.connectionState, join, leave, setMute, setPtt, hold, volume, unsupported, audioLocked, unlockAudio, micError, inWeChat, isIOS, getStream: () => stream.current };
}
