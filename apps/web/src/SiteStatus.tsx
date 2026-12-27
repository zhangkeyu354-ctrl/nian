import { useEffect, useState } from "react";
import { UPDATE_NOTICES } from "./update-notices.ts";
import { GAMES } from "./GameHall.tsx";

/** 网站状态页：/?view=status —— 现在有几个人在玩、各游戏房间数、线上版本 */
const NAMES: Record<string, string> = {
  rooms: "黎明杀机", maRooms: "魔法运动员", cnRooms: "行动代号", dmRooms: "请留遗言", rkRooms: "拉密",
  ssRooms: "汽水走私犯", duRooms: "反转王牌", tcRooms: "巨嘴鸟", ddRooms: "秒懂", psRooms: "奥秘小队", skRooms: "骷髅王", rrRooms: "眼疾手快", xbRooms: "瞎掰王",
  dpRooms: "传情画意 / 纽约伪画家", ndRooms: "脑洞量表", kbRooms: "卡里巴湖", nmRooms: "牛头王", ltRooms: "骗子酒馆", bfRooms: "魔王试炼", taRooms: "我们之中的威胁",
};

const WS_GAME: Record<string, string> = {
  room: "黎明杀机", ma: "魔法运动员", cn: "行动代号", dm: "请留遗言", rk: "拉密", ss: "汽水走私犯", du: "反转王牌", tc: "巨嘴鸟", dd: "秒懂",
  ps: "奥秘小队", sk: "骷髅王", rr: "眼疾手快", xb: "瞎掰王", dp: "传情画意 / 纽约伪画家", nd: "脑洞量表", kb: "卡里巴湖", bf: "魔王试炼",
  ta: "我们之中的威胁", wt: "女巫镇", nn: "忍者之夜", md: "喵电感应", jx: "JinxO", ww: "一智千金", tw: "双胞胎", avalon:"阿瓦隆",quest:"亚瑟传奇",dc: "截码战", sc: "幸运四叶草", sp: "狗运当骰",
  cs: "犯罪现场", ba: "双黑A五十K",
};
const fmtBytes = (n: number) => (n >= 1e9 ? (n / 1e9).toFixed(2) + " GB" : n >= 1e6 ? (n / 1e6).toFixed(1) + " MB" : (n / 1e3).toFixed(0) + " KB");
const wsLabel = (ev: string) => {
  const [g, k] = ev.split(":");
  if (g === "party") return `房间${k ? `（${k}）` : ""}`;
  if (g === "voice") return `房间语音信令${k ? `（${k}）` : ""}`;
  const name = WS_GAME[g];
  return name ? name + (k && k !== "update" ? `（${k}）` : "") : ev;
};

