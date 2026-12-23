import React, { useEffect, useRef } from "react";
import type { EkView } from "./ek-net.ts";
import { siteTurnMs, siteResponseMs } from "../../../../packages/threshold/src/site-release.ts";

export const cardNames: Record<string, string> = {
  hazard: "炸弹猫",
  implodeDown: "内爆（未翻明）",
  implodeUp: "内爆（已翻明）",
  reverse: "反转",
  hold: "藏险猫",
  wipe: "聚险",
  mark: "标记",
  blind: "闭眼",
  super: "全部跳过",
  scan5: "预见五张",
  arrange5: "改变五张",
  swap: "顶底互换",
  garbage: "集体归牌",
  hidden: "暗牌",
  bark: "吠叫猫",
  tower: "护塔",
  now3: "即时重排",
  share3: "分享牌顶",
  takeThat: "截牌",
  potluck: "轮流顶叠",
  bury: "埋牌",
  personal: "自我攻击",
  recover: "拆除",
  block: "否决",
  scan: "预见未来",
  advance: "跳过",
  mix: "洗牌",
  pressure: "攻击",
  request: "索要",
  targeted: "指定攻击",
  targeted3: "定向三回合",
  reclaim: "五张不同名",
  arrange: "改变未来",
  bottom: "从底部摸",
  wild: "通配猫",
  cat1: "白袜猫",
  cat2: "窗沿猫",
  cat3: "纸箱猫",
  cat4: "躲雨猫",
  cat5: "晒背猫",
  zombie: "复归",
  dig: "深挖",
  shuffleNow: "即时洗牌",
  clair: "窥察",
  grave: "退场归牌",
  feed: "送牌给退场者",
  deadAttack: "退场攻击",
  clone: "复写",
  zCat1: "空帽猫",
  zCat2: "纸灯猫",
  zCat3: "电铃猫",
  zCat4: "夜翼猫",
  armageddon: "末日对决",
  god: "神猫",
  devil: "魔猫",
  raise: "底牌抉择",
  reveal3: "共同预见",
  duelBack: "对决暗牌",
  pair: "两张同名",
  trio: "三张同名",
};
export const title = (c: string) => cardNames[c] ?? "牌";
/** 玩家看的一句话效果（放大手牌、规则面板共用）。 */
export const cardEffects: Record<string, string> = {
  hazard: "摸到就要马上用「拆除」，没有拆除就出局。",
  recover: "摸到炸弹猫时用它保命，再把炸弹猫偷偷塞回牌堆任意位置。",
  block: "别人出牌后的几秒内打出，让那张牌作废。否决也能被否决。",
  advance: "不摸牌，直接结束这一回合。",
  pressure: "不摸牌结束回合，下家要连走两个回合。",
  mix: "把牌堆洗乱。",
  scan: "偷看牌堆顶三张，只有你看得到。",
  request: "指定一人，由他自己挑一张手牌给你。",
  targeted: "像攻击一样，但你指定谁连走两个回合。",
  targeted3: "指定一人，让他再多走三个回合。",
  arrange: "偷看牌堆顶三张，按你想要的顺序放回。",
  bottom: "从牌堆最底下摸一张，结束回合。",
  reverse: "出牌顺序反过来，并结束这一回合。",
  cat1: "凑两张同名：随机抽对手一张；凑三张：点名要一张。",
  cat2: "凑两张同名：随机抽对手一张；凑三张：点名要一张。",
  cat3: "凑两张同名：随机抽对手一张；凑三张：点名要一张。",
  cat4: "凑两张同名：随机抽对手一张；凑三张：点名要一张。",
  cat5: "凑两张同名：随机抽对手一张；凑三张：点名要一张。",
  wild: "可以当任意一种普通猫牌，凑成同名组合。",
  implodeDown: "第一次摸到不用拆除，翻成明牌放回牌堆；下一个摸到的人直接出局。",
  implodeUp: "已翻明的内爆，摸到直接出局，拆除和否决都没用。",
};
export const effectOf = (c: string) => cardEffects[c] ?? "";
const ORDINARY_CARDS = ["hazard", "recover", "block", "advance", "pressure", "mix", "scan", "request", "arrange", "targeted", "bottom", "reverse", "cat1", "wild"];
function EkCardGuide() {
  return (
    <ul className="ek-card-guide">
      {ORDINARY_CARDS.map(c => (
        <li key={c}>
          <b>{c === "cat1" ? "各种猫牌" : title(c)}</b>
          <span>{cardEffects[c]}</span>
        </li>
      ))}
    </ul>
  );
}

