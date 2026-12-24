import { useEffect, useMemo, type Dispatch, type ReactNode, type SetStateAction } from "react";
import type { Card, Command, GameState } from "../../../../packages/shared/src/types.ts";
import {
  actorName,
  availableSkills,
  boardVisuals,
  categoryNames,
  commandFields,
  type getControls,
  paramActions,
  propNames,
  roomName,
} from "../../../../packages/game-engine/src/index.ts";
import { checkNames, eventText, itemInfo, stages, triggerNames } from "../labels.ts";
import { MotionIcon } from "../MotionIcon.tsx";
import type { NetBinding } from "../net.ts";
import { actorColor } from "../playerColors.ts";
import { TapButton } from "../TapButton.tsx";
import { Token } from "../Token.tsx";
import { skillRouteActions } from "../ui-actions.ts";
import { cardReach, cardShort, Pages, shortName, statusText, whoIsThere } from "./parts.tsx";
import type { SheetKind } from "./Sheets.tsx";
import { Standee } from "./Standee.tsx";

type Control = ReturnType<typeof getControls>;
type Action = Control["actions"][number];

/** 轮到自己时，用一句话说清楚现在要做什么 */
export function instruction(state: GameState, id: string | null, control: Control): string {
  const c = state.choice;
  if (state.window) return `${triggerNames[state.window.event] ?? "现在"}：要用技能或物品吗？`;
  if (c)
    return (
      (
        {
          REVEAL: "翻开这个房间的一个道具",
          KEEP: "两颗骰子，留下哪一颗？",
          KEEP_ITEM: "只能带一件物品，留下哪件？",
          BONUS_CARD: "选一张牌，再行动一次",
          OPTIONAL_MOVE: "可以再走一步，也可以留在原地",
          CARRY: "扛着人往哪走？点发光的房间排路线",
          PHANTASM: "踩到鬼灵陷阱：传送过去，还是拿血点？",
          MAP_REVEAL: "用地图翻道具：先点房间，再选道具，最多三个",
          PHANTASM_TARGET: "重新选这个房间里的目标",
          CARRY_REROUTE: c.stepwise ? "继续扛着走，或者停下" : "路被拦住了，换条路或者停下",
          REPLAN: "换一张移动牌放回去",
          SPAWN_ROLL: "掷骰子，决定你从哪个房间出发",
          ROLL_DICE: `${checkNames[String(c.checkKind)] ?? "检定"}：点按钮掷骰子`,
          DOCTOR_SHOCK: "电火花：付血点，还是挨这一下？",
        } as Record<string, string>
      )[c.kind] ?? "选一项"
    );
  if (state.phase === "SETUP") return "先点地图上的房间，再选要翻开的道具";
  if (state.phase === "BONUS_OFFER") return "付血点可以再行动一次，要吗？";
  if (state.phase === "PLANNING")
    return control.planCount > 1 ? "按顺序选两张移动牌，先走第一张" : "选一张移动牌，等会儿就按它走";
  const t = state.turn;
  if (t?.stage === "MOVE") {
    if (t.card === "wait") return "你出的是等待，留在原地";
    return control.actions.some((a) => a.roomId) ? `按「${cardShort(t.card!)}」走：点房间或下面的按钮` : `没有「${cardShort(t.card!)}」的路可走`;
  }
  if (t?.stage === "INTERACT")
    return t.interactionSpent ? "这次行动做完了" : control.actions.some((a) => a.command.type === "INTERACT") ? "选一件事做，做完这次行动就结束" : id === state.killerId ? "这里没有能动手的，可以用杀手力量" : "这里没有能做的事";
  return (t && stages[t.stage]) ?? "";
}

/** 等别人时：在等谁、等什么 */
function waitingFor(state: GameState, id: string | null, net?: NetBinding) {
  if (state.phase === "PLANNING" && !state.window && !state.choice) {
    const left = [...state.survivors, state.killerId].filter((x) => !state.actors[x].hookId && !state.plans[x]?.length);
    return { title: "你选好了", text: left.length ? `还在选牌：${left.map(shortName).join("、")}` : "马上开始行动" };
  }
  const seat = id ? net?.seats.find((s) => s.seatId === state.actors[id].ownerId) : undefined;
  const who = id ? shortName(id) : "其他玩家";
  const offline = seat && !seat.bot && !seat.connected;
  return {
    title: `等${who}${seat?.bot ? "（人机）" : ""}`,
    text: offline
      ? `${who}断线了，等 TA 连回来`
      : state.window
        ? `${who}在想要不要用技能`
        : state.choice?.kind === "ROLL_DICE" || state.choice?.kind === "SPAWN_ROLL"
          ? `${who}要掷骰子了`
          : `${who}在选下一步`,
  };
}

