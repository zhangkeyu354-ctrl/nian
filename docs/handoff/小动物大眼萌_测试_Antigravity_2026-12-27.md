# 小动物大眼萌测试（给 Antigravity）

> 站长 2026-12-27 16:32（上海）看过画面，同意开始测试。

只测试、只写报告，**不改代码、不提交、不推送、不合并**。全程用中文。

## 守则
- 只能写 `D:\claude-tmp\dy-qa-1227` 这个文件夹。不要碰 `E:\DBD-BoardGame-Web`和其他文件夹，不要改 Antigravity 的全局设置。
- 不要用 `git push`、`git reset`、`git clean`。只连本机服务器，不要对线上网站跑测试。
- 失败就如实写，不要为了通过去改测试或跳过测试。没跑的写「没跑」和原因。只结束你自己启动的进程。

## 准备
仓库已克隆在 `D:\claude-tmp\dy-qa-1227\nian`，分支 `claude/project-thread-kfaq36`。先 `git log -1` 记下版本号，再 `npm ci`；浏览器没装就 `npx playwright install chromium`。然后 `npm run build`。

截图目录用环境变量 `DY_OUT` 指到 `D:\claude-tmp\dy-qa-1227\shots`（先建好）。

## 依次跑
1. `npx vitest run packages/collect apps/server/test/dy-rooms.test.ts apps/web/test/dy-stage.test.ts`
2. `npm run verify:dy-browsers` 连跑 **5 遍**，每遍都是普通房、派对房、五人小屏、横屏加孔雀、两两一队、电脑加两种扩展各打完整局。每遍把结果存成 `browsers-1.txt` 到 `browsers-5.txt`。
3. `npx tsx scripts/verify-dy-looks.ts`：25 种局面、八种屏幕量版式。
4. `npm run verify:dy-stuck` 连跑 3 遍：断线、丢回音、重启、连点，都不许要人刷新。
5. `npm run verify:lobby`
6. `npm run check`（全站检查，最慢，放最后）

## 亲眼看
用第 2、3 步的截图，再自己开浏览器打一局（一个人加两个电脑，手机竖屏 390×844 一局，电脑 1920×1080 一局）：
- 每一步都能说清：轮到谁、刚才发生了什么、我能做什么。说不清就截图。
- 点一摞翻一张，自己那列左右两头出现「放左边」「放右边」；放回一摞后，翻出来的第二张写着「必须收下」。
- 十种动物的本事各用到一次（孔雀、螳螂要在开局前打开）：先点牌、再点牌堆或按钮，点错能重选。
- 凑成时亮起来的牌，和写的「四连」「狮子七种」「章鱼三对」对得上；别人头上的「差一张」「快拦」也对。
- 手机上拖着放和点着放都行。
- 牌、按钮、字有没有出屏、被挡、叠在一起看不清。
- 演出有没有闪一下、跳一下、牌飞错地方、停住不动。
- 规则页三个标签、记录、说话、房间都打得开、关得掉。
- 中途刷新网页，回来还是自己的座位和牌列。

## 报告
写 `D:\claude-tmp\dy-qa-1227\报告.md`：版本号；上面每一条是通过、没通过还是没跑；没通过的贴出原始报错和截图路径。最后一行只写 `结论：全部通过` 或 `结论：有问题`。
