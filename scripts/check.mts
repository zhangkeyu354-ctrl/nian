// 合并前检查：看这次改了什么，只查该查的（分档见 docs/测试规则.md）。
// 用法：npm run check            和 origin/main 比，自动选择并执行
//       npm run check -- --plan  只看打算查什么，不执行
//       npm run check -- --full  不管改了什么，全部都查
//       --base <提交>  换一个对比的起点；--no-play  不打开浏览器
import { execFileSync, spawn } from "node:child_process";
import { appendFileSync, existsSync } from "node:fs";
import { cpus, freemem } from "node:os";
import { join } from "node:path";
import { extraTests, ROOT, scopeOf } from "./lib/scope.mts";

const args = process.argv.slice(2), has = (f: string) => args.includes(f), t0 = Date.now();
const git = (...a: string[]) => execFileSync("git", ["-c", "core.quotepath=off", ...a], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 28 }).split("\n").filter(Boolean);
const at = args.indexOf("--base"), base = at >= 0 ? args[at + 1] : git("merge-base", "origin/main", "HEAD")[0];
const files = [...new Set([...git("diff", "--no-renames", "--name-only", base), ...git("ls-files", "--others", "--exclude-standard")])];
const scope = scopeOf(files), level = has("--full") ? "shared" : scope.level;
const NAMES = { none: "没有改动", notice: "只改了公告、文档、大厅卡片或脚本", game: "只改了游戏：" + scope.games.join("、"), shared: has("--full") ? "全部都查" : "改了公用部分：" + scope.why.slice(0, 5).join("、") + (scope.why.length > 5 ? ` 等 ${scope.why.length} 个文件` : "") };
console.log(`${NAMES[level]}（${files.length} 个文件，和 ${base.slice(0, 8)} 比）`);
if (scope.hall) console.log("提醒：动了大厅，还要跑 npm run verify:lobby；改大厅操作再跑 npm run verify:hall");

if (process.env.GITHUB_OUTPUT) { // GitHub 流程用：代码改动一律整套测试，分四份同时跑；浏览器只查改到的游戏，公用部分改了才查全部
  const code = level === "game" || level === "shared", four = ["1/4", "2/4", "3/4", "4/4"];
  appendFileSync(process.env.GITHUB_OUTPUT, `code=${code}\ntest=${JSON.stringify(code ? four : ["short"])}\nplay=${JSON.stringify(level === "shared" ? four : level === "game" ? ["1/1"] : [])}\ngames=${level === "game" ? scope.games.join(",") : ""}\n`);
}
if (has("--plan") || level === "none") process.exit(0);

type Job = { name: string; cmd: string; args: string[]; env?: Record<string, string> };
const bin = (f: string) => join(ROOT, "node_modules", f), node = process.execPath;
const vitest = (name: string, ...a: string[]): Job => ({ name, cmd: node, args: [bin("vitest/vitest.mjs"), ...a, "--reporter=dot"] });
function run(j: Job): Promise<boolean> {
  return new Promise(done => {
    const s = Date.now(), p = spawn(j.cmd, j.args, { cwd: ROOT, env: { ...process.env, ...j.env }, stdio: ["ignore", "pipe", "pipe"] }); let out = "";
    p.stdout.on("data", d => { out += d; }); p.stderr.on("data", d => { out += d; });
    p.on("exit", code => { console.log(`${code ? "✗" : "✓"} ${j.name}（${Math.round((Date.now() - s) / 1000)} 秒）${code ? "\n" + out.slice(-6000) : ""}`); if (!code && j.name.startsWith("像玩家")) console.log(out.trim()); done(!code); });
  });
}
const here = files.filter(f => existsSync(join(ROOT, f)) && /\.(tsx?|mts|json|css)$/.test(f) && !f.startsWith("docs/"));
// 几份同时跑：看电脑有几个核、还剩多少内存，内存紧就少开（用户电脑常只剩 3GB）
const lanes = Math.max(1, Math.min(4, cpus().length, Math.floor(freemem() / 1.5e9)));
const first: Job[] = [{ name: "类型检查", cmd: node, args: [bin("typescript/bin/tsc"), "--noEmit"] }, { name: "网站打包", cmd: node, args: [bin("vite/bin/vite.js"), "build", "--config", "apps/web/vite.config.ts"] }, { name: "离线版打包", cmd: node, args: [bin("vite/bin/vite.js"), "build", "--config", "apps/web/vite.offline.config.ts"] }];
const tests: Job[] = level === "shared" ? Array.from({ length: lanes }, (_, i) => vitest(`整套测试 ${i + 1}/${lanes}`, "run", `--shard=${i + 1}/${lanes}`))
  : here.length ? [vitest("相关测试", "related", ...here, ...extraTests({ ...scope, level }), "--run", "--passWithNoTests")] : [];
let ok = true;
for (const j of first) ok = await run(j) && ok;
ok = (await Promise.all(tests.map(run))).every(Boolean) && ok;
if (level !== "notice" && !has("--no-play")) ok = await run({ name: "像玩家一样开局、断线、乱点", cmd: node, args: ["--import", "tsx", "scripts/verify-play.mts", ...(level === "game" ? [scope.games.join(",")] : [])], 
  // 查全部游戏时掉线只演练几秒，省时间；掉线 50 秒的完整演练由 GitHub 分四台机器跑
  env: { PLAY_WORKERS: process.env.PLAY_WORKERS ?? String(Math.max(1, lanes - 1)), ...(level === "shared" ? { PLAY_AWAY: process.env.PLAY_AWAY ?? "5" } : {}) } }) && ok;
console.log(`\n${ok ? "全部通过" : "有没通过的，见上面"}，共 ${Math.round((Date.now() - t0) / 1000)} 秒`);
if (level !== "notice" && !has("--no-play")) console.log("还要自己打开截图看：轮到谁、刚才发生了什么、现在能做什么，看不看得懂。");
process.exit(ok ? 0 : 1);
