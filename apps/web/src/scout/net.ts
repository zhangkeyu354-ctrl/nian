import { bindTokenReclaim } from "../TokenRoomLifecycle.tsx";
import { useEffect, useRef, useState } from "react";
import { roomSyncGuard } from "../room-sync-guard.ts";
import { io, type Socket } from "socket.io-client";
import {
  SCOUT_EVENTS as E,
  type ScoutAction,
  type ScoutSnapshot,
  type ScoutAck,
} from "../../../../packages/shared/src/scout-protocol.ts";
const storage = {
  get: (key: string) => {
    try {
      const local=localStorage.getItem(key);if(local)return local;
      return document.cookie.split("; ").find(x=>x.startsWith(key+"="))?.slice(key.length+1)??null;
    } catch {
      return null;
    }
  },
  set: (key: string, value: string) => {
    try {
      localStorage.setItem(key, value);
    } catch {}
    document.cookie=key+"="+value+";Path=/;SameSite=Lax;Max-Age=7200"+(location.protocol==="https:"?";Secure":"");
  },
  remove(key:string){try{localStorage.removeItem(key)}catch{} document.cookie=key+"=;Path=/;SameSite=Lax;Max-Age=0"},
};
export function useScoutRoom(credentials?: { code?: string; token?: string }) {
  const [snapshot, setSnapshot] = useState<ScoutSnapshot | null>(null),
    [online, setOnline] = useState(false),
    [pending, setPending] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const socket = useRef<Socket | null>(null),
    latest = useRef<ScoutSnapshot | null>(null),
    busy = useRef(false),
    leaving = useRef(false),
    code = useRef(
      credentials?.code ??
        new URLSearchParams(location.search).get("room")?.toUpperCase() ??
        "",
    ),
    token = useRef(
      credentials?.token ?? storage.get("scout-seat-" + code.current) ?? "",
    );
  const offset = useRef(0);
  const apply = (s: ScoutSnapshot) => {
    if (latest.current?.code === s.code && latest.current.version > s.version)
      return;
    latest.current = s;
    offset.current = s.serverNow - Date.now();
    setSnapshot(s);
  };
  const request = (event: string, data: unknown): Promise<ScoutAck> =>
    new Promise((resolve) => {
      if (!socket.current?.connected)
        return resolve({ ok: false, error: "连接已断开，正在重连…" });
      socket.current
        .timeout(8000)
        .emit(event, data, (err: Error | null, ack: ScoutAck) => {
          if (ack?.snapshot) apply(ack.snapshot);
          resolve(err ? { ok: false, error: "网络超时 · 正在核对牌桌" } : ack ?? {ok:false,error:"没有收到牌桌确认"});
        });
    });
  const connectToRoom = async () => {
    const a = await request(E.join, {
      code: code.current,
      ...(token.current ? { token: token.current } : {}),
    });
    if(!a.ok&&!credentials?.token&&token.current&&a.error?.includes("入座凭证已失效")){
      // While resolving a possibly acknowledged leave, only a fresh public
      // view can prove the old player is really gone. Do not clear it here.
      if(!leaving.current){
        token.current="";
        storage.remove("scout-seat-"+code.current);
      }
      return request(E.join,{code:code.current});
    }
    return a;
  };
  const sync = async () => {
    if (!code.current) return;
    const a = await connectToRoom();
    if (!a.ok) setError(a.error ?? "无法加入房间");
  };
  useEffect(() => {
    const s = io({ transports: ["websocket", "polling"] });
    socket.current = s;
    const onConnect = () => {
      setOnline(true);
      void sync();
    };
    s.on("connect", onConnect);
    if (s.connected) onConnect();
    s.on("disconnect", () => setOnline(false));
    s.on("connect_error", () => setOnline(false));
    s.on(E.update, apply);
    s.on("room:dissolved:scout", (result:{code:string}) => {
      if(result.code!==code.current)return;
      token.current="";storage.remove("scout-seat-"+code.current);
    });
    s.on(E.removed, (result:{code:string;party:boolean})=>{
      if(result.code!==code.current||result.party)return;
      token.current="";storage.remove("scout-seat-"+code.current);code.current="";
      latest.current=null;setSnapshot(null);
      history.replaceState(null,"","/?game=scout");setError("你已被移出这张牌桌，原座位凭证已失效。");
    });
    const stopGuard = roomSyncGuard(s, "scout", () => code.current, () => latest.current?.version, sync);
    // 换设备接回座位：原设备 / 房主同意后发来新凭证；本设备的座位被别处接走时清掉旧凭证
    const stopReclaim = bindTokenReclaim(s, "scout", () => code.current, (fresh) => {
      token.current = fresh;
      storage.set("scout-seat-" + code.current, fresh);
      setError("");
      void sync();
    }, setError, () => {
      token.current = "";
      storage.remove("scout-seat-" + code.current);
      void sync();
      setError("座位已在其他设备登录");
    });

    return () => {
      stopReclaim();
      stopGuard();
      s.disconnect();
      socket.current = null;
    };
  }, []);
  const lock = async (fn: () => Promise<boolean>): Promise<boolean | null> => {
    if (busy.current) return null; // 上一个请求还没回来
    busy.current = true;
    setPending(true);
    setError("");
    setNotice("");
    try {
      return await fn();
    } finally {
      busy.current = false;
      setPending(false);
    }
  };
  const claim = async (name: string) => {
    const a = await request(E.claim, { code: code.current, name });
    if ((a as { pending?: boolean }).pending) {
      setError("这个昵称已有座位，正在请原设备或房主确认，确认后自动回到原座位");
      return false;
    }
    if (a.ok && a.token) {
      token.current = a.token;
      storage.set("scout-seat-" + code.current, a.token);
      return true;
    }
    setError(a.error ?? "无法入座");
    return false;
  };
  return {
    snapshot,
    socketRef: socket,
    online,
    pending,
    error,
    setError,
    notice,
    setNotice,
    offset,
    create: (name: string) =>
      lock(async () => {
        if (!name.trim()) {
          setError("请填写昵称");
          return false;
        }
        const a = await request(E.create, {});
        if (!a.ok || !a.code) {
          setError(a.error ?? "创建失败");
          return false;
        }
        code.current = a.code;
        token.current = "";
        history.replaceState(null, "", "/?game=scout&room=" + a.code);
        return claim(name);
      }),
    join: (room: string, name: string) =>
      lock(async () => {
        code.current = room.trim().toUpperCase();
        token.current = storage.get("scout-seat-" + code.current) ?? "";
        const a = await connectToRoom();
        if (!a.ok) {
          setError(a.error ?? "房间不存在");
          return false;
        }
        history.replaceState(null, "", "/?game=scout&room=" + code.current);
        return a.snapshot?.mySeat !== null && a.snapshot?.mySeat !== undefined
          ? true
          : claim(name);
      }),
    claim: (name: string) => lock(() => claim(name)),
    act: (action: ScoutAction) =>
      lock(async () => {
        const s = latest.current;
        if (!s || !token.current) return false;
        const isLeave=action.type==="LEAVE";
        const oldPlayer=s.mySeat===null?undefined:s.players[s.mySeat]?.id;
        const finishLeave=()=>{
          if(code.current!==s.code)return false;
          token.current="";storage.remove("scout-seat-"+s.code);
          code.current="";latest.current=null;setSnapshot(null);
          history.replaceState(null,"","/?game=scout");
          setError("");setNotice("已让出座位，可以重新开房或按房号入场。");
          return true;
        };
        leaving.current=isLeave;
        try{
          const a = await request(E.action, {
            code: s.code,
            token: token.current,
            version: s.version,
            epoch:s.gameEpoch,round:s.view?.round??0,
            seq: s.nextSeq,
            action,
          });
          if(!a.ok&&!a.snapshot){
            if(isLeave){
              const fresh=await connectToRoom();
              const proof=fresh.snapshot;
              if(fresh.ok&&oldPlayer&&proof?.code===s.code&&!proof.party&&proof.version>s.version&&
                proof.mySeat===null&&!proof.players.some(player=>player.id===oldPlayer))return finishLeave();
              // The fresh read proves the request never took effect: same player still holds this seat.
              if(fresh.ok&&oldPlayer&&proof?.code===s.code&&proof.mySeat!==null&&proof.players[proof.mySeat]?.id===oldPlayer){
                setError("让座没有送到，你还在座位上，可以再试一次。");
                return false;
              }
              setError("还不能确认是否已让座。请检查连接，再决定是否重试。");
              return false;
            }
            await sync();
            const latestSeat=latest.current;
            if(latestSeat?.code===s.code&&latestSeat.mySeat===s.mySeat&&s.nextSeq!==undefined&&latestSeat.nextSeq!==undefined&&latestSeat.nextSeq>s.nextSeq){
              setError("");return true;
            }
            setError("牌桌尚未确认这次操作。请检查连接，再决定是否重试。");
            return false;
          }
          if(a.ok&&isLeave)return finishLeave();
          if(!a.ok)setError(a.error??"操作失败");
          return a.ok;
        }finally{leaving.current=false}
      }),
  };
}