/** 一次行动的五步，现在走到哪 */
function TurnSteps({ state }: { state: GameState }) {
  const t = state.turn;
  if (!t || state.phase !== "ACTING" || t.stage === "SELECT_BONUS") return null;
  const k = state.choice?.kind;
  const at =
    t.stage === "MOVE" ? 0 : k === "REVEAL" ? 1 : state.roll || k === "ROLL_DICE" || k === "KEEP" ? 3 : k === "CARRY" || (t.stage === "INTERACT" && !t.interactionSpent) ? 2 : 4;
  return (
    <ol className="dt-steps" aria-label="回合步骤" data-step={at}>
      {["移动", "翻道具", "做事", "掷骰", "结束"].map((x, i) => (
        <li key={x} className={i < at ? "done" : i === at ? "now" : undefined} aria-current={i === at ? "step" : undefined}>
          {x}
        </li>
      ))}
    </ol>
  );
}

/** 自己的角色：血点、状态、物品、技能，等别人时一眼看全 */
export function MyCard({ state, id, open }: { state: GameState; id: string; open: (s: SheetKind) => void }) {
  const a = state.actors[id], item = itemInfo(a.item);
  return (
    <button type="button" className="dt-me" onClick={() => open("actor")} style={{ ["--c" as string]: actorColor(state, id) }} data-testid="my-card">
      <Standee id={id} head />
      <span className="dt-me-main">
        <b>{actorName(id)}</b>
        <small>
          {statusText(a)}
          {a.room ? ` · ${roomName(state, a.room)}` : ""}
        </small>
        <span className="dt-me-skills">
          {availableSkills(state, id).map((s) => (
            <i key={s.id} className={state.usedPerks.includes(s.id) ? "used" : a.blood >= s.cost ? "ok" : ""}>
              {s.name} {s.cost}
            </i>
          ))}
        </span>
      </span>
      <span className="dt-me-blood">
        <b>{a.blood}</b>
        <small>血点</small>
      </span>
      {item && <img src={`/assets/cards/items/${item.id}.webp`} alt={item.name_zh} />}
    </button>
  );
}

function Hand({ state, id, control, plan, setPlan, send }: { state: GameState; id: string; control: Control; plan: Card[]; setPlan: Dispatch<SetStateAction<Card[]>>; send: (c: Command) => void }) {
  const two = control.planCount > 1;
  const first = plan[0] ? cardReach(state, id, plan[0]) : null;
  // 杀手的第二张牌从第一张的终点出发；第一张能去好几处时没法提前算
  const start = two && first ? (first.rooms.length === 1 ? first.rooms[0] : first.dead ? state.actors[id].room : undefined) : null;
  const reach = (c: Card) => {
    if (two && first && c !== plan[0]) return start === undefined ? { rooms: [], text: "看第一张走到哪", dead: false } : cardReach(state, id, c, start);
    return cardReach(state, id, c);
  };
  const dead = plan.filter((c) => reach(c).dead);
  return (
    <>
      <div className="dt-hand" data-testid="movement-hand">
        {control.hand.map((c, i) => {
          const r = reach(c), at = plan.indexOf(c);
          return (
            <TapButton
              key={i}
              data-card={c}
              className={"dt-card " + c + (at >= 0 ? " chosen" : "") + (r.dead ? " is-dead" : "")}
              aria-pressed={at >= 0}
              onClick={() => setPlan((p) => (p.includes(c) ? p.filter((v) => v !== c) : p.length < control.planCount ? [...p, c] : [c]))}
            >
              <MotionIcon card={c} size={34} />
              <strong>{cardShort(c)}</strong>
              <small>{r.text}</small>
              {two && at >= 0 && <b>{at + 1}</b>}
            </TapButton>
          );
        })}
      </div>
      {dead.length > 0 && <p className="dt-warn">「{cardShort(dead[0])}」现在没有路可走，出它会原地不动，也不能做事</p>}
      <TapButton className="primary dt-main" data-testid="confirm-plan" disabled={plan.length !== control.planCount} onClick={() => send({ type: "PLAN", actorId: id, cards: plan })}>
        {plan.length !== control.planCount
          ? two
            ? `还要选 ${control.planCount - plan.length} 张`
            : "先选一张牌"
          : `就出${plan.map((c) => `「${cardShort(c)}」`).join("再")}${state.publicPlans.includes(id) ? "（会公开）" : ""}`}
      </TapButton>
    </>
  );
}

