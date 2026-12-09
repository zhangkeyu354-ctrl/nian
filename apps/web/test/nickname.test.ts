import { describe, it, expect, beforeAll } from "vitest";

class FakeStorage {
  data = new Map<string, string>();
  getItem(k: string) { return this.data.has(k) ? this.data.get(k)! : null; }
  setItem(k: string, v: string) { this.data.set(k, String(v)); }
  removeItem(k: string) { this.data.delete(k); }
}
const ls = new FakeStorage();
const ss = new FakeStorage();

describe("全站昵称", () => {
  let m: typeof import("../src/nickname.ts");
  beforeAll(async () => {
    (globalThis as any).Storage = FakeStorage;
    (globalThis as any).localStorage = ls;
    (globalThis as any).sessionStorage = ss;
    ls.setItem("md:name", "老猫");
    ls.setItem("party-name", "派对小王");
    m = await import("../src/nickname.ts");
    m.installNicknameBridge();
  });
  it("迁移旧名字：派对房的名字优先", () => {
    expect(m.getNickname()).toBe("派对小王");
  });
  it("任何游戏读名字都拿到全站昵称，包括没存过名字的游戏", () => {
    expect(localStorage.getItem("dc:name")).toBe("派对小王");
    expect(localStorage.getItem("md:name")).toBe("派对小王");
  });
  it("在一款游戏里改名，其它游戏跟着变", () => {
    localStorage.setItem("sk:name", "新名字");
    expect(m.getNickname()).toBe("新名字");
    expect(localStorage.getItem("cn-name")).toBe("新名字");
  });
  it("清空输入框不会删掉昵称；超长截到 12 字", () => {
    localStorage.setItem("jx:name", "");
    expect(m.getNickname()).toBe("新名字");
    m.setNickname("一二三四五六七八九十一二三四");
    expect(m.getNickname()).toBe("一二三四五六七八九十一二");
  });
  it("不影响其它 key 和 sessionStorage", () => {
    localStorage.setItem("md:ABCD", "token");
    expect(localStorage.getItem("md:ABCD")).toBe("token");
    sessionStorage.setItem("md:name", "临时");
    expect(sessionStorage.getItem("md:name")).toBe("临时");
  });
});
