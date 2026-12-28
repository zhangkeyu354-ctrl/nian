// 看这次改了哪些文件，决定该查什么（docs/测试规则.md 的分档就在这里实现）。只用 Node 自带功能，GitHub 流程里不装依赖也能跑。
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

export const ROOT = resolve(import.meta.dirname, "../..");
/** 前端目录名和大厅代号不一样的；其余目录名就是代号 */
const ALIAS: Record<string, string[]> = { undercover: ["uc"], arthur: ["avalon", "quest"], cs: ["crime-scene"], drawing: ["fa", "tp"] };
/** 前端目录里不是游戏的 */
const NOT_GAME = new Set(["feel", "fonts", "offline", "rule-sources", "voice"]);

export type Level = "none" | "notice" | "game" | "shared";
export type Scope = { level: Level; games: string[]; hall: boolean; files: string[]; why: string[] };

const walk = (dir: string): string[] => existsSync(dir) ? readdirSync(dir).flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : [p]; }) : [];

/** 从代码里认出：每个规则包、每个素材目录、每个文件名前缀属于哪些游戏 */
export function gameMap(root = ROOT) {
  const web = join(root, "apps/web/src"), prefix = new Map<string, Set<string>>(), pack = new Map<string, Set<string>>(), asset = new Map<string, Set<string>>();
  const add = (m: Map<string, Set<string>>, k: string, ids: string[]) => { const s = m.get(k) ?? new Set(); ids.forEach(i => s.add(i)); m.set(k, s); };
  for (const d of readdirSync(web)) {
    if (NOT_GAME.has(d) || !statSync(join(web, d)).isDirectory()) continue;
    const ids = ALIAS[d] ?? [d]; add(prefix, d, ids); ids.forEach(i => add(prefix, i, [i]));
    const own = [...walk(join(web, d)), join(root, `apps/server/src/${d}-rooms.ts`), ...ids.map(i => join(root, `apps/server/src/party-adapters/${i}.ts`))].filter(f => /\.(tsx?|css)$/.test(f) && existsSync(f));
    for (const f of own) {
      const s = readFileSync(f, "utf8");
      for (const m of s.matchAll(/packages\/([a-z0-9-]+)/g)) add(pack, m[1], ids);
      for (const m of s.matchAll(/assets\/([a-z0-9-]+)\//g)) add(asset, m[1], ids);
    }
  }
  // 牌桌是单独网页、不在 apps/web/src 里的游戏，在这里登记
  for (const [p, id] of [["deep-sea", "ds"], ["camel-up", "camel"]]) if (existsSync(join(root, "packages", p))) { add(pack, p, [id]); add(prefix, id, [id]); }
  pack.delete("shared"); pack.delete("table-tools"); asset.delete("hall");
  for (const p of ["game-engine", "game-data"]) if (existsSync(join(root, "packages", p))) pack.set(p, new Set([...(pack.get(p) ?? []), "dbd"]));
  // 规则包的名字也常用来给服务器文件、素材目录起名（abraca-rooms.ts、rich-town-protocol.ts）
  for (const [p, ids] of pack) { if (!prefix.has(p)) prefix.set(p, ids); if (!asset.has(p)) asset.set(p, ids); }
  return { prefix, pack, asset };
}

type Kind = { kind: "notice" | "hall" | "tool" | "shared" } | { kind: "game"; ids: string[] };
export function kindOf(file: string, map = gameMap()): Kind {
  const f = file.replaceAll("\\", "/"), base = f.split("/").pop()!;
  const byName = (): Kind | null => {
    // 名字取最长的前缀：scout-offline.ts 是 scout，不是 sc
    const hit = [...map.prefix.keys()].filter(k => base.startsWith(k + "-") || base.startsWith(k + ".")).sort((a, b) => b.length - a.length)[0];
    return hit ? { kind: "game", ids: [...map.prefix.get(hit)!] } : null;
  };
  let m: RegExpMatchArray | null;
  if (f === "apps/web/src/update-notices.ts" || /^(docs|art-originals|reference)\//.test(f) || /\.md$/.test(f)) return { kind: "notice" };
  if (/^(scripts|checks|tests)\/|^\.github\/|^\.git/.test(f)) return { kind: "tool" };
  if (/^apps\/web\/src\/(GameHall\.tsx|game-hall\.css|SiteStatus\.tsx|SiteFeedback\.tsx|rule-sources\/)|^apps\/web\/public\/assets\/hall\//.test(f)) return { kind: "hall" };
  if ((m = f.match(/^apps\/web\/src\/([^/]+)\//)) && map.prefix.has(m[1])) return { kind: "game", ids: [...map.prefix.get(m[1])!] };
  if ((m = f.match(/^apps\/web\/public\/assets\/([^/]+)\//)) && map.asset.has(m[1])) return { kind: "game", ids: [...map.asset.get(m[1])!] };
  if ((m = f.match(/^packages\/([^/]+)\//)) && map.pack.has(m[1])) return { kind: "game", ids: [...map.pack.get(m[1])!] };
  if ((m = f.match(/^packages\/shared\/(?:src|test)\/([^/]+)\//)) && map.prefix.has(m[1])) return { kind: "game", ids: [...map.prefix.get(m[1])!] };
  if (/^(apps\/server\/(src|test)|apps\/server\/src\/party-adapters|apps\/web\/test|packages\/shared\/(src|test))\/[^/]+$/.test(f)) return byName() ?? { kind: "shared" };
  return { kind: "shared" }; // 认不出来的一律按公用算，宁可多查
}

export function scopeOf(files: string[], map = gameMap()): Scope {
  const games = new Set<string>(), why: string[] = []; let level: Level = files.length ? "none" : "none", hall = false;
  const up = (l: Level) => { const o: Level[] = ["none", "notice", "game", "shared"]; if (o.indexOf(l) > o.indexOf(level)) level = l; };
  for (const f of files) {
    const k = kindOf(f, map);
    if (k.kind === "notice" || k.kind === "tool") up("notice");
    else if (k.kind === "hall") { up("notice"); hall = true; }
    else if (k.kind === "game") { up("game"); k.ids.forEach(i => games.add(i)); }
    else { up("shared"); why.push(f); }
  }
  return { level, games: [...games].sort(), hall, files, why };
}

/** 不靠 import 找得到的测试：直接读源代码来检查写法的，以及「每款游戏都要登记」这类 */
const ALWAYS = ["apps/server/test/party-coverage.test.ts", "apps/web/test/hall-filter.test.ts", "apps/web/test/rules-of-hooks.test.ts"];
export function extraTests(s: Scope, root = ROOT, map = gameMap(root)): string[] {
  if (s.level !== "game") return [];
  const all = [...walk(join(root, "apps/server/test")), ...walk(join(root, "apps/web/test")), ...readdirSync(join(root, "packages")).flatMap(p => walk(join(root, "packages", p, "test")))]
    .filter(f => /\.test\.tsx?$/.test(f)).map(f => f.slice(root.length + 1).replaceAll("\\", "/"));
  const scans = all.filter(f => f.startsWith("apps/web/test/") && /readFileSync|readdirSync/.test(readFileSync(join(root, f), "utf8")));
  const mine = all.filter(f => { const k = kindOf(f, map); return k.kind === "game" && k.ids.some(i => s.games.includes(i)); });
  return [...new Set([...ALWAYS, ...scans, ...mine])].filter(f => existsSync(join(root, f)));
}