function Carry({ state, id, route, diceCount, setDiceCount, clearRoute, send }: { state: GameState; id: string; route: Array<{ pathId: string; to: string }>; diceCount: number; setDiceCount: (n: number) => void; clearRoute: () => void; send: (c: Command) => void }) {
  const end = route.length ? route[route.length - 1].to : state.actors[state.killerId].room;
  const free = state.props.some((p) => p.room === end && p.kind === "hook" && p.revealed && !p.removed && !Object.values(state.actors).some((a) => a.hookId === p.id));
  const [ok, msg] =
    diceCount === 0
      ? [false, "0 颗等于不扛，直接放走"]
      : diceCount < route.length
        ? [false, `走 ${route.length} 步，至少要掷 ${route.length} 颗`]
        : free
          ? [true, "终点有空钩子，能挂上"]
          : !route.length
            ? [true, "先掷骰，再一步一步走"]
            : [false, "终点没有空钩子，人会挣脱"];
  return (
    <>
      <p className="dt-route">
        {route.length ? route.map((r) => roomName(state, r.to)).join("，再到") : "还没选路线"}
        <span className={ok ? "ok" : "warn"}>{msg}</span>
      </p>
      <div className="dt-dice-pick">
        <span>给对方几颗挣脱骰</span>
        {[0, 1, 2, 3, 4].map((n) => (
          <TapButton key={n} aria-pressed={diceCount === n} data-dice-count={n} onClick={() => setDiceCount(n)}>
            {n}
          </TapButton>
        ))}
      </div>
      <div className="dt-row">
        <TapButton disabled={!route.length} onClick={clearRoute}>
          重选路线
        </TapButton>
        <TapButton className="primary" data-testid="confirm-carry" onClick={() => send({ type: "SELECT", actorId: id, dice: diceCount, route })}>
          {diceCount ? "扛起来走" : "放走"}
        </TapButton>
      </div>
    </>
  );
}

