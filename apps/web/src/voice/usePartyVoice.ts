import { clearPartyCapture, rememberPartyCapture } from "./party-mic-recovery.ts";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { requestPartyMic, type MicIntent } from "./party-mic-intent.ts";
import type { Socket } from "socket.io-client";
import { createIceFetcher } from "./ice-config.ts";

type Peer = { pc: RTCPeerConnection; memberId: string; audio?: RTCRtpTransceiver; sink?: HTMLAudioElement; sinkBlocked?: boolean; playAttempt?: number; source?: MediaStreamAudioSourceNode; gain?: GainNode; analyser?: AnalyserNode; speakingTimer?: number; retries: number; timer?: number; watchdog?: number; candidates: RTCIceCandidateInit[] };
/** restart：只有一方能发起重连，另一方连不上时用它请对方重来一次 */
type Signal = { description?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit; restart?: boolean };
type Member = { id: string; name: string };

const inWeChat = /MicroMessenger/i.test(navigator.userAgent);
const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
/** 能力检测代替 UA 拦截：iOS 14.3+ 的微信内置浏览器、安卓微信 XWeb 都有 getUserMedia + RTCPeerConnection */
const detachSink = (sink?: HTMLAudioElement) => {
  if (!sink) return;
  sink.pause(); sink.srcObject = null; sink.remove();
};
const voiceSupported = () => typeof window.RTCPeerConnection === "function";

