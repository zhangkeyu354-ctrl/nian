import { nameInitial } from "./nickname.ts";
import { setPlaying } from "./update-gate.ts";
import { RuleSources } from "./rule-sources/RuleSources.tsx";
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createdPartyFor, forgetPartyToken, partyName, partyToken, rememberCreatedParty, savePartyName, savePartyToken } from "./party-credentials.ts";
import { io } from "socket.io-client";
import { roomSyncGuard } from "./room-sync-guard.ts";
import { GAMES } from "./GameHall.tsx";
import { MicTest } from "./voice/MicTest.tsx";
import { SeatReclaimDialog } from "./SeatReclaimDialog.tsx";
import { useRoomDissolve } from "./RoomDissolve.tsx";
import { coverSrcAt, useCoverImage } from "./cover-loader.ts";
import { CA_EXPANSION_MAX, CA_LIMITS } from "../../../packages/shared/src/ca-protocol.ts";
import type { CaConfig } from "../../../packages/shared/src/ca/types.ts";
import type { HmConfig } from "../../../packages/shared/src/hm/engine.ts";
import { TopicPicker as JxTopicPicker } from "./jx/TopicPicker.tsx";
import type { JXTopicMode } from "../../../packages/jinxo/src/index.ts";
import { LcPartyRules } from "./lc/PartyRules.tsx";
import { AZ_DEFAULT, AzSettingsPicker } from "./az/AzSettings.tsx";
import { azMax, type AzSettings } from "../../../packages/shared/src/az/index.ts";
import { BoardPicker, HM_DEFAULT_CONFIG, ModulePicker, SpiritPicker } from "./hm/HmRoomSettings.tsx";
import { CA_DEFAULT_CONFIG, CaRoomSettings, caMinimumFor, caSeatsFor } from "./ca/CaRoomSettings.tsx";
import { micFailureHint, requestPartyMic, type MicIntent } from "./voice/party-mic-intent.ts";
import { PartyPicker, type PickerMemory } from "./PartyPicker.tsx";
import { canFillWithBots } from "./party-picker-model.ts";
import { PartyEntryGate, PartyVoiceChoices, type EntryGate } from "./PartyEntryGate.tsx";
import { clearPartyCapture, canOfferPartyCapture } from "./voice/party-mic-recovery.ts";
import { usePartyVoice } from "./voice/usePartyVoice.ts";
import { publishVoiceLevels } from "./voice/levels.ts";
import { haptic as feelHaptic, useRoomErrorToast } from "./feel/index.ts";
import { sheetDrag } from "./feel/sheet-drag.ts";
import "./party.css";
declare const __HALL_COVER_V__: Record<string, string>;

interface Member { id: string; name: string; online: boolean; away?: boolean; seat: number; offlineAt?: number; points: number }
interface GameInfo { game: string; min: number; max: number; bots: boolean }
interface Snapshot { code: string; version: number; hostId: string; status: { type: "LOBBY" } | { type: "IN_GAME"; game: string; code: string; awards?: Record<string, number>; briefed?: string[]; seatMemberIds?: string[] }; publicRoom: boolean; recruitGame?: string | null; description: string; mode: "voice" | "text"; modeVersion: number; members: Member[]; games: GameInfo[]; chat: { id: string; memberId: string; text: string; at: number }[] }
type RoomMode = Pick<Snapshot, "code" | "mode" | "modeVersion">;
interface Enter { game: string; code: string; token: string; playerId: string }
export interface PkmPartyLobbyControls {
  waitingChanged(code: string | null): void;
  openMembers(): void;
}
const pkmGuestBackReason = "只有房主能带全桌回房间。个人退席请用「成员」。";
interface PartyAck { ok: boolean; mode?: Snapshot["mode"]; modeVersion?: number; modeChanged?: boolean; pending?: boolean; nameTaken?: string; error?: string; code?: string; token?: string; memberId?: string; snapshot?: Snapshot; enter?: Enter | null }
const avatarColors = ["#d1a456", "#537c77", "#a76657", "#7774a1", "#9a7048", "#5d8066", "#a56e85", "#607a9a", "#987d57", "#68868a"];
const guestNames = ["橙子", "青柠", "松果", "桃子", "星星", "海盐", "小熊", "月亮", "栗子", "云朵", "芒果", "麦穗", "柚子", "豆包", "布丁", "可可", "汤圆", "雪梨", "团子", "饭团", "奶糖", "山竹", "柠檬", "橘猫", "糯米", "抹茶", "椰子", "葡萄", "樱桃", "蘑菇"];
const ICONS: Record<string, string> = {
  settings: "M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Zm-9 .5 2.2-.6.9-1.6-.6-2.1L8 3.3l1.6 1.6h1.8L13 3.3l2.5 1.4-.6 2.1.9 1.6 2.2.6v3l-2.2.6-.9 1.6.6 2.1L13 17.7l-1.6-1.6H9.6L8 17.7l-2.5-1.4.6-2.1-.9-1.6L3 12V9Z",
  mic: "M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3Zm-6 9a6 6 0 0 0 12 0M12 18v3m-3 0h6",
  micOff: "M9 9v3a3 3 0 0 0 5.1 2.1M15 10V6a3 3 0 0 0-5.7-1.3M6 12a6 6 0 0 0 9.9 4.6M18 12a6 6 0 0 1-.4 2.1M12 18v3m-3 0h6M4 4l16 16",
  phone: "M4 15.5c4.6-4.6 11.4-4.6 16 0l-2.1 2.6-3.2-1.2v-2.2a10 10 0 0 0-5.4 0v2.2l-3.2 1.2Z",
  link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  qr: "M4 4h6v6H4Zm10 0h6v6h-6ZM4 14h6v6H4Zm10 0h2v2h-2Zm4 0h2v2h-2Zm-4 4h2v2h-2Zm4 0h2v2h-2Z",
  check: "M5 12.5l4.5 4.5L19 7.5",
  close: "M6 6l12 12M18 6 6 18",
  users: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6 9c0-3.3 2.7-6 6-6s6 2.7 6 6m1-9a3 3 0 1 0 0-6m2 15c0-2.6-1.4-4.8-3.5-5.6",
  edit: "M4 20h4L19 9l-4-4L4 16Zm9-13 4 4",
  volume: "M4 9h4l5-4v14l-5-4H4Zm12.5-.5a5 5 0 0 1 0 7M18.8 6a8.5 8.5 0 0 1 0 12",
  mute: "M4 9h4l5-4v14l-5-4H4Zm12 0 5 6m0-6-5 6",
  chat: "M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8l-5 4v-4H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z",
  plus: "M12 5v14M5 12h14",
  grid: "M4 4h6v6H4Zm10 0h6v6h-6ZM4 14h6v6H4Zm10 0h6v6h-6Z",
  back: "M15 5l-7 7 7 7",
};
export function Icon({ name, size = 18 }: { name: keyof typeof ICONS | string; size?: number }) {
  return <svg className="party-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[name]} /></svg>;
}
const HOST_MUTED = "房主让你闭麦了，想说话再点麦克风";
const haptic = (_ms = 8) => feelHaptic("tap");
const wechat = /MicroMessenger/i.test(navigator.userAgent);
function PartyAvatar({ member, index, host, me, level = 0, small = false, onTap }: { member: Member; index: number; host: boolean; me: boolean; level?: number; small?: boolean; onTap?: () => void }) {
  return <span role={onTap ? "button" : undefined} tabIndex={onTap ? 0 : undefined} onClick={onTap} onKeyDown={onTap ? e => { if (e.key === "Enter") onTap(); } : undefined} className={`party-avatar-v2${onTap ? " tappable" : ""}${small ? " small" : ""}${me ? " is-me" : ""}${!member.online || member.away ? " offline" : ""}`} style={{ "--avatar-color": avatarColors[index % avatarColors.length], "--voice-level": level } as React.CSSProperties} title={`${index + 1} 号 · ${member.name}${host ? " · 房主" : ""}${member.away ? " · 暂离" : ""}`}><span className="party-avatar-ring"/><span className="party-avatar-wave"/><span className="party-avatar-wave late"/><span className="party-avatar-face">{nameInitial(member.name) || "友"}</span>{!small && <small className="party-avatar-seat">{index + 1}</small>}{host && <b aria-label="房主">♛</b>}</span>;
}

const hasTitle = (game: string) => GAMES.some(g => g.id === (game === "cs" ? "crime-scene" : game));
const nameFor = (game: string) => GAMES.find(g => g.id === (game === "cs" ? "crime-scene" : game))?.title ?? game;
function PartyCover({ game, wide = false, eager = false }: { game: string; wide?: boolean; eager?: boolean }) {
  const g = GAMES.find(item => item.id === (game === "cs" ? "crime-scene" : game));
  const id = g?.id ?? game;
  const versions = typeof __HALL_COVER_V__ === "object" ? __HALL_COVER_V__ : undefined;
  const key = `${id}-${wide ? "wide" : "card"}`;
  const isEager = wide || eager;
  const c = useCoverImage(key, isEager);
  const hasCover = !versions || !!versions[key];
  const src = `/assets/hall/${key}.webp${versions?.[key] ? `?v=${versions[key]}` : ""}`;
  const title = g?.title ?? game;
  const fallback = g?.art ?? <span className="party-cover-fallback"><b>{title}</b></span>;
  return <span className="party-cover" style={{ background: g?.bg ?? "#312b27" }}>
    {!hasCover || c.failed ? <div className="party-cover-art">{fallback}</div> : <>
      {!c.loaded && <span className="party-cover-placeholder" aria-hidden="true"><b>{title}</b></span>}
      <img
        ref={c.ref}
        key={`${key}-${c.stage}`}
        className={`party-cover-img${c.loaded ? " ready" : ""}`}
        src={c.canLoad ? coverSrcAt(src, c.stage) : undefined}
        alt=""
        loading={isEager ? "eager" : "lazy"}
        fetchPriority={isEager ? "high" : undefined}
        decoding="async"
        onLoad={c.onLoad}
        onError={c.onError}
      />
    </>}
  </span>;
}
function PartyGame({ partyCode, entry, children }: { partyCode: string; entry: Enter; children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    const params = new URLSearchParams({ party: partyCode, room: entry.code });
    if (entry.game === "dbd") params.set("online", "1"); else params.set("game", entry.game === "cs" ? "crime-scene" : entry.game);
    history.replaceState(null, "", "/?" + params.toString());
    setReady(true);
  }, [partyCode, entry.game, entry.code, entry.token]);
  // 派对里邀请交给派对栏：把游戏自带的「复制邀请链接」按钮和二维码藏起来，不逐款改游戏
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = frame.current;
    if (!root) return;
    const tidy = () => {
      root.querySelectorAll<HTMLElement>("button,a").forEach(el => {
        if (!el.dataset.partyHide && /邀请链接|复制邀请|复制链接|分享链接|邀请朋友/.test(el.textContent ?? "")) el.dataset.partyHide = "1";
      });
      root.querySelectorAll<HTMLElement>('img[src*="/api/qr"]').forEach(el => { el.dataset.partyHide = "1"; });
    };
    tidy();
    const mo = new MutationObserver(tidy);
    mo.observe(root, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [ready]);
  // 游戏里的「一整屏高」（100dvh 等）统一改成读 --app-h / --app-vh：
  // 在派对里它们等于派对栏下面那块游戏区的高度，游戏就不会比自己的地方高出一截、把自己的顶栏推到派对栏底下。
  useLayoutEffect(() => {
    const root = frame.current;
    if (!root) return;
    const box = root.parentElement ?? root;
    const set = () => {
      const h = box.clientHeight;
      if (h <= 0) return;
      root.style.setProperty("--app-h", h + "px");
      root.style.setProperty("--app-vh", h / 100 + "px");
    };
    set();
    const ro = new ResizeObserver(set);
    ro.observe(box);
    addEventListener("resize", set);
    return () => { ro.disconnect(); removeEventListener("resize", set); };
  }, [ready]);
  return ready ? <div ref={frame} className="party-game-frame">{children}</div> : <p>正在进入游戏…</p>;
}