const drawnCards = new Set([
  "back",
  "hazard",
  "recover",
  "block",
  "scan",
  "advance",
  "mix",
  "pressure",
  "request",
  "targeted",
  "targeted3",
  "arrange",
  "bottom",
  "wild",
  "cat1",
  "cat2",
  "cat3",
  "cat4",
  "cat5",
  "reverse",
  "hold",
  "wipe",
  "mark",
  "blind",
  "super",
  "scan5",
  "arrange5",
  "swap",
  "garbage",
  "bark",
  "tower",
  "now3",
  "share3",
  "takeThat",
  "potluck",
  "bury",
  "personal",
  "zombie",
  "dig",
  "shuffleNow",
  "clair",
  "grave",
  "feed",
  "deadAttack",
  "clone",
  "zCat1",
  "zCat2",
  "zCat3",
  "zCat4",
  "armageddon",
  "god",
  "devil",
  "raise",
  "reveal3",
  "duelBack",
]);
export const cardArt = (c: string) =>
  c === "hidden"
    ? "/assets/ek/card-back.svg"
    : c === "implodeDown" || c === "implodeUp"
      ? "/assets/ek/card-implode.svg"
      : drawnCards.has(c)
        ? "/assets/ek/card-" + c + ".svg"
        : "";

export function EkIcon({ of }: { of: string }) {
  return (
    <img
      className="ek-icon"
      src={`/assets/ek/icon-${of}.svg`}
      alt=""
      aria-hidden="true"
    />
  );
}
// The hall covers have content fingerprints; targeted front-card changes need one too.
const polishedFronts = new Set([
  "hazard",
  "recover",
  "block",
  "scan",
  "advance",
  "mix",
  "pressure",
  "request",
  "targeted",
  "arrange",
  "bottom",
  "wild",
  "cat1",
  "cat2",
  "cat3",
  "cat4",
  "cat5",
]);

export function EkCard({
  card,
  label = "",
  className,
}: {
  card: string;
  label?: string;
  className?: string;
}) {
  const src = cardArt(card);
  return src ? (
    <img
      className={className}
      src={polishedFronts.has(card) ? src + "?art=ink2" : src}
      width="240"
      height="336"
      alt={label}
      draggable={false}
    />
  ) : (
    <span
      className={`ek-card-missing ${className ?? ""}`}
      role={label ? "img" : undefined}
      aria-label={label || undefined}
    >
      {title(card)}
    </span>
  );
}

