import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { EkView } from "./ek-net.ts";
import { isOrdinaryCat } from "../../../../packages/threshold/src/card-kinds.ts";
import {
  isHistoricalParty,
  isSiteRevival,
  isSourcedSlap,
} from "../../../../packages/threshold/src/site-editions.ts";
import { recipeMenu } from "../../../../packages/threshold/src/site-recipes.ts";
import { siteResponseMs, siteTurnMs } from "../../../../packages/threshold/src/site-release.ts";
import { EkCard, EkDialog, EkIcon, EkRoster, effectOf, title } from "./ek-visual.tsx";
import { EkBombStage, gained, takeoff } from "./ek-fx.tsx";
import { CardChoice, DepthChoice, SeatChoice } from "./ek-pickers.tsx";
import { useCardDrag, type Drop } from "./ek-drag.ts";
import { cue } from "./ek-sound.ts";

// 选牌手感：轻声 + 轻震（尊重全站音效开关）。
function pickFeedback(selecting: boolean) {
  cue(selecting ? "pick" : "drop");
  try { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(selecting ? 12 : 6); } catch {}
}

// 这些版本里，牌堆中的炸弹猫永远比在场人数少一只（服务器测试逐步核对过），所以下一张的机会可以公开算。
const COUNTABLE = new Set(["original", "duel", "party120", "nsfwRules", "partySlapReverse", "partySlapNoReverse", "party122Attack"]);
function oddsOf(v: EkView) {
  const d = v.info!;
  if (!COUNTABLE.has(d.edition) || !d.remaining || ["danger", "recover", "reclaim"].includes(d.prompt ?? "")) return null;
  const bombs = v.seats.length - d.removed.length - 1;
  return { bombs, percent: Math.round(bombs / d.remaining * 100) };
}

type Fault = "offline" | "stale" | "rejected" | "timeout" | "busy";
type Receipt = { ok: true } | { ok: false; kind: Fault; error: string };
type Command = {
  label: string;
  body: Record<string, unknown>;
  version: number;
};
type Feedback = {
  tone: "hint" | "ready" | "busy" | "ok" | "fail" | "wait";
  head: string;
  description?: string;
};
const descriptions: Record<string, string> = {
  mix: "把摸牌堆洗乱。",
  pressure: "不摸牌结束回合，下家要连走两个回合；被攻击时打出，把自己剩下的回合再加两个交给下家。",
  advance: "不摸牌，结束一个回合。被攻击时只抵掉其中一个。",
  scan: "偷看牌堆顶三张，只有你看得到。等否决时间过了再看。",
  request: "指定一名玩家，由他自己挑一张手牌给你。",
  targeted: "和攻击一样，但由你指定谁来连走两个回合。",
  targeted3: "指定一位其他玩家，接下还欠的回合数，再加三个回合。",
  arrange: "偷看牌堆顶三张，按你想要的顺序放回。",
  bottom: "从牌堆最底下摸一张来结束回合。",
  reverse: "出牌顺序反过来，并结束一个回合；两人局等于跳过。",
  wipe: "把牌堆里的炸弹猫都移到顶部，不摸牌结束这一回合。",
  mark: "指定其他玩家，服务器随机公开标记其一张尚未标记的手牌。",
  blind: "指定一位玩家，让其盲选手牌，直至安全摸牌或化解炸弹猫。",
  super: "不摸牌，结束自己还欠的全部回合。",
  scan5: "秘密查看顶五张，不改顺序。",
  arrange5: "私下看顶五张并决定顺序。",
  swap: "不看牌，交换牌顶与牌底。",
  garbage: "各位有手牌者秘密交回一张，然后洗牌。",
  bark: "配对吠叫时，目标需要拆除，不在本次补进炸弹猫。",
  tower: "抵挡索取手牌，从独立塔库随机取一张。",
  now3: "在其它动作开始前私下重排三张。",
  share3: "重排前三张，只让下一位知道新顺序。",
  takeThat: "指定一人，下次摸到的牌暗交给你。",
  potluck: "从你开始，各位依序暗放一张到顶。",
  bury: "秘密看本次摸到的牌，把它放回任意位置再结束这一回合。",
  personal: "自己再连走三个回合；之后被攻击时按剩余回合累加。",
  dig: "你先私下看顶牌，决定留下或摸下一张。",
  shuffleNow: "在下一步开始前洗牌，退场时也可使用。",
  grave: "仍有手牌的退场者各归回一张，然后洗牌。",
  feed: "指定一名退场者，其余在场者各暗交一张。退场者可选自己。",
  deadAttack: "每名退场者增加三个回合，交给下一位在场者。",
  armageddon: "与一位其他玩家暗置、盲选善恶牌。对决结束后不用摸牌。",
  reveal3: "所有人看同一组顶三张，不改变它们的顺序。",
  raise: "秘密看牌底，决定收下它，或把它移到牌顶。两种情况都结束这一回合。",
};
const publicNotes: Record<string, string> = {
  response: "回应",
  danger: "处理炸弹猫",
  recover: "秘密放回",
  implode: "把内爆翻明并暗放",
  bury: "秘密埋回刚摸到的牌",
  garbage: "秘密归回一张手牌",
  blindTarget: "为翻开的暗牌选目标",
  give: "交牌",
  arrange: "私下重排",
  revive: "选择一位复归者",
  dig: "私下看牌并选择",
  raise: "私下选择牌底去向",
  armAssign: "分配两张暗牌",
  armChoose: "决定交换或保留",
  reclaim: "从弃牌中取一张",
};
const replyKey = (v: EkView) => {
  const x = v.info?.reply;
  return x ? [v.match, x.actor, x.lastActor, x.kind, x.target, x.blocked].join() : "";
};
const readOnlyText = (isOut: boolean, party: boolean) =>
  isOut
    ? "你已出局，仍可看公开牌桌。"
    : party
      ? "你未入座，可看公开牌桌。"
      : "你正在旁观，只能看到公开牌桌。";

function EkCountdown({ timing }: { timing: EkView["timing"] }) {
  const [view, setView] = useState({ seconds: 0, source: 0 });
  useEffect(() => {
    if (!timing) return;
    const local = performance.now();
    const update = () => setView({ source: timing.serverAt, seconds: Math.ceil(Math.max(0,
      timing.left - (timing.deadline === null ? 0 : performance.now() - local)) / 1000) });
    update();
    if (timing.deadline === null) return;
    const tick = window.setInterval(update, 250);
    return () => window.clearInterval(tick);
  }, [timing?.serverAt, timing?.deadline, timing?.left]);
  if (!timing) return null;
  const seconds = view.source === timing.serverAt ? view.seconds : Math.ceil(timing.left / 1000);
  return <span className="ek-turn-timer" data-testid="ek-clock" data-deadline={timing.deadline ?? "paused"}
    data-hurry={(timing.deadline !== null && seconds <= 5) || undefined}
    data-clock={timing.kind} aria-live="off" aria-label={timing.kind === "response" ? "否决倒计时" : "代操作倒计时"}>
    {timing.deadline === null ? "已暂停" : (timing.kind === "response" ? "否决 " : "代操作 ") + seconds + " 秒"}
    {timing.deadline !== null && <i key={timing.deadline} style={{ "--left": timing.left / (timing.kind === "response" ? siteResponseMs : siteTurnMs), "--ms": timing.left + "ms" } as React.CSSProperties} />}
  </span>;
}

