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
  const peers = new Map<string, { code: string; memberId: string; state: VoicePresence }>();
  const presence = (code:string) => Object.fromEntries([...peers.values()].filter(p=>p.code===code).map(p=>[p.memberId,p.state]));
  const publishPresence = (code:string) => io.to("party:"+code).emit("party:voice-presence",{code,states:presence(code)});
  io.on("connection", socket => {
    const leave = () => {
      const old = peers.get(socket.id); if (!old) return;
      peers.delete(socket.id); publishPresence(old.code); socket.leave("voice:" + old.code);
      io.to("voice:" + old.code).emit("voice:state", { peerId: socket.id, memberId: old.memberId, joined: false });
    };
    socket.data.voiceLeave = leave;
    socket.on("voice:join", (req: { code: string; token: string }, ack?: (v: unknown) => void) => {
      try {
        const { room, member } = parties.auth(req.code, req.token);
        if (!socket.rooms.has("party:"+room.code)) throw Error("请先加入派对房");
        if (room.mode !== "voice") throw Error("文字房不使用麦克风");
        if (!member.online) throw Error("成员不在线");
        leave();
        const existing = [...peers].filter(([, p]) => p.code === room.code).map(([peerId, p]) => ({ peerId, memberId: p.memberId }));
        peers.set(socket.id, { code: room.code, memberId: member.id, state: "listening" }); publishPresence(room.code); socket.join("voice:" + room.code);
        ack?.({ ok: true, peers: existing });
        socket.to("voice:" + room.code).emit("voice:state", { peerId: socket.id, memberId: member.id, joined: true });
      } catch (e) { ack?.({ ok: false, error: e instanceof Error ? e.message : "无法加入语音" }); }
    });
    socket.on("voice:signal", (req: { to: string; data: unknown }, ack?: (v: unknown) => void) => {
      const from = peers.get(socket.id), to = peers.get(req?.to);
      const room = parties.rooms.get(from?.code ?? ""), members = room?.members;
      if (!from || !to || from.code !== to.code || room?.mode !== "voice" || !members?.some(m => m.id === from.memberId && m.online) || !members.some(m => m.id === to.memberId && m.online)) return ack?.({ ok: false, error: "不能跨频道发送信令" });
      io.to(req.to).emit("voice:signal", { from: socket.id, memberId: from.memberId, data: req.data }); ack?.({ ok: true });
    });
    socket.on("voice:presence", (state:VoicePresence) => {
      const peer=peers.get(socket.id);
      if (peer && ["speaking","muted","listening"].includes(state) && peer.state!==state) { peer.state=state; publishPresence(peer.code); }
    });
    socket.on("party:voice-presences",(req:{code:string;token:string},ack?:(value:unknown)=>void)=>{
      try { const {room}=parties.auth(req.code,req.token); if (!socket.rooms.has("party:"+room.code) || room.mode!=="voice") throw Error(); ack?.({ok:true,states:presence(room.code)}); }
      catch { ack?.({ok:false}); }
    });
    socket.on("voice:leave", leave);
    socket.on("disconnect", leave);
  });
  return peers;
}
