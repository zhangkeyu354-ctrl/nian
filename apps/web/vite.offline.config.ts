import { playerNoticeAssets } from "./notice-assets.ts";
import { defineConfig, type Plugin } from "vite";
import tailwindcss from "@tailwindcss/vite";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** 离线版（飞机上和电脑玩）：单独打包到 dist/web/offline，网址 /offline/。做法见 docs/离线版.md。 */
const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const OUT = at("../../dist/web/offline"), PUBLIC = at("./public");
const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(d => d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)]);
const sha = (b: Buffer | string) => createHash("sha1").update(b).digest("hex").slice(0, 10);

/** 网页代码里回大厅、进房间的地址都改到 /offline/ 下面；房间代码里的定时器换成能暂停的 */
export function offlineSource(code: string, id: string): string {
  const path = id.replaceAll("\\", "/").split("?")[0];
  if (/\/apps\/server\/src\//.test(path)) return code.replace(/(?<![\w.$])(set|clear)(Timeout|Interval)\(/g, "__room.$1$2(");
  if (!/\/apps\/web\/src\/(?!offline\/).*\.tsx?$/.test(path)) return code;
  return code.replace(/(["'`])\/\?/g, "$1/offline/?")
    .replace(/(\bhref\s*[=:]\s*\{?\s*|\blocation\s*=\s*|\blocation\.(?:assign|replace)\(\s*)(["'])\/\2/g, "$1$2/offline/$2");
}
/** 一个人玩没有人在等，每回合的限时加一小时，画面上也不显示倒计时。改不到就让打包失败，免得以后悄悄失效 */
const HOUR = " + 3_600_000", RELAX: [file: string, find: string, to: string][] = [
  ...["gm", "sd"].map((g): [string, string, string] => [`server/src/${g}-rooms.ts`, "turn: 90_000, quick: 30_000", `turn: 90_000${HOUR}, quick: 30_000${HOUR}`]),
  ["server/src/fl-rooms.ts", "turn: 45_000, pending: 30_000", `turn: 45_000${HOUR}, pending: 30_000${HOUR}`],
  ["server/src/fv-rooms.ts", "turn: 45_000, pending: 40_000", `turn: 45_000${HOUR}, pending: 40_000${HOUR}`],
  ...["az", "hm"].map((g): [string, string, string] => [`server/src/${g}-rooms.ts`, `_TURN_MS = 120_000`, `_TURN_MS = 120_000${HOUR}`]),
  ["server/src/lc-rooms.ts", "return this.autoFrom(seat) === null ?", "return this.autoFrom(seat) === null && this.stepLimit(seat) < 600_000 ?"],
  ["server/src/hd-rooms.ts", "turn: 40_000, pending: 40_000", `turn: 40_000${HOUR}, pending: 40_000${HOUR}`],
  ["server/src/nn-rooms.ts", "draft: 45_000, decide: 30_000, pending: 45_000, react: 20_000", `draft: 45_000${HOUR}, decide: 30_000${HOUR}, pending: 45_000${HOUR}, react: 20_000${HOUR}`],
  ["web/src/rt/RichTown.tsx", 'src="/rich-town.html', 'src="/offline/rich-town.html'], // 棋盘是另一个网页套在里面
  ["server/src/wl-rooms.ts", "{ turn: 90, ask: 75 }", "{ turn: 3690, ask: 3675 }"],
  ["web/src/gm/Splendor.tsx", "const left = snap.deadline ?", "const left = snap.deadline && snap.deadline - now < 600_000 ?"],
  ["web/src/sd/Duel.tsx", "const left = snap.deadline ?", "const left = snap.deadline && snap.deadline - now < 600_000 ?"],
  ["web/src/fl/common.tsx", "return deadline ?", "return deadline && deadline - now - offset < 600_000 ?"], // 复仇版也用这个
  ...["fl", "fv"].map((g): [string, string, string] => [`web/src/${g}/staged.ts`, "s.deadline - s.serverNow", "s.deadline - s.serverNow - 3_600_000"]),
  ["server/src/lc-rooms.ts", "TURN: 90_000, SPLIT: 45_000, CLEANUP: 60_000", `TURN: 90_000${HOUR}, SPLIT: 45_000${HOUR}, CLEANUP: 60_000${HOUR}`],
  ["server/src/pkm-rooms.ts", "action: 90_000, discard: 30_000, evolution: 30_000", `action: 90_000${HOUR}, discard: 30_000${HOUR}, evolution: 30_000${HOUR}`],
  ["web/src/pkm/PokemonSplendor.tsx", "return deadline ?", "return deadline && deadline - clock - delta < 600_000 ?"],
  ["server/src/ek-assist.ts", "limits = { turn: siteTurnMs,", `limits = { turn: siteTurnMs${HOUR},`], // 否决还是限时，那是玩法
  ["web/src/ek/EkTable.tsx", "if (!timing) return null;", "if (!timing || timing.left > 600_000) return null;"],
  ["server/src/rt-rooms.ts", '?RICH_PACE.act:d.k==="mini"', `?RICH_PACE.act${HOUR}:d.k==="mini"`],
  ["packages/rich-town/trial/main.ts", "? LIMIT.act : LIMIT.choose)", `? LIMIT.act${HOUR} : LIMIT.choose${HOUR})`],
  ["server/src/rt-rooms.ts", "RICH_PACE.mini:RICH_PACE.choose}", `RICH_PACE.mini:RICH_PACE.choose${HOUR}}`],
  ["web/src/hd/CriminalDance.tsx", "return deadline ?", "return deadline && deadline - now - offset < 600_000 ?"],
  ["web/src/nn/Table.tsx", "if (!deadline) return null;", "if (!deadline || deadline - now - offset > 600_000) return null;"],
  ["server/src/ba-rooms.ts", "turnSeconds:45,", "turnSeconds:0,"], // 这两款房间里本来就有「不限时」，离线默认选它
  ["server/src/abraca-rooms.ts", "clock: 60", "clock: 0"],
  ["server/src/kb-rooms.ts", 'mode: "solo", seconds: 30', 'mode: "solo", seconds: 0'],
  ["server/src/nm-rooms.ts", "seconds: 30, match: 0", "seconds: 0, match: 0"],
  ["web/src/hm/HmTable.tsx", "const left = s.turnEndsAt ?", "const left = s.turnEndsAt && s.turnEndsAt - now < 600_000 ?"],
];
export function relax(code: string, id: string): string {
  const path = id.replaceAll("\\", "/").split("?")[0];
  for (const [file, find, to] of RELAX) if (path.endsWith((file.startsWith("packages/") ? "/" : "/apps/") + file)) { if (code.split(find).length !== 2) throw new Error(`离线版去限时：${file} 里没找到「${find}」，请核对 vite.offline.config.ts 的 RELAX`); code = code.replace(find, () => to); }
  return code;
}
const rewrite: Plugin = { name: "offline-source", enforce: "pre", transform: (code, id) => { const next = offlineSource(relax(code, id), id); return next === code ? null : { code: next, map: null }; } };

const pack: Plugin = {
  name: "offline-pack", enforce: "post",
  writeBundle(_o, bundle) {
    renameSync(join(OUT, "offline.html"), join(OUT, "index.html"));
    const files = [...walk(join(PUBLIC, "assets")), ...walk(join(PUBLIC, "fonts"))].map(f => f.slice(PUBLIC.length).replaceAll("\\", "/")).filter(f => /\.(webp|png|jpe?g|svg|gif|avif|mp3|ogg|wav|m4a|mp4|woff2?|ttf|json)$/.test(f));
    const known = new Set(files), text = (f: string) => { const b = bundle[f]; return !b ? "" : b.type === "chunk" ? b.code : String(b.source); };
    const entry = (f: string): [string, number, string] => { const b = readFileSync(join(PUBLIC, f)); return [f, b.length, sha(b)]; };
    const town = Object.values(bundle).find(b => b.type === "chunk" && b.isEntry && b.name === "rich-town")!.fileName;
    /** 一款游戏的代码和样式里提到的素材：写全了就收那一个，只写到目录就收整个目录 */
    const assetsOf = (roots: string[], id = "") => {
      const seen = new Set<string>(), out = new Set<string>(), queue = [...roots];
      for (let f = queue.pop(); f; f = queue.pop()) {
        if (seen.has(f)) continue; seen.add(f);
        const b = bundle[f]; if (b?.type === "chunk") { if (b.isEntry && f !== town) continue; queue.push(...b.imports, ...b.dynamicImports, ...((b as { viteMetadata?: { importedCss: Set<string> } }).viteMetadata?.importedCss ?? [])); }
        for (const m of text(f).matchAll(/\/(?:assets|fonts)\/[\w@%.\/-]*/g)) {
          const p = decodeURIComponent(m[0]);
          if (known.has(p)) out.add(p);
          else if (p.startsWith("/assets/hall/")) { if (known.has(`/assets/hall/${id}-wide.webp`)) out.add(`/assets/hall/${id}-wide.webp`); }
          else if (p.split("/").length > 3) { for (const k of files) if (k.startsWith(p)) out.add(k); }
          else if (p.split("/")[2]) for (const k of files) if (k.startsWith(p + "/")) out.add(k); // 只写了 "/assets/bf"，后面用变量拼
        }
      }
      return [...out].sort().map(entry);
    };
    const src = readFileSync(at("./src/offline/games.ts"), "utf8"), games: Record<string, unknown> = {}, ids: string[] = [];
    for (const m of src.matchAll(/id: "(\w+)".*?page: \(\) => import\("\.\.\/([^"]+)"\)/g)) {
      const chunk = Object.values(bundle).find(b => b.type === "chunk" && Object.keys(b.modules).some(k => k.replaceAll("\\", "/").split("?")[0].endsWith("/apps/web/src/" + m[2])));
      if (!chunk) this.error("离线版：没找到游戏 " + m[1]);
      ids.push(m[1]); games[m[1]] = assetsOf(m[1] === "rt" ? [chunk.fileName, town] : [chunk.fileName], m[1]);
    }
    const main = Object.values(bundle).filter(b => b.type === "chunk" && b.isEntry && b.fileName !== town).flatMap(b => [...((b as { viteMetadata?: { importedCss: Set<string> } }).viteMetadata?.importedCss ?? [])]);
    const hall = [...new Set([...ids.map(i => `/assets/hall/${i}-card.webp`), "/assets/meeple-cards-32.png", "/assets/meeple-cards-180.png", "/assets/meeple-cards-192.png", "/assets/meeple-cards-512.png", ...assetsOf(main).map(e => e[0])])].map(entry);
    writeFileSync(join(OUT, "files.json"), JSON.stringify({ hall, games }));
    writeFileSync(join(OUT, "app.webmanifest"), JSON.stringify({ id: "/offline/", name: "再来一局·离线版", short_name: "离线桌游", lang: "zh-CN", start_url: "/offline/", scope: "/offline/", display: "standalone", orientation: "any", background_color: "#120e0b", theme_color: "#120e0b", icons: [192, 512].map(n => ({ src: `/assets/meeple-cards-${n}.png`, sizes: `${n}x${n}`, type: "image/png", purpose: "any" })) }));
    const app = walk(OUT).filter(f => !f.endsWith("sw.js")).sort(), list = app.map(f => "/offline" + f.slice(OUT.length).replaceAll("\\", "/"));
    writeFileSync(join(OUT, "sw.js"), readFileSync(at("./src/offline/sw.js"), "utf8").replace("__VERSION__", sha(app.map(f => sha(readFileSync(f))).join())).replace("__FILES__", JSON.stringify(list)));
    const mb = (n: number) => (n / 1e6).toFixed(1) + " MB";
    console.log(`离线版：程序 ${mb(app.reduce((n, f) => n + statSync(f).size, 0))}；素材 ${Object.entries(games).map(([k, v]) => k + " " + mb((v as [string, number][]).reduce((n, f) => n + f[1], 0))).join("，")}`);
  },
};
const shim = (f: string) => at("./src/offline/shim/" + f);
const hallDir = join(PUBLIC, "assets/hall");
const noticeAssets = playerNoticeAssets(true);
export default defineConfig({
  root: at("."), base: "/offline/", publicDir: false,
  plugins: [noticeAssets.plugin, rewrite, tailwindcss(), pack],
  resolve: { alias: [{ find: /^node:crypto$/, replacement: shim("crypto.ts") }, { find: /^node:fs$/, replacement: shim("fs.ts") }, { find: /^node:path$/, replacement: shim("path.ts") }, { find: /^socket\.io-client$/, replacement: shim("socket.ts") }] },
  define: {
    ...noticeAssets.define,
    __HALL_COVER_V__: JSON.stringify(Object.fromEntries(readdirSync(hallDir).filter(f => f.endsWith(".webp")).map(f => [f.replace(/\.webp$/, ""), sha(readFileSync(join(hallDir, f))).slice(0, 8)]))),
    __ASSET_SHA__: JSON.stringify("main"), __APP_VERSION__: JSON.stringify("offline"),
    "process.env": "({})",
  },
  build: { rollupOptions: { input: { offline: at("./offline.html"), "rich-town": at("./rich-town.html") } }, outDir: OUT, emptyOutDir: true, assetsDir: "app", target: "es2022", cssTarget: ["safari12", "chrome80"], reportCompressedSize: false },
});
