import { radarSeats, type Ev, type View } from "../../../../packages/bomb-busters/src/engine.ts";
export type RadarSignal = { seq: number; by: number; value: number; yes: boolean[] };
export type PostSignal = { seq: number; by: number; id: number; spoken: boolean };
/** Only public server events; neither card values nor the animation's timing infer a signal. */
export function publicSignals(v: Pick<View, "events" | "players" | "stands">) {
  let radar: RadarSignal | null = null, previous: Ev | undefined;
  const post = new Map<number, PostSignal>();
  for (const e of v.events) {
    // Failure is not a cut. Nonempty cut is emitted only when wires are actually revealed/removed.
    if (e.t === "deal" || e.t === "cut" && Array.isArray(e.wires) && e.wires.length) {
      radar = null; post.clear();
    }
    if (e.t === "radar" && typeof e.v === "number") radar = { seq: e.n, by: e.p, value: e.v, yes: radarSeats(e, v.players) };
    if (e.t === "hint" && e.why === "gear" && previous?.t === "use" && previous.id === "4" && previous.p === e.p && previous.n === e.n - 1 && typeof e.id === "number")
      post.set(e.id, { seq: e.n, by: e.p, id: e.id, spoken: !!e.said });
    previous = e;
  }
  return { radar, post: [...post.values()] };
}
