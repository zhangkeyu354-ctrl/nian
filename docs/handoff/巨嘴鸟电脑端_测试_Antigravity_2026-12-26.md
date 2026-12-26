# 巨嘴鸟电脑端放大牌：测试（给 Antigravity）

起因：玩家说「电脑网页版牌太小看不清」。电脑窗口（宽 900 以上、高 561 以上）改成左边三列大牌、右边大家的水果。代码在 `apps/web/src/tc/wide.ts`、`Tucano.tsx`、`tucano.css` 的 `.wide` 部分。

只测试、只写报告，**不改代码、不提交、不推送、不合并**。全程用中文。

## 守则
- 只能写 `D:\claude-tmp\tc-qa-1226`。不要碰 `E:\DBD-BoardGame-Web` 和 `D:\claude-tmp` 下的其他文件夹，不要改 Antigravity 的全局设置。
- 不要用 `git push`、`git reset`、`git clean`。只连本机服务器，不要对线上网站跑测试。
- 别的测试可能同时在这台电脑上跑：只结束你自己启动的进程，端口用 3311，被占就换一个并写进报告。
- 失败就如实写，不要改测试或跳过测试。没跑的写「没跑」和原因。

## 准备
仓库已克隆在 `D:\claude-tmp\tc-qa-1226\nian`，分支 `claude/project-thread-zts4v9`。`git log -1` 记下版本号，`npm ci`，浏览器没装就 `npx playwright install chromium`，然后 `npm run build`。
启动本机服务器：环境变量 `PORT=3311`、`TC_ALLOW_FIXED_SEED=1`、`DBD_DATA_DIR=D:\claude-tmp\tc-qa-1226\data`，运行 `npm run server`。下面的脚本用环境变量 `BASE=http://localhost:3311`。

## 依次跑
1. `npx vitest run packages/tucano apps/web/test/tc-wide.test.ts apps/server/test/tc-afk.test.ts apps/server/test/tc-party-rematch.test.ts`
2. `npm run verify:tc-desktop` 跑 **3 遍**，每遍用不同的 `OUT`（`D:\claude-tmp\tc-qa-1226\shots\1` 到 `3`），把输出里「计分数字最小时的字号」抄进报告。
3. `npm run verify:tc-browsers`（手机两人整局，`OUT` 指到 `shots\phone`）。
4. `npm run verify:offline -- tc`
5. `npm run check`（最慢，放最后）

## 亲眼看
看第 2、3 步的截图，再自己开浏览器打一局（一个人加三个人机，窗口 1920×950，中途拖成 1366×650 再拖回来）：
- **最重要：计分数字不放大截图就能读出来**，中间三列、我的水果、别人的水果三处分开看（1920×950 和 1366×650）。张数标没有盖住数字。
- 长的一列折成几叠后，看得出是同一列，点哪一叠都是选中整列。
- 牌、按钮、字没有出框、被挡、叠在一起看不清；右边每个人的水果都看得全，张数标没有盖住别的牌。
- 选列后右下角出现「拿走」按钮；赠送、抢夺、翻面、万能牌都点得动。
- 别人动作的播报出现在右下，不挡左边三列；飞牌落点对。
- 规则、菜单、点对手看大图、表情、结算页打得开、关得掉。
- 手机竖屏 390×844 和手机横屏 844×390 没有变成电脑排版；计分数字换成白底大字，没有挤出格子或挡住别的东西。

## 报告
写 `D:\claude-tmp\tc-qa-1226\报告.md`：版本号；上面每一条是通过、没通过还是没跑；没通过的贴原始报错和截图路径。最后一行只写 `结论：全部通过` 或 `结论：有问题`。
