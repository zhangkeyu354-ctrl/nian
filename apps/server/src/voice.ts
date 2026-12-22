import type { IncomingMessage, ServerResponse } from "node:http";
import type { Server } from "socket.io";
import type { PartyStore } from "./party.ts";

const STUN = [
  { urls: "stun:stun.cloudflare.com:3478" },
  { urls: "stun:stun.miwifi.com:3478" },
  { urls: "stun:stun.qq.com:3478" },
];
/** 中转（TURN）现状，管理员在网站状态页能看到；不含任何密钥。missing = Render 上没设 CF_TURN_KEY_ID / CF_TURN_API_TOKEN。 */
export type RelayStatus = "unknown" | "ok" | "missing" | `failed: ${string}`;
let relay: RelayStatus = "unknown";
export const relayStatus = () => relay;
const REFRESH_MS = 60 * 60_000, USABLE_MS = 20 * 60 * 60_000, RETRY_MS = 60_000;
let cached: { mintedAt: number; servers: unknown[] } | null = null;
let failedAt = 0;
let minting: Promise<unknown[] | null> | null = null;
export function resetIceCache() { cached = null; failedAt = 0; minting = null; relay = "unknown"; }

/** 浏览器会拦 53 端口，留着只会拖慢连接。 */
function dropBlockedPorts(servers: unknown[]): unknown[] {
  return servers.flatMap(server => {
    const entry = server as { urls?: string | string[] };
    if (!entry?.urls) return [];
    const urls = [entry.urls].flat().filter(url => !/:53(?:\?|$)/.test(url));
    return urls.length ? [{ ...entry, urls }] : [];
  });
}

async function mint(env: NodeJS.ProcessEnv, fetcher: typeof fetch): Promise<unknown[] | null> {
  try {
    const response = await fetcher(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(env.CF_TURN_KEY_ID!.trim())}/credentials/generate-ice-servers`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env.CF_TURN_API_TOKEN!.trim()}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ttl: 86400 }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw Error(`Cloudflare ${response.status}`);
    const value = await response.json() as { iceServers?: unknown };
    const servers = Array.isArray(value.iceServers) ? dropBlockedPorts(value.iceServers) : [];
    if (!JSON.stringify(servers).includes("turn:")) throw Error("返回内容里没有中转地址");
    cached = { mintedAt: Date.now(), servers }; failedAt = 0; relay = "ok";
    return servers;
  } catch (error) {
    failedAt = Date.now();
    relay = `failed: ${error instanceof Error ? error.message : "未知原因"}`;
    console.warn("[voice] 语音中转不可用，跨网络的玩家可能互相听不到：", relay);
    return null;
  }
}

export async function iceServers(env = process.env, fetcher: typeof fetch = fetch): Promise<unknown[]> {
  if (!env.CF_TURN_KEY_ID?.trim() || !env.CF_TURN_API_TOKEN?.trim()) {
    if (relay !== "missing") console.warn("[voice] 没有设置 CF_TURN_KEY_ID / CF_TURN_API_TOKEN，语音没有中转");
    relay = "missing";
    return STUN;
  }
  const age = cached ? Date.now() - cached.mintedAt : Infinity;
  if (age >= REFRESH_MS && !minting && Date.now() - failedAt >= RETRY_MS)
    minting = mint(env, fetcher).finally(() => { minting = null; });
  // 旧凭证有效 24 小时：先用着，后台换新，玩家不用等
  if (cached && age < USABLE_MS) return cached.servers;
  return await minting ?? STUN;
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
        if (!socket.rooms.has("party:" + room.code)) throw Error("请先加入房间");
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
