import { hasRoomInvitation } from "../room-entry-intent.ts";
import { useEffect, useState, useRef, type CSSProperties } from "react";
import { io, type Socket } from "socket.io-client";
import { openSound, readVolume, type Effect, type Volume } from "./sound.js";
import {
  names,
  effects,
  boards,
  blood,
  seatsText,
  type View,
} from "../../../../packages/rose/game.ts";
import "./rose.css";
const magic = [
  "",
  "点一位有牌的其他玩家，让他必须出牌",
  "这轮不洗牌，大家都能看见谁出了什么",
  "右手边的人轮到时随机出一张",
  "左手边的人轮到时随机出一张",
  "选另外两人。先行动的人出牌，后一个也要出；先过就都过",
  "自己先出，或等其他人都行动完再出",
  "把备用幽魂送给另一人，空手也能收",
  "左右两人有牌就必须出",
  "暗刃会看到白蔷薇和司教的座号，但分不清谁是谁",
  "大家出完后，可让一位出过牌且手里还有牌的人换一张",
  "偷看另一人的一张随机手牌，看完还回去",
  "点一位有牌的其他玩家，让他必须出牌",
];
const tips = [
  "避开有刀的那一轮，安全打出自己。",
  "你夜里睁眼，打出的司教算花苞。",
  "你夜里闭眼，信者牌算花苞。",
  "你夜里睁眼，巨刃要和白蔷薇同轮出。",
  "你的幽魂换成了第二把刀，每轮仍只能出一张。",
  "你夜里闭眼，9 号水晶能给你线索。",
];
type Room = {
  host: number;
  assistant: number;
  people: { name: string; bot: boolean; connected: boolean }[];
  me: number;
  v: number;
  game: View | null;
  code: string;
  chat: string[];
};
const faces = ["rose", "bishop", "believer", "great", "twin", "dark", "ghost"];
const art = (i: number | string) =>
  "/assets/rose/" + (typeof i === "number" ? faces[i] : i) + ".webp";
// 宾客面具只按座号发，和身份无关
const guest = (i: number) => art("mask" + i);
const winner = (side?: string) => art(side === "白方" ? 0 : 5);

