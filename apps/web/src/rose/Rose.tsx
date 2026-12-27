import { useEffect, useState, useRef } from "react";
import { io, type Socket } from "socket.io-client";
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
const art = (i: number | string) => "/assets/rose/" + i + ".svg";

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
            <img src={art(7)} alt="" />
            <p>
              <b>白方</b>　让白蔷薇安全现身，并让献祭数达标。
            </p>
          </div>
          <div className="rgoal">
            <img src={art(8)} alt="" />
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
    [mute, silence] = useState(false),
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
  const muted = useRef(mute);
  muted.current = mute;
  const ctx = useRef<AudioContext | null>(null);
  function sound(f = 370) {
    if (muted.current || !window.AudioContext) return;
    const a = (ctx.current ??= new AudioContext());
    const o = a.createOscillator(),
      g = a.createGain();
    o.frequency.value = f;
    o.frequency.exponentialRampToValueAtTime(f * 0.6, a.currentTime + 0.14);
    g.gain.value = 0.09;
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.24);
    o.connect(g).connect(a.destination);
    o.start();
    o.stop(a.currentTime + 0.25);
  }
  function send(type: string, x?: number) {
    const s = socket.current;
    if (!s?.connected) return error("等待重新连接");
    error("");
    sound();
    const key = code.trim().toUpperCase();
    s.timeout(7000).emit(
      "rose",
      {
        type,
        name,
        code: key,
        token: localStorage.getItem("rose-" + key),
        v: r?.v,
        x,
        text: msg,
      },
      (e: unknown, res: any) => {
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
      ctx.current?.close();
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
    if (!skip && (turn || reveal)) sound(reveal ? 155 : 620);
    if (
      skip ||
      !reveal ||
      !last?.cards.length ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const timers = last.cards.map(({ card }, i) =>
      setTimeout(
        () => sound(card === 0 ? 820 : blood(card) ? 132 : 420),
        (m === 2 ? 300 : 720) + i * 120,
      ),
    );
    return () => timers.forEach(clearTimeout);
  }, [phase, reveal ? false : turn, round, skip]);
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
    <div className="rh" data-can-play={!!(turn && play)}>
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
              <img src={art(9)} alt="" />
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
  function place(i: number) {
    const top = Math.ceil((n - 2) / 2),
      bottom = n - 2 - top;
    if (i === top || i === n - 1)
      return { left: i === top ? "91%" : "9%", top: "50%" };
    const first = i < top;
    const x = first ? (i + 0.5) / top : 1 - (i - top - 0.5) / bottom;
    return { left: 6 + x * 88 + "%", top: first ? "12%" : "88%" };
  }
  function marks(value:number,goal:number){
    return <em aria-hidden="true">{Array.from({length:goal},(_,j)=><i key={j} className={j<value?'lit':''}/>)}</em>
  }
  const table = v && (
    <div className="rseats" data-size={n} data-coin={v.coin}>
      {v.players.map((p, i) => (
        <button
          key={i}
          data-holder={i === v.coin}
          style={place(i)}
          title={who(i)}
          disabled={!target || !v.options.includes(i)}
          onClick={() => select(i)}
          className={(p.acting ? "acting " : "") + (i === me ? "my" : "")}
        >
          <u>{i+1}</u><b>
            {i === me ? "我" : r?.people[i].name}
          </b>
          <span>
            {!r?.people[i].connected ? (
              "离线"
            ) : (
              <>
                <i className="fan" aria-label={"手牌" + p.count + "张"}>
                  {Array.from({ length: p.count }, (_, k) => (
                    <i key={k} />
                  ))}
                  {!p.count && "空"}
                </i>
                {p.status === "已出" ? (
                  <img src={art(9)} alt="已出牌" />
                ) : (
                  p.status ||
                  (v.targets.includes(i)
                    ? "指定"
                    : p.crystal
                      ? "◆" + p.crystal
                      : "◇")
                )}
              </>
            )}
          </span>
        </button>
      ))}
      <img
        className="token"
        src={art("seal")}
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
              ? 245
              : event === "白蔷薇遇刺"
                ? 94
                : event === "献祭达标"
                  ? 532
                  : 925,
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
      <div className="rflip">
        {m !== 2 && last.cards.length > 0 && (
          <div className="rshuffle" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <img key={i} src={art(9)} />
            ))}
          </div>
        )}
        {last.cards.map((c, j) => (
          <div
            className={
              c.card === 0 ? "rose-card" : blood(c.card) ? "blade-card" : ""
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
    <main className={skip ? "rose fast" : "rose"}>
      {scene && !skip && (
        <div key={scene} className="theatre" data-event={scene}>
          <div>
            <img
              src={art(
                scene === "终幕"
                  ? v?.win === "白方"
                    ? 7
                    : 8
                  : scene === "献祭达标"
                    ? 2
                    : 0,
              )}
              alt=""
            />
            {scene === "白蔷薇遇刺" && (
              <img className="knife" src={art(8)} alt="" />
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
        <button onClick={() => silence(!mute)}>音效{mute ? "关" : "开"}</button>
        <button onClick={() => show("规则")}>规则</button>
      </header>
      {!r || !v ? (
        <section className={r ? "rentry waiting" : "rentry"}>
          <div className="rposter">
            <div className="rstage" aria-hidden="true">
              {["sky", "left", "right", "bloom"].map((layer) => (
                <img key={layer} className={layer} src={art(layer)} />
              ))}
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
            {!r ? (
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
                <button className="primary" onClick={() => send("create")}>
                  开一桌 · 5–10 人
                </button>
                <div className="rline">
                  <input
                    value={code}
                    placeholder="房号"
                    maxLength={4}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                  />
                  <button onClick={() => send("join")}>进入朋友的桌</button>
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
                      disabled={n < 5}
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
          <aside>
            <div
              className="rscore"
              key={phase + String(round)}
              style={{ animationDelay: duration + "s" }}
            >
              <b>
                献祭 {v.given}/{boards[n - 5][0]}{marks(v.given,boards[n-5][0])}
              </b>
              <span>{v.safe ? "花已安全" : "花未安全"}</span>
              <b>
                死亡 {v.dead}/{boards[n - 5][1]}{marks(v.dead,boards[n-5][1])}
              </b>
            </div>
            {!end ? (
              table
            ) : (
              <div className="rsummary">
                <img src={art(v.win === "白方" ? 7 : 8)} alt="" />
                {v.reason}
              </div>
            )}
          </aside>
          <article key={round + v.phase}>
            <small>
              {night
                ? "请保持安静"
                : end
                  ? "终 幕"
                  : "第 " +
                    round +
                    " / " +
                    n +
                    " 轮　·　" +
                    (turn && !reveal ? "轮到你了" : phase)}
            </small>
            {night || end ? (
              <img
                className="rportrait"
                src={art(
                  night ? (hidden ? 9 : v.own.role) : v.win === "白方" ? 7 : 8,
                )}
              />
            ) : (
              !reveal && (
                <div className={phase === "传金币" ? "rcoin" : "rgem"}>
                  {phase === "传金币" ? (
                    <img src={art("seal")} alt="金币" />
                  ) : (
                    m
                  )}
                </div>
              )
            )}
            {phase === "暗出" && (
              <div className="rbacks">
                {v.players
                  .filter((p) => p.status === "已出")
                  .map((_, k) => (
                    <img key={k} src={art(9)} alt="暗牌" />
                  ))}
              </div>
            )}
            <h2 aria-live="polite">{title}</h2>
            {night ? (
              hidden ? (
                <button className="primary" onClick={() => hide(false)}>
                  查看我的身份
                </button>
              ) : (
                secret
              )
            ) : end ? (
              <p className="rreason">{v.reason}</p>
            ) : reveal ? (
              result
            ) : (
              <p>
                {phase === "传金币"
                  ? "把金币交给还没用过水晶的其他人"
                  : v.coin + 1 + " 号发动 · " + magic[m]}
              </p>
            )}
            {!night && !end && !reveal && (
              <div className="trail" aria-label="水晶使用顺序">
                {v.players.map((_, i) => (
                  <i key={i}>
                    {v.history[i]?.crystal ??
                      (i === v.history.length && m && phase !== "传金币"
                        ? m
                        : "·")}
                  </i>
                ))}
              </div>
            )}
            {target && turn && <p className="rtip">点金色座位，再确认人选</p>}
            {r.assistant === me && offline >= 0 && (
              <button onClick={() => show("代走")}>
                {offline + 1}号离线 · 电脑代走
              </button>
            )}
            {night && hidden
              ? null
              : turn
                ? options
                : (night || reveal) && <p>等其他人确认…</p>}
            {end && (
              <>
                <div className="finalRound">
                  <b>决胜轮 · 第 {last?.round} 轮</b>
                  <p>{v.reason}</p>
                  <span>
                    {last?.cards.map((c) => names[c.card]).join(" · ") ||
                      "全员过牌"}
                  </span>
                  <p>
                    献祭 +{last?.given}　死亡 +{last?.dead}
                  </p>
                </div>
                <div className="rcast">
                  {v.players.map((p, i) => (
                    <div key={i}>
                      <img src={art(p.role)} />
                      <span>
                        {i + 1} {names[p.role]}
                      </span>
                      <b>{i === me ? "我" : r.people[i].name}</b>
                    </div>
                  ))}
                </div>
              </>
            )}
          </article>
          <footer>
            {end && <p>你的阵营 · {blood(v.own.role) ? "血刃" : "白方"}</p>}
            {end && !partyCode && !me && (
              <button className="primary" onClick={() => send("start")}>
                再来一局
              </button>
            )}
            {(night || end || reveal) && (
              <div className="rledger">
                <h3>水晶轨迹</h3>
                {v.history.map((h) => (
                  <p key={h.round}>
                    {h.round}　{h.coin + 1} 号 · 水晶 {h.crystal}
                  </p>
                ))}
                {!last && <p>还没有揭牌</p>}
              </div>
            )}
            {!night && !end && !reveal && (
              <>
                <div className="rline">
                  <button onClick={() => hide(!hidden)}>
                    {hidden ? "翻开手牌" : "扣住手牌"}
                  </button>
                  <button onClick={() => show("身份")}>
                    {own?.peek ? "身份与线索 •" : "查看身份"}
                  </button>
                </div>
                {hand}
              </>
            )}
            <div className="rline">
              <button onClick={() => show("记录")}>回合记录</button>
              {!partyCode && (
                <button
                  disabled={night}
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
