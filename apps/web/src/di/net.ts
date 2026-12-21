import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { io } from "socket.io-client";
import { bindTokenReclaim } from "../TokenRoomLifecycle.tsx";
import { DI, DI_INK_BATCH_LIMIT, type InkBatchReply, type EnterReply, type InkDelivery, type PlayerAction, type PublicInfo, type ReplayRound, type RoomSettings, type RoomSnapshot } from "../../../../packages/shared/src/di-protocol.ts";
import { emptyPage, type Book, type Ink, type InkAction, type Page } from "../../../../packages/drawing-impostor/src/ink.ts";
type Ack = { ok: boolean; error?: string };
type Pending = { action: InkAction; scope: string; match: string; round: number; seat: string; queued: number; sending: boolean };
export const getLocal = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
export const setLocal = (key: string, value: string | null) => { try { value === null ? localStorage.removeItem(key) : localStorage.setItem(key, value); } catch { /* private mode */ } };
export const diId = () => Array.from(crypto.getRandomValues(new Uint32Array(3)), x => x.toString(36)).join("-");
const inkStorageKey = (code: string) => "di-pending-" + code;
const tokenKey = (code: string) => "di-token-" + code;
const tokenOf = (code: string) => getLocal(tokenKey(code)) ?? "";
const markUrl = (code?: string) => history.replaceState(null, "", code ? "/?game=di&room=" + encodeURIComponent(code) : "/?game=di");

