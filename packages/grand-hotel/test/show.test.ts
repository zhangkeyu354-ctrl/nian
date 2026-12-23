import { describe, expect, it } from "vitest";
import { beat, beatMs } from "../src/show.ts";

describe("演出时长", () => {
  it("没有事可演就不等", () => { expect(beatMs([])).toBe(0); expect(beatMs([{ t: "没见过的事", p: 0 }])).toBe(0); });
  it("逐件相加，另留一点余地", () => { expect(beatMs([{ t: "guest", p: 0 }, { t: "money", p: 0 }])).toBe(beat({ t: "guest", p: 0 }) + beat({ t: "money", p: 0 }) + 200); });
  it("再长也有上限，不会让人干等", () => { expect(beatMs(Array.from({ length: 20 }, () => ({ t: "roll", p: -1 })))).toBe(5200); });
});
