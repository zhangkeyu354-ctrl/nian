import { expect, test } from "vitest";
import { PrivateTable } from "../src/private-table.ts";
import { selectedEditionRules } from "../../../packages/threshold/src/engine.ts";

for (const party of [false, true]) {
  for (const edition of ["goodEvil", "nsfwRules"]) {
    test.each([2, 3, 4])(
      edition +
        (party ? " party" : " ordinary") +
        " / %i seats: only the active host can request a short deal",
      (n) => {
        const rules = selectedEditionRules();
        const table = new PrivateTable(
          "RSP2",
          party,
          { min: 2, max: 10 },
          rules,
          () => {},
        );
        const seats = Array.from({ length: n }, (_, i) =>
          table.claim("座位" + i),
        );
        const leave = seats.map(({ token }) => table.connect(token));
        const [a, b] = seats;
        if (party) table.syncPartyHost(b.playerId);
        else
          table.dispatch(a.token, table.version, {
            type: "TRANSFER",
            playerId: b.playerId,
          });
        const start = (token: string, short: boolean) =>
          table.dispatch(token, table.version, {
            type: "START",
            options: { edition, short, starter: n - 1 },
          });
        const version = table.version;
        expect(() => start(a.token, true)).toThrow(/开局条件不足/);
        expect(() => start("", true)).toThrow(/重新入座/);
        leave[0]();
        expect(() => start(b.token, true)).toThrow(/开局条件不足/);
        table.connect(a.token);
        if (n === 4) expect(() => start(b.token, true)).toThrow(/缩短/);
        expect(table.version).toBe(version);
        expect(table.phase).toBe("waiting");
        expect(table.view().info).toBeNull();
        start(b.token, n < 4);
        expect(() => start(b.token, true)).toThrow(/开局条件不足/);
        const publicView = table.view();
        expect(publicView.info).toMatchObject({
          edition,
          short: n < 4,
          counts: Array(n).fill(8),
        });
        expect(publicView.privateZone).toBeNull();
        for (const [i, { token }] of seats.entries()) {
          const view = table.view(token);
          expect(view.me).toBe(i);
          expect(view.privateZone?.cards).toHaveLength(8);
          expect(view.info).toEqual(publicView.info);
          const wire = JSON.stringify(view);
          expect(wire).not.toMatch(
            /"(pile|sidelined|internal|privateZones|token|duelOrder|firstGod|attackerGod)":/,
          );
          expect(wire.match(/"cards":/g)).toHaveLength(1);
        }
        expect(JSON.stringify(publicView)).not.toMatch(
          /"(cards|pile|sidelined|token|privateZones)":/,
        );
      },
    );
  }
}