export function Dock(p: {
  state: GameState;
  id: string | null;
  own?: string;
  control: Control;
  waiting: boolean;
  net?: NetBinding;
  plan: Card[];
  setPlan: Dispatch<SetStateAction<Card[]>>;
  send: (c: Command) => void;
  busy: boolean;
  error: string;
  clearError: () => void;
  route: Array<{ pathId: string; to: string }>;
  diceCount: number;
  setDiceCount: (n: number) => void;
  clearRoute: () => void;
  onForm: (kind: string, id: string) => void;
  selected: string | null;
  open: (s: SheetKind) => void;
  showFinal: () => void;
}) {
  const { state, id, own, control, waiting, net, plan, setPlan, send, busy, error, onForm, selected, open } = p;
  const choice = state.choice?.kind;
  const planning = state.phase === "PLANNING" && !state.window && !state.choice && !waiting;
  const moving = state.turn?.stage === "MOVE" && !state.window && !state.choice;
  const globalReveal = (state.phase === "SETUP" && !state.choice) || choice === "MAP_REVEAL";
  const stage = state.winner
    ? "results"
    : waiting
      ? "waiting"
      : planning || choice === "REPLAN"
        ? "plan"
        : state.window
          ? "skill"
          : choice === "CARRY" || choice === "CARRY_REROUTE"
            ? "carry"
            : moving
              ? "move"
              : ["KEEP", "ROLL_DICE", "SPAWN_ROLL"].includes(choice ?? "")
                ? "dice"
                : "interact";
  const visuals = useMemo(() => boardVisuals(state), [state]);
  const skills = id && !waiting && !planning ? availableSkills(state, id).filter((s) => s.available) : [];
  const acts = control.actions.filter((a) => !globalReveal || !a.targetId || (!!selected && a.roomId === selected));
  // 收尾的那个按钮单独放在最下面：结束、跳过、掷骰
  const isEnd = (a: Action) =>
    ["PASS", "END_TURN"].includes(a.command.type) ||
    (a.command.type === "KILLER_BONUS" && !a.command.accept) ||
    ((a.command.type === "SELECT" || a.command.type === "MOVE") && Object.keys(a.command).every((k) => ["type", "actorId"].includes(k)));
  const ends = acts.filter(isEnd), main = acts.filter((a) => !isEnd(a));
  // 杀手力量只在选交互这一步、还没做过事的时候能用
  const power = id && !waiting && id === state.killerId && state.turn?.stage === "INTERACT" && !state.turn.interactionSpent && !state.choice && !state.window;
  useEffect(() => {
    if (!error) return;
    const t = setTimeout(p.clearError, 4000);
    return () => clearTimeout(t);
  }, [error]);

  function label(a: Action): { main: string; sub?: string; danger?: boolean } {
    const c = a.command;
    if (a.roomId && a.pathId && c.type !== "INTERACT") {
      const there = whoIsThere(state, a.roomId, id);
      return { main: `${choice?.startsWith("CARRY") ? "扛到" : "去"}${roomName(state, a.roomId)}`, sub: there.text, danger: there.danger && id !== state.killerId };
    }
    const prop = state.props.find((x) => x.id === a.targetId);
    if (prop && !prop.revealed) return { main: `${categoryNames[prop.category] ?? ""}道具`, sub: CATEGORY_HINT[prop.category] };
    if (prop && c.type === "INTERACT") {
      const n = state.props.filter((x) => x.room === prop.room && x.kind === prop.kind && x.revealed && !x.removed);
      const name = propNames[prop.kind] + (n.length > 1 ? n.indexOf(prop) + 1 : "");
      const verb = a.label.split(roomName(state, prop.room))[0];
      if (c.action === "rescue") return { main: `救下${shortName(Object.values(state.actors).find((x) => x.hookId === prop.id)?.id ?? "")}`, sub: "从钩子上放下来" };
      if (c.action === "locker") return { main: "躲进" + name };
      if (c.action === "pallet") return { main: "放倒木板", sub: a.label.split(" · ").at(-1) };
      return { main: verb.length < 6 ? verb + name : a.label, sub: ["generator", "exit_gate"].includes(prop.kind) ? `进度 ${prop.progress}/3` : undefined };
    }
    if (state.choice?.kind === "BONUS_CARD" && c.card) return { main: cardShort(c.card as Card), sub: cardReach(state, id!, c.card as Card).text };
    if (c.type === "KILLER_BONUS") return { main: "再行动一次", sub: `付 ${Math.max(0, 4 - (state.killerId === "doctor" ? Object.values(state.actors).filter((x) => x.madness).length : 0))} 血点，再出一张牌、再做一件事` };
    const who = a.targetId && state.actors[a.targetId] ? a.targetId : null;
    return { main: who ? a.label.replace(actorName(who), shortName(who)) : a.label };
  }
  const ACTION = (a: Action, i: number) => {
    const t = a.targetId ? (visuals.props.find((x) => x.id === a.targetId) ?? null) : null;
    const who = a.targetId && state.actors[a.targetId] ? a.targetId : null;
    const l = label(a);
    return (
      <TapButton key={"a" + i} className={"dt-act" + (l.danger ? " is-danger" : "")} data-command={JSON.stringify(a.command)} onClick={() => send(a.command)}>
        {t && <Token token={t} size={34} />}
        {who && <Standee id={who} head />}
        <span>
          <strong>{l.main}</strong>
          {l.sub && <small>{l.sub}</small>}
        </span>
      </TapButton>
    );
  };
  const skillItems: ReactNode[] = skills.flatMap((perk) => {
    const fields = commandFields(state, "PERK", perk.id);
    // 选项不多就直接把完整效果摆出来，点一次就用
    const full = fields.length && !skillRouteActions(state, "PERK", perk.id).length ? paramActions(state, "PERK", perk.id) : null;
    const button = (key: string, sub: string, onClick: () => void, command?: Command) => (
      <TapButton key={key} className="dt-act is-skill" data-perk={perk.id} data-command={command && JSON.stringify(command)} onClick={onClick}>
        <span>
          <strong>
            {perk.name}
            <em>{perk.cost} 血点</em>
          </strong>
          <small>{sub}</small>
        </span>
      </TapButton>
    );
    if (full?.length && full.length <= 4) return full.map((a) => button(perk.id + JSON.stringify(a.command), a.label.includes("↔") ? a.label.split(" · ").at(-1)! : a.label, () => send(a.command), a.command));
    return [button(perk.id, perk.text.split(/[。；]/)[0], () => (fields.length ? onForm("PERK", perk.id) : send({ type: "USE_PERK", actorId: id!, perkId: perk.id })))];
  });
  const extra: ReactNode[] = [
    ...skillItems,
    power && (
      <TapButton key="power" className="dt-act is-skill" data-testid="power" onClick={() => onForm("POWER", id!)}>
        <span>
          <strong>杀手力量</strong>
          <small>代替这次做事</small>
        </span>
      </TapButton>
    ),
    choice === "PHANTASM" && !waiting && (
      <TapButton key="phantasm" className="dt-act is-skill" aria-label="传送并交互" onClick={() => onForm("PHANTASM", "phantasm")}>
        <span>
          <strong>传送并交互</strong>
        </span>
      </TapButton>
    ),
    state.window?.event === "WOULD_INTERACT" && !waiting && (
      <TapButton key="revise" className="dt-act is-skill" onClick={() => onForm("REVISE_INTERACTION", "revise")}>
        <span>
          <strong>换一个目标</strong>
        </span>
      </TapButton>
    ),
  ].filter(Boolean);
  const items: ReactNode[] = [...main.map(ACTION), ...extra];
  const recent = state.events.filter((e) => !triggerNames[e.type] && (e.type !== "BLOODPOINTS" || Number(e.data.delta) !== 0)).slice(-3);
  const w = waiting ? waitingFor(state, id, net) : null;
  const me = id ? state.actors[id] : null;
  return (
    <section className={"mobile-dock dt-dock stage-" + stage} data-testid="mobile-dock" data-stage={stage} data-busy={busy || undefined} aria-label="当前行动">
      <div className="dt-say" style={id ? { ["--c" as string]: actorColor(state, id) } : undefined}>
        <strong>{state.winner ? "对局结束" : w ? w.title : id ? shortName(id) : ""}</strong>
        <p role="status">{state.winner ? "" : w ? w.text : instruction(state, id, control)}</p>
        {me && !waiting && !state.winner && (
          <span>
            {me.blood}
            <small>血点</small>
          </span>
        )}
      </div>
      {!waiting && <TurnSteps state={state} />}
      {error && (
        <p role="alert" className="dt-error">
          {error}
        </p>
      )}
      <fieldset disabled={busy && !waiting && !state.winner} className="dock-controls">
        {state.winner ? (
          <TapButton className="primary dt-main" onClick={p.showFinal}>
            看结算
          </TapButton>
        ) : waiting ? (
          <>
            {own && <MyCard state={state} id={own} open={open} />}
            <TapButton className="dt-last" aria-label="查看事件日志" onClick={() => open("journal")}>
              {recent.reverse().map((e) => (
                <span key={e.seq}>{eventText(state, e)}</span>
              ))}
              <b>全部记录</b>
            </TapButton>
          </>
        ) : planning ? (
          <Hand state={state} id={id!} control={control} plan={plan} setPlan={setPlan} send={send} />
        ) : choice === "CARRY" ? (
          <Carry state={state} id={id!} route={p.route} diceCount={p.diceCount} setDiceCount={p.setDiceCount} clearRoute={p.clearRoute} send={send} />
        ) : (
          <>
            {!!items.length && <Pages key={state.events.length + (selected ?? "")} items={items} size={ends.length ? 4 : 6} render={(x) => x} />}
            {!items.length && own && stage !== "dice" && <MyCard state={state} id={own} open={open} />}
            {!!ends.length && (
              <div className="dock-terminal dt-row">
                {ends.map((a, i) => (
                  <TapButton
                    key={i}
                    // 还有别的事能做时，收尾按钮不抢眼，免得误点
                    className={"dt-main " + (items.length && !["ROLL_DICE", "SPAWN_ROLL"].includes(choice ?? "") ? "" : "primary")}
                    data-command={JSON.stringify(a.command)}
                    onClick={() => send(a.command)}
                  >
                    {END_TEXT(a, state)}
                  </TapButton>
                ))}
              </div>
            )}
          </>
        )}
      </fieldset>
    </section>
  );
}

/** 没翻开的道具，背面写着类别：告诉新手里面可能是什么 */
const CATEGORY_HINT: Record<string, string> = {
  objective: "发电机或出口大门",
  boldness: "钩子或厄咒图腾",
  survival: "箱子或储物柜",
  altruism: "木板或乌鸦",
};
function END_TEXT(a: Action, s: GameState) {
  const c = a.command;
  if (c.type === "PASS") return "不用，继续";
  if (c.type === "KILLER_BONUS") return "不用，结束这一轮";
  if (c.type === "MOVE") return s.turn?.card === "wait" ? "留在原地" : "走不了，结束这次行动";
  if (c.type === "END_TURN") return s.turn?.interactionSpent ? "结束行动" : "什么都不做，结束行动";
  const k = s.choice?.kind;
  if (k === "ROLL_DICE") return `掷 ${s.choice!.count} 颗${s.choice!.die === "danger" ? "危险骰" : "骰子"}`;
  if (k === "SPAWN_ROLL") return "掷出生骰";
  if (k === "CARRY_REROUTE") return "停在这里";
  return a.label;
}
