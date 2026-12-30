import { LAND, RES } from "../../../../packages/catan/src/board.ts";
import type { Dev, News, View } from "../../../../packages/catan/src/engine.ts";
export const short = (n: string) => n.replace(/^电脑·/, "");
export const DEV: Record<Dev, { name: string; text: string; use: string }> = {
  knight: { name: "骑士", text: "把强盗赶到别的地上，再从旁边的一家偷一张资源。最先出满 3 个骑士的人得 2 分。", use: "派出骑士" },
  roads: { name: "修路队", text: "免费铺 2 段路。", use: "免费铺路" },
  plenty: { name: "丰收年", text: "从银行任意拿 2 张资源。", use: "拿这两张" },
  mono: { name: "垄断", text: "说一种资源，所有人手里的这种都归你。", use: "全部收走" },
  vp: { name: "名胜", text: "直接算 1 分，别人看不到。凑够分数时自动亮出来。", use: "" },
};
export const pack = (a: readonly number[]) => a.flatMap((n, r) => n ? [`${n} ${RES[r]}`] : []).join("、");
/** 一条动静说成一句话 */
export function line(q: News, v: View, who: (i: number) => string): string {
  const w = who(q.by);
  switch (q.k) {
    case "open": return v.opts.random ? `${w}先摆` : "新手固定图"; case "place": return "每人两座村庄、两段路已经摆好"; case "turn": return q.pair ? `${w}可以顺便建造` : `轮到${w}`; case "roll": return `${w}掷出 ${q.d[0] + q.d[1]}`;
    case "gain": { const by = new Map<number, number[]>(); for (const x of q.list) { const a = by.get(x.p) ?? [0, 0, 0, 0, 0]; a[x.r] += x.n; by.set(x.p, a); } const s = [...by].map(([p, a]) => `${who(p)}得 ${pack(a)}`).join("；"); return (s || "这次没人有收获") + (q.short?.length ? `。${q.short.map(r => RES[r]).join("、")}不够分` : ""); }
    case "road": return `${w}铺了一段路`; case "settle": return `${w}盖了一座村庄`; case "city": return `${w}把村庄升成了城市`; case "buy": return q.card ? `你买到「${DEV[q.card].name}」` : `${w}买了一张发展牌`;
    case "dev": return q.card === "plenty" ? `${w}用「丰收年」拿了${q.r!.map(r => RES[r]).join("和")}` : q.card === "mono" ? `${w}用「垄断」收走 ${q.take!.reduce((a, b) => a + b, 0)} 张${RES[q.r![0]]}` : `${w}用了「${DEV[q.card].name}」`;
    case "discard": return `${w}弃掉 ${pack(q.cs)}`; case "robber": return `${w}把强盗放到${LAND[v.board.hexes[q.h].t]}${v.board.hexes[q.h].n || ""}`; case "steal": return `${w}偷了${who(q.to)} 1 张${q.r === undefined ? "资源" : RES[q.r]}`;
    case "bank": return `${w}用 ${pack(q.give)}换到 ${pack(q.get)}`; case "trade": return `${w}拿 ${pack(q.give)}，和${who(q.to)}换到 ${pack(q.get)}`; case "offer": return `${w}想用 ${pack(q.give)}换 ${pack(q.want)}`;
    case "longest": return q.n ? `${w}有了最长的路，${q.n} 段` : "最长的路断了，暂时没人算"; case "army": return `${w}的骑士最多，有 ${q.n} 个`; case "win": return `${w}赢了`;
  }
}
