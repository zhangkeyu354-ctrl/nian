/**
 * Local contract harness, not registered in the site.
 * Only synthetic stock, roster events and lifecycle transitions are exercised.
 */
import { randomUUID } from "node:crypto";
import {
  decide,
  type CutLine,
  type Slot,
} from "../../../../packages/table-tools/src/roster.ts";
import {
  exchange,
  type Piece,
} from "../../../../packages/table-tools/src/swap.ts";
import {
  sample,
  type CutPolicy,
} from "../../../../packages/table-tools/src/sample.ts";
import type { TableRules, Position } from "../../src/private-table.ts";
type Held = { items: readonly Piece[] };
type Details = {
  stock: readonly Piece[];
  pool: readonly Piece[];
  roster: Slot[];
  cutoff: CutLine;
  spent: boolean;
  sampleDone: boolean;
  returnsAllowed: boolean;
  returned: boolean;
  cost: number;
  winners: number[];
  revision: number;
};
type Lab = Position<Held> & { internal: Details };
const stockPiece = (family: string): Piece => ({ family, id: randomUUID() });
const id = (i: number) => "slot-" + i;
const trustedProfiles: Record<string, CutPolicy> = {
  first: {
    minSeats: 2,
    maxSeats: 3,
    stage: "beforeAssignment",
    numerator: 1,
    denominator: 4,
    keep: ["设备"],
  },
  later: {
    minSeats: 2,
    maxSeats: 3,
    stage: "afterAssignment",
    numerator: 1,
    denominator: 2,
    keep: ["设备"],
  },
};
const asRecord = (raw: unknown): Record<string, unknown> => {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw Error("请求无效");
  return raw as Record<string, unknown>;
};
export function roomLab(): TableRules<Held> {
  return {
    deal(n, options) {
      const o = asRecord(options);
      if (
        n < 2 ||
        n > 6 ||
        !Number.isInteger(n) ||
        !["normal", "first", "later"].includes(String(o.sample)) ||
        typeof o.sample !== "string" ||
        typeof o.returnsAllowed !== "boolean" ||
        typeof o.cutoff !== "number" ||
        typeof o.after !== "number" ||
        typeof o.cost !== "number" ||
        ![0, 2, 3].includes(o.cost)
      )
        throw Error("联调配置无效");
      const cutoff = { remaining: o.cutoff, afterReturn: o.after };
      const roster = Array.from({ length: n }, (_, i): Slot => ({
        id: id(i),
        state: "active",
        returns: 0,
      }));
      decide(roster, cutoff);
      // Only a profile key is supplied by the client. Settings and RNG live on the server.
      const policy = o.sample === "normal" ? null : trustedProfiles[o.sample];
      const base = Array.from({ length: 24 }, (_, i) =>
        stockPiece(i < 2 ? "设备" : "耗材"),
      );
      const pre = sample(base, n, "beforeAssignment", policy, false);
      const pool = pre.stock.slice(-3);
      const post = sample(
        pre.stock.slice(0, -3),
        n,
        "afterAssignment",
        policy,
        pre.applied,
      );
      const internal: Details = {
        stock: post.stock,
        pool,
        roster,
        cutoff,
        spent: false,
        sampleDone: post.applied,
        returnsAllowed: o.returnsAllowed,
        returned: false,
        cost: o.cost,
        winners: [],
        revision: 0,
      };
      return {
        privateZones: Array.from({ length: n }, () => ({
          items: ["红", "蓝", "黄", "红"].map(stockPiece),
        })),
        turn: 0,
        ranking: null,
        internal,
      };
    },
    publicInfo(scope) {
      const d = (scope as Lab).internal;
      return {
        pool: d.pool,
        remaining: d.stock.length,
        cost: d.cost,
        spent: d.spent,
        restored: d.returned,
        canReturn: d.returnsAllowed && !d.returned,
        sampleDone: d.sampleDone,
        cutoff: d.cutoff,
        retired: d.roster.flatMap((s, i) => (s.state === "retired" ? [i] : [])),
        winners: d.winners,
      };
    },
    apply(scope, seat, input) {
      const s = structuredClone(scope) as Lab,
        d = s.internal,
        act = asRecord(input);
      if (s.turn !== seat || s.ranking || d.roster[seat]?.state !== "active")
        throw Error("尚未轮到该席");
      if (act.op === "trade") {
        if (
          !d.cost ||
          d.spent ||
          !Array.isArray(act.payment) ||
          typeof act.target !== "string"
        )
          throw Error("当前不可交换");
        const result = exchange(
          {
            version: d.revision,
            owner: id(seat),
            tray: s.privateZones[seat].items,
            pool: d.pool,
          },
          id(seat),
          { payCount: d.cost },
          { revision: d.revision, ids: act.payment },
          act.target,
        );
        d.pool = result.pool;
        s.privateZones[seat] = { items: result.tray };
        d.spent = true;
        d.revision++;
        return s;
      }
      if (act.op === "retire") {
        d.roster[seat] = { ...d.roster[seat], state: "retired" };
      } else if (act.op === "restore") {
        const j = act.slot;
        if (
          !d.returnsAllowed ||
          d.returned ||
          typeof j !== "number" ||
          !Number.isInteger(j) ||
          d.roster[j]?.state !== "retired"
        )
          throw Error("复归目标无效");
        d.roster[j] = {
          id: id(j),
          state: "active",
          returns: d.roster[j].returns + 1,
        };
        d.returned = true;
      } else throw Error("联调动作无效");
      const decision = decide(d.roster, d.cutoff);
      d.spent = false;
      d.revision++;
      if (decision.done) {
        d.winners = d.roster.flatMap((o, i) =>
          decision.ids.includes(o.id) ? [i] : [],
        );
        s.ranking = d.winners.concat(
          d.roster.flatMap((_, i) => (d.winners.includes(i) ? [] : [i])),
        );
        s.turn = null;
      } else {
        const n = d.roster.length;
        s.turn = Array.from({ length: n }, (_, i) => (seat + i + 1) % n).find(
          (i) => d.roster[i].state === "active",
        )!;
        if (s.turn === undefined) throw Error("没有可轮值席位");
      }
      return s;
    },
  };
}
