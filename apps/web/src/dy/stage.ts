import { kindOf, nameOf, PARROT } from "../../../../packages/collect/src/data.ts";
import type { Beat, Proof, View } from "../../../../packages/collect/src/engine.ts";
import { BEAT } from "../../../../packages/collect/src/pace.ts";
import { WAY } from "./bits.tsx";
import type { Cue } from "./sfx.ts";

/** 桌上此刻的样子。演出就是从一个样子换到下一个样子，牌自己从旧位置飞到新位置。 */
export interface Look { rows: number[][]; held: number | null; decks: number[]; pool: number; halves: number[]; full: number | null }
export interface Frame {
  look: Look; ms: number; cue?: Cue; /** 哪种动物叫一声 */ call?: number; /** 这是谁在做 */ who?: number;
  /** 新露面的牌从哪里来，看不见了的牌到哪里去：deck-0、deck-1、held */ from?: string; to?: string;
  /** 正要被动的牌 */ grab?: number[]; /** 正在使本事的牌 */ actor?: number;
  /** 凑成的那几张亮起来 */ shine?: { seat: number; proofs: Proof[] };
  note?: { seat: number; text: string }; banner?: { text: string; kind?: number; tone?: "good" | "bad"; crown?: "half" | "full" };
  /** 半冠、整冠飞过去 */ prize?: { seat: number; full: boolean };
  /** 只飞牌背 */ blind?: { from: string; to: string; n: number }[];
}
export const lookOf = (v: View): Look => ({ rows: v.rows, held: v.held, decks: v.decks, pool: v.pool, halves: v.halves, full: v.full });

