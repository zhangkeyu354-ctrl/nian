import { hasRoomInvitation, invitedRoomCode } from "../room-entry-intent.ts";
import { useScrollTop } from "../scroll-top.ts";
import React, { useEffect, useRef, useState } from "react";
import { getNickname, NICKNAME_MAX, setNickname } from "../nickname.ts";
import { useRoomDissolve } from "../RoomDissolve.tsx";
import {
  createEk,
  keyForEk,
  newEkRequestId,
  useEkRoom,
  type EkEdition,
  type EkView,
} from "./ek-net.ts";
import "./ek-preview.css";
import "./ek-stage.css";
import { EkTable } from "./EkTable.tsx";
import { EkFx, eventLine } from "./ek-fx.tsx";
import { BombCat, EkRoom } from "./EkRoom.tsx";
import { cue, setSound, soundOn } from "./ek-sound.ts";
import {
  EkCard,
  EkDialog,
  EkIcon,
  EkRoster,
  EkRules,
  title,
} from "./ek-visual.tsx";

import {
  allowsDoubleRisk,
  allowsSeats,
  allowsShort,
  siteEditions,
} from "../../../../packages/threshold/src/site-editions.ts";

import {
  recipeMenu,
  type SiteRecipe,
} from "../../../../packages/threshold/src/site-recipes.ts";
import {
  releaseEditions, releaseRecipesForSeats, releaseRecipeStock,
  siteTurnMs, siteResponseMs,
} from "../../../../packages/threshold/src/site-release.ts";

const EASY: string[] = ["original", "duel", "party120"];
const EDITION_HINT: Record<string, string> = {
  original: "最经典的玩法，第一次玩选这个。2–5 人。",
  duel: "专为两个人设计的版本。",
  party120: "人多时用（2–10 人），牌多一些，加了指定攻击等新牌。",
  imploding: "基础版 + 内爆猫：摸到第一次不炸、翻明放回，再摸到的人直接出局。",
  nsfwRules: "与基础版规则相同的另一盒，牌名不同、玩法一样。",
  partySlapReverse: "老版派对盒，多了「反转」（出牌顺序倒过来）。",
  partySlapNoReverse: "老版派对盒，没有反转，多一张底抽、改变未来等。",
  party122Attack: "老版派对盒的攻击版，规则最接近基础版。",
  zombie: "复归扩展：出局的人还能被救回来。规则较复杂。",
  fourth: "基础版 + 复归小扩展，出局后还能被救回。",
  goodEvil: "善恶扩展：有神猫和魔猫，最后可以末日对决。规则较复杂。",
  recipe: "官方「灾祸配方」：用特别的牌组搭配玩，适合想换口味的熟手。",
};
const GUIDE_KEY = "ek:guide-seen";
// 自动化测试（navigator.webdriver）不弹，免得挡住其它脚本的点击
function seenGuide() { if (typeof navigator !== "undefined" && navigator.webdriver) return true; try { return localStorage.getItem(GUIDE_KEY) === "1"; } catch { return true; } }
function EkGuide({ onDone }: { onDone: () => void }) {
  return (
    <div className="ek-guide" role="dialog" aria-label="新手三步">
      <div className="ek-guide-card">
        <BombCat />
        <h2>三步学会炸弹猫</h2>
        <ol>
          <li><b>出牌（可不出）</b>点一张牌看效果再打出，或直接往上拖出去。</li>
          <li><b>摸一张牌</b>点桌上的牌堆，回合结束。</li>
          <li><b>摸到炸弹猫</b>用「拆除」保命，再偷偷塞回牌堆；没拆除就出局。</li>
        </ol>
        <p>活到最后的人赢。随时点右上「怎么玩」看每张牌的作用。</p>
        <button type="button" className="ek-action ek-primary" onClick={() => { try { localStorage.setItem(GUIDE_KEY, "1"); } catch { /* 无痕模式 */ } onDone(); }}>我看懂了</button>
      </div>
    </div>
  );
}

const gameHref = (code: string) =>
  "/?game=ek" + (code ? "&room=" + encodeURIComponent(code) : "");
