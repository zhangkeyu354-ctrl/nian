import { describe, expect, it } from "vitest";
import { DC_ACTION_FIELDS } from "../src/dc-rooms.js";

// Every optional field the client may send must be allowed by the server,
// otherwise the room answers "请求含不允许的字段" (happened with the hard word bank).
describe("截码战请求字段", () => {
  it("SET_SETTINGS 允许人数和进阶词库", () => {
    expect(DC_ACTION_FIELDS.SET_SETTINGS).toEqual(expect.arrayContaining(["count", "hard"]));
  });
});
