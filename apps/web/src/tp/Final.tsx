/** 全场结算：MVP 裱起来，坑货也有份；每一本都能翻看、存成长图。 */
import { useEffect, useState, type CSSProperties } from "react";
import type { GameView } from "../../../../packages/drawing-party/src/index.ts";
import { toast } from "../feel/index.ts";
import { Content, Cup, Drawer, Face, Mini, outcome, pageKind, Seal, seat, who } from "./parts.tsx";
import { albumImage } from "./save.ts";
import { cue } from "./sfx.ts";
import type { Page, Room } from "./tp-net.ts";

const PAPERS = Array.from({ length: 26 }, (_, i) => ({ left: (i * 37 + 9) % 100 + "%", "--d": (i % 9) * 0.22 + "s", "--t": 3.2 + (i % 5) * 0.5 + "s", "--c": ["#ffd34f", "#ed5368", "#25a78c", "#7fa6ff", "#fff6dd"][i % 5] }) as CSSProperties);
export function Final({ room, v, host, me, party }: { room: Room; v: GameView; host: boolean; me: number; party: boolean }) {
  const t = v.awardTotals, [open, setOpen] = useState<number | null>(null), n = v.players.length;
  useEffect(() => { const x = setTimeout(() => cue("win"), 350); return () => clearTimeout(x); }, []);
  /** 这个人拿票最多的那一页，票一样多时先挑画 */
  const best = (id: string, k: "mvp" | "dud") => { let top: { e: Page; n: number } | null = null; v.albums!.forEach((a, c) => { const e = a.entries.find((x) => x.author === id); if (!e) return; const q = (v.awardResults?.find((r) => r.chain === c)?.[k][id] ?? 0) + (e.kind === "drawing" && !e.missing ? 0.5 : 0); if (!top || q > top.n) top = { e, n: q }; }); return top as { e: Page; n: number } | null; };
  const hero = (k: "mvp" | "dud") => (t?.[k === "mvp" ? "mvpWinners" : "dudWinners"] ?? []).map((id) => { const b = best(id, k), i = who(v.players, id); return (
    <figure key={k + id} className={"tp-frame " + k} style={seat(i)}><span className="tp-canvas">{b && <Mini e={b.e} art={room.arts[b.e.drawingId ?? ""]} />}</span><Cup kind={k} /><figcaption><Face i={i} /><b>{i === me ? "我" : v.players[i]?.name}</b><span>{k === "mvp" ? "全场 MVP" : "全场坑货"}，{t![k][id]} 票</span></figcaption></figure>); });
  const hit = v.verdictResults?.filter((r) => r.outcome === "success").length ?? 0, mvps = hero("mvp"), duds = hero("dud");
  return (
    <>
      <div className="tp-confetti" aria-hidden="true">{PAPERS.map((x, i) => <i key={i} style={x} />)}</div>
      <div className="tp-main tp-ending">
        <div className="tp-say"><h1>{hit === n ? "全都传到了" : hit ? `${n} 本传到了 ${hit} 本` : "一本都没传到"}</h1><p>{hit === n ? "你们是不是会读心" : "跑偏的才最好笑"}</p></div>
        {(mvps.length > 0 || duds.length > 0) ? <div className={"tp-heroes" + (mvps.length + duds.length > 2 ? " many" : "")}>{mvps}{duds}</div> : <p className="tp-muted">这局谁都没拿奖</p>}
        <ul className="tp-shelf">{v.albums!.map((a, c) => { const r = v.verdictResults?.find((x) => x.chain === c), txt = (e: Page) => (e.missing ? "空着" : e.text); return (
          <li key={c}><button type="button" style={seat(c)} onClick={() => { cue("open"); setOpen(c); }}><Face i={c} /><span><small>{a.owner.name}的传话本</small><b>{txt(a.entries[0])}</b><b className="to">{txt(a.entries.at(-1)!)}</b></span><Seal kind={r?.outcome} small /></button></li>); })}</ul>
      </div>
      <div className="tp-dock">{party ? <p className="tp-muted">看完就回派对房，喜欢的本子先点开存图</p> : host ? <button type="button" className="tp-go" disabled={room.pending || !room.online} onClick={() => { cue("submit"); void room.act({ type: "RESTART" }); }}>再来一局</button> : <p className="tp-muted">等房主开下一局，点开本子可以存图</p>}</div>
      {open !== null && <Book room={room} v={v} c={open} onClose={() => setOpen(null)} />}
    </>
  );
}
function Book({ room, v, c, onClose }: { room: Room; v: GameView; c: number; onClose: () => void }) {
  const a = v.albums![c], r = v.verdictResults?.find((x) => x.chain === c), [img, setImg] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => () => { if (img) URL.revokeObjectURL(img); }, [img]);
  const missing = a.entries.some((e) => e.kind === "drawing" && !e.missing && !room.arts[e.drawingId ?? ""] && !e.drawing);
  const save = async () => { setBusy(true); try { setImg(await albumImage(a, v.players, room.arts, r && outcome(r.outcome))); cue("good"); } catch (e) { toast((e as Error).message); } setBusy(false); };
  return (
    <Drawer title={a.owner.name + "的传话本"} wide onClose={onClose}>
      {img ? <div className="tp-saved"><p>长按图片保存，电脑上点按钮下载。</p><img src={img} alt={a.owner.name + "的传话本长图"} /><div className="tp-flip-row"><button type="button" className="tp-second" onClick={() => setImg("")}>返回</button><a className="tp-go" href={img} download={a.owner.name + "的传话本.jpg"}>下载图片</a></div></div>
        : <><button type="button" className="tp-go wide" disabled={busy || missing} onClick={() => void save()}>{missing ? "画还在路上" : busy ? "正在拼图" : "把这一本存成长图"}</button>
          <ol className="tp-scroll">{a.entries.map((e, k) => { const i = who(v.players, e.author); return <li key={k} style={seat(i)}><span className="tp-by"><Face i={i} /><b>{v.players[i]?.name}</b><span>{pageKind(k)}</span></span><div className={"tp-sheet " + e.kind}><Content e={e} art={room.arts[e.drawingId ?? ""]} /></div></li>; })}</ol></>}
    </Drawer>
  );
}
