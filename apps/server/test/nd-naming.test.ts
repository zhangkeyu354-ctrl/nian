import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { FLIP_WAIT_MS } from "../../../packages/naodong-scale/src/show.ts";
import type { NDAction } from "../../../packages/shared/src/nd-protocol.ts";
import { NDRoom } from "../src/nd-rooms.ts";

function table(settings: object) {
  const dir = mkdtempSync(join(tmpdir(), "nd-naming-")), r = NDRoom.create("ABCD", dir, { allowFixedSeed: true, clock: () => 1000 });
  const tokens = [0, 1, 2, 3].map((i) => r.claim("玩家" + i).token);
  const act = (i: number, action: NDAction, now = 1000) => r.action(tokens[i], r.file.version, r.file.seq[r.me(tokens[i])!.id] + 1, action, now, r.file.state?.round);
  act(0, { type: "SET_SETTINGS", ...settings });
  return { r, dir, act, tokens };
}
it("被点到的人没翻，到时间服务器替他翻；中途重启照样接着数", () => {
  const { r, dir, act, tokens } = table({ naming: true });
  for (let i = 0; i < 4; i++) act(i, { type: "READY" });
  act(0, { type: "START", seed: 5 });
  act(0, { type: "CHOOSE_TOPIC", topicId: r.file.state!.topicCards[0].questions[0].id });
  for (let i = 0; i < 4; i++) act(i, { type: "SUBMIT_ANSWER", text: "答" });
  act(0, { type: "NAME_PLAYER", target: 2 }, 5000);
  expect(r.snapshot(tokens[1]).flipAt).toBe(5000 + FLIP_WAIT_MS);
  const again = new NDRoom(JSON.parse(readFileSync(join(dir, "ABCD.json"), "utf8")), dir);
  expect(again.tick(5000 + FLIP_WAIT_MS - 1)).toBe(false);
  expect(again.tick(5000 + FLIP_WAIT_MS)).toBe(true);
  expect(again.file.state!.revealed.map((x) => x.seat)).toEqual([2]);
  expect(again.snapshot(tokens[1])).toMatchObject({ flipAt: null, view: { phase: "NAME" } });
});
it("点名翻牌和专家只能选一个；旧网页只发 expert 也能切过去", () => {
  const { r, act } = table({ naming: true });
  expect(() => act(0, { type: "SET_SETTINGS", naming: true, expert: true })).toThrow(/只能选一个/);
  act(0, { type: "SET_SETTINGS", expert: true });
  expect(r.file.settings).toMatchObject({ expert: true, naming: false });
});
it("没有新字段的旧存档照常读回", () => {
  const { r, dir, act } = table({ count: 4 });
  for (let i = 0; i < 4; i++) act(i, { type: "READY" });
  act(0, { type: "START", seed: 5 });
  const old = structuredClone(r.file) as unknown as Record<string, unknown> & { settings: Record<string, unknown>; state: Record<string, unknown> };
  delete old.flipAt; delete old.settings.naming; delete old.state.named;
  expect(new NDRoom(old as never, dir).file.state!.phase).toBe("CHOOSE_TOPIC");
});
