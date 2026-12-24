import "./experience.css";
import "./dbd/table.css";
import { useMemo, useState, useEffect, useRef } from "react";
import {
  createGame,
  reduce,
  RuleError,
  getControls,
  currentActor,
  previewRoutes,
  carrySteps,
  actorName,
  commandFields,
  roomName,
  cardNames,
  itemActions,
} from "../../../packages/game-engine/src/index.ts";
import type {
  GameState,
  Command,
  CreateOptions,
  Card,
} from "../../../packages/shared/src/types.ts";
import { maps, chars } from "../../../packages/game-engine/src/data.ts";
import { SettingsButton, useSettings } from "./Settings.tsx";
import { Token } from "./Token.tsx";
import { Board } from "./Board.tsx";
import { GameExperience } from "./GameExperience.tsx";
import { EventJournal } from "./EventJournal.tsx";
import { RoomSheet } from "./RoomSheet.tsx";
import { SceneFx } from "./SceneFx.tsx";
import { usePhone, usePhoneExperience } from "./phone-experience.ts";
import { skillRouteActions } from "./ui-actions.ts";
import { PhoneSetup } from "./PhoneSetup.tsx";
import type { NetBinding } from "./net.ts";
import { InvitePanel } from "./Online.tsx";
import { phases, triggerNames, itemInfo } from "./labels.ts";
import { usePlayback } from "./dbd/playback.ts";
import { Announcer } from "./dbd/Announcer.tsx";
import { DiceTray } from "./dbd/DiceTray.tsx";
import { Dock, MyCard } from "./dbd/Dock.tsx";
import { Final } from "./dbd/Final.tsx";
import { Header } from "./dbd/Header.tsx";
import { Parameters } from "./dbd/Parameters.tsx";
import { Standee } from "./dbd/Standee.tsx";
import { Sheets, type SheetKind } from "./dbd/Sheets.tsx";
import { TapButton } from "./TapButton.tsx";
type Form = { kind: string; id: string };
declare global {
  interface Window {
    render_game_to_text: () => string;
    advanceTime: (ms: number) => void;
  }
}
export function App({ net }: { net?: NetBinding } = {}) {
  const phone = usePhone();
  const settings = useSettings();
  const [pending, setPending] = useState(false);
  const sending = useRef(false);
  const [sheet, setSheet] = useState<SheetKind | null>(null);
  /** 结算页先收起来看地图 */
  const [looking, setLooking] = useState(false);
  const [inspect, setInspect] = useState<string | null>(null);
  const [localState, setState] = useState<GameState | null>(null);
  // 联机时以服务器发来的视图为准，避免本地副本与版本号短暂不一致
  const latest = net ? net.view : localState;
  // 画面按顺序一步一步演：state 是此刻演到的局面，演完才等于 latest
  const show = usePlayback(latest, net?.version ?? 0, settings.effectiveAnimations);
  const state = show.state;
  const [invite, setInvite] = useState(false);
  const [options, setOptions] = useState<CreateOptions>({
    seed: 1701,
    mapId: "macmillan_estate",
    survivors: ["dwight", "claudette", "jake", "ace"],
    killer: "trapper",
  });
  const [playerCount, setPlayerCount] = useState("5");
  const [viewer, setViewer] = useState<string | null>(null),
    [locked, setLocked] = useState(false);
  const [selected, setSelected] = useState<string | null>(null),
    [plan, setPlan] = useState<Card[]>([]),
    [form, setForm] = useState<Form | null>(null);
  const [error, setError] = useState("");
  const [route, setRoute] = useState<Array<{ pathId: string; to: string }>>([]),
    [diceCount, setDiceCount] = useState(1);
  const control = useMemo(() => {
    if (!state) return null;
    if (!net) return getControls(state);
    // 联机：计划阶段所有玩家同时秘密选牌，各自为自己尚未计划的角色操作
    if (state.phase === "PLANNING" && !state.window && !state.choice) {
      const pendingPublic = state.publicPlans.find(
        (x) => !state.plans[x] && !state.actors[x].hookId,
      );
      const order = pendingPublic
        ? [pendingPublic]
        : [...state.survivors, state.killerId];
      const mine = order.find(
        (x) =>
          !state.plans[x] &&
          !state.actors[x].hookId &&
          state.actors[x].ownerId === net.seat,
      );
      if (mine)
        return {
          actorId: mine,
          actions: [],
          hand: state.hands[net.seat] as Card[],
          planCount: state.actors[mine].side === "killer" ? 2 : 1,
        };
    }
    const actorId = currentActor(state);
    if (!actorId || state.actors[actorId].ownerId !== net.seat)
      return { actorId, actions: [], hand: [] as Card[], planCount: 0 };
    return getControls(state);
  }, [state, net?.seat]);
  const id = control?.actorId ?? null,
    owner = id && state ? state.actors[id].ownerId : null;
  // 联机时没有交接遮挡；轮到别人时显示"等待"，棋盘照常可见
  const waiting = !!net && !!state && !state.winner && owner !== net.seat;
  const masked =
    !net && !!state && !state.winner && (locked || viewer !== owner);
  usePhoneExperience(
    !!state,
    !!state && !waiting && !masked && !state.winner,
    id,
  );
  // 换到下一轮、下一阶段：清掉没提交的选牌；轮到新的一步：收起翻开的资料
  useEffect(() => setPlan([]), [state?.phase, state?.round]);
  useEffect(() => setSheet((s) => (s === "more" || s === "journal" ? s : null)), [id, state?.phase, state?.choice?.kind]);
  useEffect(() => setLooking(false), [state?.winner]);
  const current = id && state ? state.actors[id] : null;
  function start() {
    try {
      let o = { ...options };
      if (playerCount !== "5") {
        const ownerCount = Number(playerCount) - 1;
        const owners: Record<string, string> = {};
        options.survivors.forEach((id, i) => {
          owners[id] = "survivor_player_" + (i % ownerCount);
        });
        owners[o.killer] = "killer_player";
        o = { ...o, owners };
      }
      const next = createGame(o);
      setState(next);
      setViewer(null);
      setLocked(false);
      setPlan([]);
      setForm(null);
      setError("");
      setSelected(null);
    } catch {
      setError("请选择四位不同的逃生者、一位杀手及有效的对局种子。");
    }
  }
  function send(c: Command) {
    const ownInterrupt =
      !!state &&
      c.type === "USE_ITEM" &&
      !!c.actorId &&
      state.actors[c.actorId]?.ownerId === (net?.seat ?? viewer) &&
      itemActions(state, c.actorId).some(
        (a) => JSON.stringify(a.command) === JSON.stringify(c),
      );
    if (
      !state ||
      !show.ready ||
      masked ||
      (waiting && !ownInterrupt) ||
      sending.current ||
      (net && !net.connected)
    )
      return;
    show.skip();
    if (net) {
      sending.current = true;
      setPending(true);
      void net
        .send(c)
        .then((err) => {
          if (err) setError(err);
          else {
            setPlan([]);
            setSelected(null);
            setForm(null);
            setRoute([]);
            setDiceCount(1);
            setError("");
          }
        })
        .catch(() => setError("连接中断，请等待重新同步。"))
        .finally(() => {
          sending.current = false;
          setPending(false);
        });
      return;
    }
    try {
      setState(reduce(state, c));
      setPlan([]);
      setSelected(null);
      setForm(null);
      setRoute([]);
      setDiceCount(1);
      setError("");
    } catch (e) {
      setError(
        e instanceof RuleError && e.code === "CHECK_REQUIRED"
          ? "该功能尚未实现"
          : "现在不能这么做，换一个目标或等到合适的时候。",
      );
    }
  }
  const perkRoutes = useMemo(
    () => (state && form ? skillRouteActions(state, form.kind, form.id) : []),
    [state, form],
  );
  const highlights = useMemo(() => {
    if (!state || !id || masked || waiting) return [];
    if (perkRoutes.length)
      return perkRoutes.map((a) => ({ pathId: a.pathId, to: a.to }));
    if (state.choice?.kind === "CARRY") return carrySteps(state, route);
    if (state.phase === "PLANNING" && plan.length)
      return previewRoutes(state, id, plan[0]);
    return control!.actions
      .filter((a) => a.roomId && a.pathId)
      .map((a) => ({ pathId: a.pathId!, to: a.roomId! }));
  }, [state, id, masked, waiting, route, plan, control, perkRoutes]);
  const visibleLogs = useMemo(
    () =>
      state?.events.filter(
        (e) =>
          (!triggerNames[e.type] && !(e.type === "BLOODPOINTS" && !Number(e.data.delta))) ||
          [
            "GENERATOR_COMPLETED",
            "GENERATOR_FAILURE",
            "SURVIVOR_BECOMES_HEALTHY",
          ].includes(e.type),
      ) ?? [],
    [state],
  );
  const recentRolls = useMemo(
    () =>
      state?.events.filter(
        (e) => e.type === "DICE_ROLLED" || e.type === "SPAWNED",
      ) ?? [],
    [state],
  );
  // 两个房间之间有两条路时（奥蒙德的山间旅馆↔租赁处），同一种移动到同一房间的几条命令只差路线，点房间就走第一条
  const sameMoveTo = (cs: Command[]) =>
    cs.length > 0 &&
    cs.every((c) => {
      const { pathId: _a, ...rest } = c as Record<string, unknown>;
      const { pathId: _b, ...first } = cs[0] as Record<string, unknown>;
      return typeof (c as any).pathId === "string" && JSON.stringify(rest) === JSON.stringify(first);
    });
  function pick(kind: string, target: string) {
    if (!state || !control) return;
    if (form && perkRoutes.length && kind === "room") {
      const actions = perkRoutes.filter((a) => a.to === target);
      if (actions.length >= 1 && sameMoveTo(actions.map((a) => a.command))) send(actions[0].command);
      else setSelected(target);
      return;
    }
    if (state.choice?.kind === "CARRY" && kind === "room") {
      // 两个房间之间可能有两条路（如奥蒙德的山间旅馆↔租赁处），搬运走哪条都一样，取第一条
      const steps = carrySteps(state, route).filter((r) => r.to === target);
      if (steps.length >= 1) {
        const next = [...route, steps[0]];
        setRoute(next);
        setDiceCount(Math.max(diceCount, next.length));
        return;
      }
    }
    const choices = control.actions.filter((a) =>
      kind === "prop" ? a.targetId === target : a.roomId === target,
    );
    if (choices.length === 1 || (kind === "room" && choices.length > 1 && sameMoveTo(choices.map((a) => a.command))))
      send(choices[0].command);
    // 点一个现在不能操作的房间 → 弹出房间详情，看清里面有谁、有什么
    else if (!choices.length && !form) {
      const room =
        kind === "room"
          ? target
          : (state.actors[target]?.room ??
            state.props.find((p) => p.id === target)?.room);
      // 这个房间里有当前可做的操作（例如翻开道具）时，保持原来的选择流程，不弹详情
      const related = control.actions.some(
        (a) =>
          a.roomId === room ||
          (a.targetId &&
            (state.props.find((p) => p.id === a.targetId)?.room === room ||
              state.actors[a.targetId]?.room === room)),
      );
      if (room && !related) setInspect(room);
      else setSelected(target);
    }
    else setSelected(target);
  }
  useEffect(() => {
    window.render_game_to_text = () =>
      JSON.stringify(
        !state
          ? { screen: "开始对局" }
          : masked
            ? {
                screen: "交接遮挡",
                covered: true,
                nextActor: id ? actorName(id) : null,
              }
            : {
                screen: state.winner ? "对局结束" : "棋盘",
                covered: false,
                online: net
                  ? {
                      room: net.code,
                      seat: net.seat,
                      waiting,
                      version: show.version,
                    }
                  : null,
                phase: phases[state.phase],
                round: state.round,
                currentActor: id ? actorName(id) : null,
                currentStatus: current
                  ? {
                      room: current.room ? roomName(state, current.room) : null,
                      blood: current.blood,
                      health: current.health === "healthy" ? "健康" : "受伤",
                      item: itemInfo(current.item)?.name_zh ?? null,
                    }
                  : null,
                events: state.events.length,
                winner: state.winner
                  ? state.winner === "survivor"
                    ? "逃生者"
                    : "杀手"
                  : null,
                map: maps.maps.find((m) => m.id === state.mapId)?.name_zh,
                selectedCards: plan.map((c) => cardNames[c]),
                legalRoutes: highlights.map((h) => ({
                  to: roomName(state, h.to),
                  path: h.pathId,
                })),
                choice: state.choice?.kind
                  ? (
                      {
                        REVEAL: "翻开道具",
                        KEEP: "保留骰子",
                        CARRY: "选择搬运路线",
                        BONUS_CARD: "奖励移动牌",
                        KEEP_ITEM: "保留物品",
                        PHANTASM: "幻影反应",
                        OPTIONAL_MOVE: "可选移动",
                        MAP_REVEAL: "地图翻开道具",
                        PHANTASM_TARGET: "重新选择幻影目标",
                        CARRY_REROUTE: "搬运改道",
                        REPLAN: "重新放置移动牌",
                        SPAWN_ROLL: "掷出生骰",
                        ROLL_DICE: "掷骰",
                        DOCTOR_SHOCK: "电火花：付血点或承受",
                      } as Record<string, string>
                    )[state.choice.kind]
                  : null,
                dice: recentRolls.slice(-1).map((e) => ({
                  actor: actorName(String(e.data.actorId)),
                  faces: e.data.faces ?? [e.data.face],
                })),
                coordinates: "地图原点左上，横轴向右，纵轴向下",
              },
      );
    window.advanceTime = () => {};
  }, [state, masked, waiting, id, plan, highlights, recentRolls, show.version]);
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (
        e.key.toLowerCase() === "f" &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLSelectElement)
      ) {
        if (document.fullscreenElement) void document.exitFullscreen();
        else void document.documentElement.requestFullscreen();
      }
    };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, []);
  if (!state && phone)
    return (
      <PhoneSetup
        options={options}
        setOptions={setOptions}
        count={Number(playerCount)}
        setCount={(n) => setPlayerCount(String(n))}
        start={start}
        error={error}
      />
    );
  if (!state)
    return (
      <>
        <div className="lobby-settings">
          <a href="/?online=1" data-testid="go-online">
            联机对战
          </a>
          <a href="/?view=props">道具状态一览</a>
          <SettingsButton />
        </div>
        <main className="lobby dbd-lobby">
          <div className="lobby-brand">
            <div className="tally" aria-hidden="true">
              <Token
                token={{
                  id: "brand",
                  kind: "brand_lantern",
                  state: "normal",
                  asset: "brand_lantern",
                  label: "原创灯笼",
                  location: "room",
                }}
                size={100}
              />
            </div>
            <p className="eyebrow">中文版 · 实体桌游规则</p>
            <h1>
              黎明杀机<span>桌游版</span>
            </h1>
            <p>
              一张棋盘，五个角色。
              <br />
              在同一台设备上，轮流计划与行动。
            </p>
            <div className="lobby-line" />
            <p className="muted">热座模式 · 两张基础地图 · 十三名角色</p>
          </div>
          <section className="setup">
            <h2>开始一局</h2>
            <p className="muted">交接设备时会遮挡棋盘和秘密移动牌。</p>
            <label>
              地图
              <select
                data-testid="map-select"
                value={options.mapId}
                onChange={(e) =>
                  setOptions((o) => ({ ...o, mapId: e.target.value }))
                }
              >
                {maps.maps.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name_zh}
                  </option>
                ))}
              </select>
            </label>
            <div className="setup-row">
              <label>
                玩家人数
                <select
                  value={playerCount}
                  onChange={(e) => setPlayerCount(e.target.value)}
                >
                  <option value="5">5人 · 各控一个角色</option>
                  <option value="4">4人 · 一人兼控</option>
                  <option value="3">3人 · 两人各控两名逃生者</option>
                </select>
              </label>
              <label>
                对局种子
                <input
                  type="number"
                  data-testid="seed-input"
                  value={options.seed}
                  onChange={(e) =>
                    setOptions((o) => ({ ...o, seed: Number(e.target.value) }))
                  }
                />
              </label>
            </div>
            <fieldset>
              <legend>逃生者</legend>
              <div className="setup-row">
                {options.survivors.map((value, i) => (
                  <label key={i}>
                    角色 {i + 1}
                    <select
                      data-testid={"survivor-" + i}
                      value={value}
                      onChange={(e) =>
                        setOptions((o) => ({
                          ...o,
                          survivors: o.survivors.map((v, j) =>
                            i === j ? e.target.value : v,
                          ),
                        }))
                      }
                    >
                      {chars.characters
                        .filter((c) => c.side === "survivor")
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name_zh}
                          </option>
                        ))}
                    </select>
                  </label>
                ))}
              </div>
            </fieldset>
            <label>
              杀手
              <select
                data-testid="killer-select"
                value={options.killer}
                onChange={(e) =>
                  setOptions((o) => ({ ...o, killer: e.target.value }))
                }
              >
                {chars.characters
                  .filter((c) => c.side === "killer")
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name_zh}
                    </option>
                  ))}
              </select>
            </label>
            {error && (
              <div role="alert" className="error">
                {error}
              </div>
            )}
            <button
              className="primary start-button"
              data-testid="start"
              onClick={start}
            >
              布置棋盘 <span>→</span>
            </button>
            <p className="muted small">
              本地热座 · 不连接网络房间。刷新页面会重新开始。
            </p>
          </section>
        </main>
      </>
    );
  const mine = Object.values(state.actors).filter((a) => (net ? a.ownerId === net.seat : a.ownerId === viewer));
  const own = mine.find((a) => a.id === id) ?? mine[0];
  const busy = pending || !show.ready || (!!net && !net.connected);
  // 掷骰的结果先给所有人看完，再盖上交接遮挡
  const handoff = masked && !show.tray;
  const leave = () => {
    if (net) return net.leave();
    setState(null);
    setViewer(null);
  };
  return (
    <div className="dt-root" data-pending={pending || undefined} data-map={state.mapId}>
      <SceneFx state={state} />
      <Header
        state={state}
        own={own?.id}
        offline={!!net && !net.connected}
        open={setSheet}
        items={mine.filter((a) => a.item).length}
      />
      <main className="dt-board">
        <Board
          state={state}
          seat={net?.seat ?? viewer}
          highlight={show.ready ? highlights : []}
          onRoom={(id) => pick("room", id)}
          onProp={(id) => pick("prop", id)}
          onActor={(id) => pick("prop", id)}
          selected={selected}
          focusRoom={
            route.at(-1)?.to ??
            ((state.phase === "SETUP" || state.choice?.kind === "MAP_REVEAL") && selected && !state.props.some((p) => p.id === selected)
              ? selected
              : state.choice?.kind === "MAP_REVEAL"
                ? null // 地图可以翻开任意位置的道具：显示整张地图
                : // 有人在行动时镜头跟着他；没人行动时（选牌等）对准自己的角色
                  (current?.room ?? own?.room))
          }
          phone={phone}
          actionable={waiting || masked || !show.ready ? [] : control!.actions.filter((a) => a.targetId).map((a) => a.targetId!)}
        />
        <GameExperience state={state} seat={net?.seat ?? viewer} masked={masked} />
        <Announcer state={state} mine={mine.map((a) => a.id)} hold={!!show.tray} />
        {show.tray && <DiceTray state={state} tray={show.tray} skip={show.skip} />}
      </main>
      {masked ? (
        <section className="dt-dock" />
      ) : (
        <Dock
          state={state}
          id={id}
          own={own?.id}
          control={control!}
          waiting={waiting}
          net={net}
          plan={plan}
          setPlan={setPlan}
          send={send}
          busy={busy}
          error={error}
          clearError={() => setError("")}
          route={route}
          diceCount={diceCount}
          setDiceCount={setDiceCount}
          clearRoute={() => {
            setRoute([]);
            setDiceCount(1);
          }}
          onForm={(kind, id) => setForm({ kind, id })}
          selected={selected}
          open={setSheet}
          showFinal={() => setLooking(false)}
        />
      )}
      {/* 宽屏右下：自己的角色和记录一直摊开 */}
      <aside className="dt-side">
        {!masked && !waiting && own && <MyCard state={state} id={own.id} open={setSheet} />}
        <div className="dt-journal" data-testid="event-log">
          <EventJournal state={state} events={visibleLogs} />
        </div>
      </aside>
      {!masked && form && (
        <Parameters
          key={form.kind + form.id + state.events.length}
          state={state}
          kind={form.kind}
          id={form.id}
          send={send}
          close={() => setForm(null)}
        />
      )}
      {inspect && <RoomSheet state={state} roomId={inspect} close={() => setInspect(null)} />}
      {!handoff && sheet && (
        <Sheets
          sheet={sheet}
          close={() => setSheet(null)}
          state={state}
          mine={mine}
          own={own}
          canUse={!waiting && !masked && own?.id === id}
          busy={busy}
          send={send}
          castSkill={(perkId) => {
            setSheet(null);
            if (commandFields(state, "PERK", perkId).length) setForm({ kind: "PERK", id: perkId });
            else send({ type: "USE_PERK", actorId: id!, perkId });
          }}
          more={
            <div className="dt-more">
              <TapButton onClick={() => setSheet("journal")}>发生过的事</TapButton>
              {net ? (
                <TapButton
                  aria-label="邀请朋友"
                  onClick={() => {
                    setSheet(null);
                    setInvite(true);
                  }}
                >
                  邀请朋友和房间
                </TapButton>
              ) : (
                <TapButton
                  aria-label="遮挡并交接设备"
                  disabled={!!state.winner}
                  onClick={() => {
                    setSheet(null);
                    setLocked(true);
                    setViewer(null);
                  }}
                >
                  盖住屏幕，交给下一位
                </TapButton>
              )}
              <SettingsButton />
            </div>
          }
        />
      )}
      {state.winner && !show.tray && !looking && (
        <Final state={state} net={net} mine={net ? mine.map((a) => a.id) : []} leave={leave} look={() => setLooking(true)} />
      )}
      {handoff && (
        <div className="handoff" role="dialog" aria-modal="true" aria-label="交接设备">
          {id && <Standee id={id} />}
          <p className="eyebrow">请把设备交给</p>
          <h2>{id ? actorName(id) : "下一位玩家"}</h2>
          <p>地图和移动牌已经盖住，等对方拿好再打开。</p>
          <button
            className="primary"
            data-testid="uncover"
            onClick={() => {
              setViewer(owner);
              setLocked(false);
            }}
          >
            我拿到了，打开
          </button>
        </div>
      )}
      {invite && net && (
        <div className="handoff" role="dialog" aria-modal="true" aria-label="邀请朋友">
          <InvitePanel code={net.code} onClose={() => setInvite(false)} />
          {net.roomAction}
        </div>
      )}
    </div>
  );
}