export function SiteStatus() {
  const [h, setH] = useState<any>(null);
  const [err, setErr] = useState("");
  const [at, setAt] = useState("");
  // 2026-12-05：详细状态需要管理密钥（和看反馈用的同一个），记在本机，只问一次
  const [key, setKey] = useState(() => { try { return localStorage.getItem("site-admin-key") ?? ""; } catch { return ""; } });
  const [input, setInput] = useState("");
  const load = () =>
    fetch("/api/health?key=" + encodeURIComponent(key), { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        setH(d);
        setErr("");
        setAt(new Date().toLocaleTimeString("zh-CN"));
      })
      .catch(() => setErr("连不上网站"));
  useEffect(() => {
    document.title = "网站状态 · 再来一局";
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [key]);
  const rooms = h
    ? Object.entries(NAMES)
        .map(([k, n]) => [n, Number(h[k] ?? 0)] as const)
        .concat([["女巫镇", Number(h.witchTown?.rooms ?? 0)] as const])
        .filter(([, c]) => c > 0)
    : [];
  const online = Number(h?.online ?? 0);
  // 新版服务器有 active（30 分钟内有操作的人数）和 playing（每个有人的房间）；旧版没有时退回 online
  const hasActive = typeof h?.active === "number";
  const active = hasActive ? Number(h.active) : online;
  const live: { site: number; recent: number; playing: number; activeTableDevices?: number } | null = h?.live ?? null;
  const people = typeof h?.people === "number" ? Number(h.people) : null;
  const games: Array<{ code: string; game: string; rooms: number; withPeople: number }> | null = Array.isArray(h?.games) ? h.games : null;
  const playing: Array<{ game: string; players: number; idleMinutes: number }> = h?.playing ?? [];
  const idleText = (m: number) => (m < 1 ? "刚刚有操作" : m < 60 ? `${m} 分钟没操作` : `${Math.floor(m / 60)} 小时 ${m % 60} 分钟没操作`);
  return (
    <main className="hall2 status-page">
      <h1>网站状态</h1>
      {h && !h.locked && key && <BroadcastCard adminKey={key} />}
      {err && <p className="fb-err">{err}</p>}
      {h?.locked && (
        <form className="status-card" onSubmit={(e) => { e.preventDefault(); const k = input.trim(); try { localStorage.setItem("site-admin-key", k); } catch {} setKey(k); }}>
          <h2>开发者专用</h2>
          <p>{key ? "密钥不对，请重新输入。" : "请输入管理密钥（和查看反馈用的是同一个）。"}</p>
          <input type="password" value={input} onChange={(e) => setInput(e.target.value)} placeholder="管理密钥" autoComplete="current-password" style={{ width: "100%", padding: 10, fontSize: 16, borderRadius: 10, boxSizing: "border-box" }} />
          <button type="submit" style={{ marginTop: 10, width: "100%", padding: 12, fontSize: 16, borderRadius: 10 }}>进入</button>
        </form>
      )}
      {h && !h.locked && (
        <>
          {live ? (
            <section className="status-live">
              <div><small>全站实时在线</small><b data-testid="live-site">{live.site}</b><span>正开着网站的设备，逛大厅的也算。近 5 分钟来过 {live.recent} 台</span></div>
              <div><small>实时游戏中</small><b data-testid="live-playing">{live.playing}</b><span>按设备去重：坐在开了局的牌桌上，30 分钟内有人动过</span></div>
              {typeof live.activeTableDevices === "number" && <div className="status-live-participation"><small>活跃对局参与数（按设备×桌）</small><b data-testid="live-active-table-devices">{live.activeTableDevices}</b><span>只数进行中、30 分钟内有活动的牌桌。同设备同时玩两桌计 2 次，同桌多个页面只计 1 次；已识别的观战、等待、结算及派对房不计。缺少设备标识时为估算，部分旧游戏仅能确认牌桌连接，非实际人数。</span></div>}
            </section>
          ) : (
            <section className={`status-big ${active ? "busy" : "idle"}`}><b>{active}</b><span>{active ? "人正在玩" : "现在没人在玩"}</span></section>
          )}
          <DailyStats adminKey={key} />
          {hasActive && (
            <section className="status-card">
              <h2>谁在哪里</h2>
              {playing.length === 0 ? (
                <p>没有人连着游戏</p>
              ) : (
                playing.map((p, i) => (
                  <p key={i}>
                    {p.game}：{p.players} 人在线 · {idleText(p.idleMinutes)}
                    {p.idleMinutes >= 30 ? "（算作挂着没玩）" : ""}
                  </p>
                ))
              )}
              <small>
                这里按连接数：{people !== null ? `房间里共 ${people} 条连接，其中 ${active} 条所在的房间 30 分钟内有人操作过；` : ""}
                全部共 {online} 条，大厅页面也占一条。在房间里玩游戏的人，房间和牌桌各占一条，所以会比上面的人数多。网站更新重启后，分钟数从重启时开始算。
              </small>
            </section>
          )}
          <section className="status-card">
            <h2>有房间的游戏</h2>
            {games
              ? games.length === 0 ? <p>没有房间</p> : games.map((g) => <p key={g.code}>{g.game}：{g.withPeople} 个有人 · 共存着 {g.rooms} 个</p>)
              : rooms.length === 0 ? <p>没有房间</p> : rooms.map(([n, c]) => <p key={n}>{n}：{c} 个房间</p>)}
            <small>「有人」= 现在有人连着的房间；「共存着」还包括没人、等待自动清理的房间。</small>
          </section>
          {h.traffic && (
            <section className="status-card">
              <h2>流量去向（从 {new Date(h.traffic.since).toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })} 网站重启起）</h2>
              <p><b>网页请求</b></p>
              {Object.entries(h.traffic.http as Record<string, number>).sort((a, b) => b[1] - a[1]).map(([k, v]) => (
                <p key={k}>{k}：{fmtBytes(v)}</p>
              ))}
              <p><b>游戏与房间实时数据（压缩前）</b></p>
              {(h.traffic.ws as Array<[string, [number, number]]>).length === 0 ? <p>还没有</p> : (h.traffic.ws as Array<[string, [number, number]]>).map(([k, [b, c]]) => (
                <p key={k}>{wsLabel(k)}：{fmtBytes(b)} · {c} 条</p>
              ))}
              <small>网页请求是实际发出的字节；实时数据按事件记录压缩前大小。房间语音音频走点对点连接，不经过本站；这里的 voice 项只有信令。网站每次更新重启都会从零开始算。</small>
            </section>
          )}
          <section className="status-card">
            <h2>其他</h2>
            <p>线上版本：{h.version}</p>
            <p>语音中转：{h.voiceRelay === "ok" ? "正常" : h.voiceRelay === "missing" ? "没有设置（Render 环境变量 CF_TURN_KEY_ID、CF_TURN_API_TOKEN），不同网络的玩家可能互相听不到" : h.voiceRelay?.startsWith("failed") ? `不可用（${h.voiceRelay.slice(8)}），不同网络的玩家可能互相听不到` : "还没检查"}</p>
            <p>图片加载：{h.assetCdn?.ok ? `GitHub Pages（省流量），${h.assetCdn.files}/${h.assetCdn.total} 个文件` : "网站自己提供"}</p>
          </section>
          <section className="status-card">
            <h2>最近的改动（当前线上版本）</h2>
            {UPDATE_NOTICES.slice(0, 6).map((n) => n.dev ? (
              <details key={n.id}><summary><b>{n.date.slice(5)} · 开发</b>　{n.title}</summary><p>{n.text}</p></details>
            ) : (
              <p key={n.id}>
                <b>{n.date.slice(5)} · {n.game}</b>　{n.title}
              </p>
            ))}
            <small>只列出已经上线的改动；还在等上线的改动要等自动更新后才会出现在这里。完整说明在大厅的更新公告里。</small>
          </section>
          <p className="status-at">每 15 秒自动刷新 · 上次更新 {at}</p>
        </>
      )}
    </main>
  );
}