const codeFrom = () => {
  const value =
    new URLSearchParams(location.search).get("room")?.trim().toUpperCase() ??
    "";
  return /^[A-Z0-9]{4}$/.test(value) ? value : "";
};
const storeForget = () => {
  try {
    localStorage.removeItem("resume:last");
  } catch {}
};
function Entry({ onEnter }: { onEnter: (code: string) => void }) {
  const [name, setName] = useState(getNickname);
  const [room, setRoom] = useState(invitedRoomCode),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const attempt = useRef<{ name: string; id: string } | null>(null);
  const [rules, setRules] = useState(false);
  const guard = useRef(false);
  async function start() {
    const nick = name.trim();
    if (!nick) {
      setError("先填写昵称再建房。");
      return;
    }
    if (guard.current) return;
    guard.current = true;
    setBusy(true);
    setError("");
    if (attempt.current?.name !== nick)
      attempt.current = { name: nick, id: newEkRequestId() };
    try {
      const r = await createEk(nick, attempt.current.id);
      if (!r.ok) setError(r.error);
      else {
        setNickname(nick);
        onEnter(r.code);
      }
    } finally {
      guard.current = false;
      setBusy(false);
    }
  }
  async function go() {
    const input = room.trim().toUpperCase();
    if (!/^[A-Z0-9]{4}$/.test(input)) {
      setError("请输入四位房号。");
      return;
    }
    if (guard.current) return;
    guard.current = true;
    setBusy(true);
    setError("");
    try {
      const r = await fetch(
        "/api/find-room?code=" + encodeURIComponent(input),
        { cache: "no-store" },
      );
      const loc = (await r.json()) as { party?: string; games?: string[] };
      if (loc.party && /^[A-Z0-9]{4,8}$/.test(loc.party))
        location.assign("/?party=" + loc.party);
      else if (loc.games?.includes("ek")) {
        if (name.trim()) setNickname(name);
        onEnter(input);
      } else setError("没找到这张牌桌，请核对邀请码。");
    } catch {
      setError("现在找不到房间，请检查连接后再试。");
    } finally {
      guard.current = false;
      setBusy(false);
    }
  }
  return (
    <main className="ek-site ek-entry" data-testid="ek-entry">
      <EkRoom />
      <div className="ek-entry-head">
        <a href="/">‹ 桌游大厅</a>
        <button
          type="button"
          className="ek-utility"
          onClick={() => setRules(true)}
        >
          <EkIcon of="book" />
          规则
        </button>
      </div>
      <header className="ek-entry-hero">
        <h1 className="ek-sr">炸弹猫</h1>
        <img
          src="/assets/hall/ek-wide.webp"
          alt="炸弹猫：黑猫和毛线球"
          width="1120"
          height="630"
        />
      </header>
      <section className="ek-entry-card ek-panel">
        <div className="ek-entry-caption">
          <b>2–10 人 · {releaseEditions.length} 种规则档</b>
          <small>人不够可以加人机</small>
        </div>
        <label>
          昵称{" "}
          <input
            aria-label="昵称"
            value={name}
            maxLength={NICKNAME_MAX}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        {!hasRoomInvitation() && <button
          type="button"
          onClick={() => void start()}
          disabled={busy}
          data-testid="ek-create"
          className="ek-action ek-primary"
        >
          创建普通房
        </button>}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void go();
          }}
        >
          <label>
            房号{" "}
            <input
              aria-label="房号"
              value={room}
              maxLength={4}
              onChange={(e) => setRoom(e.target.value.toUpperCase())}
            />
          </label>
          <button disabled={busy} data-testid="ek-join-code">
            前往房间
          </button>
        </form>
        {!hasRoomInvitation() && <a href="/?party=new&choose=1">去站内开房间</a>}
        {error && (
          <p className="ek-error" role="status">
            {error}
          </p>
        )}
      </section>
      {rules && (
        <EkDialog label="怎么玩" onClose={() => setRules(false)}>
          <EkRules />
        </EkDialog>
      )}
    </main>
  );
}

