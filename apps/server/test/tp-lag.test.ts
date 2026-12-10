// 传情画意卡顿修复：画作不随每次广播重复下发、按编号取画有权限、存档缓存与原格式一致、规则函数不改旧状态
import { it, expect } from "vitest";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DrawingRoom, savedJson } from "../src/drawing-rooms.ts";
import { taskFor, viewFor, drawingsFor, act } from "../../../packages/drawing-party/src/index.ts";

function playToReveal() {
  const dir = mkdtempSync(join(tmpdir(), "dp-lag-"));
  const r = DrawingRoom.create(dir, "tp", 4, "LAGTST"),
    ps = [r.claim("甲"), r.claim("乙"), r.claim("丙"), r.claim("丁")];
  let op = 0;
  const action = (i: number, a: object) => r.apply(ps[i], { scope: r.scope(), op: String(++op), action: a });
  ps.forEach((_, i) => action(i, { type: "READY" }));
  action(0, { type: "START" });
  ps.forEach((_, i) => action(i, { type: "THEME_VOTE", theme: 6 }));
  r.expire(r.file.game!.deadline);
  ps.forEach((_, i) => action(i, { type: "TEXT", text: "题" + i }));
  while (r.file.game!.phase === "TASK") {
    const g = r.file.game!;
    ps.forEach((p, i) => {
      const t = taskFor(g, p.id)!;
      if (t.kind === "drawing") {
        r.ink(p, { scope: r.scope(), chunk: { id: t.id + "-s", seq: 0, color: i, width: 8, points: [[10 * i, 20, 0], [300, 300 + i, 30]], end: true } });
        action(i, { type: "SUBMIT" });
      } else action(i, { type: "TEXT", text: "猜" + i });
    });
  }
  return { dir, r, ps, action };
}

it("揭晓时只有刚翻开的一页附画作，其余页只给编号；按编号取画只给已翻开的", () => {
  const { dir, r, ps, action } = playToReveal();
  try {
    const g = () => r.file.game!;
    expect(g().phase).toBe("REVEAL");
    action(0, { type: "NEXT" }); // 第 1 本第 2 页：第一幅画
    let v = viewFor(g(), ps[1].id);
    const first = v.albums![0].entries[1];
    expect(first.kind).toBe("drawing");
    expect(first.drawing?.strokes.length).toBe(1);
    expect(first.drawing?.strokes[0].chunks).toEqual([]); // 只读版不带分片记录
    action(0, { type: "NEXT" }); // 翻到猜词页
    v = viewFor(g(), ps[1].id);
    expect(v.albums![0].entries[1].drawing).toBeUndefined(); // 已看过的画不再随广播重复下发
    const id = v.albums![0].entries[1].drawingId!;
    const hidden = g().chains[1].find((e) => e.kind === "drawing")!.drawingId!;
    // 旁观者也能取已翻开的画；未翻开的画任何人都取不到
    expect(Object.keys(drawingsFor(g(), "", [id, hidden]))).toEqual([id]);
    expect(Object.keys(drawingsFor(g(), ps[2].id, [hidden, 5, "x"]))).toEqual([]);
    expect(() => drawingsFor(g(), ps[2].id, "nope")).toThrow();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it("规则函数不改动旧状态里的画作；存档 JSON 与直接序列化逐字相同并能恢复", () => {
  const { dir, r, ps, action } = playToReveal();
  try {
    const before = r.file.game!;
    const snapshot = JSON.stringify(before);
    const after = act(before, ps[0].id, { type: "NEXT" }, Date.now());
    expect(JSON.stringify(before)).toBe(snapshot);
    expect(after.drawings).not.toBe(before.drawings);
    expect(savedJson(r.file)).toBe(JSON.stringify(r.file));
    action(0, { type: "NEXT" });
    action(0, { type: "NEXT" });
    expect(savedJson(r.file)).toBe(JSON.stringify(r.file));
    const disk = JSON.parse(readFileSync(join(dir, "LAGTST.json"), "utf8"));
    expect(disk).toEqual(JSON.parse(JSON.stringify(r.file)));
    const loaded = DrawingRoom.load(dir, "LAGTST");
    expect(JSON.stringify(loaded.file.game)).toBe(JSON.stringify(r.file.game));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it("撤销/清空后存档里的画作同步更新（不会用到旧缓存）", () => {
  const dir = mkdtempSync(join(tmpdir(), "dp-lag-"));
  try {
    const r = DrawingRoom.create(dir, "tp", 3, "UNDOTS"),
      ps = [r.claim("甲"), r.claim("乙"), r.claim("丙")];
    let op = 0;
    const action = (i: number, a: object) => r.apply(ps[i], { scope: r.scope(), op: String(++op), action: a });
    ps.forEach((_, i) => action(i, { type: "READY" }));
    action(0, { type: "START" });
    ps.forEach((_, i) => action(i, { type: "THEME_VOTE", theme: 6 }));
    r.expire(r.file.game!.deadline);
    ps.forEach((_, i) => action(i, { type: "TEXT", text: "题" + i }));
    const t = taskFor(r.file.game!, ps[0].id)!;
    for (const k of [0, 1])
      r.ink(ps[0], { scope: r.scope(), chunk: { id: "s" + k, seq: 0, color: 0, width: 8, points: [[k, k, 0]], end: true } });
    r.save();
    const d0 = r.file.game!.drawings[t.id];
    r.edit(ps[0], { scope: r.scope(), kind: "undo", revision: d0.revision });
    expect(d0.strokes.length).toBe(2); // 旧对象没被改
    expect(JSON.parse(readFileSync(join(dir, "UNDOTS.json"), "utf8")).game.drawings[t.id].strokes.length).toBe(1);
    expect(savedJson(r.file)).toBe(JSON.stringify(r.file));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
