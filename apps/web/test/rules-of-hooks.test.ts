import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * 防回归（2026-12-17）：多款游戏「打完一局进结算」时整页报错 React #300，
 * 原因是挂机投票的 useState 写在了 `if (FINISHED) return <Final/>` 之后。
 * 这里用 oxlint 的 react-hooks/rules-of-hooks 扫全部前端代码：
 * hook 写在提前 return 之后、条件分支或循环里，npm test 就失败。
 * 本地单独跑：npm run lint:hooks
 */
describe("前端组件遵守 hook 调用规则", () => {
  it("apps/web/src 没有违反 rules-of-hooks 的写法", () => {
    const bin = join(process.cwd(), "node_modules", "oxlint", "bin", "oxlint");
    let out = "";
    try {
      out = execFileSync(process.execPath, [bin, "--react-plugin", "-A", "all", "-D", "react-hooks/rules-of-hooks", "--format", "unix", "apps/web/src"], { encoding: "utf8" });
    } catch (e) {
      out = String((e as { stdout?: string }).stdout ?? e);
    }
    const problems = out.split("\n").filter((l) => /rules-of-hooks/.test(l));
    expect(problems, problems.join("\n")).toEqual([]);
  }, 60_000);
});