function Ready({
  v,
  can,
  send,
}: {
  v: EkView;
  can: boolean;
  send: (x: object) => void;
}) {
  const n = v.seats.length;
  const headcount = Math.max(n, 2);
  const availableRecipes = releaseRecipesForSeats(headcount);
  const modes: EkEdition[] = releaseEditions.filter(id =>
    allowsSeats(id, headcount) && (id !== "recipe" || availableRecipes.length > 0));
  const [prefer, setPrefer] = useState<EkEdition>("original"),
    [starter, setStarter] = useState(""),
    [preferredRecipe, setPreferredRecipe] =
      useState<SiteRecipe>("lightning-kittens"),
    [setup, setSetup] = useState<"normal" | "short" | "dualRisk">("normal");
  const mode = modes.includes(prefer) ? prefer : modes[0];
  const mayShort = allowsShort(mode, n);
  const mayDualRisk = allowsDoubleRisk(mode, n);
  const gate = v.startGate;
  const bots = v.seats.filter(s => s.bot);
  const choices = mode === "recipe" ? availableRecipes : [];
  const selected = choices.includes(preferredRecipe)
    ? preferredRecipe
    : choices[0];
  const ingredients =
    mode === "recipe" ? releaseRecipeStock(selected, headcount) : undefined;
  if (v.me < 0 || v.seats[v.me]?.id !== v.hostId)
    return (
      <p className="ek-feel-status">
        等待房主
        {v.seats.find((seat) => seat.id === v.hostId)?.name
          ? " " + v.seats.find((seat) => seat.id === v.hostId)?.name
          : ""}{" "}
        开始。
      </p>
    );
  return (
    <section className="ek-panel ek-ready-config">
      <h3>开局设置</h3>
      <details className="ek-room-policy">
        <summary>本网站代操作与人机</summary>
        <small>操作位 {siteTurnMs / 1000} 秒，否决 {siteResponseMs / 1000} 秒。超时由服务器按当前步骤处理。无人在线时暂停。暗放与交牌不会向其他人公开。</small>
      </details>
      <div className="ek-bot-controls">
        <button type="button" className="ek-action" data-testid="ek-add-bot" disabled={!can || n >= 10}
          onClick={() => send({ type: "ADD_BOT" })}>＋ 添加人机</button>
        {bots.length > 0 && (
          <button type="button" className="ek-action" data-testid="ek-remove-bot" disabled={!can}
            onClick={() => send({ type: "REMOVE_BOT", playerId: bots[bots.length - 1].id })}>－ 移除人机（{bots.length}）</button>
        )}
      </div>
      <label>
        规则{" "}
        <select
          aria-label="规则"
          data-testid="ek-edition"
          value={mode}
          onChange={(e) => {
            setPrefer(e.target.value as EkEdition);
            setSetup("normal");
          }}
        >
          <optgroup label="推荐">
            {modes.filter(m => EASY.includes(m)).map((m) => (
              <option key={m} value={m}>
                {siteEditions[m].title}
              </option>
            ))}
          </optgroup>
          <optgroup label="扩展与旧版（熟手）">
            {modes.filter(m => !EASY.includes(m)).map((m) => (
              <option key={m} value={m}>
                {siteEditions[m].title}
              </option>
            ))}
          </optgroup>
        </select>
      </label>
      {EDITION_HINT[mode] && (
        <p className="ek-feel-status ek-edition-hint" data-testid="ek-edition-hint">{EDITION_HINT[mode]}</p>
      )}
      {mode === "recipe" && (
        <>
          <label>
            配方
            <select
              aria-label="配方"
              data-testid="ek-recipe"
              value={selected ?? ""}
              onChange={(e) => setPreferredRecipe(e.target.value as SiteRecipe)}
            >
              {choices.map((id) => (
                <option key={id} value={id}>
                  {recipeMenu[id]}
                </option>
              ))}
            </select>
          </label>
          {ingredients && (
            <p className="ek-feel-status" data-testid="ek-recipe-facts">
              起手 {ingredients.start} 张
              {ingredients.protection > 0
                ? "，另发拆除 " + ingredients.protection + " 张"
                : "，不发拆除"}
              {"。牌堆加普通炸弹猫 " +
                ingredients.hazards +
                " 张、内爆 " +
                ingredients.implodes +
                " 张。"}
            </p>
          )}
        </>
      )}
      <label>
        先手{" "}
        <select
          aria-label="先手"
          value={
            v.seats.some((x) => x.id === starter)
              ? starter
              : (v.seats[0]?.id ?? "")
          }
          onChange={(e) => setStarter(e.target.value)}
        >
          {v.seats.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      {(mayShort || mayDualRisk) && (
        <label>
          开局玩法
          <select
            aria-label="开局玩法"
            value={
              (setup === "short" && !mayShort) ||
              (setup === "dualRisk" && !mayDualRisk)
                ? "normal"
                : setup
            }
            onChange={(e) => setSetup(e.target.value as typeof setup)}
          >
            <option value="normal">标准</option>
            {mayShort && <option value="short">短局</option>}
            {mayDualRisk && <option value="dualRisk">双人双炸弹猫</option>}
          </select>
        </label>
      )}
      <button
        data-testid="ek-start"
        className="ek-action ek-primary"
        type="button"
        disabled={!can || !gate?.ready || (mode === "recipe" && !ingredients)}
        aria-describedby="ek-start-note"
        onClick={() =>
          send({
            type: "START",
            options: {
              edition: mode,
              starter: Math.max(
                0,
                v.seats.findIndex((s) => s.id === starter),
              ),
              short: mayShort && setup === "short",
              ...(mode === "recipe" && selected ? { recipe: selected } : {}),
              ...(mayDualRisk && setup === "dualRisk"
                ? { dualRisk: true }
                : {}),
            },
          })
        }
      >
        发牌开局
      </button>
      <small id="ek-start-note">
        {gate?.absent
          ? "有入座者离线，请等他们回房。"
          : n < 2
            ? "至少两席才能发牌，可以加人机补位。"
            : "准备好就开始。"}
      </small>
    </section>
  );
}

function Room({
  code,
  partyToken,
  onLeave,
}: {
  code: string;
  partyToken?: string;
  onLeave: (notice?: string) => void;
}) {
  const net = useEkRoom(code, partyToken),
    v = net.view;
  useScrollTop(v?.phase);
  const [name, setName] = useState(getNickname);
  const [invite, setInvite] = useState("");
  const [sheet, setSheet] = useState<"rules" | "room" | "notes" | null>(null);
  const [guide, setGuide] = useState(() => !seenGuide());
  const [manage, setManage] = useState("");
  const [sound, setSoundState] = useState(soundOn);
  const [news, setNews] = useState<string[]>([]);
  const dissolve = useRoomDissolve(net.socket, "ek", code, keyForEk(code));
  const allowed = !!v && net.connected && !net.pending;
  const host = !!v && v.seats[v.me]?.id === v.hostId;
  const ordinary = !partyToken;
  const closed = net.closed || dissolve.closed;
  const playing = !!v?.info && v?.phase === "playing" && !closed;
  const href = location.origin + gameHref(code);
  useEffect(() => {
    setNews([]);
  }, [v?.match]);
  // 同一版牌桌只算一次，重画时不变
  const told = useRef<{ v: EkView; line: string } | null>(null);
  if (v?.info && told.current?.v !== v)
    told.current = { v, line: told.current?.v.version === v.version ? told.current.line : eventLine(told.current?.v ?? null, v) };
  const line = v?.info ? told.current?.line ?? "" : "";
  useEffect(() => {
    if (line)
      setNews((old) => (old[0] === line ? old : [line, ...old].slice(0, 24)));
  }, [v?.version]);
  const seat = v?.seats.find((s) => !s.bot && s.id === manage);
  return (
    <main
      className={`ek-site ek-room ${playing ? "ek-playing" : ""}`}
      data-testid="ek-room"
      data-version={v?.version}
    >
      <EkRoom v={v} />
      <header className="ek-mast">
        <div className="ek-brand">
          <h1>
            <img
              src="/assets/ek/title.svg"
              alt="炸弹猫"
              width="666"
              height="225"
            />
          </h1>
          <div className="ek-room-id">
            <small>{ordinary ? "房号" : "子房号"}</small>
            <b data-testid="ek-code">{code}</b>
          </div>
        </div>
        <nav className="ek-tools" aria-label="牌桌辅助入口">
          <button
            className="ek-utility"
            type="button"
            onClick={() => setSheet("rules")}
          >
            <EkIcon of="book" />
            怎么玩
          </button>
          {playing && (
            <button
              className="ek-utility"
              type="button"
              onClick={() => setSheet("notes")}
            >
              <EkIcon of="history" />
              消息
            </button>
          )}
          {ordinary && !closed && (
            <button
              className="ek-utility"
              type="button"
              onClick={() => setSheet("room")}
            >
              <EkIcon of="more" />
              房间
            </button>
          )}
        </nav>
      </header>
      {(closed || !net.connected || (net.error && !playing)) && (
        <section className="ek-link-status" aria-label="连接状态">
          <p role="status">
            {net.error ||
              dissolve.error ||
              (closed ? "这张桌已关闭。" : "正在连接 / 等待恢复网络")}
          </p>
          {closed && ordinary ? (
            <button type="button" onClick={() => onLeave()}>
              回到开房页
            </button>
          ) : !closed && !net.connected ? (
            <button type="button" onClick={net.retry}>
              重新连接
            </button>
          ) : null}
        </section>
      )}
      {v && !closed && (
        <>
          {v.phase === "waiting" && (
            <div className="ek-wait-table">
              <section className="ek-wait-illustration" aria-label="等待开局">
                <BombCat mood={v.seats.length > 1 ? "alert" : "sleep"} />
                <h2>等待开局</h2>
                <p>
                  {v.startGate?.absent
                    ? "有玩家暂离，还不能开始。"
                    : `已就座 ${v.seats.length} 人 · 至少两人可开局`}
                </p>
              </section>
              <EkRoster view={v} />
              {v.me < 0 && (
                <p className="ek-feel-status" data-testid="ek-watcher">
                  {ordinary
                    ? "还没入座，可以先看牌桌。"
                    : "候场中，等房间分配座位。"}
                </p>
              )}
              {ordinary && v.me < 0 && (
                <form
                  className="ek-panel ek-claim"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (await net.claim(name.trim())) setNickname(name);
                  }}
                >
                  <label>
                    昵称
                    <input
                      aria-label="昵称"
                      value={name}
                      maxLength={NICKNAME_MAX}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </label>
                  <button
                    className="ek-action ek-primary"
                    disabled={!allowed || !name.trim()}
                    data-testid="ek-sit"
                  >
                    加入牌桌
                  </button>
                </form>
              )}
              <Ready v={v} can={allowed} send={(x) => void net.act(x)} />
            </div>
          )}
          {(playing || v.phase === "finished") && <EkFx key={"fx" + v.match} v={v} />}
          {playing && (
            <EkTable
              key={v.match}
              v={v}
              line={line}
              connected={net.connected}
              pending={net.pending}
              send={net.actWithReceipt}
              sync={net.retry}
            />
          )}
          {v.phase === "finished" && v.ranking && (
            <section className="ek-result" data-testid="ek-result">
              <div className="ek-result-hero">
                <div className="ek-winner">
                  <img src={`/assets/ek/avatar-${(v.ranking[0]! % 4) + 1}.svg`} alt="" width="240" height="240" />
                  <BombCat mood="sleep" />
                </div>
                <div>
                  <small>{v.ranking[0] === v.me ? "你赢了！" : "本局结束"}</small>
                  <h2>胜者：{v.seats[v.ranking[0]]?.name}</h2>
                  <p>最后一个没被炸到的人</p>
                  {v.ranking.length > 1 && (
                    <p className="ek-result-last">
                      最后出局：{v.seats[v.ranking[1]]?.name}
                    </p>
                  )}
                </div>
              </div>
              <ol className="ek-ranks">
                {v.ranking.map((i, place) => (
                  <li key={i} style={{ "--ek-rank-delay": `${0.5 + (v.ranking!.length - 1 - place) * 0.18}s` } as React.CSSProperties}>
                    <span>{place + 1}</span>
                    <img src={`/assets/ek/avatar-${(i % 4) + 1}.svg`} alt="" width="30" height="30" data-out={place > 0 || undefined} />
                    <b>{v.seats[i]?.name}</b>
                    {i === v.me && <small>你</small>}
                    {v.seats[i]?.bot && <small>人机</small>}
                  </li>
                ))}
              </ol>
              <div className="ek-result-actions">
                {ordinary && (
                  <a className="ek-action" href="/">
                    回桌游大厅
                  </a>
                )}
                {ordinary && host && (
                  <button
                    className="ek-action ek-primary"
                    data-testid="ek-again"
                    disabled={!allowed}
                    onClick={() => void net.act({ type: "REMATCH" })}
                  >
                    {net.pending ? "正在准备…" : "同房再开"}
                  </button>
                )}
              </div>
              {ordinary && !host && (
                <p className="ek-feel-status">等房主同房再开，也可以回大厅。</p>
              )}
              {!ordinary && (
                <p className="ek-feel-status">
                  用房间顶栏的「同一批人再来」，或回到房间。
                </p>
              )}
            </section>
          )}
        </>
      )}
      {playing && guide && <EkGuide onDone={() => setGuide(false)} />}
      {sheet === "rules" && (
        <EkDialog label="怎么玩" onClose={() => setSheet(null)}>
          <button type="button" className="ek-action ek-sound-toggle" aria-pressed={sound}
            onClick={() => { setSound(!sound); setSoundState(!sound); if (!sound) cue("turn"); }}>
            <EkIcon of="sound" />音效：{sound ? "开" : "关"}
          </button>
          <EkRules />
        </EkDialog>
      )}
      {sheet === "notes" && (
        <EkDialog label="牌桌消息" onClose={() => setSheet(null)}>
          <p>只记录本次进入后收到的公开消息。</p>
          {news.length ? (
            <ol className="ek-notes">
              {news.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ol>
          ) : (
            <p>目前没有牌桌消息。</p>
          )}
        </EkDialog>
      )}
      {sheet === "room" && (
        <EkDialog label="普通房" onClose={() => setSheet(null)}>
          <div className="ek-menu">
            {!!v && !closed && (
              <>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(href);
                      setInvite("已复制邀请链接");
                    } catch {
                      setInvite(href);
                    }
                  }}
                >
                  复制邀请链接
                </button>
                {invite && <output role="status">{invite}</output>}
                <button
                  type="button"
                  disabled={!allowed}
                  onClick={() =>
                    void net.leave((p) =>
                      onLeave(
                        p ? "已保留座位，可用原房号回来。" : "已离开牌桌。",
                      ),
                    )
                  }
                >
                  {v.me >= 0 && v.phase !== "waiting"
                    ? "暂离并保留原座"
                    : "离开普通房"}
                </button>
              </>
            )}
            <a href="/">返回桌游大厅</a>
            {v && host && !closed && (
              <section className="ek-host ek-panel" data-testid="ek-host">
                <h3>房主管理</h3>
                <label>
                  其他玩家
                  <select
                    aria-label="指定其他玩家"
                    value={manage}
                    onChange={(e) => setManage(e.target.value)}
                  >
                    <option value="">先选一名玩家</option>
                    {v.seats
                      .filter((s) => !s.bot && s.id !== v.hostId)
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} · {s.online ? "在线" : "暂离"}
                        </option>
                      ))}
                  </select>
                </label>
                <div className="ek-row">
                  <button
                    disabled={!allowed || !seat?.online}
                    onClick={() => {
                      if (seat && window.confirm(`转让房主给 ${seat.name}？`))
                        void net.act({ type: "TRANSFER", playerId: manage });
                    }}
                  >
                    转让房主
                  </button>
                  {v.phase !== "playing" && (
                    <button
                      disabled={!allowed || seat?.online !== false}
                      onClick={() => {
                        if (seat && window.confirm(`移出暂离的 ${seat.name}？`))
                          void net.act({
                            type: "KICK_OFFLINE",
                            playerId: manage,
                          });
                      }}
                    >
                      移出离线玩家
                    </button>
                  )}
                  <button
                    className="ek-risk"
                    disabled={dissolve.busy || !allowed}
                    onClick={dissolve.dissolve}
                  >
                    解散普通房
                  </button>
                </div>
              </section>
            )}
            {(net.error || dissolve.error) && (
              <p className="ek-error" role="status">
                {net.error || dissolve.error}
              </p>
            )}
          </div>
        </EkDialog>
      )}
    </main>
  );
}

export function EkPreview(props: { code?: string; token?: string }) {
  const [code, setCode] = useState(() => props.code ?? codeFrom());
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (props.code) setCode(props.code);
  }, [props.code]);
  const enter = (next: string, why = "") => {
    setNotice(why);
    setCode(next);
    storeForget();
    history.replaceState(null, "", gameHref(next));
  };
  return code ? (
    <Room
      key={code + ":" + (props.token ?? "")}
      code={code}
      partyToken={props.token}
      onLeave={(why) => enter("", why)}
    />
  ) : (
    <>
      {notice && (
        <p className="ek-resume-note" role="status">
          {notice}
        </p>
      )}
      <Entry onEnter={enter} />
    </>
  );
}
