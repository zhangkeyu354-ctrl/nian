import { describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NDRoom } from "../src/nd-rooms.ts";

// 换设备接回座位（reclaim.ts）会把凭证换成 24 位 base64url。
// 脑洞量表的存档自检以前只认 64 位十六进制，接回后整局报「存档座位无效」、谁也回不来。
describe("脑洞量表：接回座位后的新凭证", () => {
  it("房间存档仍然有效，还能继续保存", () => {
    const dir = mkdtempSync(join(tmpdir(), "nd-reclaim-"));
    const room = NDRoom.create("ABCD", dir);
    room.claim("年哥");
    room.claim("蕊");
    room.file.players[1].token = randomBytes(18).toString("base64url");
    expect(() => room.validate()).not.toThrow();
    expect(() => new NDRoom(structuredClone(room.file), dir)).not.toThrow();
    expect(() => room.claim("Q")).not.toThrow();
  });
});
