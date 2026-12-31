import { hasRoomInvitation } from "../room-entry-intent.ts";
import { useEffect, useLayoutEffect, useState } from "react";
import { tokenRoomView } from "../TokenRoomLifecycle.tsx";
import { useArthurRoom } from "./net.ts";
import ArthurTable from "./ArthurTable.tsx";
import type { Mode } from "../../../../packages/shared/src/arthur/types.ts";
import type { ArthurSettings } from "../../../../packages/shared/src/arthur/protocol.ts";
import "./entry.css";
import "./arthur-comic.css";
const info = {
  avalon: {
    title: "阿瓦隆",
    line: "信任之前，先听他的理由。",
    min: 5,
    brief: "队长选人，全桌表决。任务票只数成败，不公开是谁投的。",
    rule: "https://avalon.fun/pdfs/rules.pdf",
  },
  quest: {
    title: "亚瑟传奇",
    line: "谁将接过下一枚领印？",
    min: 4,
    brief: "领袖直接组队，把魔法令牌交给一位同伴。任务结束后，再选出继任者。",
    rule: "https://www.sutherlandshire.nsw.gov.au/__data/assets/pdf_file/0015/121515/Quest-Rulebook.pdf",
  },
};
type Opt = Exclude<keyof ArthurSettings, "count">;
const options: Record<Mode, [Opt, string, string][]> = {
  avalon: [
    ["percival", "派西维尔", "能辨认梅林的候选人。"],
    ["morgana", "莫甘娜", "在派西维尔眼中与梅林难分真假。"],
    ["mordred", "莫德雷德", "不被梅林看见。"],
    ["oberon", "奥伯伦", "与邪恶同伴互不相认。"],
    ["lady", "湖中仙女", "自第二轮远征后，持有者可私下查验阵营。"],
  ],
  quest: [
    ["hunter", "猎杀配置", "六人起：盲眼杀手、教士等按人数加入。"],
    ["alternateFour", "四人备用版图", "仅四人桌可换；第三、四轮出征人数不同。"],
  ],
};
const getName = () => {
  try {
    return localStorage.getItem("arthur:nickname") ?? "";
  } catch {
    return "";
  }
};
export default function ArthurGame({
  mode,
  code: hostCode,
  token,
}: {
  mode: Mode;
  code?: string;
  token?: string;
}) {
  const r = useArthurRoom(
    mode,
    hostCode ? { code: hostCode, token } : undefined,
  );
  const [name, setName] = useState(getName),
    [join, setJoin] = useState(
      () => new URLSearchParams(location.search).get("room") ?? "",
    ),
    [copied, setCopied] = useState(false),
    [copyFail, setCopyFail] = useState(false),
    [more, setMore] = useState(false),
    [sawLobby, setSawLobby] = useState(false);
  const s = r.snapshot,
    c = info[mode],
    self = s?.mySeat == null ? undefined : s.players[s.mySeat],
    host = !!self && self.id === s?.hostId,
    embedded = !!hostCode;
  const playing = !!s?.view;
  useEffect(() => {
    // A fresh resume only receives a live view; never autoplay a private intro on reload.
    if (!s) setSawLobby(false);
    else if (self && !playing) setSawLobby(true);
  }, [s, self, playing]);
  useLayoutEffect(() => {
    if (!playing) return;
    const el = document.querySelector<HTMLElement>(".arthur-live");
    if (el) el.scrollTop = 0;
    if (!embedded) window.scrollTo({ top: 0, behavior: "instant" });
  }, [playing, embedded]);
  const setNickname = (v: string) => {
    setName(v);
    try {
      localStorage.setItem("arthur:nickname", v);
    } catch {}
  };
  const link = s ? location.origin + "/?game=" + mode + "&room=" + s.code : "";
  const share = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setCopyFail(false);
    } catch {
      setCopyFail(true);
    }
  };
  const rematch =
    !embedded && host ? () => r.act({ type: "REMATCH" }) : undefined;
  const rules = (
    <details className="art-entry-rules">
      <summary>怎么玩 · 规则与出处</summary>
      <p>{c.brief}</p>
      {mode === "avalon" ? (
        <ol>
          <li>
            全员过半赞成才出征；平票也要换一位队长。五次提案连续被否决，邪恶获胜。
          </li>
          <li>
            出征者秘密交票，忠臣只能让任务成功。七人以上的第四次任务要两张失败票才失败。
          </li>
          <li>
            三次成功后，刺客若指中梅林，邪恶仍能反胜。三次失败则邪恶直接获胜。
          </li>
        </ol>
      ) : (
        <ol>
          <li>
            选满本轮人数，再指定一位队员持有魔法令牌。这里不需要全桌投票。
          </li>
          <li>出征者秘密交牌。魔法限制哪些牌能打，角色卡会注明例外。</li>
          <li>
            要依次传递领袖与护身符。三次失败（四人两次）进入最终任务，不直接宣判胜负。
          </li>
        </ol>
      )}
      <a href={c.rule} target="_blank" rel="noreferrer">
        查看出版规则书（英文） ↗
      </a>
    </details>
  );
  const online = (
    <span className="art-entry-online" role="status">
      {r.online ? "已连接" : "正在连接…"}
    </span>
  );
  const frame = (children: React.ReactNode) =>
    tokenRoomView(r, mode, embedded, "art-cmd", children, ".art-extra");
  if (s?.view && self)
    return frame(
      <div className={"arthur-live " + (embedded ? "embedded" : "standalone")}>
        <ArthurTable
          view={s.view}
          dispatch={r.act}
          pending={r.pending}
          error={r.error}
          connected={r.online}
          intro={sawLobby}
          presentationVersion={s.version}
          onRematch={rematch}
        />
        {!embedded && (
          <details className="art-tools">
            <summary>房间选项</summary>
            <div className="art-extra" />
            <a href="/">返回大厅</a>
          </details>
        )}
      </div>,
    );
  return frame(
    <main className={"art-entry art-comic " + mode}>
      <div className="art-entry-wrap">
        <nav>
          {!embedded ? <a href="/">‹ 游戏大厅</a> : <span>开房间 · 子桌</span>}
          {online}
        </nav>
        <header className="art-entry-header">
          <div className="art-entry-symbol" aria-hidden="true">
            {mode === "avalon" ? "Ⅲ" : "Ⅳ"}
          </div>
          <small>
            {mode === "avalon" ? "圆桌议会 · 第一册" : "领袖远征 · 第二册"}
          </small>
          <h1>{c.title}</h1>
          <p>{c.line}</p>
        </header>
        {!self || !s ? (
          <section className="art-entry-panel">
            <h2>领一张席签</h2>
            <p>{c.min}–10 人 · 全程无淘汰</p>
            <label>
              你的称呼
              <input
                value={name}
                onChange={(e) => setNickname(e.target.value)}
                maxLength={12}
                placeholder="其他人怎么称呼你？"
              />
            </label>
            {s ? (
              <button
                className="art-cta"
                disabled={r.pending || !name.trim()}
                onClick={() => r.claim(name)}
              >
                进入 {s.code} 号房
              </button>
            ) : (
              <>
                {!hasRoomInvitation() && <button
                  className="art-cta"
                  disabled={r.pending || !r.online || !name.trim()}
                  onClick={() => r.create(name)}
                >
                  创建房间
                </button>}
                <div className="art-entry-join">
                  <label>
                    已有房号
                    <input
                      value={join}
                      maxLength={4}
                      placeholder="四位房号"
                      onChange={(e) => setJoin(e.target.value.toUpperCase())}
                    />
                  </label>
                  <button
                    disabled={!name.trim() || join.length !== 4 || r.pending}
                    onClick={() => r.join(join, name)}
                  >
                    加入
                  </button>
                </div>
              </>
            )}
          </section>
        ) : (
          <section className="art-entry-panel">
            <div className="art-entry-line">
              <h2>圆桌名册</h2>
              {!embedded && (
                <button onClick={share} aria-label="复制邀请链接">
                  {copied ? "已复制" : s.code + " · 邀请"}
                </button>
              )}
            </div>
            {copyFail && (
              <label>
                长按复制邀请链接
                <input
                  readOnly
                  value={link}
                  onFocus={(e) => e.target.select()}
                />
              </label>
            )}
            <ul className="art-roll">
              {s.players.map((p, i) => (
                <li key={p.id} data-ready={p.ready ? "" : undefined}>
                  <b>{String(i + 1).padStart(2, "0")}</b>
                  <span>
                    {p.name} {p.id === s.hostId && <small>房主</small>}
                    {p.id === self.id && <small>我</small>}
                  </span>
                  <em>
                    {p.ready ? "已准备" : p.connected ? "已入座" : "暂离"}
                  </em>
                </li>
              ))}
              {Array.from({ length: Math.max(0, s.settings.count - s.players.length) }, (_, i) => (
                <li data-empty="" key={"empty-" + i}>
                  <b>{String(s.players.length + i + 1).padStart(2, "0")}</b>
                  <span>等人入座</span>
                  <em>空位</em>
                </li>
              ))}
            </ul>
            <div className="art-entry-line">
              <strong className="art-count-caption">本桌人数 · {s.settings.count} 人</strong>
              <button aria-expanded={more} onClick={() => setMore(!more)}>
                玩法设置 {more ? "−" : "＋"}
              </button>
            </div>
            <div className="art-segments" role="group" aria-label="本桌人数">
              {Array.from({ length: 11 - c.min }, (_, i) => i + c.min).map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={n === s.settings.count}
                  disabled={!host || r.pending || n < s.players.length}
                  onClick={() => {
                    if (n !== s.settings.count) r.act({ type: "SET_SETTINGS", count: n });
                  }}
                >{n} 人</button>
              ))}
            </div>
            {more && (
              <fieldset className="art-entry-opts">
                <legend>{host ? "由房主设置" : "本桌选用"}</legend>
                {options[mode].map(([k, label, hint]) => (
                  <button
                    type="button"
                    key={k}
                    aria-pressed={!!s.settings[k]}
                    disabled={
                      !host ||
                      r.pending ||
                      (k === "hunter" && s.settings.count < 6) ||
                      (k === "alternateFour" && s.settings.count !== 4)
                    }
                    onClick={() => r.act({ type: "SET_SETTINGS", [k]: !s.settings[k] })}
                  >
                    <span className="art-opt-icon" aria-hidden="true">{s.settings[k] ? "✓" : label[0]}</span>
                    <span>{label}<small>{hint}</small></span>
                  </button>
                ))}
              </fieldset>
            )}
            <div className="art-entry-actions">
              <button
                disabled={!r.online || r.pending}
                className={!self.ready ? "art-cta" : ""}
                onClick={() => r.act({ type: "READY" })}
              >
                {self.ready ? "取消准备" : "准备就绪"}
              </button>
              {host && (
                <button
                  disabled={
                    !r.online ||
                    r.pending ||
                    s.players.length !== s.settings.count ||
                    !s.players.every((p) => p.ready)
                  }
                  className="art-cta"
                  onClick={() => r.act({ type: "START" })}
                >
                  开始对局
                </button>
              )}
            </div>
            <p role="status">
              {s.players.length < s.settings.count
                ? "还差 " + (s.settings.count - s.players.length) + " 人入座"
                : s.players.every((p) => p.ready)
                  ? "全员就绪，等待房主开局。"
                  : "每个人准备后即可开局。"}
            </p>
            <details className="art-more">
              <summary>房间选项</summary>
              <div>
                <div className="art-extra" />
                {!embedded && (
                  <button
                    className="art-link"
                    onClick={async () => {
                      if (await r.act({ type: "LEAVE" })) location.assign("/");
                    }}
                  >离开这个房间</button>
                )}
              </div>
            </details>
          </section>
        )}
        {r.error && (
          <p role="alert" className="art-entry-error">
            {r.error}
          </p>
        )}
        {rules}
      </div>
    </main>,
  );
}
