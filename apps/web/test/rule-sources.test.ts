import { describe, expect, it } from "vitest";
import { GAMES } from "../src/GameHall.tsx";
import { catalog, guides } from "../src/rule-sources/catalog.ts";

describe("大厅规则与出处", () => {
  it("每款上架游戏恰好一份讲解和一份来源表，不能夹带未上线条目", () => {
    const games = GAMES.map(g => g.id).sort();
    expect(Object.keys(catalog).sort()).toEqual(games);
    expect(Object.keys(guides).sort()).toEqual(games);
  });
  it("每款都讲清胜负、开局、回合、易错点", () => {
    for (const [id, guide] of Object.entries(guides)) {
      expect(guide.win.trim(), id).not.toBe("");
      for (const steps of [guide.setup, guide.turn, guide.pitfall]) {
        expect(steps.length, id).toBeGreaterThan(0);
        expect(steps.every(s => !!s.trim()), id).toBe(true);
      }
    }
  });
  it("具体版本、变体和本站处理有独立名称与说明，不把本站处理列作官方裁定", () => {
    for (const [id, rows] of Object.entries(catalog)) {
      expect(rows.some(r => r.section === "base"), id).toBe(true);
      const keys = new Set<string>();
      for (const row of rows) {
        const key = [id, row.section, row.name].join("/");
        expect(keys.has(key), key).toBe(false);
        keys.add(key);
        expect(row.name.trim(), key).not.toBe("");
        expect(row.note.trim(), key).not.toBe("");
        if (row.section === "house") expect(row.kind, key).not.toBe("official");
        if (row.kind === "official") expect(row.sources.length, key).toBeGreaterThan(0);
      }
    }
  });
  it("可点击资料必须有描述和安全的原文地址；没有直链的实体资料不伪造链接", () => {
    for (const [id, rows] of Object.entries(catalog)) {
      for (const { sources } of rows) for (const source of sources) {
        expect(source.title.trim(), id).not.toBe("");
        const url = new URL(source.url);
        expect(url.protocol, id).toBe("https:");
        expect(url.username + url.password, id).toBe("");
        expect(url.hostname, id).not.toMatch(/(^|\.)(localhost|example\.(com|org|net)|local)$|^\d+\.|^\[/i);
        expect(url.search, id).not.toMatch(/(?:[?&])(token|key|signature|auth)=/i);
        if (url.hash.startsWith("#page=")) {
          const page = /^#page=([1-9]\d*)$/.exec(url.hash)?.[1];
          expect(page, id).toBeDefined();
          expect(source.locator?.match(/第\s*(\d+)/)?.[1], id).toBe(page);
        }
      }
    }
  });
});
