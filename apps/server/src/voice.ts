import type { IncomingMessage, ServerResponse } from "node:http";
import type { Server } from "socket.io";
import type { PartyStore } from "./party.ts";

const STUN = [
  { urls: "stun:stun.cloudflare.com:3478" },
  { urls: "stun:stun.miwifi.com:3478" },
  { urls: "stun:stun.qq.com:3478" },
];
let cached: { expires: number; servers: unknown[] } | null = null;

export async function iceServers(env = process.env, fetcher: typeof fetch = fetch): Promise<unknown[]> {
  if (!env.CF_TURN_KEY_ID || !env.CF_TURN_API_TOKEN) return STUN;
  if (cached && cached.expires > Date.now()) return cached.servers;
  try {
    const response = await fetcher(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(env.CF_TURN_KEY_ID)}/credentials/generate-ice-servers`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env.CF_TURN_API_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ttl: 86400 }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw Error(`TURN ${response.status}`);
    const value = await response.json() as { iceServers?: unknown[] };
    if (!Array.isArray(value.iceServers) || !value.iceServers.length) throw Error("TURN response missing iceServers");
    cached = { expires: Date.now() + 60 * 60_000, servers: value.iceServers };
    return cached.servers;
  } catch { return STUN; }
}

export async function serveIce(_req: IncomingMessage, res: ServerResponse) {
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.end(JSON.stringify({ iceServers: await iceServers() }));
}

export function attachVoice(io: Server, parties: PartyStore) {
  type VoicePresence = "speaking" | "muted" | "listening";
  const peers = new Map<string, { code: string; modeVersion: number; memberId: string; state: VoicePresence }>();
  const channel = (code: string, v: number) => `voice:${code}:${v}`;
  const presence = (code: string, modeVersion: number) => Object.fromEntries([...peers.values()].filter(p => p.code === code && p.modeVersion === modeVersion).map(p => [p.memberId, p.state]));
  const publish = (code: string, modeVersion: number) => io.to("party:" + code).emit("party:voice-presence", { code, modeVersion, states: presence(code, modeVersion) });
  parties.revokeVoice = code => {
    for (const [id, peer] of peers) if (peer.code === code) { peers.delete(id); io.sockets.sockets.get(id)?.leave(channel(code, peer.modeVersion)); }
  };
  io.on("connection", socket => {
    const leave = () => {
      const old = peers.get(socket.id); if (!old) return;
      peers.delete(socket.id); socket.leave(channel(old.code, old.modeVersion)); publish(old.code, old.modeVersion);
      io.to(channel(old.code, old.modeVersion)).emit("voice:state", { peerId: socket.id, memberId: old.memberId, modeVersion: old.modeVersion, joined: false });
    };
    socket.data.voiceLeave = leave;
    socket.on("voice:join", (req: { code: string; token: string; modeVersion: number }, ack?: (v: unknown) => void) => {
      try {
        const { room, member } = parties.auth(req.code, req.token);
        if (!socket.rooms.has("party:" + room.code)) throw Error("请先加入派对房");
        if (room.mode !== "voice") throw Error("文字房不使用麦克风");
        if (req.modeVersion !== room.modeVersion) throw Error("语音状态已更新，请重新选择");
        if (!member.online) throw Error("成员不在线");
        leave();
        const existing = [...peers].filter(([, p]) => p.code === room.code && p.modeVersion === room.modeVersion).map(([peerId, p]) => ({ peerId, memberId: p.memberId }));
        peers.set(socket.id, { code: room.code, modeVersion: room.modeVersion, memberId: member.id, state: "listening" });
        socket.join(channel(room.code, room.modeVersion)); publish(room.code, room.modeVersion);
        ack?.({ ok: true, modeVersion: room.modeVersion, peers: existing });
        socket.to(channel(room.code, room.modeVersion)).emit("voice:state", { peerId: socket.id, memberId: member.id, modeVersion: room.modeVersion, joined: true });
      } catch (e) { ack?.({ ok: false, error: e instanceof Error ? e.message : "无法加入语音" }); }
    });
    socket.on("voice:signal", (req: { to: string; data: unknown; modeVersion: number }, ack?: (v: unknown) => void) => {
      const from = peers.get(socket.id), to = peers.get(req?.to);
      const room = parties.rooms.get(from?.code ?? ""), members = room?.members;
      if (!from || !to || from.code !== to.code || req.modeVersion !== from.modeVersion || from.modeVersion !== to.modeVersion || room?.mode !== "voice" || room.modeVersion !== from.modeVersion || !members?.some(m => m.id === from.memberId && m.online) || !members.some(m => m.id === to.memberId && m.online)) return ack?.({ ok: false, error: "不能跨频道发送信令" });
      io.to(req.to).emit("voice:signal", { from: socket.id, memberId: from.memberId, modeVersion: from.modeVersion, data: req.data }); ack?.({ ok: true, modeVersion: from.modeVersion });
    });
    socket.on("voice:presence", (req: { state: VoicePresence; modeVersion: number }) => {
      const peer = peers.get(socket.id), room = peer && parties.rooms.get(peer.code);
      if (peer && room?.mode === "voice" && room.modeVersion === peer.modeVersion && req?.modeVersion === peer.modeVersion && ["speaking", "muted", "listening"].includes(req.state) && peer.state !== req.state) { peer.state = req.state; publish(peer.code, peer.modeVersion); }
    });
    socket.on("party:voice-presences", (req: { code: string; token: string; modeVersion: number }, ack?: (value: unknown) => void) => {
      try {
        const { room } = parties.auth(req.code, req.token);
        if (!socket.rooms.has("party:" + room.code) || room.mode !== "voice" || req.modeVersion !== room.modeVersion) throw Error();
        ack?.({ ok: true, modeVersion: room.modeVersion, states: presence(room.code, room.modeVersion) });
      } catch { ack?.({ ok: false }); }
    });
    socket.on("voice:leave", (req: { modeVersion: number }) => { if (req?.modeVersion === peers.get(socket.id)?.modeVersion) leave(); });
    socket.on("disconnect", leave);
  });
  return peers;
}