/** 把一件事拆成几个画面，几个画面的时间加起来正好是 BEAT 里那么久 */
export function framesOf(b: Beat, a: Look, name: (i: number) => string, played: number | null, me = -1): Frame[] {
  const out: Frame[] = [], put = (f: Omit<Frame, "look">, look: Partial<Look>) => { a = { ...a, ...look }; out.push({ ...("seat" in b ? { who: b.seat } : {}), ...f, look: a }); };
  const row = (r: number, cards: number[]) => a.rows.map((x, i) => i === r ? cards : x), deck = (d: number, n: number) => a.decks.map((x, i) => i === d ? Math.max(0, x + n) : x), actor = played ?? undefined;
  switch (b.t) {
    case "deal": put({ ms: BEAT.deal, who: b.first, cue: "shuffle", to: "deck-0", banner: { text: `第 ${b.round} 轮，${name(b.first)}先来` } }, { rows: a.rows.map(() => []), held: null, decks: [32, 32] }); break;
    case "turn": put({ ms: BEAT.turn }, {}); break;
    case "draw": put({ ms: BEAT.draw, cue: "flip", from: "deck-" + b.deck }, { held: b.card, decks: deck(b.deck, -1) }); break;
    case "back": put({ ms: BEAT.back, cue: "slide", to: "deck-" + b.deck, note: { seat: b.seat, text: "放回去了" } }, { held: null, decks: deck(b.deck, 1) }); break;
    case "place": put({ ms: BEAT.place, cue: "land", call: kindOf(b.card), from: "held" }, { held: null, rows: row(b.seat, b.side === "l" ? [b.card, ...a.rows[b.seat]] : [...a.rows[b.seat], b.card]) }); break;
    case "bite":
      put({ ms: 380, cue: "tap", grab: [b.card], actor }, {});
      put({ ms: BEAT.bite - 380, cue: "bite", actor, to: "deck-" + b.deck, note: { seat: b.seat, text: `${b.own ? "拿掉" : "叼走"}了${nameOf(kindOf(b.card))}` } }, { rows: row(b.row, a.rows[b.row].filter(c => c !== b.card)), decks: deck(b.deck, 1) }); break;
    case "shift": {
      /* 自己挪的已经在手里预览过了，不再退回去演一遍 */ if (b.seat !== me) put({ ms: 340, cue: "tap", grab: [b.card], actor }, {}); const r = a.rows[b.row].filter(c => c !== b.card); r.splice(b.to, 0, b.card);
      put({ ms: BEAT.shift - (b.seat !== me ? 340 : 0), cue: "slide", grab: [b.card], actor, note: { seat: b.seat, text: "挪了一张" } }, { rows: row(b.row, r) }); break;
    }
    case "swap": put({ ms: 340, cue: "tap", grab: [b.card, b.monkey] }, {}); put({ ms: BEAT.swap - 340, cue: "swap", grab: [b.card, b.monkey], note: { seat: b.seat, text: `用猴子换走${nameOf(kindOf(b.card))}` } }, { rows: a.rows.map(r => r.map(c => c === b.card ? b.monkey : c === b.monkey ? b.card : c)) }); break;
    case "guess":
      put({ ms: 700, cue: "say", call: PARROT, actor, banner: { text: `我猜是${nameOf(b.kind)}`, kind: b.kind } }, {});
      put({ ms: BEAT.guess - 700, cue: b.hit ? "good" : "bad", from: "deck-" + b.deck, banner: { text: b.hit ? "猜中了，再打一张" : `没猜中，是${nameOf(kindOf(b.card))}`, kind: kindOf(b.card), tone: b.hit ? "good" : "bad" } }, { held: b.card, decks: deck(b.deck, -1) }); break;
    case "trade": put({ ms: 420, cue: "tap", grab: [b.card], actor }, {}); put({ ms: BEAT.trade - 420, cue: "swap", actor, from: "deck-" + b.deck, to: "deck-" + b.deck, note: { seat: b.seat, text: `翻出${nameOf(kindOf(b.fresh))}` } }, { rows: row(b.row, a.rows[b.row].map(c => c === b.card ? b.fresh : c)) }); break;
    case "pair": put({ ms: 560, cue: "bad", grab: b.cards, note: { seat: b.row, text: "两只变色龙碰头了" } }, {}); put({ ms: BEAT.pair - 560, cue: "slide", to: "deck-" + b.deck }, { rows: row(b.row, a.rows[b.row].filter(c => !b.cards.includes(c))), decks: deck(b.deck, 2) }); break;
    case "again": put({ ms: BEAT.again, cue: "good", actor, note: { seat: b.seat, text: "再来一回合" } }, {}); break;
    case "skip": put({ ms: BEAT.skip }, {}); break;
    case "refill": put({ ms: BEAT.refill, cue: "shuffle", blind: [{ from: "deck-" + (1 - b.to), to: "deck-" + b.to, n: 4 }] }, { decks: a.decks.map((x, i) => i === b.to ? x + b.n : x - b.n) }); break;
    case "crown": {
      const shine = { seat: b.seat, proofs: b.proofs };
      put({ ms: 1500, cue: "crown", shine, banner: { text: `${name(b.seat)}凑成${b.proofs.map(p => WAY[p.way]).join("、")}`, crown: b.full ? "full" : "half" } }, {});
      put({ ms: BEAT.crown - 1500, cue: "keep", shine, prize: { seat: b.seat, full: b.full } }, b.full ? { full: b.seat } : { pool: a.pool - 1, halves: a.halves.map((h, i) => i === b.seat ? h + 1 : h) }); break;
    }
    case "tie": put({ ms: BEAT.tie, cue: "bad", banner: { text: "牌翻完了，这一轮没人赢" } }, {}); break;
    case "win": put({ ms: BEAT.win, cue: "win" }, {}); break;
  }
  return out;
}
/** 从 shown 看到的样子演到 next。落下太多件事（刚回来、切到后台）就直接跳过去。 */
export function script(shown: { look: Look; seq: number }, next: View, name: (i: number) => string, me = -1): Frame[] {
  const fresh = next.log.filter(x => x.seq > shown.seq); if (!fresh.length || fresh.length !== next.seq - shown.seq || fresh.length > 8) return [];
  let a = shown.look; const out: Frame[] = [];
  for (const { b, seq } of fresh) { const f = framesOf(b, a, name, actorOf(next, seq), me); if (f.length) a = f[f.length - 1].look; out.push(...f); } return out;
}
/** 这件事是哪张牌的本事：往前找最近打出的那一张 */
function actorOf(v: View, seq: number) { for (let i = v.log.length - 1; i >= 0; i--) { const x = v.log[i]; if (x.seq < seq && x.b.t === "place") return x.b.card; if (x.seq < seq && (x.b.t === "turn" || x.b.t === "deal")) return null; } return null; }
