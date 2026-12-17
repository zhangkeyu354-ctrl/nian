import { expect, test } from "vitest";
import { PrivateTable, type TableData } from "../src/private-table.ts";
import { selectedEditionRules } from "../../../packages/threshold/src/engine.ts";
const rules = selectedEditionRules();
type H = ReturnType<typeof rules.deal>["privateZones"][number];
for (const party of [false, true])
  for (const edition of ["partyCall", "partyBend"]) {
    test.each([2, 3, 4, 7, 8, 10])(
      edition +
        (party ? " party" : " ordinary") +
        " / %i host-only deal and seat recovery",
      (n) => {
        let saved: TableData<H> | undefined;
        const fresh = (data?: TableData<H>) =>
          new PrivateTable(
            "LCL2",
            party,
            { min: 2, max: 10 },
            rules,
            (x) => {
              saved = x;
            },
            data,
          );
        const table = fresh();
        const seats = Array.from({ length: n }, (_, i) =>
          table.claim("成员" + i),
        );
        const leave = seats.map((s) => table.connect(s.token));
        const [a, b] = seats;
        if (party) table.syncPartyHost(b.playerId);
        else
          table.dispatch(a.token, table.version, {
            type: "TRANSFER",
            playerId: b.playerId,
          });
        const before = table.version;
        const start = (id: string, options = {}) =>
          table.dispatch(id, table.version, {
            type: "START",
            options: { edition, starter: n - 1, ...options },
          });
        expect(() => start(a.token)).toThrow();
        expect(() => start("")).toThrow();
        leave[0]();
        expect(() => start(b.token)).toThrow();
        table.connect(a.token);
        expect(() => start(b.token, { copies: { targeted3: 10 } })).toThrow();
        expect(() => start(b.token, { short: true })).toThrow();
        expect(table.version).toBe(before);
        start(b.token);
        expect(() => start(b.token)).toThrow();
        expect(table.view().privateZone).toBeNull();
        const restored = fresh(JSON.parse(JSON.stringify(saved)));
        seats.forEach((s) => restored.connect(s.token));
        for (const [i, { token }] of seats.entries()) {
          const after = restored.view(token);
          expect(after.me).toBe(i);
          expect(after.privateZone?.cards).toHaveLength(4);
          expect(after.privateZone).toEqual(table.view(token).privateZone);
          expect(after.info).toEqual(table.view().info);
          expect(after.info).toMatchObject({
            edition,
            actionSeat: n - 1,
            short: false,
          });
          expect(JSON.stringify(after)).not.toMatch(
            /"(token|privateZones|internal|sidelined|pile|reclaimChoices)":/,
          );
        }
        expect(JSON.stringify(restored.view())).not.toMatch(
          /"(cards|token|pile|privateZone[s]|internal)":/,
        );
      },
    );
  }
