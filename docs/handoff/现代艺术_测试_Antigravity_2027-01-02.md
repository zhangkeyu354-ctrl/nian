# 现代艺术测试（给 Antigravity）

> 站长 2027-01-01 23:32（上海）：“测试交给antigravity”。

只测试、只写报告，**不改代码、不提交、不推送、不合并**。全程用中文。

## 守则
- 只能写 `D:\claude-tmp\moa-qa-0102` 这个文件夹。不要碰别的文件夹，不要改 Antigravity 的全局设置。
- 不要用 `git push`、`git reset`、`git clean`。只连本机服务器，不要对线上网站跑测试。
- 失败就如实写，不要为了通过去改测试或跳过测试。没跑的写「没跑」和原因。只结束你自己启动的进程。
- 不跑 `npm run check`，全站检查在云端跑。

## 准备
仓库克隆在 `D:\claude-tmp\moa-qa-0102\nian`，分支 `claude/project-thread-ez84ar`。先 `git log -1` 记下版本号，再 `npm ci`；浏览器没装就 `npx playwright install chromium`。然后 `npm run build`。截图目录用环境变量 `MOA_OUT` 指到 `D:\claude-tmp\moa-qa-0102\shots`。

## 依次跑
1. `npx vitest run packages/modern-art apps/server/test/moa-rooms.test.ts`
2. `npm run verify:moa-browsers`，跑 **2 遍**，先设 `MOA_ONLY=normal,wide,short,party`、`MOA_PACE=0.09`、`MOA_SECONDS=400`。结果存成 `browsers-1.txt`、`browsers-2.txt`。

## 亲眼看（只看规则和联机，画面演出还在改，不用评好不好看）
起本机服务器，自己开浏览器按正常速度打一局，一个人加三个电脑，打完前两季就够：
- 五种卖法各遇到一次：公开、一轮、暗标、定价、双拍。出的价和按钮上写的一样，钱付给谁都对。
- 双拍：自己有能配的、别人来配、没人配，遇到哪种就看一次钱对不对，没遇到写「没遇到」。
- 第五幅挂上墙马上收场、不卖；季末加的 30、20、10 万和自己卖得的钱，对着「菜单」里的成交记录验算一季。
- 公开拍卖喊到第三次之前加价，要重新数。
- 出价中途刷新网页，回来还是自己的座位、钱和手牌。
- 两个网页开同一桌：关掉一个 45 秒以上由电脑代打，重新打开接着自己玩。
- 开房选项每个切一次，另一个网页同时看得到变化。

## 报告
写 `D:\claude-tmp\moa-qa-0102\报告.md`：版本号；上面每一条是通过、没通过还是没跑；没通过的贴原始报错和截图路径。最后一行只写 `结论：全部通过` 或 `结论：有问题`。
