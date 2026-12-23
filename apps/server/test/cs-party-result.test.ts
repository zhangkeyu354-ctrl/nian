import { expect, it, vi } from "vitest";
import { ACCUSE_MS, FINAL_MS } from "../../../packages/crime-scene/src/show.ts";
import type { CrimeSceneRoomStore } from "../src/cs-rooms.ts";
import { crimeSceneParty } from "../src/party-adapters/cs.ts";

it("派对房等指认和结案的演出放完才给名次", () => {
  const at = 1_000_000, clock = vi.spyOn(Date, "now");
  const store = (last: object) => ({ rooms: new Map([["ABCDE", { file: { state: { phase: "result", winner: "good", roles: ["forensic", "killer", "investigator", "investigator"], log: [{ at, ...last }] } } }]]) }) as unknown as CrimeSceneRoomStore;
  const solved = crimeSceneParty(store({ guess: { owner: 1, clue: "a", means: "b" } })), hunted = crimeSceneParty(store({}));
  clock.mockReturnValue(at + FINAL_MS - 1); expect(hunted.result("ABCDE")).toBeNull();
  clock.mockReturnValue(at + FINAL_MS); expect(hunted.result("ABCDE")).toMatchObject({ finished: true, points: [4, 0, 4, 4] }); expect(solved.result("ABCDE")).toBeNull();
  clock.mockReturnValue(at + FINAL_MS + ACCUSE_MS); expect(solved.result("ABCDE")?.finished).toBe(true);
  clock.mockRestore();
});