export function EkDialog({
  label,
  onClose,
  children,
  className,
}: {
  label: string;
  onClose: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const caption = React.useId();
  useEffect(() => {
    const node = dialog.current;
    const focus = document.activeElement as HTMLElement | null;
    if (node && !node.open) node.showModal();
    return () => {
      if (node?.open) node.close();
      if (focus?.isConnected) focus.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className={`ek-dialog ${className ?? ""}`}
      aria-labelledby={caption}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <header className="ek-dialog-bar">
        <h2 id={caption}>{label}</h2>
        <button type="button" onClick={onClose}>
          关闭
        </button>
      </header>
      <div className="ek-dialog-content">{children}</div>
    </dialog>
  );
}

export function EkRoster({
  view,
  table = false,
  targets,
  picked,
  hovered,
  onPick,
}: {
  view: EkView;
  table?: boolean;
  /** 正在选目标时，哪些座位可以点 */
  targets?: number[];
  picked?: number;
  hovered?: number;
  onPick?: (seat: number) => void;
}) {
  const { seats, info, me, hostId } = view;
  const roster = seats.map((s, i) => ({ ...s, i }));
  const opponents = table ? roster.filter((s) => s.i !== me) : roster;
  return (
    <ul
      className={`ek-roster ${table ? "ek-opponents" : "ek-seats"}`}
      data-count={opponents.length}
      aria-label={table ? "其他玩家" : "玩家座位"}
    >
      {opponents.map((s) => {
        const out = !!info?.removed.includes(s.i);
        const dead = info?.dead?.find(({ seat }) => seat === s.i);
        const current = table && info?.actionSeat === s.i;
        const count = info?.counts[s.i];
        const marked = info?.marked?.[s.i] ?? [];
        return (
          <li
            key={s.id}
            data-seat={s.i}
            data-target={targets?.includes(s.i) || undefined}
            data-picked={(!!targets && picked === s.i) || hovered === s.i || undefined}
            className={`ek-seat ${current ? "is-current" : ""} ${out ? "is-out" : ""}`}
            aria-current={current || undefined}
          >
            <span className="ek-avatar-wrap">
              <img
                className="ek-avatar"
                src={`/assets/ek/avatar-${(s.i % 4) + 1}.svg`}
                alt=""
                width="240"
                height="240"
              />
              {count !== undefined && table && (!out || dead) && (
                <span className="ek-count" aria-label={count + " 张手牌"}>
                  {count}
                </span>
              )}
            </span>
            <b className="ek-seat-name" title={s.name}>
              <span>{s.name}</span>
              {s.i === me ? "（你）" : ""}
            </b>
            {(s.id === hostId || out || !s.online || s.bot) && (
              <small
                className={`ek-seat-tag ${out || !s.online ? "ek-away" : ""}`}
              >
                {dead ? "待复归" : out ? "已出局" : !s.online ? "暂离" : s.bot ? "人机" : "房主"}
              </small>
            )}
            {targets?.includes(s.i) && onPick && (
              <button type="button" className="ek-seat-hit" aria-label={"选" + s.name} onClick={() => onPick(s.i)} />
            )}
            {current && !targets && (info?.credits ?? 1) > 1 && <small className="ek-seat-credits">走 {info!.credits} 回合</small>}
            {table && info?.godOwner === s.i && (
              <small className="ek-mark-summary">持异背神猫</small>
            )}
            {table && dead && (
              <small className="ek-mark-summary" aria-label="公开退场炸弹猫">
                公开：{title(dead.cause)}
              </small>
            )}
            {table &&
              !out &&
              ((info?.barkOwners ?? []).includes(s.i) ||
                info?.towerOwner === s.i ||
                (info?.redirected ?? []).includes(s.i)) && (
                <small className="ek-mark-summary" aria-label="公开桌前信息">
                  {(info?.barkOwners ?? []).includes(s.i) ? "吠叫明置 " : ""}
                  {info?.towerOwner === s.i
                    ? "护塔 " + (info.stashCount ?? 0) + " 张 "
                    : ""}
                  {(info?.redirected ?? []).includes(s.i) ? "等候截牌" : ""}
                </small>
              )}
            {table && !out && marked.length > 0 && (
              <small className="ek-mark-summary">
                {marked.every((c) => c === "hidden")
                  ? "有标记"
                  : marked.map((c) => title(c)).join("、")}
              </small>
            )}
            {table && !out && !!count && (
              <div className="ek-opponent-cards" aria-hidden="true">
                {Array.from({ length: Math.min(count, 4) }, (_, i) => (
                  <EkCard key={i} card="back" />
                ))}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function EkRules() {
  return (
    <div className="ek-rules">
      <section>
        <h3>怎么赢</h3>
        <p>牌堆里藏着炸弹猫。谁摸到又拆不掉就出局，<b>最后没被炸的人赢</b>。</p>
      </section>
      <section>
        <h3>轮到你时</h3>
        <ol>
          <li><b>想出牌就出</b>：点一张牌再点「打出」，或把牌往上拖到桌上；要选人的牌直接拖到那个人头上。可以连出好几张，也可以一张不出。</li>
          <li><b>最后摸一张牌</b>：点桌上的牌堆，或点「摸牌并结束」，这一回合就结束了。</li>
          <li>不想摸牌？打出「跳过」或「攻击」可以不摸就结束回合。</li>
        </ol>
      </section>
      <section>
        <h3>摸到炸弹猫怎么办</h3>
        <p>手里有「拆除」就会让你拆掉，然后把炸弹猫<b>偷偷放回牌堆任意位置</b>（别人看不到放在哪）。没有拆除就出局。每人开局都有一张拆除，别乱丢。</p>
      </section>
      <section>
        <h3>每张牌干什么</h3>
        <EkCardGuide />
      </section>
      <section>
        <h3>小提示</h3>
        <ul>
          <li>猫牌单张打不出，要凑两张或三张一样的。</li>
          <li>别人出牌后会有几秒回应时间，这时可以打「否决」。</li>
          <li>攻击是让对方多走回合，不是立刻多摸几张。</li>
          <li>第一次玩建议房主选「基础版」。</li>
        </ul>
      </section>
      <details className="ek-rules-more">
        <summary>其他版本说明与出处（老玩家看）</summary>
      <section>
        <h3>灾祸配方 · 分人数</h3>
        <p>
          在候场选配方，会显示这一档的起手数和炸弹猫数。先把备用拆除混入可发牌堆，发完才混入炸弹猫。网页和纸册若有不同，分开列，不静默修正。
        </p>
        <p>
          同名两张或三张可以组牌，忽略单张效果；若选择只含内爆的配方，没有起手拆除。
          <a
            href="https://www.explodingkittens.com/pages/rules-recipes-for-disaster"
            target="_blank"
            rel="noreferrer"
          >
            发行方规则与配方目录
          </a>
        </p>
      </section>
      <section>
        <h3>旧派对 · 122 张三印</h3>
        <p>
          三印分开：定向带反转、定向无反转，以及攻击。2–3
          人按有印的一组，4–7 人按无印，8–10
          人用两组；炸弹猫最后按人数少一插入。可用五张不同名牌换取一张弃牌，响应结束后才可取。现代
          120 张派对仍不启用这项。
        </p>
        <p>
          <a
            href="https://themindcafe.sg/wp-content/uploads/2018/09/Exploding-Kittens-Party-Pack.pdf"
            target="_blank"
            rel="noreferrer"
          >
            旧定向规则纸
          </a>{" "}
          ·{" "}
          <a
            href="https://ek.explodingkittens.com/downloads/rules/EK_Party_Pack-Rules_wAttack.pdf"
            target="_blank"
            rel="noreferrer"
          >
            出版方旧顺位规则纸
          </a>
        </p>
      </section>
      <section>
        <h3>独立善恶盒 · 2025</h3>
        <p>
          末日发起者私下分配，另一位不看牌即可保留或交换。翻牌后，神猫进入赢者手中；魔猫让另一位化解或退场，但不会往摸牌堆补炸弹猫。
        </p>
        <p>
          神猫也是异背可辨的牌。使用后归位，不进弃堆；本档不混其它盒。
          <a
            href="https://www.explodingkittens.com/pages/how-to-play-exploding-kittens-good-vs-evil"
            target="_blank"
            rel="noreferrer"
          >
            出版方规则
          </a>
        </p>
      </section>
      <section>
        <h3>复归小扩 22 · 2024</h3>
        <p>
          使用基础牌，再加 2024
          小扩；不使用基础拆弹，也不加独立复归盒的额外猫牌。每人开局拿一张复归，剩余不混回。两人局按印页裁去四类扩展牌。
        </p>
        <p>
          可选两至四人的短局；五人用基础底盒发完剩牌不足 30，不硬补。
          <a
            href="https://cdn.shopify.com/s/files/1/0345/9180/1483/files/EKG-4EXP_Instructions_14MAR2024_6c86c310-f4b6-4a4e-9da6-f3c03096027c.pdf?v=1712964617"
            target="_blank"
            rel="noreferrer"
          >
            出版方 2024 说明
          </a>
        </p>
      </section>
      <section>
        <h3>56 张同规则盒 · 2024</h3>
        <p>
          对应 2024 NSFW
          盒的玩法、基础牌量和短局；本桌用统一原创图，不带印本特殊插画或文案。二同名、三同名，不使用旧派对五异名。
          <a
            href="https://www.explodingkittens.com/pages/how-to-play-exploding-kittens-nsfw-edition"
            target="_blank"
            rel="noreferrer"
          >
            出版方规则入口
          </a>
        </p>
      </section>
      <section>
        <h3>独立复归盒 · 2025</h3>
        <p>
          2–5
          人。退场后手牌仍保留，不能正常轮转；可以按时机否决、使用即时牌，或参加指定交牌。使用复归自救时，有退场者必须带回一位；两张炸弹猫分开暗放。
        </p>
        <p>
          此档不混其它盒，也不包含独立的两人公共席规则。
          <a
            href="https://www.explodingkittens.com/pages/how-to-play-zombie-kittens"
            target="_blank"
            rel="noreferrer"
          >
            出版方规则
          </a>
        </p>
      </section>
      <section>
        <h3>开局与版型</h3>
        <p>
          当前联调包含基础版（2–5 人）、独立双人版、现行派对版（2–10
          人）、三种旧派对、内爆（2–6 人）、2024 小扩、2025
          独立复归和善恶。也可选已独立核对的灾祸配方。先按各档配拆除和起手，再混入炸弹猫；短局只按该档已核对的人数开放。
        </p>
      </section>
      <section>
        <h3>内爆扩展</h3>
        <p>
          首次摸到内爆，不花拆除并把它翻明暗放回；别人不知道位置。它成为牌顶时，桌上可以看到。摸到已翻明的内爆立即退场，不能拆除或否决。
        </p>
        <p>
          通常炸弹猫合计少于人数一张。双人可以另选一张普通炸弹猫加一张内爆。反向同时结束当前回合；双人只当跳过。指定攻击可以指向自己。
        </p>
        <p>
          <a
            href="https://cdn.shopify.com/s/files/1/0345/9180/1483/files/imploding-english.pdf?v=1734625756"
            target="_blank"
            rel="noreferrer"
          >
            2023 内爆官方说明
          </a>
        </p>
      </section>
      <section>
        <h3>本站联机约定</h3>
        <ul>
          <li>普通操作、交牌及秘密放回等每次 {siteTurnMs / 1000} 秒。超时摸牌、随机暗放或随机交牌；其它强制选择由服务器代一步，不是纸本规则。</li>
          <li>能否决的行动统一给出 {siteResponseMs / 1000} 秒。不因是否握有否决牌改变；有人否决后重新计时，超时视为不响应。</li>
          <li>途中暂离保留原座和手牌，仍可回来继续。所有真人离开时暂停，回来接着计时。人机不能当房主，只按自己的手牌和公开桌面决定。</li>
        </ul>
      </section>
      <section>
        <h3>未开放</h3>
        <p>裸奔、吠叫及未核全的组合不在本轮开局菜单。六人小扩和空牌堆补炸弹猫没有完整可照做的来源，不混入已核版本。</p>
      </section>
      <section>
        <h3>版本与出处</h3>
        <p>
          <a
            href="https://www.explodingkittens.com/pages/how-to-play-exploding-kittens"
            target="_blank"
            rel="noreferrer"
          >
            官方规则说明
          </a>{" "}
          ·{" "}
          <a
            href="https://www.explodingkittens.com/collections/all/products/exploding-kittens-party-pack-edition"
            target="_blank"
            rel="noreferrer"
          >
            现行派对版
          </a>
        </p>
        <p>
          本站使用原创牌面。本机预览没有混合扩展、人机或断线代打；房间中的成员与语音由站内房间顶栏提供。
        </p>
      </section>
      </details>
    </div>
  );
}