const DEFAULT_CAST = "接下来约 15 分钟进行服务器维护和更新，可能会断线。请大家先结束手上这局，15 分钟后再继续玩，谢谢！";
/** 维护广播（2026-12-13）：只有输对管理密钥才看得到；服务器也会再验一次密钥 */
function BroadcastCard({ adminKey }: { adminKey: string }) {
  const [text, setText] = useState(DEFAULT_CAST);
  const [minutes, setMinutes] = useState(15);
  const [msg, setMsg] = useState("");
  const post = (body: object) =>
    fetch("/api/admin/broadcast?key=" + encodeURIComponent(adminKey), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
      .then((r) => r.json())
      .then((d) => setMsg(d.ok ? (d.broadcast ? `已发给所有在线玩家，${minutes} 分钟后自动消失` : "已撤回") : d.error || "失败"))
      .catch(() => setMsg("连不上网站"));
  return (
    <section className="status-card" data-testid="broadcast-card">
      <h2>维护广播 <small>只有你能发</small></h2>
      <textarea value={text} maxLength={200} rows={3} style={{ width: "100%", boxSizing: "border-box" }} onChange={(e) => setText(e.target.value)} />
      <p>
        显示{" "}
        {[5, 10, 15, 30].map((m) => (
          <button key={m} type="button" aria-pressed={minutes === m} style={{ marginRight: 6, fontWeight: minutes === m ? 800 : 400 }} onClick={() => setMinutes(m)}>{m} 分钟</button>
        ))}
      </p>
      <p>
        <button type="button" data-testid="broadcast-send" disabled={!text.trim()} onClick={() => void post({ text, minutes })}>发给所有在线玩家</button>{" "}
        <button type="button" onClick={() => void post({ clear: true })}>撤回</button>
      </p>
      {msg && <p>{msg}</p>}
    </section>
  );
}


type Day = {
  day: string; devices: number; peak: number; rooms: Record<string, number>;
  /** 2026-12-24 的版本起才有 */
  players?: number; done?: Record<string, number>; solo?: number; peakSite?: number; peakPlay?: number; opened?: number; loaded?: number; fresh?: number; d1?: number; d7?: number;
};
const sum = (m: Record<string, number> = {}) => Object.values(m).reduce((a, b) => a + b, 0);
const md = (day: string) => `${Number(day.slice(5, 7))}/${Number(day.slice(8))}`;
const daysFrom = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
/** 每日统计（2026-12-14；2026-12-24 换新口径）：来访、游玩、打完局数、留存。只有汇总数字，没有个人信息 */
function DailyStats({ adminKey }: { adminKey: string }) {
  const [data, setData] = useState<{ days: Day[]; saved: boolean; today: string } | null>(null);
  const [range, setRange] = useState<7 | 30>(7);
  useEffect(() => {
    const load = () => fetch("/api/stats?key=" + encodeURIComponent(adminKey), { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setData(d))
      .catch(() => {});
    void load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [adminKey]);
  if (!data) return null;
  const days = data.days.slice(-30);
  const today = days.find((d) => d.day === data.today);
  const shown = days.slice(-range);
  const max = Math.max(1, ...days.map((d) => d.devices));
  /** 新口径从哪天开始；那天是中途换的，数字不完整 */
  const since = data.days.find((d) => d.players !== undefined)?.day;
  // 大厅里每款游戏都列出来，没人打完的显示 0
  const games: Record<string, number> = Object.fromEntries(GAMES.map((g) => [g.title, 0]));
  for (const d of shown) for (const [g, n] of Object.entries(d.done ?? {})) games[g] = (games[g] ?? 0) + n;
  const ranked = Object.entries(games).sort((a, b) => b[1] - a[1]);
  const top = Math.max(1, ranked[0]?.[1] ?? 0);
  const bar = { height: 8, borderRadius: 4, background: "currentColor", opacity: 0.75 } as const;
  // 留存：只算那天已经整天过完的，免得今天还没过完就显得很低
  const kept = (key: "d1" | "d7", gap: number) => {
    const full = data.days.filter((d) => d.fresh && since && d.day > since && daysFrom(d.day, data.today) > gap).slice(-7);
    const base = full.reduce((a, d) => a + d.fresh!, 0);
    return base ? Math.round((full.reduce((a, d) => a + (d[key] ?? 0), 0) / base) * 100) + "%" : "—";
  };
  const back = (d: Day, key: "d1" | "d7", gap: number) =>
    !d.fresh || daysFrom(d.day, data.today) < gap ? "—" : `${Math.round(((d[key] ?? 0) / d.fresh) * 100)}%${daysFrom(d.day, data.today) === gap ? "*" : ""}`;
  const dash = (v?: number) => v ?? "—";
  return (
    <>
      <section className="status-card" data-testid="daily-stats">
        <h2>每日统计</h2>
        <div className="status-kpis">
          <div><b>{today?.devices ?? 0}</b><small>今天来访</small></div>
          <div><b>{today?.players ?? 0}</b><small>今天玩了</small></div>
          <div><b>{sum(today?.done)}</b><small>今天打完几局</small></div>
          <div><b>{kept("d1", 1)}</b><small>次日留存</small></div>
          <div><b>{kept("d7", 7)}</b><small>七日留存</small></div>
        </div>
        <p style={{ margin: "0 0 6px" }}><b>近 30 天来访设备</b></p>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "flex-end", gap: 2, height: 90 }} aria-label="近 30 天每天来访设备数">
          {days.map((d) => (
            <div key={d.day} title={`${d.day}：${d.devices} 台设备${d.players === undefined ? "（旧口径）" : ""}`} style={{ flex: 1, minWidth: 3, maxWidth: 16, height: `${Math.max(2, (d.devices / max) * 100)}%`, borderRadius: "3px 3px 0 0", ...(d.players === undefined ? { border: "1px solid currentColor", borderBottom: 0, boxSizing: "border-box", opacity: 0.45 } : { background: "currentColor", opacity: d === today ? 0.9 : 0.6 }) }} />
          ))}
        </div>
        {days.length > 0 && <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, opacity: 0.7, margin: "4px 0 12px" }}>
          <span>{md(days[0].day)}</span><span>空心是旧口径 · 最高 {max}</span><span>{md(days[days.length - 1].day)}</span>
        </div>}
        <p style={{ margin: "0 0 6px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <b>每天的数字</b>
          <span>
            {([7, 30] as const).map((r) => (
              <button key={r} type="button" onClick={() => setRange(r)} aria-pressed={range === r} style={{ marginLeft: 6, padding: "4px 10px", borderRadius: 8, fontWeight: range === r ? 700 : 400, opacity: range === r ? 1 : 0.6 }}>近 {r} 天</button>
            ))}
          </span>
        </p>
        <table className="status-table">
          <thead><tr><th>日期</th><th>来访</th><th>玩了</th><th>打完局</th><th>在线最高</th><th>牌桌最高</th></tr></thead>
          <tbody>{[...shown].reverse().map((d) => (
            <tr key={d.day}><td>{md(d.day)}{d.day === since ? "†" : ""}</td><td>{d.devices}</td><td>{dash(d.players)}</td><td>{d.done ? sum(d.done) : "—"}</td><td>{dash(d.peakSite)}</td><td>{dash(d.peakPlay)}</td></tr>
          ))}</tbody>
        </table>
        {today?.opened ? <p data-testid="load-loss" style={{ margin: "14px 0 0" }}><b>打开了网址却没加载出来</b>：今天 {Math.max(0, today.opened - (today.loaded ?? 0))} 台，占打开的 {Math.round((Math.max(0, today.opened - (today.loaded ?? 0)) / today.opened) * 100)}%</p> : null}
        <p style={{ margin: "14px 0 6px" }}><b>新来的人回来没有</b></p>
        <table className="status-table">
          <thead><tr><th>第一次来</th><th>新设备</th><th>次日回来</th><th>七日回来</th></tr></thead>
          <tbody>{[...shown].reverse().filter((d) => d.fresh !== undefined).map((d) => (
            <tr key={d.day}><td>{md(d.day)}{d.day === since ? "†" : ""}</td><td>{d.fresh}</td><td>{back(d, "d1", 1)}</td><td>{back(d, "d7", 7)}</td></tr>
          ))}</tbody>
        </table>
        <small>
          {since && `† ${md(since)} 当天中途换了统计方法，那天的数字不完整，也不算进上面的留存。`}
          带 * 的那天还没过完，还会涨。上面的留存是最近 7 个已经有结果的日子合起来算。
        </small>
      </section>
      <section className="status-card">
        <h2>各游戏打完的局数（近 {range} 天）</h2>
        {ranked.map(([g, n]) => (
          <div key={g} style={{ display: "grid", gridTemplateColumns: "9.2em 1fr 2.5em", alignItems: "center", gap: 8, margin: "4px 0" }}>
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{g}</span>
            <div style={{ ...bar, width: n ? `${Math.max(3, (n / top) * 100)}%` : 0 }} />
            <span style={{ textAlign: "right" }}>{n}</span>
          </div>
        ))}
        <small>其中只有一个真人（和电脑打，或单人玩法）的有 {shown.reduce((a, d) => a + (d.solo ?? 0), 0)} 局。打到一半散了的不算。</small>
      </section>
      <details className="status-card" data-testid="old-stats">
        <summary><b>旧口径（和以前比要看这里）</b></summary>
        <p style={{ fontSize: 13 }}>{since ? `${md(since)} 起换了新的统计方法，新旧数字不能直接比。` : ""}以前的两个数字照旧接着记，只能和它们自己的过去比。</p>
        <table className="status-table">
          <thead><tr><th>日期</th><th>开局房间</th><th>连接最高</th></tr></thead>
          <tbody>{[...shown].reverse().map((d) => <tr key={d.day}><td>{md(d.day)}</td><td>{sum(d.rooms)}</td><td>{d.peak}</td></tr>)}</tbody>
        </table>
        <p style={{ margin: "12px 0 6px" }}><b>各游戏开局房间（近 {range} 天）</b></p>
        {Object.entries(shown.reduce<Record<string, number>>((m, d) => { for (const [g, n] of Object.entries(d.rooms)) m[g] = (m[g] ?? 0) + n; return m; }, {})).sort((a, b) => b[1] - a[1]).map(([g, n]) => <p key={g}>{g}：{n}</p>)}
        <small>
          「开局房间」：同一个房间连打几局只算一个，一个人玩的不算。「连接最高」：每分钟看一次有多少条连接，一个人可能占两条，大厅页面也算。
          旧的来访设备会漏：同一个网络一分钟内超过 20 次的不记，页面开着过夜的也不记；网站当天更新过的，又会重复算。
          2026-12-24 以前有些游戏漏记了，补不回来；「绘画派对」是以前传情画意和纽约伪画家合在一起的旧数字。
        </small>
      </details>
      <section className="status-card">
        <h2>这些数字怎么算的</h2>
        <small style={{ marginTop: 0 }}>
          都按设备（浏览器）算：同一个人换手机会多算一台，几个人用同一台手机只算一台。切到微信后台断了线的，不算实时在线，但今天来过、玩过仍然算。
          连网址都没连上的，任何统计都看不到。
          「玩了」是坐在已经开局、两分钟内有人动过的牌桌上。不连服务器的本机玩法数不到。
          长期只存每天的汇总数字，不存昵称、IP 或任何个人信息。
          {!data.saved && " 注意：服务器没配置永久保存，网站重启后数字会清零。"}
        </small>
      </section>
    </>
  );
}
