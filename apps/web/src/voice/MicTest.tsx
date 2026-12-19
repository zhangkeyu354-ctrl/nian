import React, { useEffect, useRef, useState } from "react";

export function MicTest({ active, live }: { active: boolean; live: () => MediaStream | null | undefined }) {
  const [state, setState] = useState("idle");
  const [level, setLevel] = useState(0);
  const [clip, setClip] = useState("");
  const cancel = useRef<AbortController | null>(null);
  const player = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => () => cancel.current?.abort(), []);
  useEffect(() => () => { if (clip) URL.revokeObjectURL(clip); }, [clip]);

  useEffect(() => { if (!active) { cancel.current?.abort(); setState("idle"); setClip(""); } }, [active]);

  async function test() {
    const current = live()?.getAudioTracks().find(t => t.readyState === "live" && t.enabled);
    if (!active || !current) return;
    const attempt = new AbortController();
    cancel.current?.abort();
    cancel.current = attempt;
    setState("permission");
    setClip("");
    let stream: MediaStream | undefined;
    let context: AudioContext | undefined;
    let meter: number | undefined;
    const release = () => {
      clearInterval(meter);
      // Borrowed track: only the call owns the microphone and may stop it.
      if (context && context.state !== "closed") void context.close();
    };
    attempt.signal.addEventListener("abort", release, { once: true });
    try {
      context = new AudioContext();
      void context.resume().catch(() => {});
      stream = new MediaStream([current]); // never clone or request another capture device
      if (attempt.signal.aborted) return;
      const recorder = new MediaRecorder(stream);
      const analyser = context.createAnalyser();
      context.createMediaStreamSource(stream).connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      meter = window.setInterval(() => {
        analyser.getByteTimeDomainData(data);
        setLevel(Math.min(1, Math.sqrt(data.reduce((sum, x) => sum + (x - 128) ** 2, 0) / data.length) / 30));
      }, 80);
      setState("recording");
      const clipData = await new Promise<Blob>((resolve, reject) => {
        const chunks: Blob[] = [];
        recorder.ondataavailable = event => chunks.push(event.data);
        recorder.onerror = reject;
        recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType }));
        recorder.start();
        const timer = window.setTimeout(() => { if (recorder.state !== "inactive") recorder.stop(); }, 2000);
        attempt.signal.addEventListener("abort", () => {
          clearTimeout(timer);
          if (recorder.state !== "inactive") recorder.stop();
        }, { once: true });
      });
      if (!attempt.signal.aborted) { setClip(URL.createObjectURL(clipData)); setState("done"); }
    } catch {
      if (!attempt.signal.aborted) setState("error");
    } finally {
      release();
    }
  }

  return <div className="party-mic-help">
    <button className="party-ghost" disabled={!active || state === "permission" || state === "recording"} onClick={() => void test()}>{active ? "测试麦克风" : "开麦后可测试"}</button>
    {state === "recording" && <div className="party-mic-level" role="status"><span className="party-level-track"><i style={{ transform: `scaleX(${level})` }} /></span><small>请说话，正在录制 2 秒</small></div>}
    {state === "error" && <p role="alert">麦克风测试没能开始。请检查权限，允许后再点一次。</p>}
    {clip && <div className="party-mic-replay"><audio ref={player} playsInline src={clip} autoPlay onPlay={() => setPlaying(true)} onEnded={() => setPlaying(false)} onPause={() => setPlaying(false)} /><button className="party-ghost" onClick={() => { const a = player.current; if (!a) return; a.currentTime = 0; void a.play().catch(() => {}); }}>{playing ? "正在回放…" : "再听一次"}</button><small>能听清自己的声音，说明麦克风没问题</small></div>}
  </div>;
}
