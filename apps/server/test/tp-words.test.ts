// 传情画意词库：候选词只发本人、可换两次、自定义给日常灵感词、避开玩过的词、仍可自由写题
import { it, expect } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DrawingRoom } from "../src/drawing-rooms.ts";
import { TP_WORD_BANK, buildWordDecks } from "../src/tp-words.ts";
import { viewFor, TP_THEMES } from "../../../packages/drawing-party/src/index.ts";

function room(theme: number, seen?: (ids: string[]) => string[]) {
  const dir = mkdtempSync(join(tmpdir(), "dp-words-"));
  const r = DrawingRoom.create(dir, "tp", 3, "WORDTS"),
    ps = [r.claim("甲"), r.claim("乙"), r.claim("丙")];
  let op = 0;
  const action = (i: number, a: object) => r.apply(ps[i], { scope: r.scope(), op: String(++op), action: a });
  if (seen) action(1, { type: "SEEN", ids: seen(TP_WORD_BANK.成语.map((c) => c.id)) });
  ps.forEach((_, i) => action(i, { type: "READY" }));
  action(0, { type: "START" });
  ps.forEach((_, i) => action(i, { type: "THEME_VOTE", theme }));
  r.expire(r.file.game!.deadline);
  return { dir, r, ps, action };
}

it("词库规模、编号唯一、没有空词或超长词", () => {
  const all = Object.values(TP_WORD_BANK).flat();
  expect(all.length).toBeGreaterThanOrEqual(1300);
  expect(new Set(all.map((c) => c.id)).size).toBe(all.length);
  expect(new Set(all.map((c) => c.text)).size).toBe(all.length);
  for (const c of all) expect(Array.from(c.text).length).toBeGreaterThan(0), expect(Array.from(c.text).length).toBeLessThanOrEqual(12);
  expect(Object.keys(TP_WORD_BANK).sort()).toEqual(["动漫", "影视", "成语", "日常", "歌名", "童话故事", "经典"].sort());
  expect(TP_THEMES).toContain("歌名");
  expect(TP_THEMES).not.toContain("歌词");
});

it("定主题后每人 3 个本主题候选词，只发本人；换两次后不能再换；仍可自由写题", () => {
  const { dir, r, ps, action } = room(1); // 成语
  try {
    const g = () => r.file.game!;
    expect(g().phase).toBe("PROMPT");
    const idioms = new Set(TP_WORD_BANK.成语.map((c) => c.id));
    const mine = viewFor(g(), ps[0].id).wordOffers!;
    expect(mine).toHaveLength(3);
    expect(mine.every((w) => idioms.has(w.id))).toBe(true);
    // 别人看不到我的候选词，三人之间不重复
    expect(JSON.stringify(r.snapshot(ps[1].token))).not.toContain(mine[0].text);
    const ids = ps.flatMap((p) => viewFor(g(), p.id).wordOffers!.map((w) => w.id));
    expect(new Set(ids).size).toBe(9);
    expect(Object.keys(g().wordDecks!)).toEqual(["成语"]); // 其余词池已丢掉
    expect(viewFor(g(), ps[0].id).wordRerolls).toBe(2);
    action(0, { type: "WORD_REROLL" });
    const next = viewFor(g(), ps[0].id).wordOffers!;
    expect(next.map((w) => w.id)).not.toEqual(mine.map((w) => w.id));
    action(0, { type: "WORD_REROLL" });
    expect(viewFor(g(), ps[0].id).wordRerolls).toBe(0);
    expect(() => action(0, { type: "WORD_REROLL" })).toThrow("换词次数用完了");
    action(0, { type: "TEXT", text: next[0].text });
    action(1, { type: "TEXT", text: "我自己写的题目" });
    expect(g().chains[1][0].text).toBe("我自己写的题目");
    expect(viewFor(g(), ps[2].id).wordOffers).toHaveLength(3);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it("自定义主题给日常灵感词；玩过的词排到最后", () => {
  const classic = room(TP_THEMES.indexOf("经典"));
  try {
    const pool = new Set(TP_WORD_BANK.经典.map((c) => c.id));
    expect(classic.r.file.game!.theme).toBe("经典");
    expect(viewFor(classic.r.file.game!, classic.ps[0].id).wordOffers!.every((w) => pool.has(w.id))).toBe(true);
  } finally {
    rmSync(classic.dir, { recursive: true, force: true });
  }
  const custom = room(6);
  try {
    const daily = new Set(TP_WORD_BANK.日常.map((c) => c.id));
    expect(viewFor(custom.r.file.game!, custom.ps[0].id).wordOffers!.every((w) => daily.has(w.id))).toBe(true);
  } finally {
    rmSync(custom.dir, { recursive: true, force: true });
  }
  // 成语池里除最后 5 个外都“玩过”，开局候选应优先给没玩过的
  const fresh = room(1, (ids) => ids.slice(0, -5));
  try {
    const left = new Set(TP_WORD_BANK.成语.slice(-5).map((c) => c.id));
    const offered = fresh.ps.flatMap((p) => viewFor(fresh.r.file.game!, p.id).wordOffers!.map((w) => w.id));
    expect(offered.filter((id) => left.has(id))).toHaveLength(5);
    expect(fresh.r.file.seen?.[fresh.ps[1].id]?.length).toBe(TP_WORD_BANK.成语.length - 5);
  } finally {
    rmSync(fresh.dir, { recursive: true, force: true });
  }
  const d = buildWordDecks([], () => 0);
  expect(d.影视.length).toBe(TP_WORD_BANK.影视.length);
});
