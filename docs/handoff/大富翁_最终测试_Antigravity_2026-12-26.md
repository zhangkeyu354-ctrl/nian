# 大富翁最终测试（给 Antigravity）

只测试、只写报告，**不改代码、不提交、不推送、不合并**。全程用中文。

## 守则
- 只能写 `D:\claude-tmp\rt-qa-1226` 这个文件夹。不要碰 `E:\DBD-BoardGame-Web` 和其他文件夹，不要改 Antigravity 的全局设置。
- 不要用 `git push`、`git reset`、`git clean`。只连本机服务器，不要对线上网站跑测试。
- 失败就如实写，不要为了通过去改测试。没跑的写「没跑」和原因。

## 准备
仓库已克隆在 `D:\claude-tmp\rt-qa-1226\nian`，分支 `claude/project-thread-u9tiqc`。先 `git log -1` 记下版本号，再 `npm ci`；浏览器没装就 `npx playwright install chromium`。

## 依次跑
1. `npm run typecheck`
2. `npx vitest run packages/rich-town --testTimeout 60000`
3. `npm run check`（会自己认出只改了大富翁，真的开一局、断线演练、乱点）
4. `npm run build`，然后 `PORT=3400` 启动服务器（看 package.json 的 start），跑 `npx tsx scripts/verify-rt-online.mts 2 2 0 D:\claude-tmp\rt-qa-1226\shots`
5. `node packages/rich-town/trial/build.mjs D:\claude-tmp\rt-qa-1226\rt.html`，设 `PAGE=file:///D:/claude-tmp/rt-qa-1226/rt.html`，跑 `node packages/rich-town/handoff/check/sell.cjs`
6. `npm run verify:offline -- rt`

## 打开 rt.html 用手机横屏大小（844×390）亲眼看
网页控制台里 `T.s` 是牌局，`T.s.players[0].cards=[...]` 能塞道具，改完 `T.draw()`。
- `revenge`、`halve`、`skim`、`toss` 四张卡：卡面、卡名（「仇」「贫」两个字和别的字是同一种手写体）、说明都完整，不出屏。
- 用 `halve`、`skim`、`toss`：选人窗口按钮点得到，钱和存款变得对，被送走的人真的到了新格子。
- 用 `stay`：对手排在前面，自己在最后，按钮写「用在自己身上」。
- 用 `sleep`：对手头像旁显示「梦游 2」。
- 「更多」里的「玩法说明」：同盟写 3 轮，没有生活费。

## 报告
写 `D:\claude-tmp\rt-qa-1226\报告.md`：版本号；上面每一条是通过、没通过还是没跑；没通过的贴出原始报错；截图路径。最后一行只写 `结论：全部通过` 或 `结论：有问题`。