export function EkTable({
  v,
  connected,
  pending,
  send,
  sync,
  line,
}: {
  v: EkView;
  line: string;
  connected: boolean;
  pending: boolean;
  send: (body: object, version: number) => Promise<Receipt>;
  sync: () => void;
}) {
  const d = v.info!;
  const out = v.me >= 0 && d.removed.includes(v.me);
  const revivalEdition = isSiteRevival(d.edition);
  const goodEdition = d.edition === "goodEvil";
  const recipeEdition = d.edition === "recipe";
  const hasRedirectCards =
    d.edition === "barking" ||
    (recipeEdition && d.catalog.includes("takeThat"));
  const historicalParty = isHistoricalParty(d.edition);
  const sourcedSlap = isSourcedSlap(d.edition);
  const dead = d.dead ?? [];
  const deadIds = dead.map(({ seat }) => seat);
  const inGrave = revivalEdition && out;
  const hand = v.me >= 0 && (!out || inGrave) ? v.privateZone : null;
  const cards = hand?.cards ?? [];
  const blind = !!hand?.blind;
  const ownTurn = v.me >= 0 && d.actionSeat === v.me;
  const [selected, setSelected] = useState<{
    version: number;
    indices: number[];
  }>({ version: -1, indices: [] });
  const [choice, setChoice] = useState<{
    at: number;
    target: number;
    name: string;
  }>({ at: -1, target: -1, name: "" });
  const [position, setPosition] = useState<{ at: number; depth: number }>({
    at: -1,
    depth: 0,
  });
  const [arrangement, setArrangement] = useState<{
    at: number;
    order: number[];
  }>({ at: -1, order: [] });
  const [sorted, setSorted] = useState(false);
  const [discardChoice, setDiscardChoice] = useState<{
    at: number;
    card: string;
  }>({ at: -1, card: "" });
  const [mimicChoice, setMimicChoice] = useState<{ at: number; title: string }>(
    { at: -1, title: "" },
  );
  const [specialTake, setSpecialTake] = useState<{
    at: number;
    target: number;
  }>({ at: -1, target: -1 });
  // Presentation only. Do not change card order, valid selections or requests.
  const [largeHand, setLargeHand] = useState(false);
  const handRailId = React.useId();
  const [overlay, setOverlay] = useState<"peek" | "forfeit" | null>(null);
  const [latest, setLatest] = useState<{
    command: Command;
    fault?: Exclude<Receipt, { ok: true }>;
    success?: boolean;
  } | null>(null);
  const [selectionTip, setSelectionTip] = useState<{
    at: number;
    text: string;
  } | null>(null);
  const [sending, setSending] = useState<Command | null>(null);
  const inFlight = useRef(false);
  // 手牌栏超过半屏时不再吸底，否则会盖住牌堆张数；改为整页往下滑。
  const dockRef = useRef<HTMLElement | null>(null);
  const [dockTall, setDockTall] = useState(false);
  useEffect(() => {
    const el = dockRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    // 放到下一帧再改，避免在同一帧里改布局触发 ResizeObserver 循环告警。
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() =>
        setDockTall(innerWidth <= 560 && el.offsetHeight > innerHeight * 0.5));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    addEventListener("resize", measure);
    measure();
    return () => { cancelAnimationFrame(frame); ro.disconnect(); removeEventListener("resize", measure); };
  });
  const blockedVersion = useRef<number | null>(null);
  const blocked = blockedVersion.current === v.version;

  const picks = selected.version === v.version ? selected.indices : [];
  const chosen = picks
    .map((i) => cards[i])
    .filter((c): c is string => typeof c === "string");
  const one = chosen.length === 1 ? chosen[0] : undefined;
  const ordinary = !!hand && ownTurn && !d.prompt && !out;
  const choosingDiscard = historicalParty && ownTurn && d.prompt === "reclaim";
  const discardOptions = choosingDiscard ? (hand?.reclaimChoices ?? []) : [];
  const pickDiscard =
    discardChoice.at === v.version &&
    discardOptions.includes(discardChoice.card)
      ? discardChoice.card
      : "";
  const fiveDistinct =
    historicalParty &&
    ordinary &&
    chosen.length === 5 &&
    new Set(chosen).size === 5;
  const choosingBlindTarget = d.prompt === "blindTarget";
  const choosingRevival = revivalEdition && d.prompt === "revive" && ownTurn;
  const inspectingDig = revivalEdition && d.prompt === "dig" && ownTurn;
  const inspectingBottom = goodEdition && d.prompt === "raise" && ownTurn;
  const assigningDuel = goodEdition && d.prompt === "armAssign" && ownTurn;
  const choosingDuel = goodEdition && d.prompt === "armChoose" && ownTurn;
  const hasSelectedGod = goodEdition && ordinary && chosen.includes("god");
  const mimicTitles = hand?.mimics ?? [];
  const mimic =
    hasSelectedGod &&
    mimicChoice.at === v.version &&
    mimicTitles.includes(mimicChoice.title)
      ? mimicChoice.title
      : undefined;
  const canUseNow = (c: string) =>
    c === "shuffleNow" || (c === "feed" && deadIds.length > 0);
  const interrupting =
    revivalEdition && !d.prompt && !ordinary && !!hand && cards.some(canUseNow);
  const nowSelected = interrupting && !!one && canUseNow(one);
  const canSelectNormal =
    !!hand &&
    ownTurn &&
    ((!out &&
      (!d.prompt || d.prompt === "give" || (blind && d.prompt === "danger"))) ||
      d.prompt === "garbage");
  const canSelectCard = (c: string) =>
    canSelectNormal || (interrupting && canUseNow(c));
  const canSelect = canSelectNormal || interrupting;
  const copied =
    revivalEdition &&
    ordinary &&
    one === "clone" &&
    d.discard &&
    Object.hasOwn(descriptions, d.discard)
      ? d.discard
      : undefined;
  const activeCard = copied ?? (one === "god" ? mimic : one);
  const matMissing =
    goodEdition && activeCard === "armageddon" && (d.godOwner ?? -1) >= 0;
  const targetDead = choosingRevival || (activeCard === "feed" && !d.prompt);
  const busy = pending || sending !== null;
  // A disconnected required seat does not revoke other seats' legal
  // interruptions, e.g. responding to another player's public action.
  const interactive = connected && !busy && !blocked;
  const targetable = v.seats
    .map((seat, id) => ({ id, seat }))
    .filter(({ id }) =>
      targetDead
        ? deadIds.includes(id)
        : (id !== v.me || (one === "targeted" && d.edition === "imploding")) &&
          !d.removed.includes(id),
    );
  const targetNumber = choice.at === v.version ? choice.target : -1;
  // 只有一个人可选时直接选好，省一次点击
  const dest = targetable.some(({ id }) => id === targetNumber)
    ? targetNumber
    : targetable.length === 1
      ? targetable[0]!.id
      : -1;
  const requested =
    choice.at === v.version && d.catalog.includes(choice.name)
      ? choice.name
      : "";
  const pairedBark =
    one === "bark" &&
    (cards.filter((c) => c === "bark").length === 2 ||
      d.barkOwners?.includes(v.me));
  const hasTarget =
    pairedBark ||
    activeCard === "request" ||
    activeCard === "targeted" ||
    activeCard === "targeted3" ||
    activeCard === "mark" ||
    activeCard === "blind" ||
    activeCard === "takeThat" ||
    activeCard === "feed" ||
    activeCard === "armageddon";
  const buryBlocked = one === "bury" && (d.redirected ?? []).includes(v.me);
  const nowAt = cards.indexOf("now3");
  const canInterruptReorder =
    nowAt >= 0 &&
    !ownTurn &&
    !d.prompt &&
    (d.edition === "barking" || recipeEdition);
  const clonePair =
    revivalEdition &&
    chosen.length === 2 &&
    chosen.filter((c) => c === "clone").length === 1 &&
    chosen.some(isOrdinaryCat);
  const comboKinds = chosen.map((c) => (c === "god" && mimic ? mimic : c));
  const sample = comboKinds.find((c) => c !== "wild");
  const forbidden = comboKinds.some((c) =>
    ["hazard", "hold", "bark", "god"].includes(c),
  );
  const validCombo =
    !blind &&
    [2, 3].includes(chosen.length) &&
    !forbidden &&
    (clonePair ||
      comboKinds.every(
        (c) =>
          c === sample || (c === "wild" && (!sample || isOrdinaryCat(sample))),
      ));
  const mayTakeDistinct =
    goodEdition &&
    validCombo &&
    chosen.length === 2 &&
    dest >= 0 &&
    d.godOwner === dest;
  const takeDistinct =
    mayTakeDistinct &&
    specialTake.at === v.version &&
    specialTake.target === dest;
  const depth = position.at === v.version ? position.depth : 0;
  const order =
    arrangement.at === v.version
      ? arrangement.order
      : (hand?.known ?? []).map((_, i) => i);
  const expectedTarget = validCombo || hasTarget;
  const targetNeeded = expectedTarget && dest < 0;
  const requestNeeded = validCombo && chosen.length === 3 && !requested;
  const canBlindPlay = blind && picks.length === 1 && ordinary;
  const waitingForDead =
    revivalEdition &&
    !deadIds.length &&
    (activeCard === "grave" ||
      activeCard === "feed" ||
      activeCard === "deadAttack");
  const selectedAction =
    activeCard &&
    Object.hasOwn(descriptions, activeCard) &&
    !buryBlocked &&
    !waitingForDead &&
    !matMissing &&
    (ordinary || nowSelected);
  const publicActor =
    d.actionSeat == null ? "" : (v.seats[d.actionSeat]?.name ?? "");
  const blockAt = cards.indexOf("block");
  const cloneAt = cards.indexOf("clone");
  const cloneResponse =
    revivalEdition && !out && v.turn === v.me && d.discard === "block";
  const opposingReply = !blind && d.reply != null && d.reply.lastActor !== v.me;
  const canReplyWithBlock = blockAt >= 0 && opposingReply;
  const canReplyWithClone = cloneAt >= 0 && opposingReply && cloneResponse;
  const placingFaceUp = d.prompt === "implode";
  const burying = d.prompt === "bury";
  const barkingThreat = d.threat === "bark";
  const devilThreat = d.threat === "devil" && goodEdition;
  const godAt = cards.indexOf("god");
  const inserting = d.prompt === "recover" || placingFaceUp || burying;
  const protectAt = cards.indexOf(revivalEdition ? "zombie" : "recover");
  const mayCloneProtection =
    revivalEdition &&
    !out &&
    v.turn === v.me &&
    d.discard === "zombie" &&
    cloneAt >= 0;
  const contributionNote =
    d.contribution === "potluck"
      ? "暗放一张到牌顶"
      : d.contribution === "feed"
        ? "暗交给退场者"
        : d.contribution === "grave"
          ? "暗归一张并洗牌"
          : "秘密归回一张";
  const sameMessage = latest?.fault && latest.command.version === v.version;
  const affordRetry =
    sameMessage && latest?.fault?.kind === "rejected" && interactive;
  const waiting = !ordinary && (!ownTurn || !hand);
  const myName = v.seats[v.me]?.name ?? "你";
  const arrangeHere = !!hand && ownTurn && d.prompt === "arrange";
  const mayReveal = !!hand && hand.known.length > 0;

  useEffect(() => {
    if (
      (overlay === "peek" && !mayReveal) ||
      (overlay === "forfeit" && (!hand || !ownTurn || d.prompt !== "danger"))
    )
      setOverlay(null);
  }, [mayReveal, overlay, !!hand, ownTurn, d.prompt]);
  useEffect(() => {
    if (blockedVersion.current !== null && blockedVersion.current !== v.version)
      blockedVersion.current = null;
  }, [v.version]);

  // 自己刚看了牌顶：演出一结束就把看到的牌亮出来，不用再去找按钮
  // 连着两张同名牌也要各自落一次牌
  const pileState = useRef({ reply: "", n: 0 });
  if (pileState.current.reply !== replyKey(v)) pileState.current = { reply: replyKey(v), n: pileState.current.n + 1 };
  const discards = pileState.current.n;
  const knownCount = useRef<number | null>(null);
  const seen = hand?.known.length ?? 0;
  useEffect(() => {
    const before = knownCount.current;
    knownCount.current = seen;
    if (before === null || seen <= before) return;
    const t = window.setTimeout(() => { if (!urgent.current) setOverlay("peek"); }, 750);
    return () => clearTimeout(t);
  }, [seen]);
  // 看牌顶时有人出牌要回应、或自己摸到炸弹猫：把弹窗收掉，别盖住倒计时和按钮
  const urgent = useRef(false);
  urgent.current = (d.prompt === "response" && d.reply?.lastActor !== v.me) || (d.prompt === "danger" && ownTurn);
  useEffect(() => { if (urgent.current) setOverlay((now) => (now === "peek" ? null : now)); }, [v.version]);
  // 还没轮到自己表态时就可以先按「不否决」，轮到了自动交上去
  const [waived, setWaived] = useState("");
  const [passed, setPassed] = useState("");
  const reply = replyKey(v);
  useEffect(() => {
    if (reply && waived === reply && ownTurn && d.prompt === "response" && interactive) {
      setWaived("");
      void submit("不否决", { op: "pass" });
    }
  }, [v.version, waived, interactive]);
  // 新到手的牌角上标「新」，轮到下一步操作前一直亮着
  const lastCards = useRef(cards);
  const [fresh, setFresh] = useState<number[]>([]);
  useLayoutEffect(() => {
    const before = lastCards.current;
    lastCards.current = cards;
    if (before.join() !== cards.join()) setFresh(cards.length > before.length ? gained(before, cards) : []);
  }, [v.version]);
  const [over, setOver] = useState<Drop | null>(null);
  const [dropped, setDropped] = useState<{ version: number } | null>(null);
  const drag = useCardDrag({
    enabled: (i) => interactive && canSelectCard(cards[i]),
    over: setOver,
    start: (i) => {
      cue("pick");
      setLatest(null);
      setSelectionTip(null);
      if (picks.includes(i)) return;
      // 拖一张猫牌时，自动带上另一张同名的
      const c = cards[i];
      const twin = ordinary && !blind && isOrdinaryCat(c) ? cards.findIndex((x, j) => x === c && j !== i) : -1;
      setSelected({ version: v.version, indices: twin >= 0 ? [i, twin] : [i] });
    },
    drop: (to, _i, box) => {
      if (to.seat === null && !to.table) return false;
      takeoff.box = box;
      if (to.seat !== null && targetable.some(({ id }) => id === to.seat)) setTargets({ target: to.seat });
      setDropped({ version: v.version });
      return true;
    },
  });
  // 松手后按当前选牌走同一个「打出」；还缺目标或牌名时停在选中状态，提示下一步
  useEffect(() => {
    if (!dropped) return;
    setDropped(null);
    if (dropped.version !== v.version) return;
    if ((d.prompt === "give" || d.prompt === "garbage") && picks.length === 1)
      void submit(d.prompt === "give" ? "交牌" : "归回暗牌", { op: d.prompt === "give" ? "give" : "contribute", index: picks[0] });
    else if (playable && (ordinary || nowSelected)) ordinaryPlay();
    else { takeoff.box = null; cue(targetNeeded || requestNeeded ? "drop" : "deny"); }
  }, [dropped]);

  function choose(i: number) {
    if (!interactive || inFlight.current || !canSelectCard(cards[i])) return;
    pickFeedback(!picks.includes(i));
    setLatest(null);
    setSelectionTip(null);
    if (picks.includes(i)) {
      setSelected({
        version: v.version,
        indices: picks.filter((x) => x !== i),
      });
    } else if (
      d.prompt === "give" ||
      d.prompt === "garbage" ||
      blind ||
      interrupting
    ) {
      setSelected({ version: v.version, indices: [i] });
    } else if (picks.length < (historicalParty ? 5 : 3)) {
      setSelected({ version: v.version, indices: [...picks, i] });
    } else {
      setSelectionTip({
        at: v.version,
        text: `最多同时选 ${historicalParty ? 5 : 3} 张。再点已选牌，或清空选择。`,
      });
    }
  }
  async function submit(
    label: string,
    body: Record<string, unknown>,
    at = v.version,
  ) {
    if (
      !interactive ||
      inFlight.current ||
      at !== v.version ||
      blockedVersion.current === at
    )
      return;
    const command = { label, body, version: at };
    const lead = Array.isArray(body.indices) ? body.indices[0] : body.index;
    if (!takeoff.box && typeof lead === "number")
      takeoff.box = document.querySelector(`.ek-room [data-hand="${lead}"]`)?.getBoundingClientRect() ?? null;
    inFlight.current = true;
    setSending(command);
    setLatest(null);
    try {
      const result = await send({ type: "ACT", input: body }, at);
      if (result.ok) {
        if (body.op === "pass") setPassed(replyKey(v));
        setSelected({ version: -1, indices: [] });
        setSelectionTip(null);
        setLatest({ command, success: true });
      } else {
        takeoff.box = null;
        cue("deny");
        if (result.kind === "timeout") blockedVersion.current = at;
        setLatest({ command, fault: result });
      }
    } finally {
      takeoff.box = null;
      inFlight.current = false;
      setSending(null);
    }
  }
  function requestSync() {
    // An unknown receipt must be resolved against the authoritative table.
    // Never replay an action automatically or on a possibly stale card index.
    setSelected({ version: -1, indices: [] });
    setLatest(null);
    blockedVersion.current = null;
    sync();
  }
  const setTargets = (values: Partial<{ target: number; name: string }>) => {
    setLatest(null);
    setChoice({ at: v.version, target: dest, name: requested, ...values });
  };
  const playable =
    !!(selectedAction || validCombo || canBlindPlay || fiveDistinct) && !targetNeeded && !requestNeeded;
  const ordinaryPlay = () => {
    if (canBlindPlay) {
      void submit("盲选出牌", { op: "play", index: picks[0] });
    } else if (fiveDistinct) {
      void submit("五张不同名", { op: "combo", indices: [...picks] });
    } else if (validCombo && !targetNeeded && !requestNeeded) {
      void submit("同名组合", {
        op: "combo",
        indices: [...picks],
        target: dest,
        ...(picks.length === 3
          ? { requested }
          : takeDistinct
            ? { requested: "god" }
            : {}),
        ...(mimic ? { as: mimic } : {}),
      });
    } else if (selectedAction && one && !targetNeeded) {
      void submit(title(one), {
        op: one === "bark" ? "bark" : "play",
        index: picks[0],
        ...(hasTarget ? { target: dest } : {}),
        ...(mimic ? { as: mimic } : {}),
      });
    }
  };
  function feedback(): Feedback {
    if (!connected)
      return {
        tone: "wait",
        head: "正在恢复连接",
        description: "连回原座位后再操作；现在不会提交。",
      };
    if (sending)
      return {
        tone: "busy",
        head: `${sending.label}：等待服务器确认`,
        description: "不用再点一次。确认后才更新你的牌。",
      };
    if (blocked || latest?.fault?.kind === "timeout")
      return {
        tone: "fail",
        head: "未收到确认",
        description: "先同步牌桌核对结果，再决定是否重新操作。",
      };
    if (latest?.fault && !latest.success) {
      return {
        tone: "fail",
        head:
          latest.fault.kind === "stale" || !sameMessage
            ? "牌桌已更新"
            : "这次未完成",
        description:
          latest.fault.kind === "stale" || !sameMessage
            ? "旧版选牌已失效，请按当前牌桌重新选择。"
            : latest.fault.error,
      };
    }
    if (v.waitingForReconnect)
      return {
        tone: "wait",
        head: "等待原座回房",
        description: publicActor
          ? `等 ${publicActor} 回到原座。牌桌会保留其座位，你仍可合法回应。`
          : "入座者连回后才能继续。",
      };
    if (selectionTip?.at === v.version)
      return { tone: "fail", head: "已选满", description: selectionTip.text };
    if (
      latest?.success && d.prompt !== "response" && !(d.prompt && ownTurn) &&
      v.version <= latest.command.version + 1 &&
      !picks.length
    )
      return {
        tone: "ok",
        head: `${latest.command.label}已确认`,
        description: d.prompt
          ? `现在等待 ${publicActor || "其他玩家"}${publicNotes[d.prompt] ?? "操作"}。`
          : !ownTurn
            ? `现在由 ${publicActor || "下一位玩家"} 操作。`
            : mayReveal
              ? "可私下查看牌顶。"
              : "仍轮到你，可以继续操作。",
      };
    if (d.prompt === "response")
      return {
        tone:
          ownTurn || canReplyWithBlock || canReplyWithClone ? "ready" : "wait",
        head: d.reply?.lastActor === v.me ? "等大家决定要不要否决" : ownTurn ? "轮到你表态" : "这张牌要不要否决？",
        description:
          canReplyWithBlock || canReplyWithClone
            ? "要拦下这张牌吗？手里有「否决」。"
            : ownTurn
              ? "手里没有「否决」，点「不否决」继续。"
              : d.reply?.lastActor === v.me ? "没人否决就会生效。" : "手里没有「否决」，可以先点「这张不否决」。",
      };
    if (d.prompt && ownTurn) {
      if (d.prompt === "danger")
        return {
          tone: "fail",
          head: devilThreat
            ? "对决遇到魔猫"
            : barkingThreat
              ? "吠叫配对，需要拆除"
              : "摸到了炸弹猫",
          description:
            devilThreat || barkingThreat
              ? "可拆除或退场；这次没有炸弹猫要放回。"
              : blind
                ? "选一张暗牌尝试拆除。失败的牌会弃掉，也可确认退场。"
                : protectAt >= 0 ||
                    mayCloneProtection ||
                    (goodEdition && godAt >= 0)
                  ? revivalEdition
                    ? "可自行化解，也可放弃等待别人复归你。"
                    : "可使用拆除；也可在确认后退场。"
                  : revivalEdition
                    ? "确认退场后保留手牌，其他玩家可使你复归。"
                    : "没有拆除牌，确认退场后本局只能旁观。",
        };
      if (inserting)
        return {
          tone: "ready",
          head: burying
            ? "仅你可见：埋回刚摸到的牌"
            : placingFaceUp
              ? "内爆已翻明，选位置放回"
              : "仅你可见：放回炸弹猫",
          description: placingFaceUp
            ? "不用花拆除。只有你知道它放在哪，翻明内爆被再次摸到时不能拆除。"
            : revivalEdition
              ? `还要放回 ${d.returnCount ?? 1} 张。只有持窥察牌者可自行要求观察。`
              : "选好放回位置。其他人不会看到你放在哪。",
        };
      if (assigningDuel)
        return {
          tone: "ready",
          head: "仅你先看见两张",
          description: "决定哪张暗置在自己面前；对方只见两张背面。",
        };
      if (choosingDuel)
        return {
          tone: "ready",
          head: "不看牌，选择保留或交换",
          description: "确认后同时翻开。神猫进手牌，另一位需要拆除。",
        };
      if (inspectingBottom)
        return {
          tone: "ready",
          head: "仅你可见：这张底牌",
          description: "收下，或把它移到牌顶；选完结束这一回合。",
        };
      if (choosingDiscard)
        return {
          tone: "ready",
          head: "五张不同名已确认",
          description:
            "只有你现在能从弃牌名单中取一张。若取炸弹猫，需要按通常规则化解。",
        };
      if (choosingRevival)
        return {
          tone: "ready",
          head: "必须选择一位复归者",
          description: "选好后，你需要分开暗放两张炸弹猫；对方按原座次继续。",
        };
      if (inspectingDig)
        return {
          tone: "ready",
          head: "仅你可见：这张顶牌",
          description: "可留下它来结束这一回合，或拒绝它并接受下一张。",
        };
      if (choosingBlindTarget)
        return {
          tone: "ready",
          head: "暗牌已打出",
          description: "请选择这张牌的目标，再开始回应。",
        };
      if (d.prompt === "garbage")
        return {
          tone: "ready",
          head:
            d.contribution === "potluck"
              ? "秘密暗放一张到顶"
              : contributionNote,
          description: blind
            ? "先选一张暗牌，确认后只有你能看那一张。"
            : "选择一张手牌。其他人不知道你交了什么。",
        };
      if (d.prompt === "give")
        return {
          tone: "ready",
          head: "需要交出一张牌",
          description: "从自己的手牌里选择一张，再确认。",
        };
      if (d.prompt === "arrange")
        return {
          tone: "ready",
          head: "仅你可见：重排牌顶",
          description: "打开牌顶，选择顺序后确认。",
        };
    }
    if (waiting && !nowSelected)
      return {
        tone: interrupting || hand?.mayWatch ? "hint" : "wait",
        head: inGrave
          ? "退场中，保留手牌"
          : publicActor
            ? `${publicActor} 正在${d.prompt ? (publicNotes[d.prompt] ?? "操作") : "操作"}`
            : "等待牌桌继续",
        description: hand?.mayWatch
          ? "可用窥察牌私下看炸弹猫的放回位置。"
          : interrupting
            ? "仅可选择当前可用的即时牌，不可摸牌。"
            : inGrave
              ? "只参与可用的即时、否决或交牌时机；等待复归。"
              : "轮到你时可操作，当前不能出牌或摸牌。",
      };
    if (selectedAction && one)
      return {
        tone: "ready",
        head: `已选「${title(one)}」`,
        description: targetNeeded
          ? "先选择一名目标玩家。"
          : copied || mimic
            ? `模拟「${title((copied ?? mimic)!)}」：${descriptions[activeCard!]}`
            : descriptions[activeCard!],
      };
    if (fiveDistinct)
      return {
        tone: "ready",
        head: "已选五张不同名",
        description: "五张当作组合，不使用各自的效果；等回应后再取一张。",
      };
    if (historicalParty && (picks.length === 4 || picks.length === 5))
      return {
        tone: "hint",
        head: "五张必须各不相同",
        description: "请选择恰好五个不同牌名；也可减少到两张或三张同名。",
      };
    if (validCombo)
      return {
        tone: "ready",
        head: `已选 ${picks.length} 张同名牌`,
        description: targetNeeded
          ? "下一步：选择一名目标玩家。"
          : requestNeeded
            ? "还需指定一个牌名。"
            : "打出前请核对目标。",
      };
    if (blind && ordinary)
      return {
        tone: canBlindPlay ? "ready" : "hint",
        head: canBlindPlay ? "已选一张暗牌" : "你现在是盲手",
        description: "可以盲打一张，或直接摸牌；不能查看暗牌。",
      };
    if (picks.length > 1)
      return {
        tone: "fail",
        head: "不能组成同名组合",
        description: "只有名字一样的猫牌能一起出（两张或三张）。点已选的牌可取消。",
      };
    if (hasSelectedGod && !mimic)
      return {
        tone: "hint",
        head: "选择神猫模拟的牌名",
        description: "先选择牌名，再打出或组成同名组合。否决和末日不可模拟。",
      };
    if (matMissing)
      return {
        tone: "hint",
        head: "神猫不在牌垫",
        description: "两张角色牌都归位才能发起末日对决。",
      };
    if (waitingForDead)
      return {
        tone: "hint",
        head: "暂时没有退场者",
        description: "等有人退场后，这张牌才能使用。",
      };
    if (buryBlocked)
      return {
        tone: "fail",
        head: "本手有截牌标记",
        description: "被截牌标记时不能埋牌。可选其他牌或直接摸牌。",
      };
    if (one)
      return {
        tone: "hint",
        head: `已选「${title(one)}」`,
        description:
          isOrdinaryCat(one) || one === "wild"
            ? "猫牌要凑对：再选一张同名猫 → 随机抽对手一张牌；凑三张 → 点名要一张。"
            : one === "recover"
              ? "不用主动打。摸到炸弹猫时会自动让你用它拆除。"
              : one === "block"
                ? "现在不能打。别人出牌后的回应时间里点它，让那张牌作废。"
                : "不能作为单牌主动打出；可在对应时机使用。",
      };
    return {
      tone: "hint",
      head: "出牌，或直接摸牌",
      description: "点一张牌看效果，或直接往上拖出去；不想出就点牌堆摸牌结束回合。",
    };
  }
  // 还有几个人轮到我：按现在的方向数在场的人
  const waits = (() => {
    if (out || v.me < 0 || v.turn === null || v.turn === v.me) return 0;
    let n = 0;
    for (let i = v.turn, k = 0; i !== v.me && k < v.seats.length; k++, i = (i + d.direction + v.seats.length) % v.seats.length)
      if (!d.removed.includes(i)) n++;
    return n;
  })();
  const resting = !!hand && !out && !ownTurn && !nowSelected && !canInterruptReorder &&
    (d.prompt === "response" ? d.reply?.lastActor === v.me || passed === replyKey(v) : true);
  const notice = feedback();
  const choosingTarget = ((ordinary || nowSelected) && expectedTarget) || choosingRevival || (choosingBlindTarget && ownTurn);
  // 选目标时把提示并进选人那一行，小屏上「打出」才不会被挤到屏幕外
  const compact = (choosingTarget || (inserting && ownTurn)) && notice.tone === "ready";
  const picksName = validCombo && picks.length === 3;
  const commit = (
    <div className="ek-commit">
      {resting && (
        <p className="ek-resting">{waits === 1 ? "下一个就轮到你" : waits > 1 ? `再过 ${waits} 个人轮到你` : "等这一步结束"}</p>
      )}
      {ordinary && (
        <>
          <button
            className="ek-action ek-draw"
            data-testid="ek-draw"
            aria-busy={sending?.body.op === "draw" || undefined}
            type="button"
            disabled={!interactive}
            aria-describedby="ek-turn-feedback"
            onClick={() => void submit("摸牌", { op: "draw" })}
          >
            <EkIcon of="draw" />
            {sending?.body.op === "draw" ? "摸牌中…" : "摸牌并结束"}
          </button>
          <button
            className="ek-action ek-primary"
            data-testid="ek-play"
            aria-busy={
              sending?.body.op === "play" ||
              sending?.body.op === "combo" ||
              undefined
            }
            type="button"
            disabled={
              !interactive || !playable
            }
            aria-describedby="ek-turn-feedback"
            onClick={ordinaryPlay}
          >
            <EkIcon of="play" />
            {sending?.body.op === "play" || sending?.body.op === "combo"
              ? "出牌中…"
              : canBlindPlay
                ? "打出暗牌"
                : fiveDistinct
                  ? "打出五张不同名"
                  : validCombo
                    ? "打出同名组合"
                    : selectedAction && one
                      ? dest >= 0 && hasTarget ? `对${v.seats[dest]!.name}打出「${title(one)}」` : `打出「${title(one)}」`
                      : "打出选牌"}
          </button>
        </>
      )}
      {nowSelected && (
        <button
          type="button"
          data-testid="ek-now-play"
          className="ek-action ek-primary"
          aria-describedby="ek-turn-feedback"
          disabled={!interactive || !selectedAction || targetNeeded}
          onClick={ordinaryPlay}
        >
          即时打出「{title(one!)}」
        </button>
      )}
      {canInterruptReorder && (
        <button
          type="button"
          className="ek-action ek-primary"
          disabled={!interactive}
          onClick={() => void submit("立即重排", { op: "play", index: nowAt })}
        >
          立即重排牌顶
        </button>
      )}
      {d.prompt === "response" && (
        <>
          {ownTurn && (
            <button
              className="ek-action"
              type="button"
              disabled={!interactive}
              aria-describedby="ek-turn-feedback"
              onClick={() => void submit("不否决", { op: "pass" })}
            >
              不否决
            </button>
          )}
          {!ownTurn && !out && v.me >= 0 && d.reply?.lastActor !== v.me && passed !== reply && (
            <button className="ek-action" type="button" disabled={!interactive || waived === reply}
              onClick={() => { cue("drop"); setWaived(reply); }}>
              {waived === reply ? "已选不否决" : "这张不否决"}
            </button>
          )}
          {canReplyWithBlock && (
            <button
              className="ek-action ek-primary"
              type="button"
              disabled={!interactive}
              aria-describedby="ek-turn-feedback"
              onClick={() =>
                void submit("否决", { op: "block", index: blockAt })
              }
            >
              <EkIcon of="slash" />
              使用否决
            </button>
          )}
          {canReplyWithClone && (
            <button
              type="button"
              className="ek-action ek-primary"
              disabled={!interactive}
              onClick={() =>
                void submit("复制否决", { op: "block", index: cloneAt })
              }
            >
              复制刚才的否决
            </button>
          )}
        </>
      )}
      {d.prompt === "danger" && ownTurn && (
        <>
          <button
            className="ek-action ek-risk"
            type="button"
            disabled={!interactive}
            aria-describedby="ek-turn-feedback"
            onClick={() => setOverlay("forfeit")}
          >
            放弃拆除，退场
          </button>
          {(protectAt >= 0 || blind) && (
            <button
              className="ek-action ek-primary"
              type="button"
              disabled={!interactive || (blind && picks.length !== 1)}
              aria-describedby="ek-turn-feedback"
              onClick={() =>
                void submit(blind ? "盲试拆除" : "拆除", {
                  op: "protect",
                  index: blind ? picks[0] : protectAt,
                })
              }
            >
              <EkIcon of="shield" />
              {blind ? "盲试拆除" : revivalEdition ? "使用复归牌" : "使用拆除"}
            </button>
          )}
          {goodEdition && godAt >= 0 && (
            <button
              type="button"
              className="ek-action ek-primary"
              disabled={!interactive}
              onClick={() =>
                void submit("神猫化解", { op: "protect", index: godAt })
              }
            >
              用神猫代拆除
            </button>
          )}
          {mayCloneProtection && (
            <button
              type="button"
              className="ek-action ek-primary"
              disabled={!interactive}
              onClick={() =>
                void submit("复制复归", { op: "protect", index: cloneAt })
              }
            >
              复制复归牌
            </button>
          )}
        </>
      )}
      {assigningDuel && typeof hand?.duelOrder === "boolean" && (
        <>
          {([false, true] as const).map((asOther) => (
            <button
              key={String(asOther)}
              type="button"
              className="ek-action ek-primary"
              disabled={!interactive}
              onClick={() =>
                void submit("暗置对决牌", {
                  op: "assign",
                  swap: asOther ? hand!.duelOrder : !hand!.duelOrder,
                })
              }
            >
              神猫给{asOther ? "对方" : "自己"}
            </button>
          ))}
        </>
      )}
      {choosingDuel && (
        <>
          {([false, true] as const).map((swap) => (
            <button
              key={String(swap)}
              type="button"
              className="ek-action ek-primary"
              disabled={!interactive}
              onClick={() =>
                void submit(swap ? "交换暗牌" : "保留暗牌", {
                  op: "choose",
                  swap,
                })
              }
            >
              {swap ? "交换两张" : "保留我的暗牌"}
            </button>
          ))}
        </>
      )}
      {inspectingBottom && (
        <>
          {(["keep", "top"] as const).map((op) => (
            <button
              key={op}
              type="button"
              className="ek-action ek-primary"
              disabled={!interactive}
              onClick={() =>
                void submit(op === "keep" ? "收下底牌" : "底牌移顶", { op })
              }
            >
              {op === "keep" ? "收下底牌" : "把底牌移到顶"}
            </button>
          ))}
        </>
      )}
      {choosingDiscard && (
        <>
          <CardChoice label="弃牌选择" hint="从弃牌里挑一张拿回来" cards={discardOptions} value={pickDiscard} disabled={!interactive}
            onPick={(card) => { setLatest(null); setDiscardChoice({ at: v.version, card }); }} />
          <button
            type="button"
            className="ek-action ek-primary"
            disabled={!interactive || !pickDiscard}
            onClick={() =>
              void submit("取回弃牌", { op: "reclaim", requested: pickDiscard })
            }
          >
            取回所选牌
          </button>
        </>
      )}
      {choosingRevival && (
        <button
          type="button"
          className="ek-action ek-primary"
          disabled={!interactive || dest < 0}
          onClick={() =>
            void submit("选择复归者", { op: "revive", target: dest })
          }
        >
          复归所选玩家
        </button>
      )}
      {hand?.mayWatch && d.prompt === "recover" && (
        <button
          type="button"
          className="ek-action ek-primary"
          disabled={!interactive}
          onClick={() =>
            void submit("私下观察", {
              op: "watch",
              index: cards.indexOf("clair"),
            })
          }
        >
          用窥察牌观察
        </button>
      )}
      {inspectingDig && (
        <>
          {(["keep", "next"] as const).map((op) => (
            <button
              type="button"
              className="ek-action ek-primary"
              key={op}
              disabled={!interactive}
              onClick={() =>
                void submit(op === "keep" ? "留下" : "另摸", { op })
              }
            >
              {op === "keep" ? "留下这张" : "不留，摸下一张"}
            </button>
          ))}
        </>
      )}
      {inserting && ownTurn && (
        <>
          {compact && (
            <div className="ek-targets-head">
              <b>{burying ? "把刚摸到的牌埋回哪里？" : placingFaceUp ? "内爆放回哪里？" : "炸弹猫塞回哪里？"}只有你看得见</b>
              <EkCountdown timing={v.timing} />
            </div>
          )}
          <DepthChoice remaining={d.remaining} value={depth} disabled={!interactive}
            onPick={(n) => { setLatest(null); setPosition({ at: v.version, depth: n }); }} />
          <button
            className="ek-action ek-primary"
            type="button"
            disabled={!interactive}
            aria-describedby="ek-turn-feedback"
            onClick={() => void submit("放回", { op: "insert", depth })}
          >
            {burying ? "秘密埋回" : placingFaceUp ? "翻明暗放" : "秘密放回"}
          </button>
        </>
      )}
      {choosingBlindTarget && ownTurn && (
        <button
          type="button"
          className="ek-action ek-primary"
          disabled={!interactive || dest < 0}
          onClick={() =>
            void submit("确认目标", { op: "chooseBlindTarget", target: dest })
          }
        >
          确认暗牌目标
        </button>
      )}
      {d.prompt === "garbage" && ownTurn && (
        <button
          type="button"
          className="ek-action ek-primary"
          disabled={!interactive || picks.length !== 1}
          onClick={() =>
            void submit("归回暗牌", { op: "contribute", index: picks[0] })
          }
        >
          {contributionNote}
        </button>
      )}
      {d.prompt === "give" && ownTurn && (
        <button
          className="ek-action ek-primary"
          type="button"
          disabled={!interactive || picks.length !== 1}
          aria-describedby="ek-turn-feedback"
          onClick={() => void submit("交牌", { op: "give", index: picks[0] })}
        >
          交出所选牌
        </button>
      )}
      {arrangeHere && (
        <button
          className="ek-action ek-primary"
          type="button"
          disabled={!interactive || !mayReveal}
          aria-describedby="ek-turn-feedback"
          onClick={() => setOverlay("peek")}
        >
          查看并重排
        </button>
      )}
    </div>
  );
  const odds = oddsOf(v);
  const nextCard = !blind && !arrangeHere ? hand?.known[0] : undefined;
  const pairAt = ordinary && !blind && one && isOrdinaryCat(one) ? cards.findIndex((c, i) => c === one && i !== picks[0]) : -1;
  const mayTapDeck = ordinary && interactive && !picks.length;
  return (
    <div
      className={`ek-play-layout ${!hand ? "ek-readonly-layout" : ""}`}
      data-testid="ek-board"
    >
      <section
        className="ek-table"
        aria-label="公开牌桌"
        data-edition={d.edition}
        data-prompt={d.prompt ?? "turn"}
      >
        <EkRoster view={v} table
          targets={choosingTarget && interactive ? targetable.map(({ id }) => id) : undefined}
          picked={dest} hovered={over?.seat ?? undefined} onPick={(target) => { cue("pick"); setTargets({ target }); }} />
        <div className="ek-public-note">
          <p>
            {line}
          </p>
        </div>
        {goodEdition && (
          <div className="ek-mat" aria-label="公开善恶牌垫">
            <div className="ek-mat-pair" aria-hidden="true">
              <EkCard
                card={
                  d.duel
                    ? "duelBack"
                    : (d.godOwner ?? -1) >= 0
                      ? "duelBack"
                      : "god"
                }
              />
              <EkCard card={d.duel ? "duelBack" : "devil"} />
            </div>
            <p>
              {d.duel
                ? `${v.seats[d.duel.actor]?.name} 与 ${v.seats[d.duel.opponent]?.name} 对决中`
                : (d.godOwner ?? -1) >= 0
                  ? `异背神猫：${v.seats[d.godOwner!]?.name}`
                  : "神猫与魔猫均在垫上"}
            </p>
            {d.duelReveal && (
              <strong aria-label="公开翻牌结果">
                {v.seats[d.duelReveal.winner]?.name} 得神猫 ·{" "}
                {v.seats[d.duelReveal.loser]?.name} 遇魔猫
              </strong>
            )}
          </div>
        )}
        {goodEdition && !!d.revealed?.length && (
          <div className="ek-revealed" aria-label="所有人可见的顶牌">
            {d.revealed.map((c, i) => (
              <span key={i}>
                {i + 1} {title(c)}
              </span>
            ))}
          </div>
        )}
        <div className="ek-piles" data-dim={d.prompt === "danger" || undefined} data-drop={(over?.table && over.seat === null) || undefined}>
          <figure className="ek-pile">
            <div className="ek-deck-stack" data-ready={mayTapDeck || undefined}
              style={{ "--thick": Math.min(1, d.remaining / 36) } as React.CSSProperties}>
              <EkCard
                card={d.visibleTop === "implodeUp" ? "implodeUp" : "back"}
                label={
                  d.visibleTop === "implodeUp" ? "翻明内爆在牌顶" : "摸牌堆背面"
                }
              />
              {mayTapDeck && (
                <button type="button" className="ek-deck-tap" aria-label="点牌堆，摸牌结束回合"
                  onClick={() => void submit("摸牌", { op: "draw" })}><span>点我摸牌</span></button>
              )}
            </div>
            <figcaption>
              牌堆 <b>{d.remaining}</b> 张
              {d.visibleTop === "implodeUp" && (
                <small className="ek-exposed-tag">内爆已翻明</small>
              )}
              {nextCard ? (
                <small className="ek-odds" data-hot={["hazard", "implodeUp"].includes(nextCard) || undefined}>你知道下一张：{title(nextCard)}</small>
              ) : odds && (
                <small className="ek-odds" data-hot={odds.percent >= 30 || undefined}>
                  {odds.percent >= 100 ? "下一张必是炸弹" : `内有 ${odds.bombs} 只炸弹 · ${odds.percent}%`}
                </small>
              )}
            </figcaption>
          </figure>
          <figure className="ek-pile">
            {d.discard ? (
              <div className="ek-discard-stack">
                <EkCard
                  key={d.discard + discards}
                  card={d.discard}
                  label={"弃牌堆顶：" + title(d.discard)}
                />
              </div>
            ) : (
              <div className="ek-empty-discard" aria-label="空弃牌堆">
                <EkIcon of="cards" />
                <span>还没有弃牌</span>
              </div>
            )}
            <figcaption>弃牌堆</figcaption>
          </figure>
        </div>
        <EkBombStage v={v} />
        <div className="ek-turn" role="status" data-waiting={!ordinary}>
          <span aria-hidden="true" />
          <div>
            <strong>
              {ownTurn && hand
                ? d.prompt
                  ? "轮到你处理"
                  : "轮到你了"
                : publicActor
                  ? `等待 ${publicActor}`
                  : "等待牌桌"}
            </strong>
            {d.edition === "imploding" && (
              <small>
                内爆{d.dualRisk ? " · 双炸弹猫" : ""} ·{" "}
                {d.direction === 1 ? "顺向" : "逆向"}
              </small>
            )}
            {d.edition === "streaking" && <small>裸奔 · 2023</small>}
            {d.edition === "barking" && <small>吠叫 · 2023</small>}
            {d.edition === "zombie" && <small>独立复归 · 2025</small>}
            {d.edition === "fourth" && <small>复归小扩 22 · 2024</small>}
            {d.edition === "nsfwRules" && <small>56 张同规则盒 · 2024</small>}
            {goodEdition && <small>独立善恶 · 2025</small>}
            {recipeEdition && d.recipe && (
              <small data-testid="ek-active-recipe">
                {recipeMenu[d.recipe]} · {d.direction === -1 ? "逆向" : "顺向"}
              </small>
            )}
            {historicalParty && (
              <small>
                {sourcedSlap
                  ? d.edition === "partySlapReverse"
                    ? "旧定向 · " + (d.direction === 1 ? "顺向" : "逆向")
                    : "旧定向 · 无反转"
                  : "旧顺位 · 122"}
              </small>
            )}
            {d.credits > 1 && <small className="ek-credits">还要走 {d.credits} 个回合</small>}
          </div>
          <span aria-hidden="true" />
        </div>
      </section>
      {!hand ? (
        <section className="ek-viewer" data-testid="ek-watcher">
          <img src="/assets/ek/yarn.svg" alt="" width="52" height="52" />
          <div>
            <h2>{out ? "本局已出局" : v.party ? "候场中" : "旁观中"}</h2>
            <p>{readOnlyText(out, v.party)}</p>
            <EkCountdown timing={v.timing} />
          </div>
        </section>
      ) : (
        <section className="ek-dock" aria-label="你的牌和操作" ref={dockRef} data-tall={dockTall || undefined} data-my-turn={ordinary || undefined}
          data-step={inserting && ownTurn ? "place" : ownTurn && !blind && d.prompt === "danger" ? "danger" : picksName ? "name" : choosingTarget || (ownTurn && ["give", "garbage"].includes(d.prompt ?? "")) ? "target" : undefined}>
          <div className="ek-hand-area" data-testid="ek-hand">
            <div className="ek-hand-top">
              <div className="ek-hand-title">
                <b>{inGrave ? "退场保留手牌" : "我的手牌"}</b>
                <strong>{cards.length}</strong>
                {cards.length >= 8 && !picks.length && (
                  <small className="ek-scroll-label">横滑看牌</small>
                )}
                {!!picks.length && (
                  <span className="ek-selected">已选 {picks.length} 张</span>
                )}
              </div>
              <div className="ek-hand-actions">
                <button
                  className="ek-zoom-trigger"
                  type="button"
                  aria-label={largeHand ? "还原手牌大小" : "放大手牌"}
                  aria-pressed={largeHand}
                  aria-controls={handRailId}
                  onClick={() => setLargeHand((open) => !open)}
                  disabled={!cards.length}
                >
                  {largeHand ? "还原" : "放大"}
                </button>
                {!!picks.length && (
                  <button
                    type="button"
                    disabled={!interactive}
                    onClick={() => {
                      setSelected({ version: -1, indices: [] });
                      setLatest(null);
                      setSelectionTip(null);
                    }}
                  >
                    取消
                  </button>
                )}
                {mayReveal && !arrangeHere && (
                  <button
                    className="ek-peek-trigger"
                    type="button"
                    onClick={() => setOverlay("peek")}
                  >
                    <EkIcon of="eye" />
                    看我的牌顶
                  </button>
                )}
                <button
                  className="ek-sort"
                  type="button"
                  disabled={busy || cards.length < 2}
                  aria-pressed={sorted}
                  onClick={() => setSorted((s) => !s)}
                >
                  <EkIcon of="order" />
                  理牌
                </button>
              </div>
            </div>
            <div
              id={handRailId}
              className="ek-hand-rail"
              data-large={largeHand}
              aria-label={
                canSelect ? "点选手牌，再点一次取消" : myName + "的手牌"
              }
              tabIndex={largeHand || cards.length > 8 ? 0 : undefined}
            >
              <div
                className="ek-hand"
                data-size={Math.min(cards.length, 10)}
                data-layout={cards.length >= 6 ? "spread" : "single"}
                style={
                  {
                    "--ek-hand-cols": Math.max(1, Math.ceil(cards.length / 2)),
                    "--ek-hand-n": Math.max(1, cards.length),
                  } as React.CSSProperties
                }
              >
                {(sorted
                  ? cards
                      .map((_, i) => i)
                      .sort((i, j) => cards[i].localeCompare(cards[j]) || i - j)
                  : cards.map((_, i) => i)
                ).map((i, at) => (
                  <button
                    className="ek-card-button"
                    key={i}
                    type="button"
                    data-own-click-sound=""
                    data-hand={i}
                    data-fresh={fresh.includes(i) || undefined}
                    {...drag.bind(i)}
                    style={{ "--ek-i": at } as React.CSSProperties}
                    data-ek-marked={hand?.marked?.includes(i) || undefined}
                    aria-label={blind ? "暗牌 " + (i + 1) : title(cards[i])}
                    aria-pressed={picks.includes(i)}
                    disabled={!interactive || !canSelectCard(cards[i])}
                    onClick={() => { if (!drag.swallow()) choose(i); }}
                  >
                    <EkCard card={cards[i]} />
                    <span
                      className={largeHand ? "ek-card-name" : "ek-sr"}
                      aria-hidden="true"
                    >
                      {cards[i] === "hidden" ? "暗牌" : title(cards[i])}
                    </span>
                    {largeHand && cards[i] !== "hidden" && effectOf(cards[i]) && (
                      <span className="ek-card-effect" aria-hidden="true">{effectOf(cards[i])}</span>
                    )}
                    {fresh.includes(i) && <span className="ek-new" aria-hidden="true">新</span>}
                    <span className="ek-tick" aria-hidden="true">
                      ✓
                    </span>
                  </button>
                ))}
                {!cards.length && <p>没有手牌</p>}
              </div>
            </div>
          </div>
          <div className="ek-controls">
            {goodEdition &&
              d.duel?.actor === v.me &&
              typeof hand.duelOrder === "boolean" && (
                <div className="ek-private-extra" aria-label="只有发起人知道">
                  {assigningDuel
                    ? `暂看见：前 ${hand.duelOrder ? "神猫" : "魔猫"}，后 ${hand.duelOrder ? "魔猫" : "神猫"}`
                    : `你暗置给自己的是${hand.duelOrder ? "神猫" : "魔猫"}`}
                </div>
              )}
            {inspectingBottom && hand.seenDraw && (
              <p className="ek-private-extra" aria-label="仅你可见的底牌">
                <EkIcon of="eye" /> 这张是：{title(hand.seenDraw)}
              </p>
            )}
            {inspectingDig && hand.seenDraw && (
              <p className="ek-private-extra" aria-label="仅你可见的深挖">
                <EkIcon of="eye" /> 私下看到：{title(hand.seenDraw)}
              </p>
            )}
            {revivalEdition && !!hand.observedDepths?.length && (
              <p className="ek-private-extra" aria-label="仅你可见的窥察位置">
                <EkIcon of="eye" /> 当时从顶数第{" "}
                {hand.observedDepths.map((i) => i + 1).join("、")} 张
                （此后牌堆可能变化）
              </p>
            )}
            {(d.edition === "barking" || recipeEdition) &&
              ((d.barkOwners ?? []).includes(v.me) ||
                d.towerOwner === v.me ||
                (d.redirected ?? []).includes(v.me)) && (
                <p className="ek-private-extra">
                  {(d.barkOwners ?? []).includes(v.me)
                    ? "你的吠叫当前明置。 "
                    : ""}
                  {d.towerOwner === v.me
                    ? "护塔还剩 " + (d.stashCount ?? 0) + " 张。 "
                    : ""}
                  {(d.redirected ?? []).includes(v.me)
                    ? "你下一次摸牌将被截走。"
                    : ""}
                </p>
              )}
            {(hasRedirectCards || (recipeEdition && burying)) &&
              hand?.seenDraw && (
                <p
                  className="ek-private-extra"
                  aria-label={
                    d.edition === "barking"
                      ? "仅自己可见的吠叫牌记录"
                      : "仅自己可见的牌记录"
                  }
                >
                  <EkIcon of="eye" />{" "}
                  {burying && ownTurn ? "待埋回" : "刚查看的截牌"}：
                  {title(hand.seenDraw)}
                </p>
              )}
            {hand?.seenBlind && (
              <p className="ek-private-extra" aria-label="仅自己可见的已查看牌">
                <EkIcon of="eye" /> 仅自己可见 ·{" "}
                {hand.seenBlind.kind === "favor" ? "收到" : "归回"}：
                {title(hand.seenBlind.card)}
              </p>
            )}
            <div
              id="ek-turn-feedback"
              className="ek-feedback"
              data-tone={notice.tone}
              data-compact={compact || undefined}
              role="status"
              aria-live="polite"
            >
              <span className="ek-notice-mark" aria-hidden="true">
                {
                  {
                    hint: "›",
                    ready: "✓",
                    busy: "",
                    ok: "✓",
                    fail: "!",
                    wait: "›",
                  }[notice.tone]
                }
              </span>
              <div>
                <b>{notice.head}</b>
                {notice.description && <small>{notice.description}</small>}
                {v.systemMove?.source === "timeout" && <small>
                  已替{v.seats[v.systemMove.seat]?.name ?? "玩家"}处理一步。
                </small>}
              </div>
              {!compact && <EkCountdown timing={v.timing} />}
            </div>
            {pairAt >= 0 && (
              <button type="button" className="ek-action ek-pair" disabled={!interactive}
                onClick={() => { cue("pick"); setSelected({ version: v.version, indices: [...picks, pairAt] }); }}>
                再选上另一张「{title(one!)}」，凑成一对
              </button>
            )}
            {hasSelectedGod && (
              <CardChoice label="神猫模拟牌名" hint="神猫要当哪张牌用？" value={mimic ?? ""} disabled={!interactive}
                cards={mimicTitles.filter((c) => chosen.length > 1 || Object.hasOwn(descriptions, c))}
                onPick={(card) => { setLatest(null); setMimicChoice({ at: v.version, title: card }); }} />
            )}
            {choosingTarget && (
              <div className="ek-targets">
                <div className="ek-targets-head">
                  <b>{picksName && dest >= 0 ? `向 ${v.seats[dest]!.name} 点名要哪张？` : choosingRevival ? "让谁回来？点头像或名字" : `${one ? `「${title(one)}」` : picks.length === 3 ? "这三张" : "这一对"}给谁用？点头像或名字`}</b>
                  {compact && <EkCountdown timing={v.timing} />}
                </div>
                {!(picksName && dest >= 0) && (
                  <SeatChoice label={choosingRevival ? "复归目标" : targetDead ? "退场者" : "目标"} view={v}
                    ids={targetable.map(({ id }) => id)} value={dest} disabled={!interactive}
                    onPick={(target) => setTargets({ target })} />
                )}
                {picksName && dest >= 0 && (
                  <CardChoice label="指定牌" hint="" cards={d.catalog} value={requested} disabled={!interactive}
                    onPick={(name) => setTargets({ name })} />
                )}
              </div>
            )}
            {mayTakeDistinct && (
              <label className="ek-inline-label ek-god-choice">
                <input
                  type="checkbox"
                  aria-label="从异背认出神猫"
                  disabled={!interactive}
                  checked={takeDistinct}
                  onChange={(e) => {
                    setLatest(null);
                    setSpecialTake({
                      at: v.version,
                      target: e.target.checked ? dest : -1,
                    });
                  }}
                />
                从异背认出神猫
              </label>
            )}
            {blocked || latest?.fault?.kind === "timeout" ? (
              <button
                className="ek-action ek-primary"
                type="button"
                onClick={requestSync}
              >
                同步牌桌
              </button>
            ) : affordRetry && latest ? (
              <button
                className="ek-action ek-primary ek-retry"
                type="button"
                onClick={() =>
                  void submit(
                    latest.command.label,
                    latest.command.body,
                    latest.command.version,
                  )
                }
              >
                重试{latest.command.label}
              </button>
            ) : (
              commit
            )}
          </div>
        </section>
      )}
      {overlay === "peek" && hand && mayReveal && (
        <EkDialog
          label={arrangeHere ? "私下重排牌顶" : "仅你可见的牌顶"}
          onClose={() => setOverlay(null)}
        >
          <p>{arrangeHere ? "最左边会最先被摸到，用箭头换位置。" : "最左边会最先被摸到。"}别人看不见这里。</p>
          <ol className="ek-private-list" data-sort={arrangeHere || undefined} data-testid="ek-known">
            {order.map((key, i) => (
              <li key={key} style={{ "--d": i * 0.1 + "s" } as React.CSSProperties}>
                <EkCard card={hand.known[key]} label={title(hand.known[key])} />
                <div>
                  <b>
                    {i === 0 ? "下一张" : `第 ${i + 1} 张`} · {title(hand.known[key])}
                  </b>
                  {arrangeHere && (
                    <div className="ek-row">
                      {([-1, 1] as const).map((dx) => (
                        <button
                          key={dx}
                          type="button"
                          disabled={
                            !interactive || i + dx < 0 || i + dx >= order.length
                          }
                          onClick={() => {
                            const next = [...order];
                            [next[i + dx], next[i]] = [next[i], next[i + dx]];
                            setArrangement({ at: v.version, order: next });
                            setLatest(null);
                            cue("pick");
                          }}
                        >
                          <span aria-hidden="true">{dx < 0 ? "◀" : "▶"}</span>
                          <span className="ek-sr">{dx < 0 ? "前移" : "后移"}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ol>
          {arrangeHere && (
            <button
              type="button"
              className="ek-action ek-primary"
              disabled={!interactive}
              onClick={() => {
                setOverlay(null);
                void submit("重排", { op: "arrange", order: [...order] });
              }}
            >
              确认顺序
            </button>
          )}
          {!arrangeHere && (
            <button type="button" className="ek-action ek-primary" onClick={() => setOverlay(null)}>记住了</button>
          )}
        </EkDialog>
      )}
      {overlay === "forfeit" && hand && ownTurn && d.prompt === "danger" && (
        <EkDialog label="确定本局退场？" onClose={() => setOverlay(null)}>
          <p>
            {revivalEdition
              ? "这次退场不能直接撤销。你保留手牌，并可在限定时机使用即时牌，直到复归。"
              : "退场不能撤销。你还能看公开牌桌，但不能再操作。"}
          </p>
          <button
            className="ek-action ek-risk"
            type="button"
            data-testid="ek-confirm-forfeit"
            disabled={!interactive}
            onClick={() => {
              setOverlay(null);
              void submit("退场", { op: "forfeit" });
            }}
          >
            确认退场
          </button>
        </EkDialog>
      )}
    </div>
  );
}