export function useDiRoom(credentials: { code?: string; token?: string }) {
  const socket = useMemo(() => io({ autoConnect: false, forceNew: true }), []);
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [connected, setConnected] = useState(false);
  const [entering, setEntering] = useState(false);
  const [error, setError] = useState("");
  const [book, setBook] = useState<Book>({});
  const [optimism, setOptimism] = useState<InkAction[]>([]);
  const [inkStatus, setInkStatus] = useState<{ scope: string; message: string } | null>(null);
  const block = useRef<string|null>(null);
  const pipes = useRef({ generation: 0, next: 0, flights: new Set<number>(), waitUntil: 0, clock: 0 as number });
  const jobs = pipes.current;
  const [publicRooms, setPublicRooms] = useState<PublicInfo[]>([]);
  const [reclaiming, setReclaiming] = useState(false);
  const snap = useRef<RoomSnapshot | null>(null), pages = useRef<Book>({}), pending = useRef<Pending[]>([]);
  const observedAt = useRef(performance.now());
  const lastStorage = useRef(0);
  // 服务器推来的别人笔画先攒着，约每 0.1 秒合并成一次刷新：每来一包就整页重新渲染，手机上会卡
  const pushed = useRef<{ list: InkDelivery[]; timer: number }>({ list: [], timer: 0 });
  const current = useRef({ code: credentials.code ?? new URLSearchParams(location.search).get("room")?.trim().toUpperCase() ?? "",
    token: "", claim: credentials.token ?? "", party: Boolean(credentials.code), replaced: false, attached: false });
  const repairing = useRef(new Set<string>());
  const joining = useRef(false), requested = useRef<string | null>(null);
  const c = current.current;

  const rpc = useCallback(async <T,>(kind: string, request: object = {}, ms = 6500): Promise<T> => {
    if (!socket.connected) throw Error("还没有连接，请稍等一下");
    const reply = await socket.timeout(ms).emitWithAck(kind, request) as Ack & T;
    if (!reply?.ok) throw Error(reply?.error || "这一步还没完成");
    return reply;
  }, [socket]);
  const auth = () => ({ code: c.code, token: c.token, scope: snap.current?.view?.scope ?? null });
  const persist = (force = false) => {
    if (!c.code || (!force && Date.now() - lastStorage.current < 300)) return;
    lastStorage.current = Date.now();
    setLocal(inkStorageKey(c.code), pending.current.length ? JSON.stringify(pending.current.slice(-160).map(p => ({ ...p, sending: false }))) : null);
  };
  function refreshPending() {
    setOptimism(pending.current.map(p => p.action));
    persist();
  }
  function consume(pageSeat: string, page: Page) {
    drainPushed();
    if (page.revision < (pages.current[pageSeat]?.revision ?? 0)) return;
    pages.current = { ...pages.current, [pageSeat]: page };
    setBook(pages.current);
    if (pageSeat === snap.current?.me && pending.current.length) {
      const sent = new Set(page.ops.map(op => op.id));
      pending.current = pending.current.filter(p => !sent.has(p.action.id));
      refreshPending();
    }
  }
  function restore() {
    if (pending.current.length || !c.code) return;
    try {
      const v = snap.current?.view;
      const saved: Pending[] = JSON.parse(getLocal(inkStorageKey(c.code)) ?? "[]");
      pending.current = saved.filter(p => p.seat === snap.current?.me && p.scope === v?.scope &&
        p.match === v?.match && p.round === v?.round && v?.phase === "DRAW" && Date.now() - p.queued < 180_000)
        .slice(-160).map(p => ({ ...p, sending: false }));
      setOptimism(pending.current.map(p => p.action));
    } catch { /* old or malformed local draft */ }
  }
  function apply(next: RoomSnapshot, full?: Book) {
    if (next.code !== c.code) return;
    drainPushed();
    const before = snap.current;
    if (before?.code === next.code && next.version < before.version) {
      if (full && before.view?.match === next.view?.match && before.view?.round === next.view?.round) {
        for (const [id, page] of Object.entries(full)) consume(id, page);
      }
      return;
    }
    if (!before || before.code !== next.code || before.view?.match !== next.view?.match || before.view?.round !== next.view?.round) {
      pages.current = {};
      setBook(pages.current);
      if (before && before.code === next.code) {
        pending.current = [];
        refreshPending();
        persist(true);
      }
      repairing.current.clear();
      block.current = null;
      setInkStatus(null);
      resetPipeline();
    }
    observedAt.current = performance.now();
    snap.current = next;
    setSnapshot(next);
    if (full) {
      for (const [id, page] of Object.entries(full)) consume(id, page);
      restore();
    }
    if (next.view?.phase !== "DRAW" && pending.current.length) {
      // Accepted packets can still arrive after the phase notification. Follow the authoritative
      // receipt/book before telling a player an unconfirmed tail was actually lost.
      const finishing = pending.current;
      const beforeView = before?.view, seat = next.me;
      pending.current = [];
      refreshPending();
      persist(true);
      if (seat && beforeView?.phase === "DRAW" && next.view?.round === beforeView.round) {
        void finalCheck(seat, next.view.match, next.view.round, finishing);
      }
    }
  }
  async function repair(seat: string) {
    const v = snap.current?.view;
    if (!v || repairing.current.has(seat) || !c.attached || !socket.connected) return;
    repairing.current.add(seat);
    try {
      const r = await rpc<{ page: Page }>(DI.page, { code: c.code, match: v.match, round: v.round, seat });
      if (snap.current?.view?.match === v.match && snap.current?.view?.round === v.round) consume(seat, r.page);
    } catch { /* next packet or reconnect repairs */ }
    finally { repairing.current.delete(seat); }
  }
  function drainPushed() {
    const q = pushed.current;
    if (q.timer) { window.clearTimeout(q.timer); q.timer = 0; }
    if (!q.list.length) return;
    const list = q.list;
    q.list = [];
    inkIncoming(list);
  }
  function inkPushed(batch: InkDelivery[]) {
    if (!Array.isArray(batch)) return;
    const q = pushed.current;
    q.list.push(...batch);
    if (!q.timer) q.timer = window.setTimeout(drainPushed, 100);
  }
  function inkIncoming(batch: InkDelivery[]) {
    if (!Array.isArray(batch)) return;
    const v = snap.current?.view;
    if (!v) return;
    let next = pages.current;
    const ours = new Set<string>();
    for (const packet of batch) {
      if (packet.code !== c.code || packet.match !== v.match || packet.round !== v.round) continue;
      const local = next[packet.seat] ?? emptyPage();
      if (packet.ink.revision > local.revision + 1) { void repair(packet.seat); continue; }
      if (packet.ink.revision <= local.revision) continue;
      if (next === pages.current) next = { ...next };
      next[packet.seat] = { revision: packet.ink.revision, ops: [...local.ops, packet.ink] };
      if (packet.seat === snap.current?.me) ours.add(packet.ink.id);
    }
    if (next !== pages.current) { pages.current = next; setBook(next); }
    if (ours.size && pending.current.some(p => ours.has(p.action.id))) {
      pending.current = pending.current.filter(p => !ours.has(p.action.id));
      refreshPending();
    }
  }
  async function finalCheck(seat: string, match: string, round: number, finishing: Pending[]) {
    const code = c.code;
    try {
      const { page } = await rpc<{ page: Page }>(DI.page, { code, match, round, seat });
      const v = snap.current?.view;
      if (c.code !== code || v?.match !== match || v.round !== round) return;
      consume(seat, page);
      const confirmed = new Set(page.ops.map(op => op.id));
      if (finishing.some(p => !confirmed.has(p.action.id))) setError("时间到，少量未确认的笔画没送达；画廊显示服务器已收到的版本。");
    } catch { /* reconnect syncs the server copy */ }
  }
  function resetPipeline() {
    jobs.generation++;
    jobs.flights.clear();
    jobs.waitUntil = 0;
    window.clearTimeout(jobs.clock);
    jobs.clock = 0;
    pending.current.forEach(p => p.sending = false);
  }
  function scheduleInk(delay = 18) {
    if (jobs.clock) return;
    jobs.clock = window.setTimeout(() => { jobs.clock = 0; flushInk(); }, delay);
  }
  function stopInk(item: Pending, message: string) {
    const v = snap.current?.view;
    if (v?.phase !== "DRAW" || v.scope !== item.scope) return;
    if (/已满/.test(message)) {
      block.current = item.scope;
      pending.current = pending.current.filter(p => p.scope !== item.scope);
      setInkStatus({ scope: item.scope, message });
      setError(message);
    } else {
      pending.current = pending.current.filter(p => p.action.id !== item.action.id &&
        !(p.action.type === "stroke" && item.action.type === "stroke" && p.action.stroke === item.action.stroke));
      if (!/已收笔/.test(message)) setError(message);
    }
    refreshPending();
    persist(true);
    void repair(item.seat);
  }
  function flushInk() {
    const view = snap.current?.view;
    if (!view || view.phase !== "DRAW" || !c.attached || !c.token || !socket.connected || !pending.current.length) return;
    if (jobs.waitUntil > Date.now()) { scheduleInk(Math.max(20, jobs.waitUntil - Date.now())); return; }
    const { match, round, scope } = view;
    const code = c.code, gen = jobs.generation;
    // Up to four batches can wait for independent ACKs. Their input never waits an RTT per 68ms line fragment.
    while (jobs.flights.size < 4) {
      const batch = pending.current.filter(p => p.scope === scope && !p.sending).slice(0, DI_INK_BATCH_LIMIT);
      if (!batch.length) return;
      const seq = ++jobs.next;
      jobs.flights.add(seq);
      batch.forEach(p => p.sending = true);
      void rpc<InkBatchReply>(DI.inkBatch, { ...auth(), scope, actions: batch.map(p => p.action) }, 3000).then(res => {
        if (jobs.generation !== gen || c.code !== code) return;
        if (res.retryAfter !== undefined) {
          jobs.waitUntil = Math.max(jobs.waitUntil, Date.now() + res.retryAfter);
          batch.forEach(p => p.sending = false);
          return;
        }
        for (const a of res.results) {
          const p = batch.find(x => x.action.id === a.id);
          if (!p) continue;
          if ("ink" in a) {
            drainPushed();
            inkIncoming([{ code, match, round, seat: p.seat, ink: a.ink }]);
            pending.current = pending.current.filter(item => item.action.id !== p.action.id);
          } else stopInk(p, a.error);
        }
        refreshPending();
      }).catch(e => {
        if (jobs.generation !== gen || c.code !== code) return;
        const message = e instanceof Error ? e.message : "";
        if (/画笔批次|房间不存在|房号/.test(message)) batch.forEach(p => stopInk(p, message));
        else {
          // A lost ACK may still have committed. Retrying the same IDs is idempotent.
          batch.forEach(p => p.sending = false);
          jobs.waitUntil = Math.max(jobs.waitUntil, Date.now() + 180);
        }
      }).finally(() => {
        if (jobs.generation !== gen) return;
        jobs.flights.delete(seq);
        scheduleInk(jobs.waitUntil > Date.now() ? Math.max(20, jobs.waitUntil - Date.now()) : 0);
      });
    }
  }
  function submitInk(action: InkAction) {
    const s = snap.current, v = s?.view;
    if (!s?.me || !v || v.phase !== "DRAW" || v.spectator || block.current === v.scope) return false;
    if (pending.current.length >= 150) { setError("还有笔画在等待同步，请稍后再画"); return false; }
    pending.current.push({ action, scope: v.scope, match: v.match, round: v.round, seat: s.me, queued: Date.now(), sending: false });
    refreshPending();
    if (action.type !== "stroke" || action.done) {
      window.clearTimeout(jobs.clock); jobs.clock = 0;
      flushInk();
    } else scheduleInk();
    return true;
  }
  async function enter(code: string, credential?: string) {
    let proposed = code.trim().toUpperCase();
    if (!/^[A-HJ-NP-Z2-9]{6}$/.test(proposed)) throw Error("请输入 6 位房号");
    if (joining.current) return;
    joining.current = true;
    setEntering(true);
    const old = { code: c.code, token: c.token, attached: c.attached };
    requested.current = proposed;
    c.code = proposed;
    c.token = credential ?? tokenOf(proposed);
    c.attached = false;
    try {
      const res = await rpc<EnterReply>(DI.enter, { code: proposed, token: c.token });
      if (res.replaced) {
        if (!c.party) setLocal(tokenKey(proposed), null);
        c.token = "";
        c.replaced = true;
        setError(c.party ? "房间座位需要重新连接，请回到房间" : "原座位已转到别处，可以申请认领原座位或先观战");
      } else { c.replaced = false; setError(""); }
      c.attached = true;
      apply(res.snapshot, res.book);
      scheduleInk(0);
      if (!c.party) markUrl(proposed);
    } catch (e) {
      Object.assign(c, old);
      throw e;
    } finally { requested.current = null; joining.current = false; setEntering(false); }
  }
  const fail = (e: unknown) => setError(e instanceof Error ? e.message : "暂时无法进行这一步");
  async function claim(name: string) {
    try {
      const r = await rpc<EnterReply>(DI.claim, { code: c.code, name });
      if (r.pending) { setReclaiming(true); return; }
      c.token = r.token ?? "";
      if (!c.party && c.token) setLocal(tokenKey(c.code), c.token);
      apply(r.snapshot, r.book);
      setError("");
    } catch (e) { fail(e); }
  }
  async function create(name: string, settings: Partial<RoomSettings>) {
    setEntering(true);
    try {
      const r = await rpc<EnterReply>(DI.create, { name, settings });
      pending.current = [];
      c.code = r.snapshot.code; c.token = r.token ?? ""; c.attached = true; c.replaced = false;
      if (c.token) setLocal(tokenKey(c.code), c.token);
      apply(r.snapshot, r.book);
      markUrl(c.code);
      setError("");
    } catch (e) { fail(e); }
    finally { setEntering(false); }
  }
  async function act(action: PlayerAction) {
    try {
      const result = await rpc<{ snapshot?: RoomSnapshot; left?: boolean }>(DI.action, { ...auth(), action });
      if (result.snapshot) apply(result.snapshot);
      if (result.left) {
        if (!snapshot?.view || snapshot.view.phase === "RESULT") setLocal(tokenKey(c.code), null);
        exit();
      }
      setError("");
      return true;
    } catch (e) { fail(e); return false; }
  }
  async function refreshPublic() {
    try { setPublicRooms((await rpc<{ rooms: PublicInfo[] }>(DI.list)).rooms); } catch (e) { fail(e); }
  }
  async function getReplay(round: number) {
    const match = snap.current?.view?.match;
    try { return (await rpc<{ replay: ReplayRound }>(DI.replay, { ...auth(), match, round })).replay; }
    catch (e) { fail(e); return null; }
  }
  function exit() {
    c.code = ""; c.token = ""; c.replaced = false; c.attached = false;
    snap.current = null; pages.current = {}; pending.current = [];
    resetPipeline(); block.current = null; setInkStatus(null);
    setSnapshot(null); setBook({}); setOptimism([]); setError("");
    if (!c.party) markUrl();
    socket.disconnect();
    socket.connect();
  }
  useEffect(() => {
    const wake = () => {
      setConnected(true);
      if (!snap.current) setError("");
      c.attached = false;
      if (c.code && !c.replaced) void enter(c.code, c.token || c.claim || undefined).catch(fail);
      else if (!c.code) void refreshPublic();
    };
    const lost = () => {
      setConnected(false);
      c.attached = false;
      resetPipeline();
      persist(true);
    };
    const received = (next: RoomSnapshot) => {
      if (next.code === c.code && (c.attached || joining.current)) apply(next);
    };
    const replaced = () => {
      c.replaced = true; c.attached = false; c.token = "";
      pending.current = []; resetPipeline(); block.current = null; setInkStatus(null); setOptimism([]);
      snap.current = null; setSnapshot(null); pages.current = {}; setBook({});
      setError("这个座位已经在另一处打开。要重新进入，请回到邀请链接。");
    };
    const removed = () => { setLocal(tokenKey(c.code), null); exit(); setError("你已离开这间画室。"); };
    const unbind = bindTokenReclaim(socket, "di", () => c.code, key => {
      c.token = key; c.replaced = false; setReclaiming(false);
      setLocal(tokenKey(c.code), key);
      void enter(c.code, key).catch(fail);
    }, error => { setReclaiming(false); setError(error); }, replaced);
    const saveNow = () => persist(true);
    const refresh = window.setInterval(flushInk, 120);
    window.addEventListener("pagehide", saveNow);
    const connectIssue = () => { if (!snap.current) setError("画室还没连上，正在重试。"); };
    socket.on("connect", wake).on("connect_error", connectIssue).on("disconnect", lost).on(DI.update, received).on(DI.inkEvent, inkPushed).on(DI.replaced, replaced).on(DI.left, removed);
    if (socket.connected) wake();
    else socket.connect();
    return () => {
      persist(true);
      unbind();
      window.removeEventListener("pagehide", saveNow);
      window.clearInterval(refresh);
      window.clearTimeout(pushed.current.timer);
      pushed.current = { list: [], timer: 0 };
      resetPipeline();
      socket.off("connect", wake).off("connect_error", connectIssue).off("disconnect", lost).off(DI.update, received).off(DI.inkEvent, inkPushed).off(DI.replaced, replaced).off(DI.left, removed);
      socket.disconnect();
    };
    // This game component is remounted by PartyShell for a new code or seat.
  }, [socket]);
  return { socket, snapshot, observedAt: observedAt.current, book, optimism, connected, entering, error, inkStatus: inkStatus && inkStatus.scope === snapshot?.view?.scope ? inkStatus.message : null, clearError: () => setError(""), reclaiming,
    publicRooms, refreshPublic, enter: (code: string) => void enter(code).catch(fail), submitInk, claim, create, act, getReplay, exit };
}
