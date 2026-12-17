import React, { useEffect, useRef } from "react";
import type { EkView } from "./ek-net.ts";

export const cardNames: Record<string, string> = {
  hazard: "风险",
  implodeDown: "内爆（未翻明）",
  implodeUp: "内爆（已翻明）",
  reverse: "反向",
  hold: "藏险猫",
  wipe: "聚险",
  mark: "标记",
  blind: "闭眼",
  super: "全部跳过",
  scan5: "看五张",
  arrange5: "排五张",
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
  personal: "自己追加",
  recover: "保护",
  block: "抵消",
  scan: "看牌",
  advance: "跳过",
  mix: "洗牌",
  pressure: "顺位追加",
  request: "要牌",
  targeted: "指定追加",
  targeted3: "定向三手",
  reclaim: "五张不同名",
  arrange: "重排顶部",
  bottom: "摸牌底",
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
  deadAttack: "退场追加",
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
}: {
  view: EkView;
  table?: boolean;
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
            {(s.id === hostId || out || !s.online) && (
              <small
                className={`ek-seat-tag ${out || !s.online ? "ek-away" : ""}`}
              >
                {dead ? "待复归" : out ? "已出局" : !s.online ? "暂离" : "房主"}
              </small>
            )}
            {table && info?.godOwner === s.i && (
              <small className="ek-mark-summary">持异背神猫</small>
            )}
            {table && dead && (
              <small className="ek-mark-summary" aria-label="公开退场风险">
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
        <h3>灾祸配方 · 分人数</h3>
        <p>
          在候场选配方，会显示这一档的起手数和风险数。先把备用保护混入可发牌堆，发完才混入风险。网页和纸册若有不同，分开列，不静默修正。
        </p>
        <p>
          同名两张或三张可以组牌，忽略单张效果；若选择只含内爆的配方，没有起手保护。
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
          三印分开：定向带反转、定向无反转，以及顺位追加。2–3
          人按有印的一组，4–7 人按无印，8–10
          人用两组；风险最后按人数少一插入。可用五张不同名牌换取一张弃牌，响应结束后才可取。现代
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
          末日发起者私下分配，另一位不看牌即可保留或交换。翻牌后，神猫进入赢者手中；魔猫让另一位化解或退场，但不会往摸牌堆补风险。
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
          人。退场后手牌仍保留，不能正常轮转；可以按时机抵消、使用即时牌，或参加指定交牌。使用复归自救时，有退场者必须带回一位；两张风险分开暗放。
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
        <h3>怎么赢</h3>
        <p>
          活到最后。轮到你时，可以使用一张或多张牌，也可以不出；每一手最终摸一张牌，除非用跳过或其他改回合的牌结束。
        </p>
      </section>
      <section>
        <h3>开局与版型</h3>
        <p>
          当前联调包含基础版（2–5 人）、独立双人版、现行派对版（2–10
          人）、内爆（2–6 人）、2023 裸奔与吠叫、2025
          独立复归。先按各档配保护和起手，再混入风险。基础及善恶的两三人、内爆、裸奔和吠叫可选短局。
        </p>
      </section>
      <section>
        <h3>内爆扩展</h3>
        <p>
          首次摸到内爆，不花保护并把它翻明暗放回；别人不知道位置。它成为牌顶时，桌上可以看到。摸到已翻明的内爆立即退场，不能保护或抵消。
        </p>
        <p>
          通常风险合计少于人数一张。双人可以另选一张普通风险加一张内爆。反向同时结束当前一手；双人只当跳过。指定追加可以指向自己。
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
        <h3>裸奔扩展 · 2023 印次</h3>
        <p>
          风险与人数一样多。「藏险猫」在手里可暗藏一张风险，失去藏险猫时须处理手里那张风险。闭眼时看不到自己手牌，摸到安全牌或成功保护后才恢复；主动盲选一张先翻开，失效牌弃掉。
        </p>
        <p>
          标记朝外，只让其他玩家看牌名；盲手的标记位置不等于牌面揭示。归牌或要牌后允许的私下看一张，不会打开整手。当前不启用尚无独立官例的轮外盲抵消。
        </p>
        <p>
          <a
            href="https://cdn.shopify.com/s/files/1/0345/9180/1483/files/EKG-2EXP_Instructions_3OCT2023-R2.pdf?v=1698873331"
            target="_blank"
            rel="noreferrer"
          >
            2023 裸奔官方说明
          </a>
        </p>
      </section>
      <section>
        <h3>吠叫扩展 · 2023 印次</h3>
        <p>
          吠叫配对时，目标可保护，不需放回风险；没有另一张时，自己的吠叫公开留桌，等另一张出现。吠叫配对不受抵消。护塔的六张密封牌独立存放；有索牌时随机从塔里拿，不把塔牌转成护塔者手牌。
        </p>
        <p>
          截牌只拿被标记者下一次摸牌；两人都能暗看那张，其他人不能。埋牌不允许在自己被标记截牌时使用。即时重排在动作之间可轮外打出，分享只给下家看；顶叠从发起者沿桌次进行。
        </p>
        <p>
          <a
            href="https://cdn.shopify.com/s/files/1/0345/9180/1483/files/EKG-3EXP_Instructions_23FEB23_Web_1.pdf?v=1759766219"
            target="_blank"
            rel="noreferrer"
          >
            2023 吠叫官方说明
          </a>
        </p>
      </section>
      <section>
        <h3>最容易弄混</h3>
        <ul>
          <li>摸到风险时，可用保护秘密放回；其他玩家不会看到放回位置。</li>
          <li>
            跳过只省掉当前这一手，不摸牌。追加会让目标多执行几手，不表示立刻连摸几张。
          </li>
          <li>抵消发生在实际回应阶段，也可抵消前一次抵消。不响应不会弃牌。</li>
          <li>
            两张同名向目标随机取牌，三张同名还要指定牌名。单张普通猫牌不能直接打出；通配只代普通猫牌。
          </li>
        </ul>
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
          本站使用原创牌面。本机预览没有混合扩展、人机或断线代打；派对的成员与语音由站内派对栏提供。
        </p>
      </section>
    </div>
  );
}