export function PartyShell({ renderGame }: { renderGame: (game: string, credentials: { code: string; token: string }, host: boolean, pkmLobby?: PkmPartyLobbyControls) => React.ReactNode }) {
  const socket = useMemo(() => io({ transports: ["websocket", "polling"] }), []);
  const joining = useRef(false);
  const joinParty = useRef<() => void>(() => {});
  const pendingReclaim = useRef("");
  /** 同名时本人的选择：接回原座位，或换个名字作为新玩家加入 */
  const joinMode = useRef<"" | "reclaim" | "rename">("");
  const [nameTaken, setNameTaken] = useState("");
  const [reclaimWaiting, setReclaimWaiting] = useState(false);
  const initialCode = new URLSearchParams(location.search).get("party")?.toUpperCase() ?? "";
  const [code, setCode] = useState(initialCode === "NEW" ? "" : initialCode);
  const joinedCode = useRef(initialCode === "NEW" ? "" : initialCode);
  const joinedMemberId = useRef("");
  const entryTimer = useRef<number | null>(null);
  const starting = useRef(false);
  const [startPending, setStartPending] = useState(false);
  const [partyConnected, setPartyConnected] = useState(socket.connected);
  const [token, setToken] = useState(""); const [memberId, setMemberId] = useState("");
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null), [entry, setEntry] = useState<Enter | null>(null);
  const [error, setError] = useState(""), [name, setName] = useState(() => partyName() ?? "");
  const [message, setMessage] = useState(""), [spectating, setSpectating] = useState("");
  const [voiceOpen, setVoiceOpen] = useState(false), [voiceClosing, setVoiceClosing] = useState(false), [volumes, setVolumes] = useState<Record<string, number>>({});
  const [selected, setSelected] = useState<string | null>(null), [addBots, setAddBots] = useState(false);
  const [caSettings, setCaSettings] = useState<CaConfig>(CA_DEFAULT_CONFIG);
  const [caLaunchError, setCaLaunchError] = useState("");
  const [hmSettings, setHmSettings] = useState<HmConfig>(HM_DEFAULT_CONFIG);
  const [hmLaunchError, setHmLaunchError] = useState("");
  const [jxSettings, setJxSettings] = useState<{ topics: JXTopicMode; topicBallot: boolean }>({ topics: "standard", topicBallot: false });
  const [lcRules, setLcRules] = useState({ short: false, blind: false, ownTurn: false });
  const [azValue, setAzValue] = useState<AzSettings>(AZ_DEFAULT), [azLaunchError, setAzLaunchError] = useState("");
  const changeHmSettings = (patch: Partial<HmConfig>) => {
    setHmSettings(current => ({ ...current, ...patch }));
    setHmLaunchError("");
  };
  const [entryGate, setEntryGate] = useState<EntryGate | null>(null);
  const [entryBusy, setEntryBusy] = useState(false);
  const entryChoice = useRef<{ target: string; mode: Snapshot["mode"]; modeVersion?: number; open?: boolean } | null>(null);
  const pendingMic = useRef<MicIntent | null>(null);
  const modeSeen = useRef<RoomMode | null>(null);
  // Live-document consent can restore receive-only after a short disconnect, not after a fresh entry.
  const receiverConsent = useRef<{ code: string; modeVersion: number } | null>(null);
  const [voiceNotice, setVoiceNotice] = useState(false), [voiceOfferHidden, setVoiceOfferHidden] = useState(false);
  const [resumedVoiceOffer, setResumedVoiceOffer] = useState<{ room: string; table: string; modeVersion: number } | null>(null);
  const [peerModes,setPeerModes] = useState<Record<string,"speaking"|"muted"|"listening">>({});

  const discardMic = () => { pendingMic.current?.cancel(); pendingMic.current = null; };
  const approveEntry = (gate: EntryGate, mode: Snapshot["mode"], listen=true, open=false) => {
    if (joining.current || !socket.connected || entryChoice.current) return;
    if (!gate.create && (modeSeen.current?.modeVersion !== gate.modeVersion || modeSeen.current?.mode !== mode)) return;
    entryChoice.current = { target: gate.target, mode, modeVersion: gate.create ? undefined : gate.modeVersion, open };
    // A real click, with no intervening await or socket call (including on iPhone).
    if (mode === "voice") {
      voice.unlockAudio();
      if (!listen) pendingMic.current=requestPartyMic();
    }
    setEntryBusy(true); setError(""); joinParty.current();
  };
  const [clockNow, setClockNow] = useState(Date.now());
  const [emote, setEmote] = useState("");
  const [peopleOpen, setPeopleOpen] = useState(false), [copied, setCopied] = useState(false);
  const [pkmWaitingCode, setPkmWaitingCode] = useState<string | null>(null);
  const [pkmLeaveBusy, setPkmLeaveBusy] = useState(false);
  const pkmLeavePending = useRef(false);
  const pkmLobby = useMemo<PkmPartyLobbyControls>(() => ({
    waitingChanged(waitingCode) {
      setPkmWaitingCode(waitingCode);
      if (waitingCode === null) setPeopleOpen(false);
    },
    openMembers() { setPeopleOpen(true); },
  }), []);
  const [memberMenu, setMemberMenu] = useState<string | null>(null), [kickConfirm, setKickConfirm] = useState<string | null>(null), [qrOpen, setQrOpen] = useState(false);
  const pickerMemory = useRef<PickerMemory>({query:"", filter:"all", scroll:0});
  const [looking, setLooking] = useState<string | null>(null);
  const [briefing, setBriefing] = useState(""), [manualLink, setManualLink] = useState(""), [chatOpen, setChatOpen] = useState(false), [seenChat, setSeenChat] = useState<string | null>(null);
  const chatScroll = useRef<HTMLDivElement>(null);
  const followChat = useRef(true);
  const [cardFor, setCardFor] = useState<string | null>(null);
  const [swapOffer, setSwapOffer] = useState<{ id: string; from: string; deadline: number } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [ekConfirmCode, setEkConfirmCode] = useState("");
  const [arthurConfirmCode, setArthurConfirmCode] = useState("");
  const [arthurEndPending, setArthurEndPending] = useState(false);
  const arthurEndRef = useRef(false);
  const arthurEndDialog = useRef<HTMLDialogElement>(null);
  const [ekNavBusy, setEkNavBusy] = useState(false);
  const ekNavRef = useRef(false);
  const ekConfirmDialog = useRef<HTMLDialogElement>(null);
  const [settingsDraft, setSettingsDraft] = useState({ publicRoom: false, description: "", mode: "voice" as "voice" | "text", modeVersion: 1 });
  const [toast, setToast] = useState(""), [launch, setLaunch] = useState<{ game: string; step: number; x: number; y: number; scale: number } | null>(null);
  const previous = useRef<Snapshot | null>(null);
  const toastTimer = useRef<number | null>(null);
  const voice = usePartyVoice(socket, code, token, snapshot?.members ?? [], snapshot?.mode === "voice" ? snapshot.modeVersion : undefined);
  const chooseVoice = (listen: boolean) => {
    if (snapshot?.mode !== "voice" || snapshot.modeVersion !== modeSeen.current?.modeVersion || !partyConnected || !memberId || voice.status === "connecting") return;
    receiverConsent.current = { code: snapshot.code, modeVersion: snapshot.modeVersion };
    setVoiceOfferHidden(false);
    if (listen) clearPartyCapture();
    if (voice.status === "connected") {
      voice.unlockAudio();
      if (!listen) voice.startMicrophone();
      return;
    }
    voice.leave(); voice.unlockAudio();
    void voice.join(memberId, listen ? null : requestPartyMic());
  };
  const enableMicrophone = () => chooseVoice(false);
  const hangUp = () => { clearPartyCapture(); receiverConsent.current = null; voice.leave(); };
  const offerResume = !!snapshot && canOfferPartyCapture({ code:snapshot.code, memberId, modeVersion:snapshot.modeVersion }) && (voice.listenOnly || voice.status === "off" || voice.status === "failed");
  const unreachableNames = snapshot?.members.filter(m => m.online && voice.unreachable[m.id]).map(m => m.name).join("、");
  const wantsChoice = voice.status === "off" || voice.status === "failed" || offerResume;
  const isolatedDrawing = snapshot?.status.type === "IN_GAME" && snapshot.status.game === "di";
  const ekInGame = snapshot?.status.type === "IN_GAME" && snapshot.status.game === "ek" ? snapshot.status : undefined;
  const ekUnsettled = !!ekInGame && !ekInGame.awards;
  const arthurInGame = snapshot?.status.type === "IN_GAME" &&
    (snapshot.status.game === "avalon" || snapshot.status.game === "quest") ? snapshot.status : undefined;
  const openArthurEndCode = arthurInGame && !arthurInGame.awards ? arthurInGame.code : "";
  const drawingVoiceSheet = useRef<HTMLElement>(null);

  const midGame = snapshot?.status.type === "IN_GAME" && !snapshot.status.awards;
  useEffect(() => { setPlaying(midGame); return () => setPlaying(false); }, [midGame]);

  const voiceMode = snapshot?.mode;
  const dissolve = useRoomDissolve(socket, "party", code, "party:" + code);
  useEffect(() => { if (dissolve.closed) { clearPartyCapture(); voice.leave(); socket.disconnect(); } }, [dissolve.closed, socket, voice.leave]);
  const me = snapshot?.members.find(m => m.id === memberId), host = snapshot?.hostId === memberId;
  const openSettings = () => { if (snapshot && host) { setSettingsDraft({ publicRoom: snapshot.publicRoom, description: snapshot.description, mode: snapshot.mode, modeVersion: snapshot.modeVersion }); setSettingsOpen(true); } };
  useEffect(() => { if (!host) setSettingsOpen(false); }, [host]);
  const onlineCount = snapshot?.members.filter(m => m.online).length ?? 0;
  useEffect(() => { if (!snapshot?.members.some(m => !m.online)) return; const timer = window.setInterval(() => setClockNow(Date.now()), 10_000); return () => clearInterval(timer); }, [snapshot?.members.some(m => !m.online)]);
  const request = async (event: string, data: object) => {
    try { return await socket.timeout(8000).emitWithAck(event, data) as PartyAck; }
    catch { return { ok: false, error: "连接超时，请重试" } as PartyAck; }
  };
  useEffect(() => {
    const onConnect = async () => {
      if (!joinedMemberId.current) setPartyConnected(true);
      if (joining.current) return;
      joining.current = true;
      let retryCreate = false;
      const connection = socket.id;
      try {
      const params = new URLSearchParams(location.search);
      const route = params.get("party")?.toUpperCase() ?? "";
      const stamp = params.get("t") ?? "";
      const created = route === "NEW" ? createdPartyFor(stamp) : null;
      const target = route === "NEW" ? (created && partyToken(created) ? created : "") : route;
      const prior = target ? partyToken(target) : null;
      if (!prior) clearPartyCapture();
      const choice = entryChoice.current;
      let expectedMode: Snapshot["mode"] | undefined, expectedModeVersion: number | undefined;
      if (!prior && !choice && !joinMode.current) {
        // Older direct create links without a picker/stamp remain safe one-click text rooms.
        if (!target && (stamp || new URLSearchParams(location.search).get("choose") === "1")) {
          const query = new URLSearchParams(location.search), want = query.get("want");
          setEntryGate({target:"", create:true, open:query.get("public") === "1", ...(want && hasTitle(want) ? {game:nameFor(want)} : {})}); return;
        }
        if (target) {
          const lookup = await request("party:entry-mode", {code:target});
          if (connection !== socket.id) return;
          if (!lookup.ok || !lookup.mode || lookup.modeVersion === undefined) { setError(lookup.error ?? "暂时查不到这个房间"); return; }
          const seen = modeSeen.current;
          const mode = seen?.code === target && seen.modeVersion > lookup.modeVersion ? seen : {code:target, mode:lookup.mode, modeVersion:lookup.modeVersion};
          modeSeen.current = mode;
          if (mode.mode === "voice" || new URLSearchParams(location.search).has("invite")) { setEntryGate({target,create:false,mode:mode.mode,modeVersion:mode.modeVersion}); return; }
          expectedMode = "text"; expectedModeVersion = mode.modeVersion;
        }
      }
      if (choice && choice.target !== target) { discardMic(); entryChoice.current=null; setEntryGate(null); return; }
      if (choice && target) { expectedMode=choice.mode; expectedModeVersion=choice.modeVersion; }
      const savedName = partyName();
      const displayName = savedName || guestNames[Math.floor(Math.random() * guestNames.length)];
      setName(displayName);
      const result = await request(target ? "party:join" : "party:create", target ? { code: target, token: prior, name: displayName, expectedMode, expectedModeVersion, generatedName: !savedName || joinMode.current === "rename", ...(joinMode.current === "reclaim" ? { reclaim: true } : {}) } : { name: displayName, mode: choice?.mode ?? "text", publicRoom: choice ? !!choice.open : new URLSearchParams(location.search).get("public") === "1", game: new URLSearchParams(location.search).get("want") ?? undefined });
      if (connection !== socket.id) { discardMic(); return; }
      joinMode.current = "";
      if (result.ok && result.modeChanged && result.mode && result.modeVersion !== undefined) {
        discardMic(); entryChoice.current = null;
        const seen = modeSeen.current;
        const mode = seen?.code === target && seen.modeVersion > result.modeVersion ? seen : {code:target,mode:result.mode,modeVersion:result.modeVersion};
        modeSeen.current = mode; setEntryGate({target, create:false, mode:mode.mode,modeVersion:mode.modeVersion,changed:true});
        setError(""); return;
      }
      if (result.ok && result.nameTaken) {
        discardMic();
        setNameTaken(result.nameTaken);
        setError("");
        return;
      }
      setNameTaken("");
      if (result.ok && result.pending) {
        discardMic(); pendingReclaim.current = target;
        setReclaimWaiting(true);
        setError("");
        return;
      }
      if (!result.ok && route === "NEW" && target) { discardMic(); entryChoice.current=null; forgetPartyToken(target); retryCreate = true; return; }
      if (!result.ok || !result.code || !result.token || !result.memberId || !result.snapshot) { discardMic(); entryChoice.current=null; setError(result.error ?? "无法进入房间"); return; }
      savePartyToken(result.code, result.token);
      if (route === "NEW" && !target) rememberCreatedParty(stamp, result.code);
      const joinedName = result.snapshot.members.find(m => m.id === result.memberId)?.name ?? displayName;
      savePartyName(joinedName);
      const firstJoinInDocument = !joinedMemberId.current;
      joinedCode.current = result.code;
      joinedMemberId.current = result.memberId;
      const seen = modeSeen.current;
      const next = seen?.code === result.code && seen.modeVersion > result.snapshot.modeVersion ? { ...result.snapshot, mode:seen.mode, modeVersion:seen.modeVersion } : result.snapshot;
      // 仅缩短从已认证的同一子桌链接回座时的提示，不替玩家选语音。
      if (firstJoinInDocument && route !== "NEW" && !params.has("invite") && !choice && prior === result.token &&
          !seen && next.mode === "voice" && next.status.type === "IN_GAME" && result.enter &&
          params.get("room")?.toUpperCase() === result.enter.code.toUpperCase()) {
        setResumedVoiceOffer({ room: next.code, table: result.enter.code, modeVersion: next.modeVersion });
      }
      if (next.mode === "text" || (seen?.code === next.code && seen.modeVersion !== next.modeVersion)) clearPartyCapture();
      if (choice?.mode === "voice" && entryChoice.current === choice && next.mode === "voice" && (!target || choice.modeVersion === next.modeVersion)) receiverConsent.current = {code:result.code, modeVersion:next.modeVersion};
      else discardMic();
      if (receiverConsent.current?.code !== next.code || receiverConsent.current.modeVersion !== next.modeVersion || next.mode !== "voice") receiverConsent.current = null;
      modeSeen.current = {code:next.code, mode:next.mode, modeVersion:next.modeVersion};
      previous.current = next;
      setCode(result.code); setToken(result.token); setMemberId(result.memberId); setSnapshot(next); setName(joinedName); setPartyConnected(true);
      entryChoice.current=null; setEntryGate(null);
      const ekPaused = result.snapshot.status.type === "IN_GAME" && result.snapshot.status.game === "ek" &&
        result.snapshot.members.some(m => m.id === result.memberId && m.away);
      setEntry(ekPaused ? null : result.enter ?? null);
      setSpectating(ekPaused ? "你已暂离，座位与对局进度已保留" : result.snapshot.status.type === "IN_GAME" && !result.enter ? "本局进行中，下一局一起玩" : "");
      setError("");
      if (ekPaused || !result.enter) history.replaceState(null, "", "/?party=" + result.code);
      } finally { joining.current = false; setEntryBusy(false); if (retryCreate || (socket.connected && connection !== socket.id)) void onConnect(); }
    };
    joinParty.current = () => void onConnect();
    const onReclaim = (result: { game: string; code: string; token?: string; error?: string }) => {
      if (result.game !== "party" || result.code !== pendingReclaim.current) return;
      pendingReclaim.current = "";
      setReclaimWaiting(false);
      if (!result.token) { setError(result.error ?? "房主未同意"); return; }
      savePartyToken(result.code, result.token);
      void onConnect();
    };
    const onMode = (mode: RoomMode) => {
      if (mode.code !== joinedCode.current) return;
      const seen = modeSeen.current;
      if (seen?.code === mode.code && seen.modeVersion >= mode.modeVersion) return;
      modeSeen.current = mode;
      discardMic(); clearPartyCapture(); receiverConsent.current = null; entryChoice.current = null;
      voice.leave(); setVoiceOpen(false); setVoiceClosing(false); setPeerModes({}); setVoiceOfferHidden(false);
      if (!joinedMemberId.current) { setEntryGate({ target:mode.code, create:false, mode:mode.mode, modeVersion:mode.modeVersion, changed:true }); return; }
      if (previous.current?.code === mode.code) {
        previous.current = { ...previous.current, mode:mode.mode, modeVersion:mode.modeVersion };
        setSnapshot(previous.current);
      }
      setVoiceNotice(mode.mode === "voice");
      if (mode.mode === "text") {
        setToast("房主切换到文字房，语音已结束");
        if (toastTimer.current) clearTimeout(toastTimer.current);
        toastTimer.current = window.setTimeout(() => setToast(""), 3200);
      }
    };
    const onUpdate = (next: Snapshot) => {
      if (next.code !== joinedCode.current || (previous.current?.code === next.code && next.version < previous.current.version)) return false;
      const seen = modeSeen.current;
      if (seen?.code === next.code && next.modeVersion < seen.modeVersion) return false;
      if (seen?.code !== next.code || next.modeVersion > seen.modeVersion) onMode(next);
      const prev = previous.current;
      if (prev?.code === next.code) {
        const arrived = next.members.find(m => !prev.members.some(p => p.id === m.id));
        const departed = prev.members.find(m => !next.members.some(p => p.id === m.id));
        const message = arrived ? `${arrived.name} 加入房间` : departed ? `${departed.name} 离开房间` : prev.hostId !== next.hostId ? `${next.members.find(m => m.id === next.hostId)?.name ?? "朋友"} 成为房主` : prev.status.type === "IN_GAME" && next.status.type === "LOBBY" ? "回到房间，继续选下一局" : prev.publicRoom !== next.publicRoom || prev.mode !== next.mode || prev.description !== next.description ? "房主更新了房间信息" : "";
        if (arrived) feelHaptic("success");
        if (message) { setToast(message); if (toastTimer.current) clearTimeout(toastTimer.current); toastTimer.current = window.setTimeout(() => setToast(""), 3200); }
      }
      previous.current = next;
      setSnapshot(next); if (next.status.type === "LOBBY") { if (entryTimer.current) clearTimeout(entryTimer.current); setEntry(null); setLaunch(null); if (prev?.status.type === "IN_GAME") { setSelected(null); setLooking(null); } setSpectating(""); history.replaceState(null, "", "/?party=" + next.code); }
      else if (next.status.game === "ek" && next.members.some(m => m.id === joinedMemberId.current && m.away)) {
        if (entryTimer.current) clearTimeout(entryTimer.current);
        setEntry(null);
        setSpectating("你已暂离，座位与对局进度已保留");
        history.replaceState(null, "", "/?party=" + next.code);
      }
      return true;
    };
    const onPatch = (patch: Partial<Snapshot>) => { const current = previous.current; if (current) onUpdate({ ...current, ...patch }); };
    const onMember = (change: { action: "upsert" | "remove"; id?: string; index?: number; member?: Member }) => { const current = previous.current; if (!current) return; const members = [...current.members]; if (change.action === "remove") { const index = members.findIndex(m => m.id === change.id); if (index >= 0) members.splice(index, 1); } else if (change.member) { const index = members.findIndex(m => m.id === change.member!.id); if (index >= 0) members[index] = change.member; else members.splice(change.index ?? members.length, 0, change.member); } members.sort((a, b) => a.seat - b.seat); onUpdate({ ...current, members }); };
    const onLooking = (value: { game: string | null }) => setLooking(value.game);
    const onLaunch = (value: { game: string }) => { const card = document.querySelector(`[data-game="${value.game}"] .party-cover`)?.getBoundingClientRect(); const targetY = innerHeight / 2 - 100; setLaunch({ game: value.game, step: 1, x: card ? card.left + card.width / 2 - innerWidth / 2 : 0, y: card ? card.top + card.height / 2 - targetY : 100, scale: card ? Math.min(1, card.width / Math.min(350, innerWidth - 36)) : .7 }); setTimeout(() => setLaunch(current => current?.game === value.game ? { ...current, step: 0 } : current), 900); };
    const onEnter = (value: Enter) => {
      setSelected(value.game);
      // 选桌前的成员面板是大厅浮层，不应盖住下一桌入门或准备按钮。
      setPeopleOpen(false);
      setMemberMenu(null);
      if (entryTimer.current) clearTimeout(entryTimer.current);
      entryTimer.current = window.setTimeout(() => { setEntry(value); setSpectating(""); setLaunch(null); }, 1150);
    };
    const onSpectate = (value: { message: string }) => { setSpectating(value.message); setEntry(null); if (entryTimer.current) clearTimeout(entryTimer.current); entryTimer.current = window.setTimeout(() => setLaunch(null), 1150); };
    const onKicked = () => { clearPartyCapture(); receiverConsent.current = null; voice.leave(); forgetPartyToken(joinedCode.current); if (entryTimer.current) clearTimeout(entryTimer.current); socket.disconnect(); setError("你已被房主移出房间"); setSnapshot(null); setEntry(null); setLaunch(null); };
    const onReplaced = () => { clearPartyCapture(); receiverConsent.current = null; voice.leave(); if (entryTimer.current) clearTimeout(entryTimer.current); socket.disconnect(); setError("此房间身份已在另一处打开"); setSnapshot(null); setEntry(null); setLaunch(null); };
    const onReclaimReplaced = (result: { game: string; code: string }) => {
      if (result.game !== "party" || result.code !== joinedCode.current) return;
      forgetPartyToken(result.code);
      onReplaced();
      setError("座位已在其他设备登录");
    };
    const onDisconnect = () => { setEntryGate(null); setPeerModes({}); discardMic(); entryChoice.current=null; voice.leave(); setPartyConnected(false); pendingReclaim.current = ""; setReclaimWaiting(false); };
    const onEmote = (value: { memberId: string; emoji: string }) => { setEmote(value.emoji); setTimeout(() => setEmote(""), 2200); };
    const onSwapOffer = (value: { id: string; from: string; deadline: number }) => setSwapOffer(value);
    const onSwapResult = (value: { id: string; ok: boolean; error?: string }) => { setSwapOffer(current => current?.id === value.id ? null : current); if (!value.ok) setError(value.error ?? "换座失败"); else { setToast("已经换到新座位"); if (toastTimer.current) clearTimeout(toastTimer.current); toastTimer.current = window.setTimeout(() => setToast(""), 3200); } };
    const onEntryClosed = (e:{code:string}) => { if (joinedMemberId.current || e.code!==joinedCode.current) return; discardMic(); entryChoice.current=null; setEntryGate(null); setError("这个房间已经解散。"); };
    socket.on("party:entry-closed",onEntryClosed); socket.on("party:mode", onMode);
    socket.on("connect", onConnect); socket.on("disconnect", onDisconnect); socket.on("party:update", onUpdate); socket.on("party:patch", onPatch); socket.on("party:member", onMember); socket.on("party:looking", onLooking); socket.on("party:launch", onLaunch); socket.on("party:enter", onEnter); socket.on("party:spectate", onSpectate); socket.on("party:kicked", onKicked); socket.on("party:replaced", onReplaced); socket.on("party:emote", onEmote);
    socket.on("seat:reclaim-result", onReclaim);
    socket.on("seat:reclaim-replaced", onReclaimReplaced);
    socket.on("party:swap-offer", onSwapOffer);
    socket.on("party:swap-result", onSwapResult);
    const stopGuard = roomSyncGuard(socket, "party", () => joinedCode.current, () => previous.current?.version, async () => {
      const roomCode = joinedCode.current;
      const credential = roomCode ? partyToken(roomCode) : null;
      if (!roomCode || !credential) return;
      const result = await request("party:sync", { code: roomCode, token: credential });
      if (!result.ok || !result.snapshot) { setError(result.error ?? "房间同步失败"); return; }
      if (!onUpdate(result.snapshot)) return;
      if (result.snapshot.status.type === "IN_GAME") {
        if (result.enter) setEntry(result.enter);
        else { setEntry(null); setSpectating(result.snapshot.members.find(m => m.id === joinedMemberId.current)?.away ? "你已暂离，座位与对局进度已保留" : "本局进行中，下一局一起玩"); }
      }
    }, partyToken);
    if (socket.connected) void onConnect();
    return () => { stopGuard(); socket.off("party:entry-closed",onEntryClosed); socket.off("party:mode", onMode); socket.off("seat:reclaim-result", onReclaim); socket.off("seat:reclaim-replaced", onReclaimReplaced); socket.off("party:swap-offer", onSwapOffer); socket.off("party:swap-result", onSwapResult); socket.off("connect", onConnect); socket.off("disconnect", onDisconnect); socket.off("party:update", onUpdate); socket.off("party:patch", onPatch); socket.off("party:member", onMember); socket.off("party:looking", onLooking); socket.off("party:launch", onLaunch); socket.off("party:enter", onEnter); socket.off("party:spectate", onSpectate); socket.off("party:kicked", onKicked); socket.off("party:replaced", onReplaced); socket.off("party:emote", onEmote); if (toastTimer.current) clearTimeout(toastTimer.current); if (entryTimer.current) clearTimeout(entryTimer.current); };
  }, [socket]);
  useEffect(() => {
    if (!voice.hostMutes) return;
    setToast(HOST_MUTED);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 5000);
  }, [voice.hostMutes]);
  // 自己重新开麦了，闭麦提示就不用再留着
  useEffect(() => { if (!voice.muted) setToast(text => text === HOST_MUTED ? "" : text); }, [voice.muted]);
  useEffect(() => {
    if (!memberId || !token || !code || !voiceMode) return;
    if (voiceMode !== "voice") { discardMic(); voice.leave(); setVoiceOpen(false); return; }
    if (!partyConnected || receiverConsent.current?.code !== code || receiverConsent.current.modeVersion !== snapshot?.modeVersion) return;
    const prepared = pendingMic.current; pendingMic.current = null;
    void voice.join(memberId, prepared);
  }, [code, memberId, token, partyConnected, voiceMode, snapshot?.modeVersion, voice.join, voice.leave]);
  useEffect(() => {
    if (voiceMode !== "voice" || !code || !token || !partyConnected || !snapshot) { setPeerModes({}); return; }
    const modeVersion = snapshot.modeVersion;
    let live=true, changed=false;
    const receive = (e:{ code:string; modeVersion:number; states:typeof peerModes }) => { if(live && e.code===code && e.modeVersion===modeVersion && modeSeen.current?.modeVersion===modeVersion){ changed=true;setPeerModes(e.states); } };
    socket.on("party:voice-presence",receive);
    void socket.timeout(8000).emitWithAck("party:voice-presences",{code,token,modeVersion}).then(e=>{if(live&&!changed&&e.ok&&e.modeVersion===modeVersion&&modeSeen.current?.modeVersion===modeVersion)setPeerModes(e.states);}).catch(()=>{});
    return ()=>{live=false;socket.off("party:voice-presence",receive);};
  }, [voiceMode,code,token,partyConnected,snapshot?.modeVersion,socket]);
  useEffect(() => {
    if (voiceMode==="voice" && (voice.status==="connected" || voice.status==="connecting") && partyConnected)
      socket.emit("voice:presence",{modeVersion:snapshot?.modeVersion,state:voice.listenOnly ? "listening" : voice.muted ? "muted" : "speaking"});
  }, [voiceMode,voice.status,voice.listenOnly,voice.muted,partyConnected,snapshot?.modeVersion,socket]);
  // 游戏里的角色跟着说话声动：音量按昵称交给游戏，闭麦或没开语音时清零
  useEffect(() => {
    publishVoiceLevels(voiceMode === "voice" && voice.status === "connected" ? Object.fromEntries((snapshot?.members ?? []).map(m => [m.name, m.id === memberId ? voice.muted ? 0 : voice.localLevel : voice.levels[m.id] ?? 0])) : {});
  }, [voiceMode, voice.status, voice.levels, voice.localLevel, voice.muted, snapshot?.members, memberId]);
  useEffect(() => () => publishVoiceLevels({}), []);
  useEffect(() => { if (isolatedDrawing) { setVoiceOpen(false); setChatOpen(false); } }, [isolatedDrawing]);
  useLayoutEffect(() => {
    if (!isolatedDrawing || !voiceOpen || !drawingVoiceSheet.current) return;
    const sheet=drawingVoiceSheet.current, previous=document.activeElement;
    sheet.focus({preventScroll:true});
    return () => { if (previous instanceof HTMLElement && !sheet.contains(previous) && previous.isConnected) previous.focus({preventScroll:true}); };
  }, [isolatedDrawing,voiceOpen]);
  useEffect(() => {
    const hide = () => { discardMic(); voice.leave(); };
    const show = (event: PageTransitionEvent) => {
      if (event.persisted && voiceMode === "voice" && memberId && socket.connected && receiverConsent.current?.code === code && receiverConsent.current.modeVersion === modeSeen.current?.modeVersion) void voice.join(memberId, null);
    };
    window.addEventListener("pagehide", hide); window.addEventListener("pageshow", show);
    return () => { window.removeEventListener("pagehide", hide); window.removeEventListener("pageshow", show); };
  }, [socket, voiceMode, code, memberId, voice.join, voice.leave]);
  useEffect(() => () => { discardMic(); voice.leave(); socket.disconnect(); }, [socket]);
  const back = async () => {
    if (host && openArthurEndCode) { setError(""); setArthurConfirmCode(openArthurEndCode); return; }
    const answer = await request("party:back", { code, token });
    if (!answer.ok) setError(answer.error ?? "暂时不能回房间");
  };
  const confirmArthurEnd = async () => {
    if (!host || !arthurConfirmCode || arthurConfirmCode !== openArthurEndCode || arthurEndRef.current) return;
    arthurEndRef.current = true; setArthurEndPending(true);
    try {
      const result = await request("party:back", { code, token, endArthurCode: arthurConfirmCode });
      if (!result.ok) { setError(result.error ?? "暂时无法结束本桌"); return; }
      setError(""); setArthurConfirmCode(""); setPeopleOpen(false);
    } finally { arthurEndRef.current = false; setArthurEndPending(false); }
  };
  useLayoutEffect(() => {
    const dlg = arthurEndDialog.current;
    if (!host || !arthurConfirmCode || arthurConfirmCode !== openArthurEndCode || !dlg) return;
    const priorFocus = document.activeElement;
    if (!dlg.open) dlg.showModal();
    return () => {
      if (dlg.open) dlg.close();
      if (priorFocus instanceof HTMLElement && priorFocus.isConnected) priorFocus.focus({preventScroll:true});
    };
  }, [host, arthurConfirmCode, openArthurEndCode]);
  useEffect(() => {
    if (arthurConfirmCode && (!host || arthurConfirmCode !== openArthurEndCode)) setArthurConfirmCode("");
  }, [arthurConfirmCode, openArthurEndCode, host]);
  const ekNavigation = async (job: () => Promise<void>) => {
    if (ekNavRef.current || !partyConnected) return;
    ekNavRef.current = true; setEkNavBusy(true);
    try { await job(); }
    finally { ekNavRef.current = false; setEkNavBusy(false); }
  };
  const pause = async () => {
    const gameCode = entry?.game === "ek" ? entry.code : undefined;
    const run = async () => {
      const answer = await request("party:pause", { code, token, ...(gameCode ? { gameCode } : {}) });
      if (!answer.ok) { setError(answer.error ?? "暂离失败"); return; }
      if (gameCode) {
        const now = previous.current?.status;
        if (now?.type !== "IN_GAME" || now.code !== gameCode) return;
        history.replaceState(null, "", "/?party=" + code);
        setError("");
      }
      setEntry(null); setSpectating("你已暂离，座位与对局进度已保留");
    };
    await (gameCode ? ekNavigation(run) : run());
  };
  const resume = async () => {
    const gameCode = ekInGame?.code;
    const run = async () => {
      const answer = await request("party:resume", { code, token, ...(gameCode ? { gameCode } : {}) });
      if (!answer.ok || !answer.enter) { setError(answer.error ?? "无法回到原座位"); return; }
      if (gameCode) {
        const now = previous.current?.status;
        if (now?.type !== "IN_GAME" || now.game !== "ek" || now.code !== gameCode || answer.enter.code !== gameCode) return;
        setError("");
      }
      setEntry(answer.enter); setSpectating("");
    };
    await (gameCode ? ekNavigation(run) : run());
  };
  const confirmEkEnd = async () => {
    if (!host || !ekConfirmCode || ekInGame?.code !== ekConfirmCode) return;
    const gameCode = ekConfirmCode;
    await ekNavigation(async () => {
      const result = await request("party:back", { code, token, endEkCode: gameCode });
      if (!result.ok) { setError(result.error ?? "尚未确认结束，先核对房间状态"); return; }
      setEkConfirmCode(""); setPeopleOpen(false); setError("");
    });
  };
  useLayoutEffect(() => {
    const dialog = ekConfirmDialog.current;
    if (!ekConfirmCode || !host || ekInGame?.code !== ekConfirmCode || !dialog) return;
    const previousFocus = document.activeElement;
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [ekConfirmCode, ekInGame?.code, host]);
  useEffect(() => { if (ekConfirmCode && (ekInGame?.code !== ekConfirmCode || !host)) setEkConfirmCode(""); }, [ekConfirmCode, ekInGame?.code, host]);
  const moveSeat = async (seat: number) => { const answer = await request("party:seat-move", { code, token, seat }); if (!answer.ok) setError(answer.error ?? "换座失败"); };
  const askSwap = async (memberId: string) => { const answer = await request("party:swap-request", { code, token, memberId }); if (!answer.ok) setError(answer.error ?? "无法发起换座"); else setToast("已向对方发出换座请求，30 秒内有效"); };
  const decideSwap = async (allow: boolean) => { if (!swapOffer) return; const answer = await request("party:swap-decide", { code, token, id: swapOffer.id, allow }); if (!answer.ok) setError(answer.error ?? "换座请求已失效"); setSwapOffer(null); };
  const replaying = useRef(false);
  const again = async () => {
    if (replaying.current || !host) return;
    replaying.current = true;
    try {
      const result = await request("party:again", { code, token });
      if (!result.ok) setError(result.error ?? "开局失败");
    } finally { replaying.current = false; }
  };
  const captureReturn = (event: React.MouseEvent) => {
    if (!entry) return;
    const target = (event.target as HTMLElement).closest("a,button"); if (!target) return;
    if ((entry.game === "ma" && target.hasAttribute("data-ma-party-replay")) ||
        (entry.game === "rr" && target.hasAttribute("data-rr-party-replay")) ||
        (entry.game === "tc" && target.hasAttribute("data-tc-party-replay")) ||
        (entry.game === "pkm" && target.hasAttribute("data-pkm-party-replay"))) {
      event.preventDefault(); event.stopPropagation(); void again();
      return;
    }
    const href = target instanceof HTMLAnchorElement ? target.getAttribute("href") : null;
    const label = target.textContent?.trim() ?? "";
    if (href === "/" || /^(返回|回|离开|‹|←).*(大厅|首页|游戏|房间)|^离开$/.test(label)) {
      event.preventDefault(); event.stopPropagation(); void (snapshot?.status.type === "IN_GAME" && !snapshot.status.awards ? pause() : back());
    }
  };
  const start = async (game: GameInfo) => {
    if (starting.current) return;
    starting.current = true; setStartPending(true);
    let bots = addBots ? Math.max(0, game.min - onlineCount) : 0;
    if (game.game === "dbd") bots = onlineCount === 1 && addBots ? 4 : 0;
    const ca = game.game === "ca", hm = game.game === "hm", az = game.game === "az";
    if (ca) setCaLaunchError("");
    if (hm) setHmLaunchError("");
    if (az) setAzLaunchError("");
    const settings = ca ? caSettings : hm ? hmSettings : az ? azValue : game.game === "lc" ? lcRules : game.game === "jx" ? jxSettings : undefined;
    try { const answer = await request("party:start", { code, token, game: game.game, addBots: bots, ...(settings ? { settings } : {}) });
      if (!answer.ok) {
        const failed = answer.error ?? "不能开始这款游戏";
        if (ca) setCaLaunchError(failed); else if (hm) setHmLaunchError(failed); else if (az) setAzLaunchError(failed); else setError(failed);
      }
      else { setSelected(game.game); setError(""); }
    } finally { starting.current = false; setStartPending(false); }
  };
  const sendChat = async () => { if (!message.trim()) return; const answer = await request("party:chat", { code, token, text: message }); if (answer.ok) setMessage(""); else setError(answer.error ?? "发送失败"); };
  const rename = async () => { const clean = name.trim(); if (!clean) { setError("请填写昵称"); return; } if (snapshot?.members.some(m => m.id !== memberId && m.name === clean)) { setError("这个名字已经有人用了，换一个吧"); return; } const answer = await request("party:rename", { code, token, name }); if (answer.ok) savePartyName(name); else setError(answer.error ?? "改名失败"); };
  const saveSettings = async () => { const answer = await request("party:settings", { code, token, ...settingsDraft }); if (answer.ok) { setSettingsOpen(false); setError(""); } else setError(answer.error ?? "保存房间信息失败"); };
  const copyText = async (text: string) => {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* 微信等环境可能禁止 */ }
    try { const t = document.createElement("textarea"); t.value = text; t.setAttribute("readonly", ""); t.style.cssText = "position:fixed;opacity:0;top:0"; document.body.appendChild(t); t.select(); t.setSelectionRange(0, text.length); const ok = document.execCommand("copy"); t.remove(); return ok; } catch { return false; }
  };
  const inviteLink=location.origin+"/?party="+code+"&invite=1";
  const copy = () => { const link = inviteLink; void copyText(link).then(ok => { if (ok) { setCopied(true); setTimeout(() => setCopied(false), 2400); } else setManualLink(link); }); };
  const copyCode = () => void copyText(code).then(ok => { if (ok) { setCopied(true); setTimeout(() => setCopied(false), 2400); } else setManualLink(code); });
  const closeVoice = () => { if (voiceClosing) return; setVoiceClosing(true); window.setTimeout(() => { setVoiceOpen(false); setVoiceClosing(false); }, 220); };
  const selectGame = (game: GameInfo) => {
    if (game.game === "ca") { setCaSettings(CA_DEFAULT_CONFIG); setCaLaunchError(""); }
    if (game.game === "jx") setJxSettings({ topics: "standard", topicBallot: false });
    if (game.game === "lc") setLcRules({ short: false, blind: false, ownTurn: false });
    if (game.game === "az") { setAzValue(AZ_DEFAULT); setAzLaunchError(""); }
    if (game.game === "hm") { setHmSettings(HM_DEFAULT_CONFIG); setHmLaunchError(""); }
    setSelected(game.game); setAddBots(canFillWithBots(game,onlineCount)); void request("party:looking", { code, token, game: game.game });
  };
  const closeGame = () => { setSelected(null); void request("party:looking", { code, token, game: null }); };
  const cancelLaunch = () => {
    if (ekUnsettled && ekInGame) { setEkConfirmCode(ekInGame.code); return; }
    void back(); setLaunch(null);
  };
  const finishLeave = () => { clearPartyCapture(); receiverConsent.current = null; voice.leave(); forgetPartyToken(code); location.assign("/"); };
  const leave = async () => { const answer = await request("party:leave", { code, token }); if (!answer.ok) { setError(answer.error ?? "离开失败"); return; } finishLeave(); };
  const transfer = async (id: string) => { const answer = await request("party:transfer-host", { code, token, memberId: id }); if (!answer.ok) setError(answer.error ?? "转让失败"); };
  const gameMode = snapshot?.status.type === "IN_GAME";
  const pkmWaiting = !!pkmWaitingCode && entry?.game === "pkm" && entry.code === pkmWaitingCode &&
    snapshot?.status.type === "IN_GAME" && snapshot.status.game === "pkm" && snapshot.status.code === pkmWaitingCode && !snapshot.status.awards;
  const leavePkmWaiting = async () => {
    if (!pkmWaiting || !partyConnected || pkmLeavePending.current) return;
    pkmLeavePending.current = true; setPkmLeaveBusy(true); setError("");
    try {
      const answer = await request("party:leave", { code, token, pkmWaitingCode });
      if (!answer.ok) { setError(answer.error ?? "没有离开房间，请重试"); return; }
      finishLeave();
    } finally { pkmLeavePending.current = false; setPkmLeaveBusy(false); }
  };
  useRoomErrorToast(error);
  const briefStatus = snapshot?.status.type === "IN_GAME" ? snapshot.status : undefined;
  const readers = snapshot?.members.filter(m => m.online && briefStatus?.seatMemberIds?.includes(m.id)) ?? [];
  // Cascadia teaches in its own playing view; the lobby never blocks on a reading check.
  const sharedBriefing = !!entry && entry.game !== "ca";
  const reading = readers.filter(m => !briefStatus?.briefed?.includes(m.id)).length;
  useEffect(() => {
    if (!entry) return;
    const sameResumedTable = resumedVoiceOffer?.room === snapshot?.code && resumedVoiceOffer?.table === entry.code;
    const readThisTable = briefStatus?.code === entry.code && briefStatus.briefed?.includes(memberId);
    // 已被服务器记为读过的同一语音桌，回原座时不用再次占一行。
    const alreadyRead = (entry.game === "ek" || sameResumedTable) && readThisTable;
    setBriefing(!sharedBriefing || alreadyRead ? "" : entry.game + entry.code);
  }, [entry?.game, entry?.code]);
  const latestChatId = snapshot?.chat.at(-1)?.id ?? null;
  const lastSeenIndex = snapshot?.chat.findIndex(c => c.id === seenChat) ?? -1;
  const unread = chatOpen ? 0 : Math.max(0, (snapshot?.chat.length ?? 0) - lastSeenIndex - 1);
  const openChat = () => { followChat.current = true; setChatOpen(true); setSeenChat(latestChatId); };
  useEffect(() => { if (chatOpen) setSeenChat(latestChatId); }, [chatOpen, latestChatId]);
  useLayoutEffect(() => {
    const panel = chatScroll.current;
    if (chatOpen && panel && followChat.current) panel.scrollTop = panel.scrollHeight;
  }, [chatOpen, latestChatId]);
  const selectedInfo = snapshot?.games.find(g => g.game === selected);
  const recruit = snapshot?.recruitGame ? snapshot.games.find(g => g.game === snapshot.recruitGame) : undefined;
  const selectedHall = GAMES.find(g => g.id === (selected === "cs" ? "crime-scene" : selected));
  const caSelected = selectedInfo?.game === "ca";
  const hmSelected = selectedInfo?.game === "hm", azSelected = selectedInfo?.game === "az";
  const caExpansionReady = caSelected && selectedInfo.max >= CA_EXPANSION_MAX;
  const selectedSeats = caSelected ? caSeatsFor(caSettings) : azSelected ? azMax(azValue) : selectedInfo?.max;
  const caBoarding = Math.min(onlineCount, caSeatsFor(caSettings));
  const caStandby = onlineCount - caBoarding;
  const compactVoiceOffer = !voiceNotice && gameMode && !!entry && !!snapshot && !!resumedVoiceOffer &&
    resumedVoiceOffer.room === snapshot.code && resumedVoiceOffer.modeVersion === snapshot.modeVersion &&
    resumedVoiceOffer.table === entry.code;
  const voiceChoiceHeading = offerResume ? "麦克风没有自动开启" : voiceNotice ? "房主开启了语音" : "房间语音由你选择";
  const voiceChoiceHint = "正在用微信语音的话，请闭麦加入。";
  const voiceChoiceButtons = <PartyVoiceChoices disabled={!partyConnected || voice.micPending} restore={offerResume} choose={chooseVoice} />;
  const voiceChoiceSkip = <button type="button" className="party-voice-skip" onClick={() => setVoiceOfferHidden(true)}>暂不加入</button>;
  if (dissolve.closed) return <main className="party-shell"><section className="party-loading"><p role="status">房间已解散</p><a href="/">返回大厅</a></section></main>;
  return <div className={"party-shell" + (gameMode ? " in-game" : "") + (pkmWaiting ? " party-pkm-waiting" : "") + (isolatedDrawing && host ? " party-di-voice-host" : "")} onPointerDown={e => {
    const target = e.target as Element;
    if (target.closest(".party-arthur-comic-score")) return;
    if (target.closest(".party-start-button,.party-mute-main,.party-invite button:first-child,.party-back-mini,.party-card-rename button,.party-launch-cancel")) haptic();
  }}>
    <SeatReclaimDialog socket={socket} game="party" code={code} />
    {snapshot && <header className={"party-bar" + (gameMode ? " compact" : "")}>
      {gameMode ? <button className="party-code-button" onClick={copyCode} disabled={!code} title="复制房间号">{code || "连接中"}<small>{copied ? "已复制" : "点按复制"}</small></button> : <a className="party-home" href="/" onClick={e => { e.preventDefault(); clearPartyCapture(); location.assign("/"); }}><span>再来一局</span><small>房间</small></a>}
      <div className="party-bar-right">
        <button className="party-people-toggle" onClick={() => setPeopleOpen(v => !v)} aria-expanded={peopleOpen} aria-label={`成员 ${onlineCount}/${snapshot?.members.length ?? 0}`}>{pkmWaiting ? <><span>成员</span><span className="party-count" key={onlineCount}>{onlineCount}</span></> :
          <><span className="party-avatar-stack">{snapshot?.members.filter(m => m.online).slice(0, 3).map(m => <PartyAvatar key={m.id} member={m} index={snapshot.members.indexOf(m)} host={m.id === snapshot.hostId} me={m.id === memberId} level={m.id === memberId ? voice.localLevel : voice.levels[m.id]} small />)}</span><span className="party-count" key={onlineCount}>{onlineCount}</span><span>人</span></>}</button>
        {voiceMode === "voice" && <button className="party-voice-trigger" aria-label="语音控制" onClick={() => { if (voice.audioLocked && voice.status !== "off") voice.unlockAudio(); setVoiceOpen(true); }}><Icon name={voice.muted || voice.listenOnly || voice.status === "off" ? "micOff" : "mic"} size={17}/>语音</button>}
        {gameMode && !isolatedDrawing && <button className="party-bar-chat" aria-label="房间聊天" onClick={openChat}><Icon name="chat" size={18}/>{unread > 0 && <small>{unread > 9 ? "9+" : unread}</small>}</button>}
        {host && gameMode && <button type="button" className="party-compact-settings" aria-label="房间设置" aria-expanded={settingsOpen} onClick={openSettings}><Icon name="settings" size={18} /></button>}
        {host && gameMode && sharedBriefing && reading > 0 && <small role="status">还有 {reading} 人在看规则</small>}
        {ekUnsettled && host && entry && (
          <button className="party-ek-table-menu" type="button" aria-label="管理本桌"
            data-testid="ek-party-manage" aria-expanded={peopleOpen}
            onClick={() => setPeopleOpen(v => !v)}>本桌</button>
        )}
        {gameMode && entry && (ekUnsettled
          ? <button className="party-back-mini" data-testid="ek-party-pause" aria-label="暂离保座" disabled={ekNavBusy || !partyConnected} onClick={() => void pause()}><Icon name="back" size={15} />暂离</button>
          : <button className="party-back-mini" type="button" disabled={pkmWaiting && (!host || !partyConnected || pkmLeaveBusy)}
              aria-describedby={pkmWaiting && !host ? "pkm-guest-back-reason" : undefined}
              title={pkmWaiting && !host ? pkmGuestBackReason : undefined} onClick={back}><Icon name="back" size={15} />房间</button>)}
        {pkmWaiting && !host && <span id="pkm-guest-back-reason" hidden>{pkmGuestBackReason}</span>}
      </div>
      {peopleOpen && <section className="party-people" aria-label="房间成员"><div className="party-people-heading"><strong>房间成员</strong><button onClick={() => setPeopleOpen(false)} aria-label="关闭成员列表" className="party-close"><Icon name="close" size={16} /></button></div>{snapshot?.members.map((m, i) => <div className={`party-person${memberMenu === m.id ? " menu-open" : ""}`} key={m.id}><PartyAvatar member={m} index={i} host={m.id === snapshot.hostId} me={m.id === memberId} level={m.id === memberId ? voice.localLevel : voice.levels[m.id]} /><div><b>{m.name}{m.id === memberId ? " · 我" : ""}</b><small>{!m.online ? m.offlineAt && clockNow - m.offlineAt > 60_000 ? "已离开" : "重连中" : voiceMode !== "voice" ? "在线" : ({speaking:"开麦",muted:"闭麦",listening:"只听"} as const)[peerModes[m.id]] ?? "在线 · 未进语音"}{m.id === snapshot.hostId ? " · 房主" : ""}{m.points ? ` · 今晚 ${m.points} 分` : ""}</small></div>{host && m.id !== memberId && <div className="party-member-menu"><button aria-label={`管理${m.name}`} onClick={() => setMemberMenu(memberMenu === m.id ? null : m.id)}>⋯</button>{memberMenu === m.id && <div className="party-member-options">{voiceMode === "voice" && isolatedDrawing&&<button disabled={!m.online} onClick={async()=>{
  const r=await request("party:mute",{code,token,memberId:m.id});
  setMemberMenu(null);
  if(!r.ok){setError(r.error??"没能闭麦");return;}
  setToast(`已让 ${m.name} 闭麦`);window.setTimeout(()=>setToast(""),2200);
}}>让 TA 闭麦</button>}<button disabled={!m.online} onClick={() => { void transfer(m.id); setMemberMenu(null); }}>转让房主</button><button onClick={() => { setKickConfirm(m.id); setMemberMenu(null); }}>移出成员</button></div>}</div>}</div>)}{host && ekUnsettled && ekInGame && (
        <button className="party-leave ek-party-end" type="button" data-testid="ek-party-end" disabled={ekNavBusy || !partyConnected}
          onClick={() => setEkConfirmCode(ekInGame.code)}>结束全桌</button>
      )}{pkmWaiting ? <>
        <p className="party-pkm-leave-hint">{!host && pkmGuestBackReason + " "}离开后会腾出这张牌桌的座位，关闭页面则保留座位。</p>
        <button className="party-leave party-pkm-leave" type="button" disabled={!partyConnected || pkmLeaveBusy}
          onClick={() => void leavePkmWaiting()}>{pkmLeaveBusy ? "正在离开…" : "离开房间并让出座位"}</button>
      </> : <button className="party-leave" onClick={() => void leave()}>离开房间</button>}{host && !gameMode && <><button className="party-leave" type="button" disabled={dissolve.busy} onClick={dissolve.dissolve}>解散房间</button>{dissolve.error && <p role="alert">{dissolve.error}</p>}</>}</section>}
    </header>}
    {snapshot && voiceMode === "voice" && voice.status !== "off" && voice.audioLocked &&
      <div className="party-audio-notice" role="status" style={{flex:"none", textAlign:"center", padding:"3px 8px", background:"#392e24"}}>
        <button type="button" onClick={() => { if (partyConnected && modeSeen.current?.mode === "voice" && modeSeen.current.modeVersion === snapshot.modeVersion) voice.unlockAudio(); }} style={{minHeight:44, color:"#322a21", background:"#ffe1a0", fontWeight:700}}>
          <Icon name="volume" size={16}/> 点一下开启声音
        </button>
      </div>}
    {snapshot && voiceMode === "voice" && voice.status === "connected" && !!unreachableNames &&
      <div className="party-voice-unreachable" role="status">
        <p>你和 {unreachableNames} 的语音没连上，互相听不到。可以换个网络（Wi-Fi 或流量）再试。</p>
        <button type="button" onClick={voice.retry}>重新连接</button>
      </div>}
    {snapshot && voiceMode === "voice" && wantsChoice && !voiceOfferHidden && !voiceOpen &&
      <section className={"party-voice-choice-inline" + (compactVoiceOffer ? " party-voice-choice-compact" : "")} aria-label="加入房间语音">
        {compactVoiceOffer ? <>
          <div className="party-voice-choice-copy"><h2>{voiceChoiceHeading}</h2><p>{voiceChoiceHint}</p></div>
          <div className="party-voice-choice-actions">{voiceChoiceButtons}{voiceChoiceSkip}</div>
        </> : <>
          <h2>{voiceChoiceHeading}</h2>
          {voiceChoiceButtons}
          <div className="party-voice-choice-note"><p>{voiceChoiceHint}</p>{voiceChoiceSkip}</div>
        </>}
      </section>}
    {snapshot && host && settingsOpen && <div className="party-modal-backdrop" onClick={()=>setSettingsOpen(false)}>
      <section className="party-member-card party-settings-dialog" role="dialog" aria-label="房间设置" aria-modal="true" onClick={e=>e.stopPropagation()} onKeyDown={e=>{if(e.key==="Escape")setSettingsOpen(false);}}>
        <div className="party-card-head"><strong>房间设置</strong><button className="party-close" aria-label="关闭房间设置" onClick={()=>setSettingsOpen(false)}><Icon name="close" size={16} /></button></div>
        <form className="party-settings" onSubmit={e=>{e.preventDefault();void saveSettings();}}>
          <label className="party-settings-check"><input type="checkbox" checked={settingsDraft.publicRoom} onChange={e=>setSettingsDraft(d=>({...d, publicRoom:e.target.checked}))}/>在大厅公开此房间</label>
          <label>房间类型 <select value={settingsDraft.mode} onChange={e=>setSettingsDraft(d=>({...d,mode:e.target.value as "voice"|"text"}))}><option value="text">文字房 · 不开麦</option><option value="voice">语音房 · 各自选择</option></select></label>
          <small>{settingsDraft.mode === "text" && snapshot.mode === "voice" ? "切成文字房会结束本房语音并释放麦克风，游戏和座位不变。" : "切成语音房不会自动开麦，每位玩家自己选。游戏和座位不变。"}</small>
          <label>房间简介 <input value={settingsDraft.description} maxLength={80} placeholder="例如：周五晚上的语音房" onChange={e=>setSettingsDraft(d=>({...d,description:e.target.value}))}/></label>
          <button type="submit" disabled={!partyConnected}>保存房间信息</button>
        </form>
      </section>
    </div>}
    {ekConfirmCode && ekInGame?.code === ekConfirmCode && host && (
      <dialog className="party-confirm ek-end-dialog" ref={ekConfirmDialog} aria-label="确认结束全桌" aria-describedby="ek-end-summary"
        onCancel={e => { e.preventDefault(); if (!ekNavBusy) setEkConfirmCode(""); }}>
        <h2>确定结束全桌？</h2>
        <p id="ek-end-summary">所有人都会回到房间，不能继续这桌。尚未结算的牌局不计分。</p>
        {error && <p role="alert">{error}</p>}
        <div>
          <button type="button" autoFocus disabled={ekNavBusy} onClick={() => setEkConfirmCode("")}>继续这局</button>
          <button type="button" data-testid="ek-party-confirm-end" disabled={ekNavBusy || !partyConnected} onClick={() => void confirmEkEnd()}>{ekNavBusy ? "正在确认…" : "确认结束全桌"}</button>
        </div>
      </dialog>
    )}
    {host && arthurConfirmCode && arthurConfirmCode === openArthurEndCode && (
      <dialog className="party-confirm ek-end-dialog" ref={arthurEndDialog} aria-label="确认结束本桌" aria-describedby="arthur-end-summary"
        onCancel={event => { event.preventDefault(); if (!arthurEndPending) setArthurConfirmCode(""); }}>
        <h2>确定结束本桌？</h2>
        <p id="arthur-end-summary">所有人都会回到房间，这桌没打完的牌局不能继续，也不计分。</p>
        {error && <p role="alert">{error}</p>}
        <div>
          <button type="button" autoFocus disabled={arthurEndPending} onClick={() => setArthurConfirmCode("")}>继续这局</button>
          <button type="button" disabled={arthurEndPending || !partyConnected} onClick={() => void confirmArthurEnd()}>{arthurEndPending ? "正在确认…" : "确认结束本桌"}</button>
        </div>
      </dialog>
    )}
    {kickConfirm && <div className="party-modal-backdrop" onClick={() => setKickConfirm(null)}><section role="dialog" aria-label="确认移出成员" className="party-confirm" onClick={e => e.stopPropagation()}><h2>移出成员？</h2><p>对方会离开房间，可用邀请链接重新加入。</p><div><button onClick={() => setKickConfirm(null)}>取消</button><button onClick={async () => { const result = await request("party:kick", { code, token, memberId: kickConfirm }); if (!result.ok) setError(result.error ?? "无法移出成员"); setKickConfirm(null); }}>确认移出</button></div></section></div>}
    {swapOffer && <div className="party-modal-backdrop"><section role="alertdialog" aria-label="交换座位请求" className="party-confirm"><h2>交换座位？</h2><p>{swapOffer.from} 想和你交换座位，30 秒内回应。</p><div><button onClick={() => void decideSwap(false)}>拒绝</button><button onClick={() => void decideSwap(true)}>同意交换</button></div></section></div>}
    {cardFor && snapshot && (() => { const m = snapshot.members.find(x => x.id === cardFor); if (!m) return null; const i = snapshot.members.indexOf(m), mine = m.id === memberId; const close = () => setCardFor(null); return <div className="party-modal-backdrop party-card-backdrop" onClick={close}><section className="party-member-card" role="dialog" aria-label={`${m.name} 的名片`} onClick={e => e.stopPropagation()} {...sheetDrag(close)}><span className="party-grab"/><div className="party-card-head"><PartyAvatar member={m} index={i} host={m.id === snapshot.hostId} me={mine} level={mine ? voice.localLevel : voice.levels[m.id]} /><div><strong>{m.name}{mine ? " · 我" : ""}</strong><small>{i + 1} 号座{m.id === snapshot.hostId ? " · 房主" : ""} · 今晚 {m.points} 分</small></div><button className="party-close" onClick={close} aria-label="关闭名片"><Icon name="close" size={16} /></button></div>
      {mine ? <form className="party-card-rename" onSubmit={async e => { e.preventDefault(); await rename(); close(); }}><label htmlFor="party-my-name">我的名字</label><div><input id="party-my-name" value={name} onChange={e => setName(e.target.value)} maxLength={16} autoComplete="off" /><button type="submit"><Icon name="check" size={16} />保存</button></div></form>
      : voiceMode === "voice" && <div className="party-card-volume"><label htmlFor={`vol-${m.id}`}><Icon name="volume" size={16} />听 TA 的音量</label><div><input id={`vol-${m.id}`} type="range" min="0" max="150" value={volumes[m.id] ?? 100} onChange={e => { const value = Number(e.target.value); setVolumes(v => ({ ...v, [m.id]: value })); voice.volume(m.id, value / 100); }} /><span className="party-volume-pct">{volumes[m.id] ?? 100}%</span></div><button className="party-ghost" onClick={() => { const value = (volumes[m.id] ?? 100) === 0 ? 100 : 0; setVolumes(v => ({ ...v, [m.id]: value })); voice.volume(m.id, value / 100); }}><Icon name={(volumes[m.id] ?? 100) === 0 ? "volume" : "mute"} size={15} />{(volumes[m.id] ?? 100) === 0 ? "解除屏蔽" : "屏蔽 TA"}</button></div>}
      {!mine && snapshot.status.type === "LOBBY" && <button className="party-ghost wide" onClick={() => { void askSwap(m.id); close(); }}>请求与 {m.name} 交换座位</button>}
      {mine && voiceMode === "voice" && <button disabled={voice.micPending} className="party-ghost wide" onClick={() => wantsChoice || voice.pushToTalk ? (setCardFor(null), setVoiceOpen(true)) : voice.listenOnly || voice.status === "failed" || voice.status === "off" ? enableMicrophone() : voice.setMute(!voice.muted)}><Icon name={voice.muted ? "micOff" : "mic"} size={16} />{wantsChoice ? "选择语音加入方式" : voice.pushToTalk ? "打开按住说话面板" : voice.listenOnly || voice.status === "off" || voice.status === "failed" ? "开启麦克风" : voice.muted ? "开麦" : "闭麦"}</button>}
      {host && !mine && <div className="party-card-host">{voiceMode === "voice" && <button className="party-ghost" onClick={() => { void request("party:mute", { code, token, memberId: m.id }); setToast(`已让 ${m.name} 闭麦`); window.setTimeout(() => setToast(""), 2200); }}><Icon name="micOff" size={15} />让 TA 闭麦</button>}<button className="party-ghost" disabled={!m.online} onClick={() => { void transfer(m.id); close(); }}>转让房主</button><button className="party-ghost danger" onClick={() => { setKickConfirm(m.id); close(); }}>移出房间</button></div>}
    </section></div>; })()}
    {snapshot && !gameMode && <button className={`party-chat-fab${unread ? " has-unread" : ""}`} onClick={openChat} aria-label="房间聊天"><Icon name="chat" size={22} />{unread > 0 && <b key={unread}>{unread > 9 ? "9+" : unread}</b>}</button>}
    {!isolatedDrawing && chatOpen && snapshot && <div className="party-modal-backdrop" onClick={() => setChatOpen(false)}><section className="party-chat party-chat-sheet" role="dialog" aria-label="房间聊天" onClick={e => e.stopPropagation()} {...sheetDrag(() => setChatOpen(false))}><span className="party-grab"/><div className="party-card-head chat"><strong>房间聊天</strong><button className="party-close" onClick={() => setChatOpen(false)} aria-label="关闭聊天"><Icon name="close" size={16} /></button></div><div className="party-messages" ref={chatScroll} onScroll={e => { const panel = e.currentTarget; followChat.current = panel.scrollHeight - panel.clientHeight - panel.scrollTop < 32; }}>{snapshot.chat.map(c => <p key={c.id}><b>{snapshot.members.find(m => m.id === c.memberId)?.name ?? "朋友"}</b>：{c.text}</p>)}</div><form onSubmit={e => { e.preventDefault(); void sendChat(); }}><input value={message} onChange={e => setMessage(e.target.value)} maxLength={300} placeholder="说点什么…" /><button>发送</button></form><div className="party-emotes">{["👍", "👏", "😂", "❤️", "😮", "🤔", "🎉", "🙋"].map((emoji, index) => <button key={emoji} onClick={() => void request("party:emote", { code, token, index })}>{emoji}</button>)}</div></section></div>}
    {sharedBriefing && entry && briefing === entry.game + entry.code && (() => { const g = GAMES.find(x => x.id === (entry.game === "cs" ? "crime-scene" : entry.game)); return <section className={"party-brief-bar" + (entry.game === "di" ? " di-party-quick-rules" : "")} aria-label="规则速览">{entry.game === "di" && <small className="di-brief-collapsed">已收起规则 · 局内菜单可再看</small>}<details><summary>规则速览</summary><div className="party-brief-body"><small>{g?.tag ?? "聚会游戏"}{g?.time ? ` · 约 ${g.time}` : ""} · {`${g?.min}–${g?.max} 人`}</small><h2>{nameFor(entry.game)}</h2><p>{g?.blurb}</p>{g && <RuleSources game={g} />}<ol><li>先在下面的准备界面坐好，想看完整规则就点游戏里的「怎么玩 / 规则」。</li><li>{host ? "大家都看明白了，你在游戏里点「开始」才会正式开局。" : "等房主在游戏里点「开始」，不用着急。"}</li><li>人还没到齐也没关系，之后进房间的朋友会自动坐进来。</li></ol><ul className="party-brief-readers" aria-label="规则阅读进度">{readers.map(m => { const ok = briefStatus?.briefed?.includes(m.id); return <li key={m.id} className={ok ? "ok" : ""}><i aria-hidden="true">{ok ? <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5 9-10"/></svg> : <b />}</i>{m.name}<small>{ok ? "看好了" : "还在看"}</small></li>; })}</ul></div></details><button className="party-ghost" onClick={async () => {
      setBriefing("");
      const answer = await request("party:briefed", { code, token, gameCode: entry.code });
      if (!answer.ok) setError(answer.error ?? "暂时不能确认规则");
    }}>我看懂了</button></section>; })()}
    {manualLink && <div className="party-modal-backdrop" onClick={() => setManualLink("")}><section className="party-member-card party-manual-copy" role="dialog" aria-label="手动复制" onClick={e => e.stopPropagation()}><div className="party-card-head chat"><strong>长按下面的链接复制</strong><button className="party-close" onClick={() => setManualLink("")} aria-label="关闭"><Icon name="close" size={16} /></button></div><p>这个浏览器不允许自动复制。长按选中后点「复制」，再发到群里；或者用「二维码」让朋友扫码。</p><input readOnly value={manualLink} onFocus={e => e.currentTarget.select()} autoFocus /><button className="party-ghost wide" onClick={() => { setManualLink(""); setQrOpen(true); }}><Icon name="qr" size={16} />改用二维码</button></section></div>}
    {qrOpen && <div className="party-modal-backdrop" onClick={() => setQrOpen(false)}><section role="dialog" aria-label="房间邀请二维码" className="party-qr" onClick={e => e.stopPropagation()}><button onClick={() => setQrOpen(false)} aria-label="关闭二维码" className="party-close"><Icon name="close" size={16} /></button><h2>扫码加入 {code}</h2><img src={`/api/qr?text=${encodeURIComponent(inviteLink)}`} alt="房间邀请二维码" width={220} height={220} /></section></div>}
    {voiceMode === "voice" && voiceOpen && <div className={`party-voice-backdrop${voiceClosing ? " closing" : ""}`} onClick={closeVoice}><section className="party-voice-sheet" role="dialog" aria-label="语音控制" ref={drawingVoiceSheet}
      tabIndex={isolatedDrawing?-1:undefined} aria-modal={isolatedDrawing||undefined} onClick={e => e.stopPropagation()}
      onKeyDown={isolatedDrawing ? e=>{
        if(e.key==="Escape"&&!e.nativeEvent.isComposing){e.preventDefault();e.stopPropagation();closeVoice();return;}
        if(e.key!=="Tab")return;
        const items=[...e.currentTarget.querySelectorAll<HTMLElement>("button:not(:disabled),input:not(:disabled),summary,[href]")].filter(el=>el.tabIndex>=0&&el.getClientRects().length>0);
        const first=items[0],last=items.at(-1),at=document.activeElement;
        if(!first||!last){e.preventDefault();return;}
        if(e.shiftKey&&(at===first||!items.includes(at as HTMLElement))){e.preventDefault();last.focus();}
        if(!e.shiftKey&&(at===last||!items.includes(at as HTMLElement))){e.preventDefault();first.focus();}
      }:undefined} {...sheetDrag(closeVoice)}><span className="party-grab"/><div className="party-voice-head"><div><strong>房间语音</strong><small>{voice.status === "connected" ? "已连接" : voice.status === "connecting" ? "连接中" : voice.status === "failed" ? "网络不通" : "已挂断"}</small></div><button className="party-hangup" onClick={hangUp}><Icon name="phone" size={16} />挂断</button></div>{voice.unsupported && <p className="party-mic-help">{voice.inWeChat ? "这个微信版本还不支持网页语音。可以先更新微信；或点右上角 ··· 选「在浏览器打开」。" : "这个浏览器不支持网页语音，换 Safari 或 Chrome 打开就能连上。"}</p>}{voice.listenOnly && !!voice.micError && <p role="status" className="party-mic-help">{micFailureHint(voice.micError, voice.inWeChat, voice.isIOS)}</p>}<div className="party-mic-level"><Icon name={voice.muted ? "micOff" : "mic"} size={17} /><span className="party-level-track"><i style={{ transform: `scaleX(${Math.max(.02, voice.localLevel)})` }} /></span><small>{voice.listenOnly ? "只听模式" : voice.muted ? "麦克风已关闭" : "我的声音"}</small></div>{wantsChoice && <PartyVoiceChoices disabled={!partyConnected || voice.micPending} restore={offerResume} choose={chooseVoice} />}{!wantsChoice && <button disabled={voice.micPending || voice.pushToTalk} className={`party-mute-main${voice.muted ? " muted" : ""}`} onClick={() => voice.listenOnly || voice.status === "failed" || voice.status === "off" ? enableMicrophone() : voice.setMute(!voice.muted)}>{voice.pushToTalk ? "按住下方按钮说话" : voice.micError ? "重试开麦" : voice.listenOnly || voice.status === "off" || voice.status === "failed" ? "开启麦克风" : voice.muted ? <><Icon name="micOff" size={20} />已闭麦 · 点击开麦</> : <><Icon name="mic" size={20} />闭麦</>}</button>}<div className="party-ptt-switch" role="group" aria-label="说话方式"><button className={!voice.pushToTalk ? "active" : ""} onClick={() => voice.setPtt(false)}>自由麦</button><button className={voice.pushToTalk ? "active" : ""} onClick={() => voice.setPtt(true)}>按住说话</button></div>{voice.pushToTalk && <button className="party-hold-talk" disabled={voice.status !== "connected" && voice.status !== "connecting"} onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); voice.hold(true); }} onPointerUp={() => voice.hold(false)} onPointerCancel={() => voice.hold(false)} onLostPointerCapture={() => voice.hold(false)} onKeyDown={event => { if (!event.repeat && (event.key === " " || event.key === "Enter")) { event.preventDefault(); voice.hold(true); } }} onKeyUp={event => { if (event.key === " " || event.key === "Enter") { event.preventDefault(); voice.hold(false); } }}>{voice.micError ? "重试开麦" : "按住说话"}</button>}{voice.inWeChat && <p className="party-mic-help">声音太小或从听筒出来时，先调高通话音量，或接耳机。微信网页无法直接切换外放。</p>}<MicTest active={!voice.listenOnly && !voice.muted && !!voice.getStream()} live={voice.getStream} /><details className="party-mic-help party-voice-details"><summary>连接情况</summary><ul>{snapshot?.members.filter(m => m.id !== memberId && m.online).map(m => <li key={m.id}>{m.name} · {voice.routes[m.id] ?? "路径待确认"} · {({ connected: "已连接", connecting: "连接中", disconnected: "已断开", failed: "连接失败" } as Record<string, string>)[voice.connectionFor(m.id) ?? ""] ?? "未连接"}</li>)}</ul></details><div className="party-voice-members">{snapshot?.members.filter(m => m.id !== memberId).map(m => <div className="party-voice-member" key={m.id}><PartyAvatar member={m} index={snapshot.members.indexOf(m)} host={m.id === snapshot.hostId} me={false} level={voice.levels[m.id]} small /><span className="party-voice-member-name">{m.name}</span><input aria-label={`${m.name} 音量`} type="range" min="0" max="150" value={volumes[m.id] ?? 100} onChange={e => { const value = Number(e.target.value); setVolumes(v => ({ ...v, [m.id]: value })); voice.volume(m.id, value / 100); }} /><span className="party-volume-pct">{volumes[m.id] ?? 100}%</span><button onClick={() => { const next = (volumes[m.id] ?? 100) === 0 ? 100 : 0; setVolumes(v => ({ ...v, [m.id]: next })); voice.volume(m.id, next / 100); }}>{(volumes[m.id] ?? 100) === 0 ? <><Icon name="volume" size={14} />解除</> : <><Icon name="mute" size={14} />屏蔽</>}</button></div>)}</div></section></div>}
    {snapshot?.status.type === "IN_GAME" && snapshot.status.awards && !launch && (() => {
      const awards = snapshot.status.awards;
      // Only the two Arthur games print public room points as a comic ranking.
      // The original points, awards, rematch action and navigation stay untouched.
      const comicRoster = arthurInGame ? [...snapshot.members].sort((a, b) => b.points - a.points) : null;
      return <details key={snapshot.status.code} className={comicRoster ? "party-result party-arthur-comic-score" : "party-result"} aria-label="房间结算">
        <summary>这局结束了 <span>查看房间积分</span></summary>
        <div className="party-result-content">
        {comicRoster ? <ol className="ac-room-rank" aria-label="今晚积分排行">
          {comicRoster.map((member, i) => {
            const rank = comicRoster.findIndex(m => m.points === member.points) + 1;
            return <li key={member.id} style={{ "--ac-rank-index": i } as React.CSSProperties} data-top={rank === 1}>
              <b className="ac-rank-number" aria-label={"第" + rank + "名"}>{String(rank).padStart(2, "0")}</b>
              <strong>{member.name}</strong>
              <span key={member.points}>本局 +{awards[member.id] ?? 0} · 今晚 <b>{member.points}</b> 分</span>
            </li>;
          })}
        </ol> : <ul>{snapshot.members.map(member => <li key={member.id}>{member.name}<span key={member.points}>+{awards[member.id] ?? 0} · 今晚 {member.points} 分</span></li>)}</ul>}
        <button className="party-start-button" disabled={!host || !partyConnected} onClick={() => void again()}>{host ? "同一批人再来" : "等房主再开一局"}</button>
        <div className="party-result-actions"><button className="party-ghost" onClick={back}>换一款</button><button className="party-ghost" onClick={leave}>今晚就到这</button></div>
        </div>
      </details>;
    })()}
    {error && <p role="alert" className="party-error">{error}</p>}
    {!partyConnected && snapshot && <p className="party-reconnecting" role="status">房间连接中断，正在重连…</p>}
    {toast && <div className="party-toast" role="status" key={toast}>{toast}</div>}
    {launch && <div className={`party-launch${launch.step === 0 ? " finishing" : ""}`} aria-live="polite" style={{ "--launch-x": launch.x + "px", "--launch-y": launch.y + "px", "--launch-scale": launch.scale } as React.CSSProperties}><div className="party-launch-card"><PartyCover game={launch.game} wide /><span>即将开始</span><h2>{nameFor(launch.game)}</h2><div className="party-launch-avatars">{snapshot?.members.filter(m => m.online).slice(0, 10).map((m, i) => <PartyAvatar key={m.id} member={m} index={i} host={m.id === snapshot.hostId} me={m.id === memberId} small />)}</div>{host && <button className="party-launch-cancel tap" onClick={cancelLaunch}>取消开局</button>}</div></div>}
    {emote && <div className="party-emote-float" aria-live="polite">{emote}</div>}
    {!snapshot ? <main className={"party-loading"+(entryGate ? " party-entry-screen" : "")}><h1>{entryGate ? "房间" : "再来一局"}</h1>{reclaimWaiting ? <p role="status">等待房主确认是你本人（房主不在线时会一直等）</p> : nameTaken ? <section className="party-name-taken" role="alertdialog" aria-labelledby="party-name-taken-title">
      <p id="party-name-taken-title">房间里已经有「{nameTaken}」了。</p>
      <button type="button" onClick={() => { joinMode.current = "rename"; setNameTaken(""); joinParty.current(); }}>我是新玩家，换个名字加入</button>
      <button type="button" onClick={() => { joinMode.current = "reclaim"; setNameTaken(""); joinParty.current(); }}>那就是我，在新设备上接回座位</button>
    </section> : entryGate ? <PartyEntryGate gate={entryGate} busy={entryBusy || !partyConnected} enter={approveEntry}/> : !error && <p>正在进入房间…</p>}{error && !entryGate && <>
      {partyConnected && <form className="party-card-rename" onSubmit={event => { event.preventDefault(); savePartyName(name.trim()); joinParty.current(); }}>
        <label htmlFor="party-retry-name">昵称</label><div><input id="party-retry-name" value={name} onChange={event => setName(event.target.value)} maxLength={16} required /><button type="submit">加入房间</button></div>
      </form>}
      <a href="/">回游戏大厅</a>
    </>}</main> : gameMode ? (
      entry ? <div className="party-game" onClickCapture={captureReturn}><PartyGame key={entry.game + entry.code + entry.token} partyCode={code} entry={entry}>{renderGame(entry.game, { code: entry.code, token: entry.token }, host, entry.game === "pkm" ? pkmLobby : undefined)}</PartyGame></div> : <main className="party-wait"><span className="party-eyebrow">房间候场 · {code}</span><PartyCover game={snapshot.status.type === "IN_GAME" ? snapshot.status.game : ""} wide /><h1>{nameFor(snapshot.status.type === "IN_GAME" ? snapshot.status.game : "")}</h1><p>{spectating || "正在进入游戏…"}</p><div className="party-wait-members">{snapshot.members.map((m, i) => <span key={m.id} className={m.online && !m.away ? "" : "offline"}><b>{i + 1}</b>{m.name}{m.away ? " · 暂离" : ""}{m.id === snapshot.hostId ? " ★" : ""}</span>)}</div><section className="party-wait-chat" hidden={isolatedDrawing}><h2>房间聊天</h2><div>{snapshot.chat.slice(-8).map(c => <p key={c.id}><b>{snapshot.members.find(m => m.id === c.memberId)?.name ?? "朋友"}</b>：{c.text}</p>)}</div><form onSubmit={e => { e.preventDefault(); void sendChat(); }}><input value={message} onChange={e => setMessage(e.target.value)} maxLength={300} placeholder="边聊边等下一局…" /><button>发送</button></form></section><small>{ekUnsettled && me?.away ? "暂离不会结束牌局；轮到你时，牌桌会等你回来。" : "这局结束后会自动回到房间"}</small>{me?.away && <button data-testid={ekInGame ? "ek-party-resume" : undefined} disabled={!!ekInGame && (ekNavBusy || !partyConnected)} onClick={() => void resume()}>回到原座位</button>}{host && (ekUnsettled && ekInGame
          ? <button className="ek-party-end" type="button" data-testid="ek-party-end-away" disabled={ekNavBusy || !partyConnected} onClick={() => setEkConfirmCode(ekInGame.code)}>结束全桌</button>
          : <button onClick={back}>带大家回房间</button>)}</main>
    ) : <main className="party-lobby feel-phase-in">
      <div className="party-intro"><div className="party-intro-top"><span className="party-eyebrow">再来一局 · 房间</span><span className="party-visibility">{snapshot.publicRoom ? "公开" : "私密"} · {snapshot.mode === "voice" ? "语音房" : "文字房"}</span></div><h1>房间 · <button className="party-intro-code" onClick={copyCode} title="复制房间号">{code}</button></h1><p>{onlineCount} 人在线 · {host ? "选择游戏，大家直接入座" : "等房主选游戏"}{snapshot.description ? ` · ${snapshot.description}` : ""}</p><div className="party-seat-strip" aria-label={voiceMode === "voice" ? "座位与语音状态" : "座位"}>{Array.from({ length: Math.max(4, ...snapshot.members.map(m => m.seat + 1)) }, (_, i) => { const m = snapshot.members.find(p => p.seat === i); return m ? <PartyAvatar key={m.id} member={m} index={i} host={m.id === snapshot.hostId} me={m.id === memberId} level={m.id === memberId ? voice.localLevel : voice.levels[m.id]} onTap={() => setCardFor(m.id)} /> : <button key={"empty" + i} className="party-empty-seat" onClick={() => void moveSeat(i)} aria-label={`换到 ${i + 1} 号空座位`}><Icon name="plus" size={16} /></button>; })}</div><p className="party-seat-hint">点空位直接换座；点朋友头像可以请求交换座位。坐满会自动加位</p><div className="party-invite"><button className={copied ? "copied" : ""} onClick={copy}><span className="party-flip" key={copied ? "y" : "n"}><Icon name={copied ? "check" : "link"} />{copied ? "已复制，去群里粘贴" : wechat ? "复制后发到群里" : "复制邀请链接"}</span></button><button onClick={() => setQrOpen(true)}><Icon name="qr" />二维码</button></div>{host && <button className="party-settings-toggle" onClick={openSettings} aria-expanded={settingsOpen}>房间设置 <span aria-hidden="true">⌄</span></button>}</div>
      {snapshot.publicRoom && recruit && <div className="party-recruit" role="status"><div><b>正在大厅招人玩「{nameFor(recruit.game)}」</b><small>{onlineCount < recruit.min ? `还差 ${recruit.min - onlineCount} 人就能开` : host ? "人数够了，可以开始" : "人数够了，等房主开始"}</small></div>{host && <><button type="button" onClick={() => selectGame(recruit)}>去开局</button><button type="button" className="party-recruit-stop" onClick={() => void request("party:recruit-stop", { code, token })}>不限这款</button></>}</div>}
      <PartyPicker memory={pickerMemory.current} games={snapshot.games} onlineCount={onlineCount} host={host} selected={selected} looking={looking} onSelect={selectGame} cover={(id,eager)=><PartyCover game={id} eager={eager}/>} />
      {selected && host && selectedInfo && <div className="party-detail-backdrop" onClick={closeGame}><section className={"party-detail" + (caSelected ? " party-detail-ca" : hmSelected ? " party-detail-hm" : azSelected ? " party-detail-az" : "")} role="dialog" aria-label={nameFor(selected)} onClick={e => e.stopPropagation()}><span className="party-grab"/><PartyCover game={selected} wide /><div className="party-detail-content"><div className="party-detail-head"><h2>{nameFor(selected)}<small>{selectedHall?.en}</small></h2><button onClick={closeGame} aria-label="关闭游戏详情" className="party-close"><Icon name="close" size={16} /></button></div><p className="party-detail-meta">{[...new Set([caSelected ? caMinimumFor(caSettings) : selectedInfo.min, selectedSeats])].join("–")} 人 · {selectedHall?.tag ?? "聚会游戏"}{selectedHall?.time ? ` · ${selectedHall.time}` : ""}</p><p className="party-detail-blurb">{selectedHall?.blurb}</p>{caSelected && <>
        <CaRoomSettings value={caSettings} change={value=>{setCaSettings(value);setCaLaunchError("")}} disabled={startPending}
          expansionReady={caExpansionReady} expansionWildlifeReady />
        {caLaunchError && <p className="ca-rs-note" role="alert">{caLaunchError}</p>}
      </>}{selectedInfo.game === "jx" && <div className="jx-party-settings"><JxTopicPicker value={jxSettings.topics} ballot={jxSettings.topicBallot} disabled={startPending}
        onChange={topics => setJxSettings(old => ({ ...old, topics }))} onBallotChange={topicBallot => setJxSettings(old => ({ ...old, topicBallot }))} /></div>}{selectedInfo.game === "lc" && <LcPartyRules value={lcRules} disabled={startPending} onChange={setLcRules} />}{azSelected && <div className="az-party"><AzSettingsPicker value={azValue} locked={startPending} seated={0} onChange={next => { setAzValue(next); setAzLaunchError(""); }} />{azMax(azValue) < onlineCount && <p className="az-party-note">这款只坐 {azMax(azValue)} 人，其他人可以旁观等下一局。</p>}{azLaunchError && <p className="az-party-err" role="alert">{azLaunchError}</p>}</div>}{hmSelected && <div className="hm-room-options" role="group" aria-label="自然和弦玩法设置">
        <BoardPicker config={hmSettings} locked={startPending} onSide={side => changeHmSettings({ side })} />
        <SpiritPicker config={hmSettings} locked={startPending} onChange={spirits => changeHmSettings({ spirits })} />
        <ModulePicker config={hmSettings} host pending={startPending} onChange={(key, value) => changeHmSettings({ [key]: value })} />
        {hmLaunchError && <p className="hm-room-options-error" role="alert">{hmLaunchError}</p>}
      </div>}{!caSelected && canFillWithBots(selectedInfo, onlineCount) && <label className="party-bots-option"><input type="checkbox" checked={addBots} onChange={e => setAddBots(e.target.checked)} />用人机补位</label>}{onlineCount < selectedInfo.min && !(canFillWithBots(selectedInfo, onlineCount) && addBots) && <p className="party-short-note"><Icon name="users" size={16} />现在 {onlineCount} 人，还差 {selectedInfo.min - onlineCount} 人。可以先进游戏房间等人：之后进房间的朋友会自动坐进来，人齐了在游戏里点开始。</p>}{caSelected ? <div className="ca-party-boarding">
        <p data-ca-party-capacity aria-live="polite"><b>{caBoarding} 人入桌{caStandby>0?` · ${caStandby} 人候场`:""}</b>
          <small>{!partyConnected?"正在连接入房间":caStandby>0&&caExpansionReady&&selectedSeats===CA_LIMITS.max?"改用扩展地块可开到 6 席":caBoarding<caMinimumFor(caSettings)?"快速局至少两席，可进桌等人或加搭档":"进桌后，房主再点开始"}</small></p>
        <button className="party-start-button" disabled={startPending || !partyConnected || caBoarding===0} onClick={() => void start(selectedInfo)}>{startPending?"正在安排座位…":"进入候场"} <span aria-hidden="true">→</span></button>
      </div> : <button className="party-start-button" disabled={startPending || !partyConnected} onClick={() => void start(selectedInfo)}>{startPending ? "正在集合大家…" : onlineCount < selectedInfo.min && !(canFillWithBots(selectedInfo, onlineCount) && addBots) ? "先进房间等人" : "带大家进入游戏"} <span>→</span></button>}{selectedHall && <RuleSources game={selectedHall} />}</div></section></div>}

    </main>}
  </div>;
}
