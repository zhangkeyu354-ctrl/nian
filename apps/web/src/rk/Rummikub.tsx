import { hasRoomInvitation, invitedRoomCode } from "../room-entry-intent.ts";
import { nameInitial, getNickname, setNickname } from "../nickname.ts";
import { tokenRoomView } from "../TokenRoomLifecycle.tsx";
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { KickButton } from "../KickButton.tsx";
import { ActionDock, CountdownRing } from "../dm/Polish.tsx";
import { feel, soundOn, setSoundOn, type Cue } from "../drawing/feel.ts";
import { useHapticSetting, useRoomErrorToast, useTurnAlert } from "../feel/index.ts";
import {
  createTiles,
  tileName,
  validateMeld,
  TURN_SECONDS,
  type Meld,
  type Interpretation,
} from "../../../../packages/rummikub/src/index.ts";
import type { RKAction } from "../../../../packages/shared/src/rk-protocol.ts";
import {
  sortRack,
  selectionAfterClick,
  newTableTiles,
  settingsForPlayerCount,
  keepOrder,
  reorder,
  wholeMeld,
  fitZoom,
  fitRack,
  type SortMode,
} from "./ui-model.ts";
import { useRKRoom } from "./rk-net.ts";
import { Stage, reduced } from "./fx.ts";
import { rkSound, type RKSound } from "./sfx.ts";
import "./rk.css";
/** 打完最后一手，先让牌落桌、放完庆祝，再弹出结算。派对房的总结算也按这个时间往后让（party-adapters/rk.ts） */
const RESULT_WAIT = 2300;
const assets = "/assets/rummikub/";
const tiles = new Map(createTiles("xp").map((t) => [t.id, t]));
const symbols = { R: "●", B: "▲", O: "■", K: "◆" };
const colors = { R: "红", B: "蓝", O: "橙", K: "黑" };
function preference(key: string, fallback: boolean) {
  try {
    return localStorage.getItem(key) === "0"
      ? false
      : localStorage.getItem(key) === "1"
        ? true
        : fallback;
  } catch {
    return fallback;
  }
}
function TileFace({
  id,
  interpretation,
}: {
  id: string;
  interpretation?: Interpretation;
}) {
  const t = tiles.get(id)!;
  const joker = interpretation?.jokers[id];
  return (
    <span className={"rk-tile rk-" + (t.color ?? "J")}>
      <i className="rk-symbol" aria-hidden="true">
        {t.color ? symbols[t.color] : "✧"}
      </i>
      {t.color ? (
        <>
          <b>{t.value}</b>
          <i className="rk-dot" />
        </>
      ) : (
        <>
          <img className="rk-joker" src={assets + "joker.webp"} alt="" />
          {joker && (
            <small className="rk-joker-value">
              ={colors[joker.color]}
              {joker.value}
            </small>
          )}
        </>
      )}
    </span>
  );
}
function Clock({ deadline, offset, total, mine }: { deadline: number; offset: React.RefObject<number>; total: number; mine: boolean }) {
  const read = () => Math.max(0, Math.ceil((deadline - (Date.now() + offset.current)) / 1000));
  const [left, setLeft] = useState(read);
  useEffect(() => {
    setLeft(read());
    const t = setInterval(() => setLeft(read()), 250);
    return () => clearInterval(t);
  }, [deadline]);
  useEffect(() => {
    if (!mine) return;
    if (left === 20) rkSound("warn");
    else if (left <= 5 && left > 0) rkSound("tick");
  }, [left, mine]);
  return (
    <span className={"rk-clock " + (left <= 10 ? "urgent" : left <= 30 ? "warn" : "")} aria-label={"剩余 " + left + " 秒"}>
      <CountdownRing left={left} total={total} />
      <b>{left}</b>
    </span>
  );
}
type Drag = { ids: string[]; forbidden?: string };
export function Rummikub(credentials: { code?: string; token?: string } = {}) {
  const net = useRKRoom(credentials);
  useRoomErrorToast(net.error);
  const s = net.snapshot,
    v = s?.view;
  const mine = !!v && v.phase === "PLAYING" && v.current === v.me;
  useTurnAlert(mine);
  const [globalHaptic, setGlobalHaptic] = useHapticSetting();
  void globalHaptic; void setGlobalHaptic;
  const host = s?.mySeat === s?.hostId;
  const [name, setName] = useState(getNickname),
    [afkTarget, setAfkTarget] = useState<number | null>(null),
    [room, setRoom] = useState(
      invitedRoomCode,
    ),
    [selected, setSelected] = useState<string[]>([]),
    [sort, setSort] = useState<SortMode | "free">("color"),
    [order, setOrder] = useState<string[]>([]),
    [manualZoom, setManualZoom] = useState<number | null>(null),
    [autoZoom, setAutoZoom] = useState(1),
    [roomy, setRoomy] = useState(false),
    [menu, setMenu] = useState(false),
    [rules, setRules] = useState(false),
    [copied, setCopied] = useState(false),
    [botLevel, setBotLevel] = useState<"easy" | "normal">("normal"),
    [sound, setSound] = useState(soundOn),
    [haptics, setHaptics] = useState(() => preference("rk-vibrate", true)),
    [drawVisible, setDrawVisible] = useState(false),
    [resultOpen, setResultOpen] = useState(false),
    [newIds, setNewIds] = useState<string[]>([]),
    [merge, setMerge] = useState<string[]>([]),
    [mergeMode, setMergeMode] = useState(false),
    [splitHint, setSplitHint] = useState(""),
    [drag, setDrag] = useState<Drag | null>(null),
    [target, setTarget] = useState(""),
    [drawnIds, setDrawnIds] = useState<string[]>([]),
    [rackWidth, setRackWidth] = useState(0),
    [rackHeight, setRackHeight] = useState(0),
    [handOpen, setHandOpen] = useState(true);
  const zoom = manualZoom ?? autoZoom;
  const setZoom = (f: number | ((z: number) => number)) => setManualZoom((z) => (typeof f === "function" ? f(z ?? autoZoom) : f));
  const handSwipe = useRef<number | null>(null);
  const beginRef = useRef<(d: NonNullable<typeof pendingDrag.current>) => void>(() => {}), rackRef = useRef<string[]>([]);
  const surface = useRef<HTMLDivElement>(null),
    rackArea = useRef<HTMLDivElement>(null),
    prior = useRef<
      | {
          game: number;
          board: Meld[];
          current: number;
          phase: string;
          action: string;
          opened: boolean[];
        }
      | undefined
    >(undefined),
    selectRef = useRef(selected),
    snapRef = useRef(s),
    dealReady = useRef(-1),
    actionRef = useRef(net.act),
    prefs = useRef({ sound, haptics });
  selectRef.current = selected;
  snapRef.current = s;
  actionRef.current = net.act;
  prefs.current = { sound, haptics };
  // 普通点按不震动，只有落牌、确认这类时刻才震
  const buzz = (cue: Cue) =>
    feel(cue, { sound: false, vibration: prefs.current.haptics });
  const play = (kind: RKSound, cue?: Cue) => {
    if (prefs.current.sound) rkSound(kind);
    if (cue) buzz(cue);
  };
  const world = useRef<HTMLElement>(null), fxLayer = useRef<HTMLDivElement>(null), fxCanvas = useRef<HTMLCanvasElement>(null), ghost = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const pendingDrag = useRef<{
      id: string;
      ids: string[];
      x: number;
      y: number;
      startX: number;
      startY: number;
      active: boolean;
      type: string;
      timer: ReturnType<typeof setTimeout> | null;
      inRack?: boolean;
      sweep?: { on: boolean; seen: Set<string> };
    } | null>(null),
    suppressClick = useRef(0),
    tapped = useRef({ id: "", at: 0 });
  const touch = useRef(new Map<number, { x: number; y: number }>()),
    pinch = useRef<{ distance: number; zoom: number } | null>(null),
    pan = useRef<{ x: number; y: number } | null>(null),
    zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const board = v?.draft?.board ?? v?.board ?? [],
    rack = v?.draft?.rack ?? v?.players[v.me]?.rack ?? [];
  const oldIds = new Set(v?.board.flatMap((m) => m.tiles) ?? []);
  const send = async (action: RKAction) => {
    const okay = await net.act(action);
    if (!okay) play("deny", "lose");
    else if (action.type === "COMMIT") play("commit", "submit");
    else if (action.type !== "MOVE" && action.type !== "DRAW") play("slide");
    if (okay) {
      setSelected([]);
      setMerge([]);
      setSplitHint("");
    }
    return okay;
  };
  const move = (ids: string[], meld: string | null, index?: number) => {
    if (!ids.length) {
      net.setError("先点选手牌，再选择放置位置");
      return;
    }
    void send({
      type: "MOVE",
      tiles: ids,
      to: { meld, ...(index === undefined ? {} : { index }) },
    });
  };
  useEffect(() => {
    document.title = "拉密 Rummikub";
  }, []);
  useEffect(() => {
    if (!v) return;
    const p = prior.current;

    if (!p || p.game !== v.game) {
      // 只有真正开局才抽先手、发牌；半路进来、刷新都不再打断
      const opening = !v.lastAction && !v.board.length && v.phase === "PLAYING";
      setDrawVisible(opening);
      dealReady.current = opening ? v.game : -1;
    }
    const added = p ? newTableTiles(p.board, v.board) : [];
    if (added.length) setNewIds(added);
    if (p && p.current !== v.current) {
      // 等别人时先选好的手牌留着，轮到自己直接能出
      setSelected((x) => x.filter((id) => v.players[v.me].rack?.includes(id)));
      setMerge([]);
      if (mine) {
        buzz("turn");
        setHandOpen(true);
      }
    }
    const key = JSON.stringify(v.lastAction);
    if (p && p.game === v.game && (p.action !== key || p.current !== v.current)) perform(p, added);
    prior.current = {
      game: v.game,
      board: v.board,
      current: v.current,
      phase: v.phase,
      action: key,
      opened: v.players.map((x) => x.opened),
    };
  }, [v?.game, v?.board, v?.current, v?.phase, v?.lastAction]);
  useEffect(() => {
    if (!drawVisible) return;
    const timer = setTimeout(() => setDrawVisible(false), 3500);
    return () => clearTimeout(timer);
  }, [drawVisible, v?.game]);
  useEffect(() => {
    if (!newIds.length) return;
    const timer = setTimeout(() => setNewIds([]), 6000);
    return () => clearTimeout(timer);
  }, [newIds]);
  const officialRack = v?.players[v.me]?.rack;
  const finished = v?.phase === "FINISHED", sawPlay = useRef(false);
  useEffect(() => {
    if (!v) return;
    if (!finished) { sawPlay.current = true; setResultOpen(false); return; }
    // 打开时就已经结束的，直接看结算
    const t = setTimeout(() => setResultOpen(true), sawPlay.current && !reduced() ? RESULT_WAIT : 0);
    return () => clearTimeout(t);
  }, [finished, v?.game, !!v]);
  const priorRack = useRef<{ game: number; ids: string[] } | null>(null);
  useEffect(() => {
    if (!v || !officialRack) return;
    const p = priorRack.current;
    if (p && p.game === v.game) {
      const had = new Set(p.ids);
      const added = officialRack.filter((id) => !had.has(id));
      if (added.length && added.length <= 4) setDrawnIds(added);
    }
    priorRack.current = { game: v.game, ids: [...officialRack] };
  }, [officialRack?.join(","), v?.game]);
  useEffect(() => {
    if (!drawnIds.length) return;
    const timer = setTimeout(() => setDrawnIds([]), 4000);
    return () => clearTimeout(timer);
  }, [drawnIds]);
  useEffect(() => {
    const el = rackArea.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const read = () => {
      setRackWidth(el.clientWidth);
      setRackHeight(el.clientHeight);
    };
    const ro = new ResizeObserver(read);
    ro.observe(el);
    read();
    return () => ro.disconnect();
  }, [!!v]);
  useEffect(() => {
    if (selected.length && mergeMode) setMergeMode(false);
  }, [selected.length]);
  useEffect(() => {
    if (board.length < 2 && mergeMode) setMergeMode(false);
  }, [board.length]);
  useEffect(() => {
    if (!net.error) return;
    const t = setTimeout(() => net.setError(""), 6500);
    return () => clearTimeout(t);
  }, [net.error]);
  useEffect(() => {
    /** 手指下是哪一组；落在绒布空处就近找一组，再远就算新建一组 */
    const dropAt = (x: number, y: number) => {
      const el = document.elementFromPoint(x, y), hit = el?.closest<HTMLElement>("[data-rk-drop]");
      if (hit || !el?.closest(".rk-table-section")) return hit?.dataset.rkDrop;
      let best = "new", near = 22;
      for (const m of world.current?.querySelectorAll<HTMLElement>(".rk-meld") ?? []) {
        const r = m.getBoundingClientRect(), d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
        if (d < near) { near = d; best = m.dataset.rkDrop!; }
      }
      return best;
    };
    let shown = "";
    const place = (x: number, y: number) => {
      const o = world.current?.getBoundingClientRect();
      if (ghost.current && o) ghost.current.style.transform = `translate3d(${x - o.left}px, ${y - o.top}px, 0) translate(-50%, -110%)`;
    };
    const refuse = (d: { ids: string[] }, dest?: string) => {
      const view = snapRef.current?.view;
      if (!view || !dest) return "";
      if (dest === "rack") return d.ids.some((id) => view.board.some((m) => m.tiles.includes(id))) ? "桌面上的牌不能拿回手牌" : "";
      return view.current !== view.me ? "还没轮到你，先理好手牌" : "";
    };
    const begin = (d: NonNullable<typeof pendingDrag.current>) => {
      d.active = true;
      shown = "";
      setSelected(d.ids);
      setDrag({ ids: d.ids });
      play("pick", "tap");
      requestAnimationFrame(() => place(d.x, d.y));
    };
    beginRef.current = begin;
    const leftHand = (d: { x: number; y: number }) => {
      const hand = world.current?.querySelector(".rk-hand")?.getBoundingClientRect();
      return !!hand && (d.x < hand.left - 6 || d.y < hand.top - 6);
    };
    const onMove = (e: PointerEvent) => {
      const d = pendingDrag.current;
      if (!d) return;
      d.x = e.clientX;
      d.y = e.clientY;
      const mx = d.x - d.startX, my = d.y - d.startY, distance = Math.hypot(mx, my);
      if (d.sweep) {
        // 一路滑出了手牌区（横屏时牌桌就在旁边）：选上的牌直接跟着手走
        if (leftHand(d)) {
          d.ids = d.sweep.on ? [...d.sweep.seen] : d.ids;
          d.sweep = undefined;
          begin(d);
          place(d.x, d.y);
          return;
        }
        // 横着滑过去，一路把牌选上（从选中的牌开始滑就是一路取消）
        const id = document.elementFromPoint(d.x, d.y)?.closest<HTMLElement>(".rk-rack [data-tile]")?.dataset.tile;
        if (id && !d.sweep.seen.has(id)) {
          d.sweep.seen.add(id);
          const on = d.sweep.on;
          setSelected((x) => (on ? (x.includes(id) ? x : [...x, id]) : x.filter((k) => k !== id)));
          play("pick");
        }
        return;
      }
      if (!d.active && d.type === "mouse" && distance > 6) begin(d);
      if (!d.active && distance > 9 && d.type !== "mouse") {
        if (d.timer) clearTimeout(d.timer);
        const fits = (() => { const el = surface.current; return !!el && el.scrollHeight <= el.clientHeight + 4 && el.scrollWidth <= el.clientWidth + 4; })();
        if (d.inRack && (-my > Math.abs(mx) * 0.8 || leftHand(d))) begin(d); // 往上一提就拿起来
        else if (d.inRack && my > Math.abs(mx)) {
          if (my > 40) {
            pendingDrag.current = null;
            suppressClick.current = Date.now() + 400;
            setHandOpen(false);
          }
          return;
        } else if (d.inRack) {
          suppressClick.current = Date.now() + 60000;
          const on = !selectRef.current.includes(d.id);
          d.sweep = { on, seen: new Set([d.id]) };
          setSelected((x) => (on ? [...x, d.id] : x.filter((k) => k !== d.id)));
          play("pick");
          return;
        } else if (fits) begin(d); // 桌面没有要滑动的内容，直接拿牌
        else return;
      }
      if (d.active) {
        e.preventDefault();
        place(d.x, d.y);
        const dest = dropAt(d.x, d.y) ?? "", bad = refuse(d, dest);
        if (dest + bad === shown) return;
        shown = dest + bad;
        setDrag({ ids: d.ids, forbidden: bad });
        setTarget(bad ? "" : dest);
      }
    };
    const end = (e: PointerEvent) => {
      const d = pendingDrag.current;
      if (!d) return;
      if (d.timer) clearTimeout(d.timer);
      pendingDrag.current = null;
      if (d.sweep) suppressClick.current = Date.now() + 60;
      if (d.active) {
        suppressClick.current = Date.now() + 400;
        const dest = dropAt(e.clientX, e.clientY), view = snapRef.current?.view, bad = refuse(d, dest);
        const held = view?.draft?.rack ?? view?.players[view.me]?.rack ?? [];
        if (bad) {
          net.setError(bad);
          play("deny", "lose");
        } else if (dest === "rack" && d.ids.every((id) => held.includes(id))) {
          // 手牌之间挪位置：只改自己看到的顺序
          const over = document.elementsFromPoint(e.clientX, e.clientY).map((x) => x.closest<HTMLElement>(".rk-rack [data-tile]")).find((x) => x && !d.ids.includes(x.dataset.tile!));
          if (over) {
            const r = over.getBoundingClientRect();
            setOrder(reorder(rackRef.current, d.ids, over.dataset.tile!, e.clientX > r.left + r.width / 2));
            setSort("free");
            play("drop");
          }
          setSelected([]);
        } else if (dest) {
          const o = world.current!.getBoundingClientRect();
          stage.current!.dropFrom = { x: e.clientX - o.left, y: e.clientY - o.top };
          void actionRef
            .current({ type: "MOVE", tiles: d.ids, to: dest === "rack" ? { rack: true } : { meld: dest === "new" ? null : dest } })
            .then((ok) => {
              stage.current!.dropFrom = null;
              if (ok) { buzz("stamp"); setSelected([]); } else play("deny", "lose");
            });
        }
      }
      setDrag(null);
      setTarget("");
    };
    const cancel = () => {
      const d = pendingDrag.current;
      if (d?.timer) clearTimeout(d.timer);
      pendingDrag.current = null;
      setDrag(null);
      setTarget("");
    };
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest?.("input, select, textarea")) return;
      const view = snapRef.current?.view;
      if (e.key === "Escape") setSelected([]);
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && view?.current === view?.me) {
        if (e.shiftKey ? view?.canRedo : view?.canUndo) { e.preventDefault(); void actionRef.current({ type: e.shiftKey ? "REDO" : "UNDO" }); }
      }
    };
    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", key);
    return () => {
      cancel();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", key);
    };
  }, []);
  const startDrag = (e: React.PointerEvent, id: string) => {
    const inRack = !!(e.target as HTMLElement).closest(".rk-rack");
    // 没轮到自己也能选牌、理牌
    if (v!.phase !== "PLAYING" || (!inRack && (!mine || net.pending || !net.online))) return;
    if (!v!.players[v!.me].opened && oldIds.has(id)) return;
    const ids = selectRef.current.includes(id) ? selectRef.current : [id];
    const d = {
      id,
      ids,
      x: e.clientX,
      y: e.clientY,
      startX: e.clientX,
      startY: e.clientY,
      active: false,
      type: e.pointerType,
      timer: null as ReturnType<typeof setTimeout> | null,
      inRack,
    };
    pendingDrag.current = d;
    if (e.pointerType !== "mouse")
      d.timer = setTimeout(() => {
        if (pendingDrag.current === d) beginRef.current(d);
      }, inRack ? 240 : 170);
  };
  const tileButton = (
    id: string,
    interpretation?: Interpretation,
    onTable = false,
  ) => {
    const disabled = v?.phase !== "PLAYING" || (onTable && (!mine || !net.online));
    const locked = onTable && mine && !v?.players[v.me].opened && oldIds.has(id);
    const chosen = selected.includes(id);
    return (
      <button
        key={id}
        className={
          "rk-hit " +
          (chosen ? "selected " : "") +
          (onTable && newIds.includes(id) ? "arrived " : "") +
          (onTable && !oldIds.has(id) ? "fresh " : "") +
          (!onTable && drawnIds.includes(id) ? "drawn " : "") +
          (drag?.ids.includes(id) ? "lifted" : "")
        }
        data-tile={id}
        data-testid={"rk-tile-" + id}
        aria-label={
          tileName(id) +
          (interpretation?.jokers[id]
            ? "，代表" +
              colors[interpretation.jokers[id].color] +
              interpretation.jokers[id].value
            : "")
        }
        aria-pressed={chosen}
        disabled={disabled}
        onPointerDown={(e) => startDrag(e, id)}
        onClick={(e) => {
          if (e.detail > 0 && Date.now() < suppressClick.current) return;
          if (locked) {
            e.stopPropagation();
            if (!net.pending) net.setError("先用自己的手牌打满 30 分破冰，才能动桌上的牌");
            return;
          }
          const sel = selectRef.current;
          const home = onTable
            ? board.find((m) => m.tiles.includes(id))
            : undefined;
          if (
            home &&
            sel.length &&
            !sel.some((x) => home.tiles.includes(x)) &&
            !mergeMode
          ) {
            e.stopPropagation();
            move(sel, home.id);
            return;
          }
          const twice = tapped.current.id === id && e.timeStamp - tapped.current.at < 340;
          tapped.current = { id: twice ? "" : id, at: e.timeStamp };
          const whole = twice && !onTable ? wholeMeld(rack, id) : [];
          if (whole.length) {
            play("good");
            setSelected(whole);
            return;
          }
          play(sel.includes(id) ? "drop" : "pick");
          setSelected((x) => selectionAfterClick(x, id));
        }}
      >
        <TileFace id={id} interpretation={interpretation} />
      </button>
    );
  };
  const shownRack = sort === "free" ? keepOrder(order, rack) : sortRack(rack, sort);
  rackRef.current = shownRack;
  // 横屏：牌架高度固定，按宽高同时排出能放下全部手牌的最大牌面；竖屏：牌架按行数长高，平板再按屏高封顶。
  const landscapeRack =
    typeof matchMedia !== "undefined" &&
    matchMedia("(orientation: landscape) and (max-height: 760px), (orientation: landscape) and (min-width: 1100px)").matches;
  let rackRows = rack.length <= 18 ? 2 : rack.length <= 30 ? 3 : 4;
  let rackCols = Math.max(7, Math.ceil(rack.length / rackRows));
  let handW = rackWidth
    ? Math.max(
        28,
        Math.min(
          rackRows > 2 ? 46 : 54,
          Math.floor((rackWidth - 10 - 4 * (rackCols - 1)) / rackCols),
        ),
      )
    : 38;
  const wideScreen = rackWidth >= 600;
  if (landscapeRack && rackWidth && rackHeight) {
    const f = fitRack(rack.length, rackWidth - 30, rackHeight - 18, 96);
    [handW, rackRows, rackCols] = [f.w, f.rows, f.cols];
  } else if (wideScreen) {
    const f = fitRack(rack.length, rackWidth - 30, innerHeight * 0.27, 84);
    [handW, rackRows, rackCols] = [f.w, f.rows, f.cols];
  }
  const officialBoard = v?.board ?? [];
  const dirty =
    !!v?.draft &&
    (rack.length !== (officialRack?.length ?? rack.length) ||
      board.length !== officialBoard.length ||
      board.some(
        (m, i) =>
          m.id !== officialBoard[i]?.id ||
          m.tiles.join() !== officialBoard[i]?.tiles.join(),
      ));
  const drawMode = mine && !dirty;
  const splitTarget = (() => {
    if (selected.length !== 1) return null;
    const m = board.find((m) => m.tiles.includes(selected[0]));
    if (!m) return null;
    const at = m.tiles.indexOf(selected[0]);
    return at > 0 ? { meld: m.id, at } : null;
  })();
  const openDraw = drawVisible && v?.phase === "PLAYING";
  const canPick = mine && !net.pending && selected.length > 0;
  /** 选中的牌放进哪几组是合法的 */
  const joinable = useMemo(
    () => new Set(mine && selected.length ? board.filter((m) => !selected.some((x) => m.tiles.includes(x)) && validateMeld([...m.tiles, ...selected]).length).map((m) => m.id) : []),
    [mine, selected.join(), board],
  );
  const fresh = selected.length >= 3 ? validateMeld(selected)[0] : undefined;
  const tileBase = typeof innerWidth !== "undefined" && innerWidth >= 700 && innerHeight >= 600 ? 48 : 30;
  const shape = board.map((m) => m.tiles.length).join();
  useLayoutEffect(() => {
    const el = surface.current;
    if (!el || !v) return;
    const fit = () => {
      const phone = tileBase === 30 && innerHeight > innerWidth, low = tileBase === 48 ? 0.8 : phone ? 1.2 : 1;
      const { zoom: z, height } = fitZoom([...board.map((m) => m.tiles.length), ...(mine ? [3] : [])], el.clientWidth, el.clientHeight - 12, tileBase, low, 1.6, phone ? 1 : low);
      setRoomy(el.clientHeight - height > 250);
      // 自己正在摆牌时只缩不放，免得牌在手底下忽大忽小
      setAutoZoom((old) => (dirty ? Math.min(old, z) : z));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [shape, mine, dirty, tileBase, !!v]);
  // 日光跟着牌池走：满池是午后，摸掉一半多到傍晚，快见底时点灯
  const poolFull = (s?.variant === "xp" ? 160 : 106) - 14 * (v?.players.length ?? 2);
  const poolLeft = v ? v.poolCount / poolFull : 1;
  const mood = poolLeft > 0.55 ? "day" : poolLeft > 0.22 ? "dusk" : "night";
  const priorMood = useRef("");
  useEffect(() => {
    if (v && priorMood.current && priorMood.current !== mood && mood !== "day") {
      play("dusk");
      stage.current?.banner(mood === "dusk" ? "天色渐晚" : "点灯了", mood === "dusk" ? "牌池只剩一半" : `牌池只剩 ${v.poolCount} 张`, "soft", 900);
    }
    if (v) priorMood.current = mood;
  }, [mood, !!v]);
  useLayoutEffect(() => {
    if (!world.current || !fxLayer.current || !fxCanvas.current) return;
    const st = new Stage(world.current, fxLayer.current, fxCanvas.current);
    stage.current = st;
    return () => { st.dispose(); stage.current = null; };
  }, [!!v]);
  const dealt = useRef(-1);
  const boardKey = board.map((m) => m.id + m.tiles.join()).join("|");
  useLayoutEffect(() => {
    if (!v || !stage.current) return;
    const deal = dealReady.current === v.game;
    const quiet = !deal && dealt.current !== v.game;
    // 开局定完先手才发牌；中途进来或刷新直接显示
    if (deal) dealReady.current = -1;
    dealt.current = v.game;
    stage.current.sync({ seat: v.lastAction?.seat === v.me ? undefined : v.lastAction?.seat, deal, quiet });
  }, [boardKey, shownRack.join(), zoom, handW, rackCols, handOpen, drawVisible, v?.game, v?.phase]);
  // 自己刚凑成一组时亮一圈
  const legal = useRef(new Set<string>());
  useEffect(() => {
    const now = new Set(board.filter((m) => m.tiles.some((id) => !oldIds.has(id)) && validateMeld(m.tiles).length).map((m) => m.tiles.join()));
    const added = mine ? [...now].find((k) => !legal.current.has(k)) : undefined;
    if (added) stage.current?.after(stage.current.left + 40, () => { play("good"); stage.current?.ring(added.split(",")[0]); });
    legal.current = now;
  }, [boardKey, mine]);
  /** 每一手的演出：破冰、大牌、摸牌、快出完、获胜 */
  function perform(p: NonNullable<typeof prior.current>, added: string[]) {
    const st = stage.current, a = v!.lastAction;
    if (!st || !a) return;
    const who = v!.players[a.seat], me = a.seat === v!.me, land = me ? 0 : st.left;
    if (a.type === "COMMIT") {
      if (!p.opened[a.seat] && who.opened) {
        st.ice(me ? ".rk-table-section" : `[data-seat="${a.seat}"]`, me, land);
        st.banner("破冰！", me ? "现在可以动桌上的牌了" : who.name + " 打出第一手", "ice", land + 260);
        if (me) st.after(300, () => buzz("win"));
      } else if (a.count >= 5) st.banner(`一口气 ${a.count} 张`, me ? "漂亮！" : who.name, "gold", land);
      st.sweep(added, land + (me ? 60 : 0));
      if (v!.phase === "PLAYING" && who.count <= 2 && who.count > 0) {
        st.banner(me ? `你只剩 ${who.count} 张` : `${who.name} 只剩 ${who.count} 张`, me ? "再来一手就赢" : "小心！", "hot", land + 500);
        st.after(land + 500, () => play("warn"));
      }
    } else if (!me && a.count) st.drawTo(a.seat, a.count);
    if (a.type === "TIMEOUT" || a.type === "INVALID") {
      if (me) play("deny", "lose");
      st.banner(a.type === "TIMEOUT" ? "时间到" : "没摆成", `${me ? "你" : who.name}罚摸 ${a.count} 张`, "hot");
    }
    if (v!.phase === "FINISHED") {
      const won = v!.result?.winners.includes(v!.me);
      st.after(land + 500, () => { play(won ? "win" : "lose", won ? "win" : "lose"); st.rain(); });
      st.banner(v!.result?.winners.map((i) => v!.players[i].name).join("、") + " 获胜", v!.result?.blocked ? "牌池摸空，手里点数最少" : "手牌全部出完", "gold", land + 500);
    }
  }

  const voteNeedFor = (targetSeat: number) => {
    const humans = (s?.players ?? []).filter((p, i) => i !== targetSeat && !p.bot).length;
    return Math.max(1, Math.floor(humans / 2) + 1);
  };
  const sendAfk = async (action: RKAction) => {
    await send(action);
    setAfkTarget(null);
  };
  const playerStrip = (lobby = false) => (
    <div className={"rk-players " + (lobby ? "rk-seats" : "")}>
      {Array.from({ length: s?.count ?? 2 }, (_, i) => {
        const p = s?.players[i],
          vp = v?.players[i];
        const isTakenOver = !!p?.bot && !p.name.startsWith("人机") && !p.name.startsWith("🤖");
        const isOffline = !p?.bot && !!p && !p.connected;
        const tappable = !lobby && !!v && v.phase !== "FINISHED" && !!p && !p.bot && p.id !== s?.mySeat;
        return (
          <div
            key={i}
            className={"rk-player " + (v?.current === i ? "active " : "") + (tappable ? "tappable" : "")}
            data-testid={"rk-seat-" + i}
            data-seat={i}
            onClick={tappable ? () => setAfkTarget(i) : undefined}
          >
            <span className={"rk-avatar " + (vp && !vp.opened ? "iced" : "")}>{p ? nameInitial(p.name) : "+"}</span>
            <div>
              <strong>
                {lobby ? i + 1 + "号 " : ""}{p?.name ?? "等待朋友"}
                {!lobby && isTakenOver && <em className="rk-tag-bot">托管</em>}
                {!lobby && !isTakenOver && isOffline && <em className="rk-tag-off">离线</em>}
              </strong>
              <small>
                {lobby && p?.bot && !isTakenOver ? `人机 · ${p.bot === "easy" ? "简单" : "普通"}` : lobby ? (
                  p ? (
                    p.ready ? (
                      "已准备"
                    ) : p.id === s?.hostId ? (
                      "房主"
                    ) : (
                      "未准备"
                    )
                  ) : (
                    "空座位"
                  )
                ) : (
                  <>
                    <b className={"rk-count " + ((vp?.count ?? 9) <= 2 ? "hot" : "")} key={vp?.count}>{vp?.count}</b> 张{!vp?.opened && <em>未破冰</em>}
                  </>
                )}
              </small>
            </div>
            {lobby && host && p && !p.bot && p.id !== s?.mySeat && <KickButton name={p.name} onKick={() => void send({ type: "KICK", playerId: p.id })} />}
            {lobby && host && p?.bot && <button type="button" className="rk-offline" onClick={() => void send({ type: "REMOVE_BOT", playerId: p.id })} aria-label={`移除${p.name}`}>移除</button>}
            {lobby && p && !p.connected && (
              <span className="rk-offline" title="暂时离线">
                ·
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
  const menuPanel = menu && (
    <div className="rk-menu" role="dialog" aria-label="房间菜单">
      <button
        onClick={() => {
          setSound(!sound);
          setSoundOn(!sound);
        }}
        aria-pressed={sound}
      >
        音效 <b>{sound ? "已开" : "已关"}</b>
      </button>
      <button
        onClick={() => {
          const n = !haptics;
          setHaptics(n);
          try {
            localStorage.setItem("rk-vibrate", n ? "1" : "0");
          } catch {}
        }}
        aria-pressed={haptics}
      >
        震动 <b>{haptics ? "已开" : "已关"}</b>
      </button>
      <button
        onClick={() => {
          setRules(true);
          setMenu(false);
        }}
      >
        查看规则
      </button>
      <div className="rk-menu-actions" />
      <a href="/">退出房间</a>
      <button onClick={() => setMenu(false)}>收起菜单</button>
    </div>
  );
  return tokenRoomView(net, "rk", !!credentials.code, "rk-btn", (
    <main
      ref={world}
      data-mood={v ? mood : "day"}
      className={
        "rk-world " +
        (mine ? "rk-mine " : "") +
        (openDraw ? "rk-dealing " : "") +
        (!v ? "rk-lobby-world " : "") +
        (s?.variant === "xp" ? "rk-xp" : "")
      }
    >
      <div className="rk-light" aria-hidden="true">
        <i className="day" />
        {v && poolLeft < 0.65 && <i className="dusk" />}
        {v && poolLeft < 0.32 && <i className="night" />}
        <i className="felt" />
      </div>
      <div className="rk-shell">
        <header className="rk-top">
          <a href="/" aria-label="返回桌游合集">
            <img src={assets + "logo.webp"} alt="Rummikub" />
          </a>
          <span className="rk-room-code">{s ? "房间 " + s.code : "拉密"}</span>
          {s?.variant === "xp" && <b className="rk-variant-badge">XP</b>}
          {v && (
            <span className="rk-pool" title={"牌池还剩 " + v.poolCount + " 张"}>
              <img src={assets + "table/pouch.webp"} alt="" />
              <span>池 <b key={v.poolCount}>{v.poolCount}</b></span>
            </span>
          )}
          {v && v.deadline !== null && v.phase === "PLAYING" && (
            <Clock deadline={v.deadline} offset={net.offset} total={TURN_SECONDS[v.minutes ?? 1] || 100} mine={mine} />
          )}
          <button
            className="rk-menu-toggle"
            aria-label="打开房间菜单"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            ☰
          </button>
        </header>
        <div className="rk-room-actions" />
        {!net.online && (
          <div className="rk-connection" role="status">
            重连中…
          </div>
        )}
        {menuPanel}
        {!menu && <div className="rk-menu-actions" hidden />}
        {v && s?.vote && (
          <div className="rk-afk-vote" data-testid="rk-afk-vote" role="status">
            {s.vote.target === v.me ? (
              <>
                <span className="rk-afk-vote-msg">大家觉得你可能挂机了…</span>
                <button className="rk-btn rk-afk-pri" data-testid="rk-afk-here" disabled={net.pending} onClick={() => void sendAfk({ type: "VOTE_NO" })}>我还在！</button>
              </>
            ) : (
              <>
                <span className="rk-afk-vote-msg">
                  {s.players[s.vote.by]?.name} 发起投票：让人机接替 {s.players[s.vote.target]?.name}（{s.vote.yes.length}/{s.vote.need}）
                </span>
                <div className="rk-afk-vote-acts">
                  {s.vote.by === v.me ? (
                    <button className="rk-btn" data-testid="rk-afk-cancel" disabled={net.pending} onClick={() => void sendAfk({ type: "VOTE_NO" })}>撤回</button>
                  ) : s.vote.yes.includes(v.me) ? (
                    <button className="rk-btn" data-testid="rk-afk-no" disabled={net.pending} onClick={() => void sendAfk({ type: "VOTE_NO" })}>改为不同意</button>
                  ) : (
                    <button className="rk-btn rk-afk-pri" data-testid="rk-afk-yes" disabled={net.pending} onClick={() => void sendAfk({ type: "VOTE_KICK", seat: s.vote!.target })}>同意</button>
                  )}
                </div>
              </>
            )}
          </div>
        )}
        {afkTarget !== null && s?.players[afkTarget] && (
          <div className="rk-afk-modal" role="dialog" aria-label="挂机处理" data-testid="rk-afk-sheet" onClick={() => setAfkTarget(null)}>
            <div className="rk-afk-card" onClick={(e) => e.stopPropagation()}>
              <h3>{s.players[afkTarget].name} 好像挂机了？</h3>
              <p className="rk-afk-tip">接替后，人机会替他把这局打完，他会被移出本局。</p>
              <div className="rk-afk-acts">
                {host ? (
                  <button className="rk-btn rk-afk-pri" data-testid="rk-afk-takeover" disabled={net.pending} onClick={() => void sendAfk({ type: "TAKEOVER", seat: afkTarget })}>让人机接替他</button>
                ) : (
                  <button className="rk-btn rk-afk-pri" data-testid="rk-afk-vote-btn" disabled={net.pending} onClick={() => void sendAfk({ type: "VOTE_KICK", seat: afkTarget })}>
                    发起投票让人机接替（需要 {voteNeedFor(afkTarget)} 票）
                  </button>
                )}
                <button className="rk-btn" onClick={() => setAfkTarget(null)}>取消</button>
              </div>
            </div>
          </div>
        )}
        {s?.kicked ? (
          <section className="rk-kicked" data-testid="rk-kicked">
            <div className="rk-kicked-card">
              <h2>你已被移出本局</h2>
              {credentials.code ? (
                <p className="rk-kicked-note">这局结束后会自动回到房间，语音不受影响。</p>
              ) : (
                <>
                  <p className="rk-kicked-note">你的座位已由人机接替继续完成本局。</p>
                  <a className="rk-btn rk-afk-pri" href="/?game=rk">回到拉密大厅</a>
                </>
              )}
            </div>
          </section>
        ) : !v ? (
          <section className="rk-lobby">
            <div className="rk-lobby-brand">
              <img
                className="rk-cover"
                src={assets + "table/box.webp"}
                alt="官方 Rummikub Classic 包装盒"
              />
              <span>经典原版</span>
              <h1>
                拉密 <small>Rummikub</small>
              </h1>
              <p>和朋友，把每一张牌放到恰好的位置。</p>
            </div>
            <div className="rk-lobby-main">
              {s?.mySeat ? (
                <>
                  <div className="rk-lobby-title">
                    <span>朋友的牌桌</span>
                    <h2>
                      {s.count - s.players.length > 0
                        ? "还差 " + (s.count - s.players.length) + " 人"
                        : "人齐了，准备开局"}
                    </h2>
                    <p>
                      房间 <b>{s.code}</b> · {s.count} 人 ·{" "}
                      {s.variant === "xp" ? "XP 160 张" : "原版 106 张"} ·{" "}
                      {s.games} 局 ·{" "}
                      {s.minutes ? TURN_SECONDS[s.minutes] + " 秒/回合" : "不限时"}
                    </p>
                  </div>
                  {playerStrip(true)}
                  <div className="rk-settings">
                    <label>
                      玩法
                      <select
                        aria-label="拉密玩法"
                        value={s.variant ?? "classic"}
                        disabled={!host || net.pending}
                        onChange={(e) =>
                          void send({
                            type: "SET_SETTINGS",
                            variant: e.target.value as "classic" | "xp",
                          })
                        }
                      >
                        <option value="classic">原版 · 106 张</option>
                        <option value="xp">XP · 160 张</option>
                      </select>
                    </label>
                    <label>
                      人数
                      <select
                        aria-label="本局人数"
                        value={s.count}
                        disabled={!host || net.pending}
                        onChange={(e) =>
                          void send(
                            settingsForPlayerCount(Number(e.target.value)),
                          )
                        }
                      >
                        {[2, 3, 4, 5, 6].map((n) => (
                          <option key={n} value={n}>
                            {n}
                            {n >= 5 ? " · XP" : ""}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      计时
                      <select
                        aria-label="每回合计时"
                        value={s.minutes}
                        disabled={!host || net.pending}
                        onChange={(e) =>
                          void send({
                            type: "SET_SETTINGS",
                            minutes: Number(e.target.value) as 0 | 1 | 2,
                          })
                        }
                      >
                        <option value="1">100 秒</option>
                        <option value="2">200 秒</option>
                        <option value="0">不限</option>
                      </select>
                    </label>
                    <label>
                      局数
                      <input
                        aria-label="约定局数"
                        type="number"
                        min="1"
                        max="100"
                        defaultValue={s.games}
                        key={s.games}
                        disabled={!host || net.pending}
                        onBlur={(e) => {
                          if (Number(e.target.value) !== s.games)
                            void send({
                              type: "SET_SETTINGS",
                              games: Number(e.target.value),
                            });
                        }}
                      />
                    </label>
                  </div>
                  <button
                    className="rk-invite"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(
                          location.origin + "/?game=rk&room=" + s.code,
                        );
                        setCopied(true);
                      } catch {
                        net.setError(
                          "邀请链接：" +
                            location.origin +
                            "/?game=rk&room=" +
                            s.code,
                        );
                      }
                    }}
                  >
                    {copied ? "✓ 邀请链接已复制" : "复制邀请链接 ↗"}
                  </button>
                  {host && s.variant === "classic" && (
                    <div className="rk-lobby-actions" style={{ flexWrap: "wrap" }}>
                      <label>人机难度 <select value={botLevel} onChange={(e) => setBotLevel(e.target.value === "easy" ? "easy" : "normal")}>
                        <option value="easy">简单</option><option value="normal">普通</option>
                      </select></label>
                      <button type="button" data-testid="rk-add-bot" disabled={net.pending || !net.online || s.players.length >= s.count}
                        onClick={() => void send({ type: "ADD_BOT", level: botLevel })}>＋ 人机</button>
                    </div>
                  )}
                  <div className="rk-lobby-actions">
                    <button
                      onClick={() => void send({ type: "READY" })}
                      disabled={net.pending || !net.online}
                    >
                      {s.players.find((p) => p.id === s.mySeat)?.ready
                        ? "取消准备"
                        : "我准备好了"}
                    </button>
                    {host && (
                      <button
                        className="rk-primary"
                        data-testid="rk-start"
                        disabled={
                          net.pending ||
                          s.players.length !== s.count ||
                          !s.players.every((p) => p.ready)
                        }
                        onClick={() => void send({ type: "START" })}
                      >
                        开始牌局
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <h2>{room ? "加入朋友的牌桌" : "今晚，来一局拉密"}</h2>
                  <label className="rk-field">
                    你的昵称
                    <input
                      aria-label="你的昵称"
                      maxLength={12}
                      value={name}
                      onChange={(e) => { setName(e.target.value); setNickname(e.target.value); }}
                      placeholder="朋友怎么称呼你"
                    />
                  </label>
                  <label className="rk-field">
                    房间号
                    <input
                      aria-label="房间号"
                      value={room}
                      readOnly={hasRoomInvitation()}
                      maxLength={4}
                      onChange={(e) => setRoom(e.target.value.toUpperCase())}
                      placeholder="输入 4 位房间号"
                    />
                  </label>
                  <button
                    className="rk-primary"
                    data-testid="rk-create"
                    disabled={net.pending || !net.online || !name.trim()}
                    onClick={() =>
                      room ? void net.join(room, name) : !hasRoomInvitation() && void net.create(name)
                    }
                  >
                    {net.pending ? "正在入座…" : room || hasRoomInvitation() ? "加入房间" : "创建房间"}
                  </button>
                  {room && !hasRoomInvitation() && (
                    <button
                      onClick={() => {
                        setRoom("");
                        history.replaceState(null, "", "/?game=rk");
                      }}
                    >
                      创建自己的房间
                    </button>
                  )}
                  <p className="rk-entry-note">
                    {!s
                      ? "2–6 人 · 5–6 人使用 XP 160 张"
                      : s.variant === "xp"
                        ? "5–6 人 · XP 160 张 · 4 张百搭牌"
                        : "2–4 人 · 原版 106 张"}{" "}
                    · 每人 14 张起手
                  </p>
                </>
              )}
            </div>
          </section>
        ) : (
          <>
            <div className="rk-game">
              <section className="rk-table-section" aria-label="公共桌面">
                {roomy && manualZoom === null && <img className="rk-tea" src={assets + "table/tea.webp"} alt="" />}
                <div className="rk-table-heading">
                  {mine && !v.players[v.me].opened ? (
                    <div className="rk-progress">
                      <span>破冰 <b>{v.validation?.points ?? 0}/30 分</b></span>
                      <progress max="30" value={v.validation?.points ?? 0} />
                    </div>
                  ) : v.lastAction ? (
                    <div className="rk-log" aria-live="polite" key={v.players[v.lastAction.seat].name + v.poolCount + v.lastAction.count}>
                      {v.players[v.lastAction.seat].name}{" "}
                      {v.lastAction.type === "COMMIT"
                        ? "打出 " + v.lastAction.count + " 张"
                        : v.lastAction.type === "DRAW"
                          ? "摸了 " + v.lastAction.count + " 张"
                          : v.lastAction.type === "TIMEOUT"
                            ? "超时，已还原 · 罚摸 " + v.lastAction.count + " 张"
                            : "操作未完成，已还原 · 罚摸 " + v.lastAction.count + " 张"}
                    </div>
                  ) : (
                    <div className="rk-log">第 {v.game} 局 · 共 {s?.games} 局</div>
                  )}
                  <div className="rk-tools">
                    <button
                      aria-label="缩小桌面"
                      onClick={() =>
                        setZoom((z) =>
                          Math.max(0.7, Math.round((z - 0.1) * 10) / 10),
                        )
                      }
                    >
                      −
                    </button>
                    <button className="rk-zoom" aria-label="自动调整桌面大小" aria-pressed={manualZoom === null} onClick={() => setManualZoom(null)}><span>{Math.round(zoom * 100)}%</span></button>
                    <button
                      aria-label="放大桌面"
                      onClick={() =>
                        setZoom((z) =>
                          Math.min(1.6, Math.round((z + 0.1) * 10) / 10),
                        )
                      }
                    >
                      +
                    </button>
                    {mine && board.length >= 2 && (
                      <button
                        onClick={() => {
                          setMergeMode(!mergeMode);
                          setMerge([]);
                        }}
                        aria-pressed={mergeMode}
                      >
                        选组
                      </button>
                    )}
                  </div>
                </div>
                {mergeMode && (
                  <div className="rk-merge-bar">
                    <span>点选要合并的组合</span>
                    <button
                      disabled={merge.length < 2 || net.pending}
                      onClick={() =>
                        void send({ type: "MERGE", melds: merge }).then(
                          (ok) => ok && setMergeMode(false),
                        )
                      }
                    >
                      合并 {merge.length} 组
                    </button>
                  </div>
                )}
                <div
                  className="rk-table-scroll"
                  ref={surface}
                  onPointerDownCapture={(e) => {
                    if (e.pointerType !== "touch") return;
                    touch.current.set(e.pointerId, {
                      x: e.clientX,
                      y: e.clientY,
                    });
                    if (touch.current.size === 2) {
                      const [a, b] = [...touch.current.values()];
                      pinch.current = {
                        distance: Math.hypot(a.x - b.x, a.y - b.y),
                        zoom: zoomRef.current,
                      };
                      if (pendingDrag.current?.timer)
                        clearTimeout(pendingDrag.current.timer);
                      pendingDrag.current = null;
                      setDrag(null);
                    } else pan.current = { x: e.clientX, y: e.clientY };
                  }}
                  onPointerMove={(e) => {
                    if (
                      e.pointerType !== "touch" ||
                      !touch.current.has(e.pointerId)
                    )
                      return;
                    touch.current.set(e.pointerId, {
                      x: e.clientX,
                      y: e.clientY,
                    });
                    if (touch.current.size === 2 && pinch.current) {
                      const [a, b] = [...touch.current.values()];
                      setZoom(
                        Math.max(
                          0.7,
                          Math.min(
                            1.6,
                            (pinch.current.zoom *
                              Math.hypot(a.x - b.x, a.y - b.y)) /
                              pinch.current.distance,
                          ),
                        ),
                      );
                    } else if (
                      pan.current &&
                      surface.current &&
                      !pendingDrag.current?.active
                    ) {
                      if (
                        Math.abs(pan.current.x - e.clientX) +
                          Math.abs(pan.current.y - e.clientY) >
                        2
                      )
                        suppressClick.current = Date.now() + 300;
                      surface.current.scrollBy(
                        pan.current.x - e.clientX,
                        pan.current.y - e.clientY,
                      );
                      pan.current = { x: e.clientX, y: e.clientY };
                    }
                  }}
                  onPointerUp={(e) => {
                    touch.current.delete(e.pointerId);
                    pinch.current = null;
                    pan.current = null;
                  }}
                  onPointerCancel={(e) => {
                    touch.current.delete(e.pointerId);
                    pinch.current = null;
                    pan.current = null;
                  }}
                >
                  <div
                    className={
                      "rk-table-content " +
                      (canPick ? "picking" : "")
                    }
                    onClick={(e) => {
                      if (
                        mine &&
                        selected.length &&
                        !net.pending &&
                        Date.now() >= suppressClick.current &&
                        !(e.target as HTMLElement).closest("button, .rk-meld")
                      )
                        move(selected, null);
                    }}
                    style={{ "--tw": Math.round(tileBase * zoom * 10) / 10 + "px" } as React.CSSProperties}
                    data-testid="rk-table"
                  >
                    {!board.length && (
                      <div className="rk-empty">
                                                <h2>好牌，从这一手开始</h2>
                        <p>
                          {mine
                            ? "选中手牌，点下方「新建一组」"
                            : "等待朋友打出第一组牌"}
                        </p>
                      </div>
                    )}
                    {board.map((m, i) => {
                      const interpretation = validateMeld(m.tiles)[0];
                      // 才放了一两张不算错，只提示还差几张
                      const short = !interpretation && m.tiles.length < 3;
                      const old = v.board.find((b) => b.id === m.id);
                      const changed =
                        !!old &&
                        JSON.stringify(old.tiles) !== JSON.stringify(m.tiles);
                      return (
                        <div
                          key={m.id}
                          className={
                            "rk-meld " +
                            (!interpretation ? (short ? "short " : "invalid ") : "") +
                            (joinable.has(m.id) ? "joinable " : "") +
                            (changed || (mine && !old) ? "changed " : "") +
                            (target === m.id ? "drop-target " : "") +
                            (merge.includes(m.id) ? "merge-selected" : "")
                          }
                          data-rk-drop={m.id}
                          data-testid={"rk-meld-" + m.id}
                          onClick={(e) => {
                            if (
                              !mine ||
                              !selected.length ||
                              mergeMode ||
                              net.pending ||
                              Date.now() < suppressClick.current ||
                              (e.target as HTMLElement).closest("button") ||
                              selected.some((x) => m.tiles.includes(x))
                            )
                              return;
                            e.stopPropagation();
                            move(selected, m.id);
                          }}
                        >
                          <span className="rk-meld-number">
                            {String(i + 1).padStart(2, "0")}
                          </span>
                          {mergeMode && (
                            <button
                              className="rk-group-check"
                              aria-label={"选择第 " + (i + 1) + " 组"}
                              aria-pressed={merge.includes(m.id)}
                              onClick={() =>
                                setMerge((x) =>
                                  x.includes(m.id)
                                    ? x.filter((id) => id !== m.id)
                                    : [...x, m.id],
                                )
                              }
                            >
                              {merge.includes(m.id) ? "☑" : "□"}
                            </button>
                          )}
                          <div className="rk-meld-tiles">
                            {m.tiles.map((id, j) => (
                              <div className="rk-table-slot" key={id}>
                                {tileButton(id, interpretation, true)}
                              </div>
                            ))}
                          </div>
                          {!interpretation && (
                            <small className="rk-meld-error">
                              {m.tiles.length < 3
                                ? "还差 " + (3 - m.tiles.length) + " 张"
                                : "数字不连续或颜色不合法"}
                            </small>
                          )}
                        </div>
                      );
                    })}
                    {mine && (
                      <button
                        className={
                          "rk-new-group " +
                          (target === "new" ? "drop-target" : "")
                        }
                        data-rk-drop="new"
                        data-testid="rk-new-group"
                        disabled={net.pending}
                        onClick={() => move(selected, null)}
                      >
                        <b>＋</b>
                        <span>新建一组{fresh && <small>{fresh.kind === "run" ? "顺子" : "同数"} {fresh.score} 分</small>}</span>
                      </button>
                    )}
                  </div>
                </div>
                <div className="rk-quick">
                {mine && splitTarget && !drag && (
                  <button
                    className="rk-quick-new rk-quick-split"
                    data-testid="rk-quick-split"
                    disabled={net.pending}
                    onClick={() =>
                      void send({
                        type: "SPLIT",
                        meld: splitTarget.meld,
                        at: splitTarget.at,
                      })
                    }
                  >
                    ✂ 从这张牌前面拆开
                  </button>
                )}
                {mine && selected.length > 0 && !drag && (
                  <button
                    className="rk-quick-new"
                    data-testid="rk-quick-new"
                    disabled={net.pending}
                    onClick={() => move(selected, null)}
                  >
                    {selected.every((id) => board.some((m) => m.tiles.includes(id)))
                      ? "⇱ 把选中的 " + selected.length + " 张拿出来单独成组"
                      : "＋ 用选中的 " + selected.length + " 张新建一组"}
                    {fresh && <small>{fresh.kind === "run" ? "顺子" : "同数"} {fresh.score} 分</small>}
                  </button>
                )}
                </div>
              </section>
              <aside className="rk-sidebar">
                {playerStrip()}
                <section
                  className={"rk-hand " + (handOpen ? "" : "collapsed")}
                  data-rk-drop="rack"
                  aria-label="我的牌架"
                >
                  <div
                    className="rk-hand-heading"
                    onPointerDown={(e) => (handSwipe.current = e.clientY)}
                    onPointerUp={(e) => {
                      const y0 = handSwipe.current;
                      handSwipe.current = null;
                      if (y0 === null) return;
                      if (e.clientY - y0 > 24) setHandOpen(false);
                      else if (y0 - e.clientY > 24) setHandOpen(true);
                    }}
                  >
                    <button
                      className="rk-hand-toggle"
                      aria-expanded={handOpen}
                      aria-label={handOpen ? "收起牌架" : "展开牌架"}
                      onClick={() => setHandOpen((o) => !o)}
                    >
                      <i aria-hidden="true" />
                      <h2>
                        我的牌架 <span>{rack.length} 张</span>
                        <em>{selected.length ? "已选 " + selected.length + " 张" : handOpen ? "下拉收起" : "上拉展开"}</em>
                      </h2>
                    </button>
                    <div className="rk-sort">
                      <button
                        aria-pressed={sort === "color"}
                        onClick={() => setSort("color")}
                      >
                        按颜色
                      </button>
                      <button
                        aria-pressed={sort === "number"}
                        onClick={() => setSort("number")}
                      >
                        按数字
                      </button>
                      {(sort === "free" || order.length > 0) && (
                        <button aria-pressed={sort === "free"} onClick={() => setSort("free")}>
                          自己排
                        </button>
                      )}
                    </div>
                  </div>
                  <div
                    className={
                      "rk-rack " + (target === "rack" ? "rack-target" : "")
                    }
                    ref={rackArea}
                  >
                    <div
                      className="rk-rack-tiles"
                      style={
                        {
                          "--tw": handW + "px",
                          "--cols": rackCols,
                          "--row": Math.round(handW * 1.37) + Math.max(9, Math.round(handW * 0.2)) + "px",
                        } as React.CSSProperties
                      }
                    >
                      {shownRack.map((id) => tileButton(id))}
                    </div>
                  </div>
                </section>
                <div className={"rk-secondary " + (mine ? "" : "rk-idle")}>
                  <button
                    disabled={!mine || net.pending || !v.canUndo}
                    onClick={() => void send({ type: "UNDO" })}
                  >
                    <i aria-hidden="true">↶</i><span>撤销</span>
                  </button>
                  <button
                    disabled={!mine || net.pending || !v.canRedo}
                    onClick={() => void send({ type: "REDO" })}
                  >
                    <i aria-hidden="true">↷</i><span>重做</span>
                  </button>
                  <button
                    disabled={!mine || net.pending || !dirty}
                    onClick={() => void send({ type: "RESET" })}
                  >
                    <i aria-hidden="true">⟲</i><span>全部还原</span>
                  </button>
                </div>
                <div
                  className={"rk-action-wrap " + (net.error ? "rejected" : "")}
                >
                  <ActionDock
                    hint={
                      mine
                        ? drawMode
                          ? selected.length
                            ? joinable.size
                              ? "亮起的组能接，点一下放进去"
                              : "点「新建一组」，或拖到桌上"
                            : "点牌、横滑选牌，往上一拖就上桌"
                          : v.validation?.ok
                            ? "都摆对了，可以确认"
                            : v.validation?.reason
                        : finished ? "这局打完了" : `等 ${v.players[v.current].name} 出牌，你可以先理牌`
                    }
                  >
                    <button
                      className={"rk-primary " + (drawMode ? "draw " : mine && v.validation?.ok ? "go " : "")}
                      data-testid="rk-commit"
                      disabled={
                        !mine ||
                        net.pending ||
                        !net.online ||
                        (!drawMode && !v.validation?.ok)
                      }
                      onClick={() =>
                        void send({ type: drawMode ? "DRAW" : "COMMIT" })
                      }
                    >
                      {net.pending ? (
                        <>
                          <span className="rk-spinner" aria-hidden="true" />
                          正在确认…
                        </>
                      ) : drawMode ? (
                        "摸牌并结束"
                      ) : mine ? (
                        "确认出牌"
                      ) : (
                        finished ? "本局结束" : "等待朋友出牌"
                      )}
                    </button>
                  </ActionDock>
                </div>
              </aside>
            </div>
            {openDraw && (
              <div
                className="rk-overlay rk-start-draw"
                role="dialog"
                aria-label="抽牌定先手"
              >
                <div className="rk-dialog">
                  <span className="rk-eyebrow">翻开第一张牌</span>
                  <h2>谁先开始？</h2>
                  <p>每人抽一张，最大点数先手。</p>
                  <div className="rk-draw-tiles">
                    {v.startDraw.map((d, i) => (
                      <div key={i} className={d.seat === v.current ? "best" : ""} style={{ animationDelay: i * 160 + "ms" }}>
                        <TileFace id={d.tile} />
                        <strong>{v.players[d.seat].name}</strong>
                      </div>
                    ))}
                  </div>
                  <p>
                    <b>{v.players[v.current].name}</b> 先手
                  </p>
                  <button
                    className="rk-primary"
                    onClick={() => setDrawVisible(false)}
                  >
                    开始这一局
                  </button>
                </div>
              </div>
            )}
            {v.phase === "FINISHED" && resultOpen && (
              <div
                className="rk-overlay rk-results"
                role="dialog"
                aria-label="单局结算"
              >
                <section className="rk-dialog">
                  <span className="rk-eyebrow">第 {v.game} 局结束</span>
                  <h1>
                    {v.result?.winners.map((i) => v.players[i].name).join("、")}{" "}
                    <span className="rk-winner-label">获胜</span>
                  </h1>
                  <p>
                    {v.result?.blocked
                      ? "牌池已空，按剩余手牌点差计分"
                      : "所有手牌都找到了位置。漂亮的一手！"}
                  </p>
                  <div className="rk-score-list">
                    {v.players.map((p, i) => (
                      <div className={"rk-score-row " + (v.result!.winners.includes(i) ? "won" : "")} key={i} style={{ animationDelay: i * 110 + "ms" }}>
                        <div>
                          <strong>{p.name}</strong>
                          <b
                            className={
                              v.result!.scores[i] >= 0 ? "positive" : ""
                            }
                          >
                            {v.result!.scores[i] > 0 ? "+" : ""}
                            {v.result!.scores[i]}
                          </b>
                        </div>
                        <div className="rk-revealed">
                          {p.rack?.map((id) => (
                            <span key={id}>
                              <TileFace id={id} />
                            </span>
                          ))}
                        </div>
                        <small>
                          累计 {p.score} 分 · {p.wins} 胜
                        </small>
                      </div>
                    ))}
                  </div>
                  {host && v.game < (s?.games ?? 0) ? (
                    <button
                      className="rk-primary"
                      onClick={() => void send({ type: "NEXT_GAME" })}
                      disabled={net.pending}
                    >
                      下一局
                    </button>
                  ) : (
                    <p>
                      {v.game >= (s?.games ?? 0)
                        ? "本场结束，感谢一起玩牌"
                        : "等待房主开启下一局"}
                    </p>
                  )}
                  <a href="/">返回桌游合集</a>
                </section>
              </div>
            )}
          </>
        )}
        {net.online &&
          (net.error ||
            (v?.lastAction?.seat === v?.me &&
              v?.lastAction?.type === "TIMEOUT")) && (
            <div className="rk-toast" role="status">
              {net.error ||
                "超时，桌面已还原 · 罚摸 " + v?.lastAction?.count + " 张"}
            </div>
          )}
        {drag && (
          <div
            ref={ghost}
            className={"rk-drag-ghost " + (drag.forbidden ? "forbidden" : "")}
          >
            <div>
              {drag.ids.slice(0, 6).map((id, i, all) => (
                <span key={id} style={{ transform: `rotate(${(i - (all.length - 1) / 2) * 3}deg)` }}><TileFace id={id} /></span>
              ))}
              {drag.ids.length > 6 && <b>+{drag.ids.length - 6}</b>}
            </div>
            {drag.forbidden && <p>⊘ {drag.forbidden}</p>}
          </div>
        )}
        {rules && (
          <div
            className="rk-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="拉密规则"
          >
            <section className="rk-dialog rk-rule-dialog">
              <span className="rk-eyebrow">经典拉密</span>
              <h2>把手牌，组合成可能</h2>
              <ol>
                <li>
                  {s?.variant === "xp"
                    ? "本房间为 XP：5–6 人、160 张牌，每色数字 3 张、4 张百搭牌。"
                    : "本房间为原版：2–4 人、106 张牌，每色数字 2 张、2 张百搭牌。"}
                  每人起手 14 张。
                </li>
                <li>
                  同数字 3–4 张，颜色各不相同；或同色至少 3 张连续数字，13
                  后不能接 1。
                </li>
                <li>
                  第一次出牌只用自己的手牌，总分至少 30；Joker
                  按代表的数字计分。
                </li>
                <li>
                  破冰后的回合可拆、移、重组桌面，但确认时所有组合都必须合法，桌面牌不能回手。
                </li>
                <li>
                  释放的 Joker 必须本回合用回新组合，并至少打出一张自己的手牌。
                </li>
                <li>
                  不出牌时摸 1 张结束。本房间超时或确认非法会还原并罚摸 3
                  张（普通超时与纸质版摸 1 张有差异）。
                </li>
                <li>
                  最先出完手牌获胜；剩余 Joker 计 30
                  分。空池后一轮无人出牌，按最低剩余点数结算。
                </li>
              </ol>
              <button className="rk-primary" onClick={() => setRules(false)}>
                知道了，回到牌桌
              </button>
            </section>
          </div>
        )}
      </div>
      <div className="rk-fx" ref={fxLayer} aria-hidden="true" />
      <canvas className="rk-bits" ref={fxCanvas} aria-hidden="true" />
    </main>
  ), v ? ".rk-menu-actions" : ".rk-room-actions");
}