function Card({ id }: { id: number }) {
  return (
    <>
      <img src={art(id)} alt="" />
      <strong>{names[id]}</strong>
    </>
  );
}
function Rules() {
  const [page, choose] = useState(0);
  return (
    <div className="rbook">
      <nav>
        {["玩法", "角色", "水晶"].map((t, i) => (
          <button
            key={t}
            aria-pressed={i === page}
            onClick={(e) => {
              choose(i);
              e.currentTarget.closest("[role=dialog]")?.scrollTo(0, 0);
            }}
          >
            {t}
          </button>
        ))}
      </nav>
      {page === 0 ? (
        <>
          <h2>谁在等白蔷薇？</h2>
          <div className="rgoal">
            <img src={art(0)} alt="" />
            <p>
              <b>白方</b>　让白蔷薇安全现身，并让献祭数达标。
            </p>
          </div>
          <div className="rgoal">
            <img src={art(5)} alt="" />
            <p>
              <b>血刃</b>　与白蔷薇同轮出牌，或让死亡数达标。
            </p>
          </div>
          <h3>夜幕 · 保持安静</h3>
          <p>
            每人一张身份牌、一张信者、一张幽魂。双刃自动把幽魂换成第二把刀。白蔷薇、司教、巨刃、双刃互见座位，看不见彼此身份。
          </p>
          <h3>一轮怎么玩</h3>
          <p>
            ①
            本站随机决定首枚金币的主人。把金币交给另一位还有水晶的人，对方公开并发动水晶。可以虚报身份，不能透露未用水晶的数字或能力。
          </p>
          <p>
            ②
            从接币者起按座号各暗出一张或过。空手自动过，打出身份牌也不会改变阵营。除
            2 号外，暗牌混洗后翻开。
          </p>
          <p>
            ③
            花苞遇刀全部死亡，没有刀就献祭。白蔷薇单独结算，一旦安全就不再受伤。幽魂移出。达成胜利条件即结束。
          </p>
          <h3>水晶耗尽，仍未决胜</h3>
          <p>只查白方手牌。还留有白蔷薇或花苞则血刃胜，否则白方胜。</p>
          <h3>人数与阈值</h3>
          {boards.map(([a, b], i) => (
            <p key={i}>
              {i + 5} 人　献祭 {a}　死亡 {b}
            </p>
          ))}
        </>
      ) : page === 1 ? (
        <>
          <h2>谁醒着，谁闭眼</h2>
          {names.map((name, id) => (
            <div className="rgoal" key={name}>
              <img src={art(id)} alt="" />
              <p>
                <b>{name}</b>　
                {id === 6
                  ? "无阵营"
                  : (blood(id) ? "血刃" : "白方") +
                    " · " +
                    ([2, 5].includes(id) ? "闭眼" : "醒来")}
                <br />
                {effects[id]}
              </p>
            </div>
          ))}
          <p>幽魂不能作为身份。血刃阵营打出的信者也算花苞。</p>
        </>
      ) : (
        <>
          <h2>十二枚水晶</h2>
          <p>
            每人只发动一次。指定对象须为他人，除赠送幽魂外须有手牌。不能执行时略过。
          </p>
          {magic.map(
            (m, i) =>
              m && (
                <div className="rpower" key={i}>
                  <b>{i}</b>
                  <span>{m}</span>
                </div>
              ),
          )}
          <p>只有 10 号可以放弃发动。换牌目标须本轮已出牌，换出的牌回手。</p>
        </>
      )}
    </div>
  );
}
export default function Rose({
  code: partyCode,
  token,
}: {
  code?: string;
  token?: string;
}) {
  const socket = useRef<Socket | null>(null),
    room = useRef<Room | null>(null);
  const [skip, fast] = useState(false);
  const [hidden, hide] = useState(false);
  const [r, set] = useState<Room | null>(null),
    [name, setName] = useState(localStorage.getItem("rose-name") || ""),
    [code, setCode] = useState(
      partyCode || new URLSearchParams(location.search).get("room") || "",
    ),
    [err, error] = useState(""),
    [modal, show] = useState(""),
    [pick, select] = useState<number | null>(null),
    [online, connect] = useState(false),
    [msg, text] = useState(""),
    [volume, setVolume] = useState<Volume>(readVolume),
    [seen, read] = useState("");
  useEffect(() => {
    function onHide() {
      if (document.hidden) {
        show("");
        select(null);
        hide(true);
      }
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        show("");
        select(null);
      }
    }
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("keydown", escape);
    };
  }, []);
  // 等人入席时先把人物和面具取回来，开局翻牌不会露空框
  const seated = !!r;
  useEffect(() => {
    if (!seated) return;
    for (const src of [
      ...faces.map((_, i) => art(i)),
      ...Array.from({ length: 10 }, (_, i) => guest(i)),
      art("back"),
      art("coin"),
      art("crystal"),
    ])
      new Image().src = src;
  }, [seated]);
  const audio = useRef<ReturnType<typeof openSound> | null>(null);
  const sound = (name: Effect, loud?: number) => audio.current?.play(name, loud);
  function send(type: string, x?: number, again = false) {
    const s = socket.current;
    if (!s?.connected) return error("等待重新连接");
    error("");
    if (type !== "move") sound("tap");
    const key = code.trim().toUpperCase();
    s.timeout(7000).emit(
      "rose",
      {
        type,
        name,
        code: key,
        token: localStorage.getItem("rose-" + key),
        v: type === "start" ? room.current?.v : r?.v,
        x,
        text: msg,
      },
      (e: unknown, res: any) => {
        // 点开始的同时刚好有人入座，版本会差一步，等新名单到了自动再点一次
        if (type === "start" && !again && /已更新/.test(res?.error || ""))
          return void setTimeout(() => send("start", undefined, true), 400);
        if (e || res?.error) return error(res?.error || "连接超时");
        if (res.code) {
          localStorage.setItem("rose-name", name);
          localStorage.setItem("rose-" + res.code, res.token);
          history.replaceState(null, "", "/?game=rose&room=" + res.code);
          setCode(res.code);
        }
        if (type === "chat") text("");
      },
    );
  }
  useEffect(() => {
    const s = (socket.current = io({ forceNew: true }));
    const a = (audio.current = openSound());
    s.on("connect", () => {
      connect(true);
      const c = room.current?.code || code;
      if (c && (token || localStorage.getItem("rose-" + c)))
        s.emit(
          "rose",
          {
            type: "join",
            code: c,
            token: token || localStorage.getItem("rose-" + c),
          },
          (res: any) => {
            if (res.error) {
              error(res.error);
              set(null);
              room.current = null;
            }
          },
        );
    });
    s.on("disconnect", () => connect(false));
    s.on("rose:view", (next: Room) => {
      if (room.current?.v !== next.v) {
        select(null);
        show((x) => (x === "代走" ? "" : x));
        if (
          next.game?.phase === "夜幕" &&
          room.current?.game?.phase !== "夜幕"
        ) {
          show("");
          hide(false);
        }
      }
      room.current = next;
      set(next);
    });
    return () => {
      s.disconnect();
      a.close();
    };
  }, []);
  const v = r?.game,
    phase = v?.phase,
    n = r?.people.length || 0,
    me = r?.me ?? -1,
    own = v?.own,
    who = (i: number) => i + 1 + " · " + r?.people[i]?.name;
  const reveal = phase === "揭幕",
    end = phase === "终局",
    night = phase === "夜幕",
    play = phase === "暗出" || phase === "换牌",
    m = v?.players[v.coin].crystal || 0,
    last = v?.history.at(-1),
    turn = !!v?.options.length,
    round = (v?.history.length || 0) + (reveal || end || night ? 0 : 1);
  useEffect(() => {
    if (skip) return;
    if (turn && !reveal && !night && !end) sound("turn");
    if (reveal && last?.cards.length && m !== 2) sound("deal", 0.7);
    if (
      skip ||
      !reveal ||
      !last?.cards.length ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const timers = last.cards.map(({ card }, i) =>
      setTimeout(
        () => sound(card === 0 ? "flipRose" : blood(card) ? "flipBlade" : "flip"),
        (m === 2 ? 300 : 720) + i * 120,
      ),
    );
    return () => timers.forEach(clearTimeout);
  }, [phase, reveal ? false : turn, round, skip]);
  useEffect(() => {
    audio.current?.night(night);
    if (night) sound("night");
  }, [night]);
  const coin = v?.coin,
    laid = v?.players.filter((p, i) => i !== me && p.status === "已出").length || 0,
    before = useRef({ coin, laid });
  useEffect(() => {
    const old = before.current;
    before.current = { coin, laid };
    if (old.coin === undefined || skip) return;
    if (coin !== undefined && coin !== old.coin) sound("coin");
    else if (laid > old.laid) sound("card", 0.55);
  }, [coin, laid]);
  useEffect(() => {
    if (!err) return;
    const t = setTimeout(() => error(""), 4000);
    return () => clearTimeout(t);
  }, [err]);
  const label = (x: number) =>
    x < 0
      ? night
        ? "记住了，入席"
        : reveal
          ? v?.win
            ? "揭晓身份"
            : "进入下一轮"
          : phase === "指定换牌"
            ? "放弃换牌"
            : "本轮过牌"
      : phase === "施法" && m === 6
        ? ["最先行动", "最后行动"][x]
        : who(x);
  const action = (x: number) => {
    if (night) sound("seal");
    else if (reveal) sound("tap");
    else if (play) sound(x < 0 ? "pass" : "card");
    send("move", x);
    select(null);
  };
  const secret = v && own && (
    <>
      <h2>
        {names[own.role]} · {blood(own.role) ? "血刃" : "白方"}
      </h2>
      <p>
        {v.awake.length
          ? "夜里醒来的是 " + seatsText(v.awake)
          : "你在夜里闭眼，未看到其他人"}
      </p>
      <p>
        {own.used ? "已用" : "私密"}水晶 {own.crystal}　{magic[own.crystal]}
      </p>
      <p>
        {tips[own.role]}
        {blood(own.role)
          ? "刺中白蔷薇，或让死亡达标。"
          : "护住白蔷薇，献祭够数就赢。"}
      </p>
      {own.peek && <p>{own.peek}</p>}
    </>
  );
  const hand = v && own && (
    <div className="rh" data-can-play={!!(turn && play)} data-count={own.hand.length}>
      {own.hand.map((id, k) => (
        <button
          key={k}
          onClick={() => {
            if (hidden) hide(false);
            else if (turn && play) select(k);
            else show("看牌" + id);
          }}
        >
          {hidden ? (
            <>
              <img src={art("back")} alt="" />
              <strong>翻开</strong>
            </>
          ) : (
            <Card id={id} />
          )}
        </button>
      ))}
      {!own.hand.length && <p>已空手 · 仍可讨论和发动水晶</p>}
    </div>
  );
  const offline =
    v?.players.findIndex((p, i) => p.acting && !r?.people[i].connected) ?? -1;
  const focus = v?.players.findIndex((p) => p.acting) ?? -1;
  const title = night
    ? "夜幕降临"
    : end
      ? v?.win + "获胜"
      : reveal
        ? last?.cards.length
          ? m === 2
            ? "原地揭牌"
            : "混洗揭牌"
          : "全员过牌"
        : turn
          ? phase === "传金币"
            ? "把金币交给谁？"
            : phase === "暗出"
              ? v.options.includes(-1)
                ? "暗出一张，或过牌"
                : "你必须出一张牌"
              : phase === "换牌"
                ? "换一张手牌"
                : phase === "指定换牌"
                  ? "让谁换牌？"
                  : m === 6
                    ? "选择行动顺序"
                    : m === 5
                      ? "选择第" + (v.targets.length + 1) + "人"
                      : "指定一人"
          : who(focus);
  const target =
    phase === "传金币" || phase === "指定换牌" || (phase === "施法" && m !== 6);
  // 自己总在桌子下方，左手边的人排在左边，和水晶 3、4、8 说的邻座一致
  function place(i: number) {
    const a = Math.PI * (0.5 + (2 * (i - Math.max(me, 0) + n)) / n);
    return { "--cx": Math.cos(a).toFixed(4), "--cy": Math.sin(a).toFixed(4) } as CSSProperties;
  }
  const track = (label: string, value: number, goal: number, kind: string) => (
    <div className={"rtrack " + kind} aria-label={`${label} ${value}/${goal}`}>
      <b>
        {label}
        <span>
          {value}/{goal}
        </span>
      </b>
      <em aria-hidden="true">
        {Array.from({ length: goal }, (_, j) => (
          <i key={j} className={j < value ? "lit" : ""} />
        ))}
      </em>
    </div>
  );
  const table = v && (
    <div className="rseats" data-size={n} data-coin={v.coin}>
      {v.players.map((p, i) => {
        const away = !r?.people[i].connected;
        return (
          <button
            key={i}
            data-holder={i === v.coin}
            style={place(i)}
            title={who(i)}
            aria-label={`${who(i)}，手牌${p.count}张${away ? "，离线" : p.status ? "，" + p.status : ""}${p.crystal ? "，水晶" + p.crystal : ""}${i === v.coin ? "，持有金币" : ""}`}
            disabled={!target || !v.options.includes(i)}
            onClick={() => select(i)}
            className={
              (p.acting ? "acting " : "") +
              (i === me ? "my " : "") +
              (away ? "away " : "") +
              (v.targets.includes(i) ? "aimed" : "")
            }
          >
            <span className="crest">
              <img src={guest(i)} alt="" />
              <u>{i + 1}</u>
              {p.status === "已出" && (
                <img className="laid" src={art("back")} alt="" />
              )}
              {p.crystal ? <q>{p.crystal}</q> : null}
            </span>
            <b>{i === me ? "我" : r?.people[i].name}</b>
            <span className="fan" aria-hidden="true">
              {away
                ? "离线"
                : p.status && p.status !== "已出"
                  ? p.status
                  : p.count
                    ? Array.from({ length: p.count }, (_, k) => <i key={k} />)
                    : "空手"}
            </span>
          </button>
        );
      })}
      <img
        className="token"
        src={art("coin")}
        alt={"金币在" + who(v.coin)}
        style={place(v.coin)}
      />
    </div>
  );
  const duration =
    reveal && last?.cards.length
      ? 0.58 + (m === 2 ? 0 : 0.42) + 0.12 * (last.cards.length - 1)
      : 0;

  const mutedScene = useRef(false);
  const [running, run] = useState(false);
  const [scene, stage] = useState("");
  const rose = last?.cards.some((c) => c.card === 0);
  const strike = rose && last?.cards.some((c) => blood(c.card));
  const achieved =
    last &&
    v &&
    v.given >= boards[n - 5][0] &&
    v.given - last.given < boards[n - 5][0];
  useEffect(() => {
    mutedScene.current = false;
    run(false);
    fast(false);
    stage("");
    if (!end && !reveal) return;
    const events = end
      ? ["终幕"]
      : [
          ...(rose ? [strike ? "白蔷薇遇刺" : "白蔷薇现身"] : []),
          ...(achieved ? ["献祭达标"] : []),
        ];
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    run(true);
    const timers = events.flatMap((event, j) => {
      const at = duration * 1000 + j * 990;
      return [
        setTimeout(() => {
          if (mutedScene.current) return;
          stage(event);
          sound(
            event === "终幕"
              ? v?.win === "白方"
                ? "white"
                : "blood"
              : event === "白蔷薇遇刺"
                ? "slash"
                : event === "献祭达标"
                  ? "offer"
                  : "bloom",
          );
        }, at),
        setTimeout(() => stage(""), at + 960),
      ];
    });
    timers.push(
      setTimeout(() => run(false), duration * 1000 + events.length * 990),
    );
    return () => timers.forEach(clearTimeout);
  }, [phase, round]);
  const options = v && (
    <div className="ropts" style={{ animationDelay: duration + "s" }}>
      {v.options.map((x) =>
        (target || play) && x >= 0 ? null : (
          <button
            className={x < 0 && !play ? "primary" : ""}
            key={x}
            onClick={() => (night || reveal ? action(x) : select(x))}
          >
            {label(x)}
          </button>
        ),
      )}
    </div>
  );
  const result = last && (
    <>
      <div className="rflip" data-count={last.cards.length}>
        {m !== 2 && last.cards.length > 0 && (
          <div className="rshuffle" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <img key={i} src={art("back")} />
            ))}
          </div>
        )}
        {last.cards.map((c, j) => (
          <div
            className={
              c.card === 0
                ? "rose-card"
                : c.card === 6
                  ? "ghost-card"
                  : blood(c.card)
                    ? "blade-card"
                    : ""
            }
            style={{ animationDelay: (m === 2 ? 0 : 0.42) + j * 0.12 + "s" }}
            key={j}
          >
            <Card id={c.card} />
            {c.seat !== undefined && <small>{c.seat + 1}号</small>}
          </div>
        ))}
      </div>
      <p
        className={"verdict " + (last.dead || v?.win === "血刃" ? "red" : "")}
        style={{ animationDelay: duration + "s" }}
      >
        {last.cards.some((c) => !c.card)
          ? v?.safe
            ? "白蔷薇安全 · "
            : "白蔷薇遇刃 · "
          : ""}
        献祭 +{last.given}　死亡 +{last.dead}
      </p>
    </>
  );
  return (
    <main className={skip ? "rose fast" : "rose"} data-own-click-sound>
      {scene && !skip && (
        <div key={scene} className="theatre" data-event={scene}>
          <div>
            {scene === "白蔷薇遇刺" ? (
              <div className="slashed">
                <img src={art(0)} alt="" />
                <img src={art(0)} alt="" />
              </div>
            ) : (
              <img
                src={scene === "终幕" ? winner(v?.win) : art(scene === "献祭达标" ? 1 : 0)}
                alt=""
              />
            )}
            <strong>{scene === "终幕" ? v?.win + "获胜" : scene}</strong>
          </div>
        </div>
      )}
      <header>
        {" "}
        {running && !skip && (
          <button
            className="rush"
            onClick={() => {
              mutedScene.current = true;
              fast(true);
              stage("");
              document
                .querySelectorAll(".rose .rboard *")
                .forEach((el) => el.getAnimations().forEach((a) => a.finish()));
            }}
          >
            跳过演出
          </button>
        )}
        {!partyCode && <a href="/">‹ 大厅</a>}
        <b>{r && !partyCode ? "房间 " + r.code : "血与刃的白蔷薇"}</b>
        <button
          title="切换：音乐和音效、只留音效、静音"
          onClick={() => {
            const next = ((volume + 1) % 3) as Volume;
            setVolume(next);
            audio.current?.volume(next);
          }}
        >
          {["声音开", "仅音效", "静音"][volume]}
        </button>
        <button onClick={() => show("规则")}>规则</button>
      </header>
      {!r || !v ? (
        <section className={r ? "rentry waiting" : "rentry"}>
          <div className="rposter">
            <div className="rstage" aria-hidden="true">
              <img src={art("key")} />
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <i
                  key={i}
                  style={{
                    left: (i < 3 ? 6 + i * 7 : 86 + (i - 4) * 8) + "%",
                    animationDelay: -i * 1.9 + "s",
                    animationDuration: 5 + i * 0.47 + "s",
                  }}
                />
              ))}
            </div>
            <h1>
              <img src={art("title")} alt="血与刃的白蔷薇" />
            </h1>
            <small>BLADES　&　ROSE</small>
          </div>
          <div className="rform">
            {!r && partyCode ? (
              <h2>正在入席…</h2>
            ) : !r ? (
              <>
                <p>
                  每个人都可能藏着刀。让白蔷薇平安现身，或猜中她出牌的那一轮。
                </p>
                <label>
                  昵称
                  <input
                    maxLength={12}
                    value={name}
                    placeholder="你叫什么"
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
                {!hasRoomInvitation() && <button className="primary" disabled={!online} onClick={() => send("create")}>
                  开一桌 · 5–10 人
                </button>}
                <div className="rline">
                  <input
                    value={code}
                    placeholder="房号"
                    maxLength={4}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                  />
                  <button disabled={!online} onClick={() => send("join")}>进入朋友的桌</button>
                </div>
              </>
            ) : (
              <>
                <h2>等候入席 · {n}/10</h2>
                {!partyCode && n < 10 && (
                  <button
                    onClick={() =>
                      navigator.clipboard
                        ? navigator.clipboard
                            .writeText(location.href)
                            .then(() => error("邀请链接已复制"))
                            .catch(() => error(location.href))
                        : error(location.href)
                    }
                  >
                    复制邀请链接 · {r.code}
                  </button>
                )}
                <div className="rlist">
                  {r.people.map((p, i) => (
                    <button
                      key={i}
                      disabled={!!partyCode || !!me || !p.bot}
                      onClick={() => send("remove", i)}
                    >
                      {who(i)}{" "}
                      {p.bot
                        ? me || partyCode
                          ? "电脑"
                          : "×"
                        : p.connected
                          ? ""
                          : "离线"}
                    </button>
                  ))}
                </div>
                {me === r.host ? (
                  <>
                    {!partyCode && n < 10 && (
                      <button onClick={() => send("bot")}>＋ 加电脑陪练</button>
                    )}
                    <button
                      disabled={n < 5 || !online}
                      className="primary"
                      onClick={() => send("start")}
                    >
                      {n < 5
                        ? "还差 " + (5 - n) + " 人"
                        : "开始 " + n + " 人局"}
                    </button>
                  </>
                ) : (
                  <p>等待房主开局</p>
                )}
              </>
            )}
          </div>
        </section>
      ) : (
        <section
          className={
            "rboard " +
            (turn ? "mine " : "") +
            (end ? "finished" : night ? "intro" : reveal ? "reveal" : "")
          }
        >
          {!night && (
            <div
              className="rscore"
              key={phase + String(round)}
              style={{ animationDelay: duration + "s" }}
            >
              {track("献祭", v.given, boards[n - 5][0], "given")}
              <span className={v.safe ? "rsafe on" : "rsafe"}>
                <img src={art("bloom")} alt="" />
                {v.safe ? "花已安全" : "花未安全"}
              </span>
              {track("死亡", v.dead, boards[n - 5][1], "dead")}
            </div>
          )}
          <div className="rfelt">
            {!night && !end && !reveal && table}
            <article key={round + v.phase}>
              {night ? (
                <>
                  <button
                    className="rflipme"
                    aria-label={hidden ? "翻开身份牌" : "扣住身份牌"}
                    onClick={() => hide(!hidden)}
                  >
                    <img src={art(hidden ? "back" : v.own.role)} alt="" />
                  </button>
                  <div className="rsecret">
                    <small>夜幕降临 · 请保持安静</small>
                    {hidden ? (
                      <button className="primary" onClick={() => hide(false)}>
                        查看我的身份
                      </button>
                    ) : (
                      <>
                        {secret}
                        {turn ? options : <p>等其他人确认…</p>}
                      </>
                    )}
                  </div>
                </>
              ) : end ? (
                <>
                  <div className="rhero">
                    <img src={winner(v.win)} alt="" />
                    <div>
                      <small>终幕 · 第 {last?.round} 轮决胜</small>
                      <h2 aria-live="polite">{title}</h2>
                      <p>{v.reason}</p>
                    </div>
                  </div>
                  <div className="finalRound">
                    <div>
                      {last?.cards.map((c, k) => (
                        <img key={k} src={art(c.card)} alt={names[c.card]} />
                      ))}
                      {!last?.cards.length && "全员过牌"}
                    </div>
                    <p>
                      决胜轮　献祭 +{last?.given}　死亡 +{last?.dead}
                    </p>
                  </div>
                  <div className="rcast" data-size={n}>
                    {v.players.map((p, i) => (
                      <div
                        key={i}
                        className={blood(p.role) ? "blade" : ""}
                        style={{ animationDelay: i * 0.05 + "s" }}
                      >
                        <img src={art(p.role)} alt="" />
                        <span>{names[p.role]}</span>
                        <b>
                          {i + 1} {i === me ? "我" : r.people[i].name}
                        </b>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <small>
                    第 {round}/{n} 轮 · {turn && !reveal ? "轮到你了" : phase}
                  </small>
                  {!reveal && (
                    <div className={phase === "传金币" ? "rcoin" : "rgem"}>
                      <img src={art(phase === "传金币" ? "coin" : "crystal")} alt="" />
                      {phase !== "传金币" && <b>{m}</b>}
                    </div>
                  )}
                  <h2 aria-live="polite">{title}</h2>
                  {reveal ? (
                    result
                  ) : (
                    <p>
                      {phase === "传金币"
                        ? turn
                          ? "点一位发光的宾客"
                          : "正在挑选下一位"
                        : magic[m]}
                    </p>
                  )}
                  {target && turn && phase !== "传金币" && (
                    <p className="rtip">点一位发光的宾客</p>
                  )}
                  {turn ? options : reveal && <p>等其他人确认…</p>}
                </>
              )}
              {!end && r.assistant === me && offline >= 0 && (
                <button onClick={() => show("代走")}>
                  {offline + 1}号离线 · 电脑代走
                </button>
              )}
            </article>
          </div>
          {!night && (
            <footer>
              {!end && hand}
              {end && (
                <p>
                  你是{names[v.own.role]} ·{" "}
                  {(blood(v.own.role) ? "血刃" : "白方") === v.win ? "你赢了" : "你输了"}
                </p>
              )}
              {end && !partyCode && !me && (
                <button className="primary" onClick={() => send("start")}>
                  再来一局
                </button>
              )}
              <div className="rline">
                {!end && (
                  <>
                    <button onClick={() => hide(!hidden)}>
                      {hidden ? "翻开" : "扣牌"}
                    </button>
                    <button onClick={() => show("身份")}>
                      {own?.peek ? "线索 •" : "身份"}
                    </button>
                  </>
                )}
                <button onClick={() => show("记录")}>记录</button>
                {!partyCode && (
                  <button
                    onClick={() => {
                      show("讨论");
                      read(r.chat.at(-1) || "");
                    }}
                  >
                    讨论{r.chat.length && seen !== r.chat.at(-1) ? " •" : ""}
                  </button>
                )}
              </div>
            </footer>
          )}
        </section>
      )}
      {(modal || pick !== null) && (
        <div
          className="rshade"
          onClick={() => {
            show("");
            select(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="rclose"
              onClick={() => {
                show("");
                select(null);
              }}
            >
              关闭 ×
            </button>
            {modal === "代走" ? (
              <>
                <h2>代走一次</h2>
                <p>
                  电脑将为离线的 {who(offline)}{" "}
                  随机选择一个合法操作。该玩家仍可随时回来。
                </p>
                <button
                  disabled={offline < 0}
                  className="primary"
                  onClick={() => {
                    send("assist", offline);
                    show("");
                  }}
                >
                  确认代走
                </button>
              </>
            ) : modal.startsWith("看牌") ? (
              <>
                <div className="rbig">
                  <Card id={Number(modal.slice(2))} />
                </div>
                <p>{effects[Number(modal.slice(2))]}</p>
              </>
            ) : modal === "规则" ? (
              <Rules />
            ) : modal === "身份" ? (
              secret
            ) : modal === "讨论" ? (
              <>
                <h2>桌边讨论</h2>
                <p>请勿透露尚未发动的水晶</p>
                <form
                  className="rline"
                  onSubmit={(e) => {
                    e.preventDefault();
                    send("chat");
                  }}
                >
                  <input
                    value={msg}
                    maxLength={100}
                    onChange={(e) => text(e.target.value)}
                  />
                  <button>发送</button>
                </form>
                {r?.chat
                  .slice()
                  .reverse()
                  .map((t, i) => (
                    <p key={i}>{t}</p>
                  ))}
              </>
            ) : modal === "记录" ? (
              <>
                <h2>回合记录</h2>
                {!last && <p>还没有揭牌</p>}
                <p>
                  已耗血刃{" "}
                  {
                    v?.history
                      .flatMap((h) => h.cards)
                      .filter((c) => blood(c.card)).length
                  }
                  　·　已移出幽魂{" "}
                  {
                    v?.history
                      .flatMap((h) => h.cards)
                      .filter((c) => c.card === 6).length
                  }
                </p>
                {v?.history
                  .slice()
                  .reverse()
                  .map((h) => (
                    <div key={h.round}>
                      <h3>
                        第 {h.round} 轮 · {h.coin + 1} 号 · 水晶 {h.crystal}
                      </h3>
                      <p>水晶效果 · {magic[h.crystal]}</p>
                      <p>
                        {h.cards
                          .map(
                            (c) =>
                              (c.seat === undefined ? "" : c.seat + 1 + "号 ") +
                              names[c.card],
                          )
                          .join("、") || "全员过牌"}
                        　献祭 +{h.given}　死亡 +{h.dead}
                      </p>
                    </div>
                  ))}
              </>
            ) : (
              pick !== null &&
              v && (
                <>
                  {play && pick >= 0 ? (
                    <>
                      <div className="rbig">
                        <Card id={v.own.hand[pick]} />
                      </div>
                      <p>{effects[v.own.hand[pick]]}</p>
                    </>
                  ) : (
                    <h2>{label(pick)}</h2>
                  )}
                  {!modal && v.options.includes(pick) && (
                    <button className="primary" onClick={() => action(pick)}>
                      确认
                      {play
                        ? pick < 0
                          ? "过牌"
                          : phase === "换牌"
                            ? "换牌"
                            : "暗出"
                        : phase}
                    </button>
                  )}
                </>
              )
            )}
          </section>
        </div>
      )}
      {(!online || err) && <div role="alert">{err || "正在连接…"}</div>}
    </main>
  );
}