export function usePartyVoice(socket: Socket | null, code: string, token: string, members: Member[], modeVersion?: number) {
  const [status, setStatus] = useState<"off" | "connecting" | "connected" | "failed">("off");
  const [muted, setMuted] = useState(false), [pushToTalk, setPushToTalk] = useState(false);
  const [listenOnly, setListenOnly] = useState(false), [micPending, setMicPending] = useState(false), [speaking, setSpeaking] = useState(false);
  const [peerStates, setPeerStates] = useState<Record<string, string>>({});
  const [speakingMembers, setSpeakingMembers] = useState<Record<string, boolean>>({});
  const [levels, setLevels] = useState<Record<string, number>>({});
  const [localLevel, setLocalLevel] = useState(0);
  /** 被房主闭麦的次数，每加一次就提示一次 */
  const [hostMutes, setHostMutes] = useState(0);
  const [unsupported, setUnsupported] = useState(false), [audioLocked, setAudioLocked] = useState(false), [micError, setMicError] = useState("");
  const peers = useRef(new Map<string, Peer>()), stream = useRef<MediaStream | null>(null), context = useRef<AudioContext | null>(null);
  const active = useRef(false), mutedRef = useRef(muted), pttRef = useRef(pushToTalk), held = useRef(false);
  const joinAttempt = useRef(0);
  const channelMode = useRef<number | null>(null);
  const channelAccepted = useRef(false);
  const openingIntent = useRef<MicIntent | null>(null);
  const capturing = useRef<MicIntent | null>(null);
  const identity = useRef<{ code: string; token: string; members: Member[]; tokenMemberId?: string; modeVersion?: number }>({ code, token, members }); identity.current = { ...identity.current, code, token, members, modeVersion };
  const fetchIce = useMemo(() => createIceFetcher(), [code, token, modeVersion]);
  // The document is leaving: stop credential lookup before WebKit tears down its fetch context.
  useEffect(() => {
    const hide = () => fetchIce.suspend(), show = () => fetchIce.resume();
    window.addEventListener("pagehide", hide); window.addEventListener("pageshow", show);
    return () => { window.removeEventListener("pagehide", hide); window.removeEventListener("pageshow", show); fetchIce.cancel(); };
  }, [fetchIce]);
  const ice = useRef<RTCIceServer[]>([{ urls: "stun:stun.cloudflare.com:3478" }]);
  // 重试用完仍连不上的成员：只影响两人之间，和其他人的通话照常
  const [unreachable, setUnreachable] = useState<Record<string, boolean>>({});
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
  const emitSignal = useCallback((to: string, data: Signal) => {
    if (active.current && channelMode.current === identity.current.modeVersion) socket?.emit("voice:signal", { to, data, modeVersion: channelMode.current });
  }, [socket]);
  // An element and its graph are independent autoplay gates. One success must not
  // clear another element's failure; an abandoned track must not resurrect a lock.
  const resumeSequence = useRef(0);
  const resumeDenied = useRef(false);
  const refreshAudioLock = useCallback(() => {
    const c = context.current;
    setAudioLocked(!!c && (c.state !== "running" || resumeDenied.current ||
      [...peers.current.values()].some(peer => peer.sinkBlocked)));
  }, []);
  const ensureAudio = useCallback(() => {
    if (!context.current) {
      const c = new AudioContext();
      context.current = c;
      c.onstatechange = () => { if (context.current === c) refreshAudioLock(); };
    }
    return context.current;
  }, [refreshAudioLock]);
  const playRemote = useCallback((peer: Peer) => {
    const sink = peer.sink;
    if (!sink) return;
    const attempt = peer.playAttempt = (peer.playAttempt ?? 0) + 1;
    const finish = (failed: boolean) => {
      if (peer.sink !== sink || peer.playAttempt !== attempt) return;
      peer.sinkBlocked = failed; refreshAudioLock();
    };
    try { void Promise.resolve(sink.play()).then(() => finish(false), () => finish(true)); }
    catch { finish(true); }
  }, [refreshAudioLock]);
  const resumePlayback = useCallback((c: AudioContext) => {
    const sequence = ++resumeSequence.current;
    const finish = (failed: boolean) => {
      if (context.current !== c || sequence !== resumeSequence.current) return;
      resumeDenied.current = failed; refreshAudioLock();
    };
    // Some implementations leave resume() pending until a gesture: publish the
    // current state immediately, without waiting for its promise.
    refreshAudioLock();
    try { void Promise.resolve(c.resume()).then(() => finish(false), () => finish(true)); }
    catch { finish(true); }
  }, [refreshAudioLock]);
  const unlockAudio = useCallback(() => {
    // Do not await anything before calling both APIs: iOS may revoke activation.
    try {
      const c = ensureAudio();
      if (c.state !== "running" || resumeDenied.current ||
        [...peers.current.values()].some(p => p.sinkBlocked)) {
        // Keep an already-visible retry until the graph AND every extant sink
        // finish this attempt (resume() can finish before a delayed play()).
        resumeDenied.current = true;
        peers.current.forEach(p => { if (p.sink) p.sinkBlocked = true; });
      }
      resumePlayback(c);
    } catch { setAudioLocked(true); }
    peers.current.forEach(playRemote);
  }, [ensureAudio, playRemote, resumePlayback]);
  const markUnreachable = useCallback((memberId: string, value: boolean) => {
    setUnreachable(prev => {
      if (!!prev[memberId] === value) return prev;
      const next = { ...prev };
      if (value) next[memberId] = true; else delete next[memberId];
      return next;
    });
  }, []);
  const closePeer = useCallback((id: string) => {
    const p = peers.current.get(id); if (!p) return;
    if (p.timer) clearTimeout(p.timer);
    clearTimeout(p.watchdog);
    if (p.speakingTimer) clearInterval(p.speakingTimer);
    p.pc.onicecandidate = null; p.pc.ontrack = null; p.pc.onconnectionstatechange = null; p.pc.close(); p.source?.disconnect(); p.analyser?.disconnect(); p.gain?.disconnect(); detachSink(p.sink); p.sink = undefined; peers.current.delete(id); refreshAudioLock();
    setPeerStates(prev => { const next = { ...prev }; delete next[id]; return next; });
    markUnreachable(p.memberId, false);
    setSpeakingMembers(prev => { const next = { ...prev }; delete next[p.memberId]; return next; });
    setLevels(prev => { const next = { ...prev }; delete next[p.memberId]; return next; });
    setRoutes(prev => { const next = { ...prev }; delete next[p.memberId]; return next; });
  }, [refreshAudioLock, markUnreachable]);
  const makePeer = useCallback((peerId: string, memberId: string) => {
    const existing = peers.current.get(peerId); if (existing) return existing.pc;
    const pc = new RTCPeerConnection({ iceServers: ice.current });
    const peer: Peer = { pc, memberId, retries: 0, candidates: [] }; peers.current.set(peerId, peer);
    const retry = () => {
      peer.timer = undefined;
      if (pc.signalingState === "closed" || pc.connectionState === "connected") return;
      if (peer.retries >= 3) {
        markUnreachable(memberId, true);
        // 还有别人连得上就不算整体断开
        if (![...peers.current.values()].some(p => p.pc.connectionState === "connected")) setStatus("failed");
        diagnose("ICE 重试", "未建立"); return;
      }
      peer.retries++;
      void restartPeer(peerId, peer);
      peer.timer = window.setTimeout(retry, 4000);
    };
    // 协商消息丢了、或一个可用地址都没收到时，浏览器会一直停在 new，不会报 failed
    peer.watchdog = window.setTimeout(() => {
      if (peer.timer === undefined && pc.connectionState !== "connected") retry();
    }, 15_000);
    pc.onicecandidate = e => { if (e.candidate) emitSignal(peerId, { candidate: e.candidate.toJSON() }); };
    pc.ontrack = e => {
      if (peer.speakingTimer) clearInterval(peer.speakingTimer);
      peer.source?.disconnect(); peer.analyser?.disconnect(); peer.gain?.disconnect();
      const audio = ensureAudio();
      const remote = e.streams[0] ?? new MediaStream([e.track]);
      // Chromium can receive RTP yet never decode audio into Web Audio until a media
      // element pulls the remote stream. The element is muted; GainNode remains the only audible output.
      detachSink(peer.sink);
      const sink = document.createElement("audio");
      sink.muted = true; sink.autoplay = true; sink.setAttribute("playsinline", "");
      sink.srcObject = remote; sink.style.display = "none"; document.body.appendChild(sink);
      peer.sink = sink; peer.sinkBlocked = false; playRemote(peer);
      const source = audio.createMediaStreamSource(remote); peer.source = source;
      const gain = audio.createGain(); gain.gain.value = volumes.current[memberId] ?? 1; source.connect(gain).connect(audio.destination); peer.gain = gain;
      const analyser = audio.createAnalyser(); analyser.fftSize = 256; source.connect(analyser); peer.analyser = analyser;
      const buffer = new Uint8Array(analyser.fftSize);
      peer.speakingTimer = window.setInterval(() => { analyser.getByteTimeDomainData(buffer); const level = Math.min(1, Math.sqrt(buffer.reduce((sum, value) => sum + (value - 128) ** 2, 0) / buffer.length) / 32); setLevels(prev => Math.abs((prev[memberId] ?? 0) - level) < .04 ? prev : { ...prev, [memberId]: level }); setSpeakingMembers(prev => prev[memberId] === (level > .13) ? prev : { ...prev, [memberId]: level > .13 }); }, 100);
      resumePlayback(audio);
    };
    pc.onconnectionstatechange = () => {
      setPeerStates(prev => ({ ...prev, [peerId]: pc.connectionState }));
      if (pc.connectionState === "connected") {
        if (peer.timer !== undefined) clearTimeout(peer.timer);
        peer.timer = undefined; peer.retries = 0;
        setStatus("connected"); markUnreachable(memberId, false);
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
        peer.timer = window.setTimeout(retry, 2000);
      }
    };
    return pc;
  }, [ensureAudio, playRemote, resumePlayback, emitSignal]);
  // Negotiate a two-way audio m-line even with no capture track. The caller
  // allocates it; the answerer adopts the transceiver created by the offer.
  // This avoids a duplicate m-line and lets the listener start sending later
  // via replaceTrack, with no second SDP exchange or membership change.
  const prepareAudio = useCallback(async (peer: Peer) => {
    const transceiver = peer.audio ??= peer.pc.getTransceivers().find(t => t.receiver.track.kind === "audio")
      ?? peer.pc.addTransceiver("audio", { direction: "sendrecv" });
    transceiver.direction = "sendrecv";
    const codecs = RTCRtpReceiver.getCapabilities?.("audio")?.codecs;
    if (codecs && typeof transceiver.setCodecPreferences === "function") {
      const opus = codecs.filter(c => c.mimeType.toLowerCase() === "audio/opus");
      if (opus.length) transceiver.setCodecPreferences([...opus, ...codecs.filter(c => !opus.includes(c))]);
    }
    const track = stream.current?.getAudioTracks().find(t => t.readyState === "live");
    if (track && transceiver.sender.track !== track) await transceiver.sender.replaceTrack(track);
  }, []);
  const connectPeer = useCallback(async (peerId: string, memberId: string) => {
    if (!active.current || !socket?.id || socket.id >= peerId) return;
    const pc = makePeer(peerId, memberId);
    if (pc.signalingState !== "stable") return;
    const peer = peers.current.get(peerId)!;
    try {
      await prepareAudio(peer);
      const offer = await pc.createOffer();
      if (peers.current.get(peerId) !== peer || pc.signalingState !== "stable") return;
      await pc.setLocalDescription(offer);
      if (peers.current.get(peerId) === peer) emitSignal(peerId, { description: pc.localDescription?.toJSON() });
    } catch { if (peers.current.get(peerId) === peer) setStatus("failed"); }
  }, [socket, makePeer, prepareAudio, emitSignal]);
  // 重连前换上最新的中转地址：进房时没取到中转的人，这里能补上。
  const restartPeer = useCallback(async (peerId: string, peer: Peer) => {
    const servers = await fetchIce();
    const { pc } = peer;
    if (!active.current || peers.current.get(peerId) !== peer || pc.connectionState === "connected") return;
    if (servers) ice.current = servers;
    try { pc.setConfiguration({ iceServers: ice.current }); } catch { /* 旧浏览器沿用原地址 */ }
    if (!socket?.id) return;
    // 上一次邀请还没等到回应：原样再发一次，对方会重新回应
    if (pc.signalingState === "have-local-offer") { emitSignal(peerId, { description: pc.localDescription?.toJSON() }); return; }
    if (socket.id < peerId) { pc.restartIce(); await connectPeer(peerId, peer.memberId); }
    else emitSignal(peerId, { restart: true });
  }, [socket, connectPeer, emitSignal, fetchIce]);
  // Stop the device immediately. Negotiation and the remote receiving track stay alive.
  const releaseMicrophone = useCallback(() => {
    clearPartyCapture();
    const source = stream.current;
    const pending = capturing.current;
    if (!source && !pending) return;
    stream.current = null;
    capturing.current = null;
    pending?.cancel();
    source?.getTracks().forEach(track => track.stop());
    for (const peer of peers.current.values()) {
      if (peer.audio && peer.pc.signalingState !== "closed")
        void peer.audio.sender.replaceTrack(null).catch(() => {}); // ended tracks cannot send even on a closing peer
    }
    mutedRef.current = true; held.current = false;
    setMicPending(false); setMuted(true); setListenOnly(false); setLocalLevel(0); setSpeaking(false);
  }, []);
  const activateMicrophone = useCallback(async (intent: MicIntent) => {
    const attempt = joinAttempt.current;
    const current = () => active.current && channelAccepted.current && channelMode.current === identity.current.modeVersion && attempt === joinAttempt.current && capturing.current === intent;
    capturing.current = intent; setMicPending(true); setMicError("");
    try {
      const capture = await intent.result;
      if (!current()) { intent.cancel(); return; }
      const microphone = capture.stream;
      const track = microphone?.getAudioTracks().find(t => t.readyState === "live");
      if (!microphone || !track) { intent.cancel(); setListenOnly(true); setMicError(capture.error ?? "NotFoundError"); return; }
      stream.current = microphone;
      if (pttRef.current && !held.current) { releaseMicrophone(); return; }
      const attached = [...peers.current.values()].map(async peer => {
        if (!peer.audio || peer.pc.signalingState === "closed") return;
        try { await peer.audio.sender.replaceTrack(track); }
        catch (err) { if ([...peers.current.values()].includes(peer)) throw err; }
      });
      await Promise.all(attached);
      if (!current()) return;
      track.addEventListener("ended", () => {
        if (stream.current !== microphone) return;
        releaseMicrophone();
        setListenOnly(true); setMicError("TrackEnded"); setLocalLevel(0); setSpeaking(false);
      }, { once: true });
      // The user explicitly chose "开启麦克风"; only that choice changes the track.
      mutedRef.current = false; setMuted(false);
      applyTrack(); setListenOnly(false);
      const scope = identity.current;
      if (scope.tokenMemberId && scope.modeVersion !== undefined && !pttRef.current) rememberPartyCapture({ code: scope.code, memberId: scope.tokenMemberId, modeVersion: scope.modeVersion });
    } catch (error) {
      if (!current()) return;
      releaseMicrophone(); setMicError(error instanceof Error ? error.name : "Error"); setListenOnly(true);
    } finally {
      if (current()) { capturing.current = null; setMicPending(false); }
    }
  }, [applyTrack, releaseMicrophone]);
  const startMicrophone = useCallback(() => {
    if (!active.current || !channelAccepted.current || channelMode.current !== identity.current.modeVersion || capturing.current || stream.current?.getAudioTracks().some(t => t.readyState === "live")) return;
    // Called in the click stack, never from signaling/reconnection effects.
    void activateMicrophone(requestPartyMic());
  }, [activateMicrophone]);
  const leave = useCallback(() => {
    joinAttempt.current++;
    if (active.current && socket?.connected) socket.emit("voice:leave", { modeVersion: channelMode.current });
    active.current = false; channelMode.current = null; channelAccepted.current = false; held.current = false;
    openingIntent.current?.cancel(); openingIntent.current = null;
    capturing.current?.cancel(); capturing.current = null; setMicPending(false);
    peers.current.forEach((_, id) => closePeer(id));
    stream.current?.getTracks().forEach(t => t.stop()); stream.current = null;
    const audio = context.current; context.current = null; resumeDenied.current = false;
    if (audio) audio.onstatechange = null;
    if (audio && audio.state !== "closed") void audio.close().catch(() => {});
    setStatus("off"); setListenOnly(false); setMicError(""); setAudioLocked(false); setLocalLevel(0); setSpeaking(false);
  }, [socket, closePeer]);
  const join = useCallback(async (memberId: string, prepared?: MicIntent | null) => {
    const generation = identity.current.modeVersion;
    if (!socket?.connected || !code || !token || generation === undefined || active.current) { prepared?.cancel(); return; }
    if (!voiceSupported()) { prepared?.cancel(); setUnsupported(true); setStatus("failed"); return; }
    const attempt = ++joinAttempt.current;
    const isCurrent = () => active.current && generation === identity.current.modeVersion && attempt === joinAttempt.current;
    active.current = true; channelMode.current = generation; channelAccepted.current = false; openingIntent.current = prepared ?? null; setStatus("connecting"); setListenOnly(true); setMicError("");
    identity.current.tokenMemberId = memberId;
    // The permission dialog must not delay joining or prevent receive-only access.
    if (prepared) {
      // An explicit open-mic entry should not inherit a prior room's hold-to-talk mode.
      pttRef.current = false; setPushToTalk(false);
    }
    try {
      const servers = await fetchIce();
      if (isCurrent() && servers) ice.current = servers;
      if (!isCurrent()) return;
      const response = await socket.timeout(8000).emitWithAck("voice:join", { code, token, modeVersion: generation }) as { ok: boolean; modeVersion?: number; peers?: { peerId: string; memberId: string }[] };
      if (!isCurrent()) return;
      if (!response.ok || response.modeVersion !== generation) throw Error("语音频道拒绝加入");
      channelAccepted.current = true; openingIntent.current = null;
      if (prepared) void activateMicrophone(prepared);
      setStatus("connected");
      for (const peer of response.peers ?? []) {
        if (!isCurrent()) return;
        await connectPeer(peer.peerId, peer.memberId);
      }
    } catch { if (isCurrent()) { leave(); setStatus("failed"); } }
  }, [socket, code, token, activateMicrophone, connectPeer, leave, fetchIce]);
  useEffect(() => {
    if (!socket) return;
    const valid = (v: number) => active.current && v === channelMode.current && v === identity.current.modeVersion;
    const onState = (value: { peerId: string; memberId: string; modeVersion: number; joined: boolean }) => { if (!valid(value.modeVersion)) return; if (value.joined) void connectPeer(value.peerId, value.memberId); else closePeer(value.peerId); };
    const onSignal = async (value: { from: string; memberId: string; modeVersion: number; data: Signal }) => {
      if (!valid(value.modeVersion)) return;
      const memberId = value.memberId;
      if (!memberId) return;
      const pc = makePeer(value.from, memberId);
      if (value.data.restart) {
        const peer = peers.current.get(value.from);
        // 自己这边也在重试时不重复发起，免得两次协商互相打断
        if (peer && peer.timer === undefined) void restartPeer(value.from, peer);
        return;
      }
      try {
        if (value.data.description) {
          // 重发邀请可能换来两份回应，多出来的那份不用处理
          if (value.data.description.type === "answer" && pc.signalingState !== "have-local-offer") return;
          await pc.setRemoteDescription(value.data.description);
          const peer = peers.current.get(value.from);
          if (peer?.pc !== pc) return;
          for (const candidate of peer.candidates.splice(0)) await pc.addIceCandidate(candidate);
          if (value.data.description.type === "offer") {
            await prepareAudio(peer);
            const answer = await pc.createAnswer(); await pc.setLocalDescription(answer);
            if (peers.current.get(value.from) === peer) emitSignal(value.from, { description: pc.localDescription?.toJSON() });
          }
        }
        if (valid(value.modeVersion) && value.data.candidate) { if (pc.remoteDescription) await pc.addIceCandidate(value.data.candidate); else peers.current.get(value.from)?.candidates.push(value.data.candidate); }
      } catch { if (peers.current.get(value.from)?.pc === pc) setStatus("failed"); }
    };
    const onMute = (v: { modeVersion: number }) => { if (!valid(v.modeVersion)) return; releaseMicrophone(); setHostMutes(count => count + 1); };
    socket.on("voice:state", onState); socket.on("voice:signal", onSignal); socket.on("voice:host-mute", onMute);
    return () => { socket.off("voice:state", onState); socket.off("voice:signal", onSignal); socket.off("voice:host-mute", onMute); };
  }, [socket, connectPeer, closePeer, makePeer, prepareAudio, emitSignal, restartPeer, releaseMicrophone]);
  recover.current = () => {
    const id = identity.current.tokenMemberId;
    if (!id || !socket?.connected) return;
    if (!active.current || channelMode.current !== identity.current.modeVersion) return;
    peers.current.forEach((peer, peerId) => {
      if (peer.pc.connectionState === "connected") return;
      peer.retries = 0;
      markUnreachable(peer.memberId, false);
      if (peer.timer !== undefined) clearTimeout(peer.timer);
      // 这次还不通就再提示，不会一直停在「重连中」
      peer.timer = window.setTimeout(() => {
        peer.timer = undefined;
        if (peers.current.get(peerId) === peer && peer.pc.connectionState !== "connected") markUnreachable(peer.memberId, true);
      }, 12_000);
      void restartPeer(peerId, peer);
    });
  };
  useEffect(() => {
    const onVisible = () => {
      if (document.hidden || !active.current) return;
      if (context.current) unlockAudio();
      // Do not request microphone permission again on foreground/reconnect.
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onVisible);
    return () => { document.removeEventListener("visibilitychange", onVisible); window.removeEventListener("pageshow", onVisible); };
  }, [unlockAudio]);
  useEffect(() => {
    if (!stream.current || !active.current) return;
    const audioContext = ensureAudio();
    const source = audioContext.createMediaStreamSource(stream.current), analyser = audioContext.createAnalyser(); analyser.fftSize = 256; source.connect(analyser);
    const buffer = new Uint8Array(analyser.fftSize);
    const timer = window.setInterval(() => { analyser.getByteTimeDomainData(buffer); const level = Math.min(1, Math.sqrt(buffer.reduce((sum, x) => sum + (x - 128) ** 2, 0) / buffer.length) / 32); setLocalLevel(previous => Math.abs(previous - level) < .04 ? previous : level); setSpeaking(previous => previous === (level > .13) ? previous : level > .13); }, 100);
    return () => { clearInterval(timer); source.disconnect(); analyser.disconnect(); };
  }, [status, listenOnly, muted, ensureAudio]);
  const setMute = (value: boolean) => { if (value) releaseMicrophone(); else startMicrophone(); };
  const setPtt = (value: boolean) => { pttRef.current = value; setPushToTalk(value); if (value) releaseMicrophone(); else applyTrack(); };
  const hold = (value: boolean) => {
    if (!pttRef.current) return;
    held.current = value;
    if (value) startMicrophone(); else releaseMicrophone();
  };
  useEffect(() => {
    const stopHeld = () => { if (pttRef.current && held.current) releaseMicrophone(); };
    // 手机切后台、锁屏不一定触发 blur，松手事件也收不到
    const stopHidden = () => { if (document.hidden) stopHeld(); };
    window.addEventListener("blur", stopHeld);
    window.addEventListener("pagehide", stopHeld);
    document.addEventListener("visibilitychange", stopHidden);
    return () => {
      window.removeEventListener("blur", stopHeld);
      window.removeEventListener("pagehide", stopHeld);
      document.removeEventListener("visibilitychange", stopHidden);
    };
  }, [releaseMicrophone]);
  const volume = (memberId: string, amount: number) => { const value = Math.max(0, Math.min(1.5, amount)); volumes.current[memberId] = value; for (const peer of peers.current.values()) if (peer.memberId === memberId && peer.gain) peer.gain.gain.value = value; };
  return { status, muted, hostMutes, pushToTalk, listenOnly, micPending, speaking, speakingMembers, levels, localLevel, peerStates, routes, unreachable, retry: () => recover.current(), connectionFor: (memberId: string) => [...peers.current.entries()].find(([, peer]) => peer.memberId === memberId)?.[1].pc.connectionState, join, startMicrophone, leave, setMute, setPtt, hold, volume, unsupported, audioLocked, unlockAudio, micError, inWeChat, isIOS, getStream: () => stream.current };
}
