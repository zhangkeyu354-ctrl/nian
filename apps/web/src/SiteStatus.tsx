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
          <section className={`status-big ${active ? "busy" : "idle"}`}>
            <b>{active}</b>
            <span>
              {active
                ? "人正在玩（不会自动更新，等他们玩完）"
                : "现在没人在玩（有新版本会在 10 分钟内自动更新）"}
            </span>
          </section>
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
                {people !== null ? `房间里共 ${people} 人（同一个人同时在房间、语音和游戏里只算 1 次），其中 ${active} 人所在的房间 30 分钟内有人操作过，算「正在玩」。` : ""}
                共 {online} 个页面连着服务器。挂着不动的页面不会挡住自动更新。一个人开两个页面会算 2 个。网站更新重启后，分钟数从重启时开始算。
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
            <p>图片加载：{h.assetCdn?.ok ? "GitHub Pages（省流量）" : "网站自己提供"}</p>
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


type Day = { day: string; devices: number; peak: number; rooms: Record<string, number> };
/** 每日统计（2026-12-14）：近 30 天每天来了多少台设备、开了多少局、各游戏局数。只有汇总数字，没有个人信息 */
function DailyStats({ adminKey }: { adminKey: string }) {
  const [data, setData] = useState<{ days: Day[]; saved: boolean } | null>(null);
  const [range, setRange] = useState<7 | 30>(7);
  useEffect(() => {
    fetch("/api/stats?key=" + encodeURIComponent(adminKey), { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setData(d))
      .catch(() => {});
  }, [adminKey]);
  if (!data) return null;
  const days = data.days.slice(-30);
  const today = days[days.length - 1];
  const yesterday = days[days.length - 2];
  const shown = days.slice(-range);
  const max = Math.max(1, ...days.map((d) => d.devices));
  const total = (d?: Day) => (d ? Object.values(d.rooms).reduce((a, b) => a + b, 0) : 0);
  // 大厅里每款游戏都列出来，没人开的显示 0
  const games: Record<string, number> = Object.fromEntries(GAMES.map((g) => [g.title, 0]));
  for (const d of shown) for (const [g, n] of Object.entries(d.rooms)) games[g] = (games[g] ?? 0) + n;
  const ranked = Object.entries(games).sort((a, b) => b[1] - a[1]);
  const top = Math.max(1, ranked[0]?.[1] ?? 0);
  const bar = { height: 8, borderRadius: 4, background: "currentColor", opacity: 0.75 } as const;
  return (
    <section className="status-card">
      <h2>每日统计</h2>
      {days.length === 0 ? (
        <p>从这次更新开始统计，明天就能看到第一天的数字。</p>
      ) : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, textAlign: "center", margin: "6px 0 12px" }}>
            <div><b style={{ fontSize: 26 }}>{today?.devices ?? 0}</b><br /><small>今天来访设备</small></div>
            <div><b style={{ fontSize: 26 }}>{total(today)}</b><br /><small>今天开局</small></div>
            <div><b style={{ fontSize: 26 }}>{today?.peak ?? 0}</b><br /><small>同时在线最高</small></div>
          </div>
          {yesterday && <p style={{ margin: "0 0 10px" }}>昨天：{yesterday.devices} 台设备 · {total(yesterday)} 局 · 最高 {yesterday.peak} 人同时在线</p>}
          <p style={{ margin: "0 0 6px" }}><b>近 30 天来访设备</b></p>
          <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "flex-end", gap: 2, height: 90 }} aria-label="近 30 天每天来访设备数">
            {days.map((d) => (
              <div key={d.day} title={`${d.day}：${d.devices} 台设备，${total(d)} 局`} style={{ flex: 1, minWidth: 3, maxWidth: 16, height: `${Math.max(2, (d.devices / max) * 100)}%`, borderRadius: "3px 3px 0 0", background: "currentColor", opacity: d === today ? 0.9 : 0.45 }} />
            ))}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, opacity: 0.7, margin: "4px 0 12px" }}>
            <span>{days[0].day.slice(5)}</span><span>最高 {max}</span><span>{today?.day.slice(5)}</span>
          </div>
          <p style={{ margin: "0 0 6px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <b>各游戏开局数</b>
            <span>
              {([7, 30] as const).map((r) => (
                <button key={r} type="button" onClick={() => setRange(r)} style={{ marginLeft: 6, padding: "4px 10px", borderRadius: 8, fontWeight: range === r ? 700 : 400, opacity: range === r ? 1 : 0.6 }}>近 {r} 天</button>
              ))}
            </span>
          </p>
          {ranked.map(([g, n]) => (
            <div key={g} style={{ display: "grid", gridTemplateColumns: "9.2em 1fr 2.5em", alignItems: "center", gap: 8, margin: "4px 0" }}>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{g}</span>
              <div style={{ ...bar, width: n ? `${Math.max(3, (n / top) * 100)}%` : 0 }} />
              <span style={{ textAlign: "right" }}>{n}</span>
            </div>
          ))}
        </>
      )}
      <small>
        只存每天的汇总数字，不存昵称、IP 或任何个人信息。「来访设备」按浏览器算，同一个人换手机或清空浏览器数据会多算一台；「开局」是至少 2 人在场并有操作的房间，一个人玩的不算。
        2026-12-24 这次更新前，有些游戏漏记了，之前的数字补不回来；「绘画派对」是以前传情画意和纽约伪画家合在一起的旧数字，现在两款分开记。
        {!data.saved && " 注意：服务器没配置永久保存，网站重启后数字会清零。"}
      </small>
    </section>
  );
}
