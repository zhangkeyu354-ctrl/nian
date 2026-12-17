import { expect, it } from "vitest";
import { PrivateTable, type TableRules } from "../src/private-table.ts";
const fixture: TableRules<null> = {
  deal(n) {
    return { privateZones: Array(n).fill(null), turn: 0, ranking: null };
  },
  apply() {
    throw Error("not used");
  },
};
it.each([false, true])(
  "start gate is driven by connected human seats and configured minimum (party=%s)",
  (party) => {
    const r = new PrivateTable(
      "RMT7",
      party,
      { min: 3, max: 4 },
      fixture,
      () => {},
    );
    const h = r.claim("甲"),
      guest = r.claim("乙");
    const a = r.connect(h.token),
      b = r.connect(h.token);
    const start = () => r.dispatch(h.token, r.version, { type: "START" });
    const gate = () => r.view(h.token).startGate;
    expect(gate()).toMatchObject({
      minimum: 3,
      online: 1,
      absent: 1,
      ready: false,
    });
    expect(start).toThrow();
    a();
    const u = r.connect(guest.token);
    expect(gate()).toMatchObject({
      minimum: 3,
      online: 2,
      absent: 0,
      ready: false,
    });
    expect(start).toThrow();
    const c = r.claim("丙");
    r.connect(c.token);
    expect(gate()).toMatchObject({
      minimum: 3,
      online: 3,
      absent: 0,
      ready: true,
    });
    expect(r.view().startGate?.ready).toBe(false);
    expect(r.view(guest.token).startGate?.ready).toBe(false);
    expect(() =>
      r.dispatch(guest.token, r.version, { type: "START" }),
    ).toThrow();
    const d = r.claim("丁");
    expect(gate()).toMatchObject({
      minimum: 3,
      online: 3,
      absent: 1,
      ready: false,
    });
    expect(start).toThrow();
    r.connect(d.token);
    u();
    expect(gate()?.ready).toBe(false);
    r.connect(guest.token);
    b();
    expect(gate()?.ready).toBe(false);
    expect(start).toThrow();
    r.connect(h.token);
    expect(gate()?.ready).toBe(true);
    start();
    expect(gate()).toBeNull();
  },
);
