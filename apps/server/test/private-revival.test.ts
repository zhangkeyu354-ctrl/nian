import { expect, test } from "vitest";
import { PrivateTable, type TableData } from "../src/private-table.ts";
import { selectedEditionRules } from "../../../packages/threshold/src/engine.ts";

const cases = [
  ["zombieCompanion", 2, false],
  ["apocalypse", 6, false],
  ["apocalypseParty", 9, false],
  ["fourth", 5, false],
  ["fourthParty", 5, true],
] as const;

for (const party of [false, true])
  for (const [edition, n, short] of cases)
    test(
      edition +
        " " +
        (party ? "party" : "ordinary") +
        ": no virtual credentials, no stock or protection-mix disclosure, and only live host may start",
      () => {
        const rules = selectedEditionRules();
        type Hand = ReturnType<typeof rules.deal>["privateZones"][number];
        let save: TableData<Hand> | undefined;
        const make = (d?: TableData<Hand>) =>
          new PrivateTable(
            "RZV2",
            party,
            { min: 2, max: 10 },
            rules,
            (x) => {
              save = x;
            },
            d,
          );
        const t = make();
        const seats = Array.from({ length: n }, (_, i) =>
          t.claim("玩家" + (i + 1)),
        );
        const [a, b] = seats;
        const leave = seats.map((x) => t.connect(x.token));
        if (party) t.syncPartyHost(b.playerId);
        else
          t.dispatch(a.token, t.version, {
            type: "TRANSFER",
            playerId: b.playerId,
          });
        const start = (token: string, options = { edition, short }) =>
          t.dispatch(token, t.version, { type: "START", options });
        const v = t.version;
        expect(() => start(a.token)).toThrow();
        if (edition === "fourth")
          expect(() => start(b.token, { edition, short: true })).toThrow();
        leave[0]();
        expect(() => start(b.token)).toThrow();
        expect(t.version).toBe(v);
        expect(t.view().phase).toBe("waiting");
        t.connect(a.token);
        start(b.token);
        expect(t.size).toBe(n);
        expect(t.view().privateZone).toBeNull();
        expect(t.view().seats).toHaveLength(n);
        expect(t.view().info).toMatchObject({
          edition,
          short,
          counts: Array(n).fill(8),
        });
        expect(JSON.stringify(t.view())).not.toMatch(
          /"(pile|sidelined|observed|privateZones|token|cards|protections|stock)":/,
        );
        const restored = make(save);
        seats.forEach(({ token }) => restored.connect(token));
        for (const [i, { token }] of seats.entries()) {
          expect(restored.view(token).me).toBe(i);
          expect(restored.view(token)).toEqual(t.view(token));
          expect(restored.view(token).info).toEqual(restored.view().info);
          expect(restored.view(token).privateZone?.cards).toHaveLength(8);
          expect(
            JSON.stringify(restored.view(token)).match(/"cards":/g),
          ).toHaveLength(1);
        }
        expect(() =>
          restored.dispatch("", restored.version, {
            type: "ACT",
            input: { op: "draw" },
          }),
        ).toThrow();
        expect(() =>
          restored.dispatch(a.token, v, { type: "ACT", input: { op: "draw" } }),
        ).toThrow();
      },
    );
