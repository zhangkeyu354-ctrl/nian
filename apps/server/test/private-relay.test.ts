import { expect, test } from "vitest";
import { PrivateTable, type TableData } from "../src/private-table.ts";
import { selectedEditionRules } from "../../../packages/threshold/src/engine.ts";

for (const party of [false, true])
  test(
    (party ? "party" : "ordinary") +
      ": offer remains private across restore; turn and replay checks are transactional",
    () => {
      const rules = selectedEditionRules();
      type H = ReturnType<typeof rules.deal>["privateZones"][number];
      let saved: TableData<H>;
      const make = (s?: TableData<H>) =>
        new PrivateTable(
          "TLR2",
          party,
          { min: 2, max: 10 },
          rules,
          (snap) => {
            saved = snap;
          },
          s,
        );
      let room = make();
      const tokens = [0, 1, 2].map((i) => room.claim("座" + i).token);
      const join = () => tokens.forEach((t) => room.connect(t));
      join();
      const start = { type: "START", options: { edition: "relay" } };
      expect(() => room.dispatch(tokens[1], room.version, start)).toThrow();
      expect(() =>
        room.dispatch(tokens[0], room.version, {
          ...start,
          options: { ...start.options, short: true },
        }),
      ).toThrow();
      room.dispatch(tokens[0], room.version, start);
      const hand = saved!.privateZones;
      hand[0].cards = ["sample", "recover"];
      hand[1].cards = ["mix", "scan", "splinter"];
      hand[2].cards = ["block"];
      room = make(saved!);
      join();
      const act = (
        i: number,
        op: string,
        opts: Record<string, unknown> = {},
        version = room.version,
      ) =>
        room.dispatch(tokens[i], version, {
          type: "ACT",
          input: { op, ...opts },
        });
      act(0, "play", { index: 0, target: 1 });
      act(1, "pass");
      act(2, "pass");
      const before = room.version;
      expect(() => act(2, "offer", { indices: [2, 0] })).toThrow();
      expect(() => act(1, "offer", { indices: [2, 2] })).toThrow();
      expect(room.version).toBe(before);
      act(1, "offer", { indices: [2, 0] });
      expect(() => act(1, "offer", { indices: [2, 0] }, before)).toThrow();
      const old = room;
      room = make(JSON.parse(JSON.stringify(saved!)));
      join();
      for (const t of [...tokens, undefined]) {
        const v = room.view(t);
        expect(v).toEqual(old.view(t));
        expect(v.info).toEqual(room.view().info);
        expect(JSON.stringify(v)).not.toMatch(
          /"(indices|owner|recipient|token|privateZones|pile|sidelined|order)":/,
        );
        expect(v.privateZone?.samples).toEqual(
          t === tokens[0] ? ["splinter", "mix"] : undefined,
        );
        if (!t) expect(v.privateZone).toBeNull();
      }
      expect(() => act(0, "take", { index: 2 })).toThrow();
      expect(() => act(2, "take", { index: 0 })).toThrow();
      const current = room.version;
      act(0, "take", { index: 0 });
      expect(() => act(0, "take", { index: 0 }, current)).toThrow();
      expect(room.view().info).toMatchObject({
        prompt: "danger",
        actionSeat: 0,
      });
      for (const t of tokens)
        expect(room.view(t).privateZone?.samples).toBeUndefined();
      act(0, "protect", { index: 0 });
      expect(room.view().info).toMatchObject({ prompt: null, actionSeat: 0 });
    },
  );
