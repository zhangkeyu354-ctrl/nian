# 德国心脏病测试（给 Antigravity）

**等 Codex 做完、Claude 看过再跑。** 只测试、只写报告，不改代码、不提交、不推送、不合并、不部署。全程用中文。

## 守则
- 只能写 `D:\claude-tmp\hg-qa` 这个文件夹。不碰 `E:\DBD-BoardGame-Web` 和其他文件夹，不改 Antigravity 的全局设置。
- 不用 `git push`、`git reset`、`git clean`。只连本机服务器，不对线上网站跑测试。
- 失败就如实写，不改测试、不跳过。没跑的写“没跑”和原因。只结束自己启动的进程。

## 准备
```
mkdir D:\claude-tmp\hg-qa\shots
cd D:\claude-tmp\hg-qa
git clone https://github.com/zhangkeyu354-ctrl/nian.git nian
cd nian
git fetch origin main codex/halli-galli
git switch codex/halli-galli
git log -1
npm ci
npx playwright install chromium
npm run build
```
记下版本号。截图目录：环境变量 `HG_OUT` 设为 `D:\claude-tmp\hg-qa\shots`。

## 依次跑，一次只跑一项，每项输出存成 txt
1. `npx vitest run packages/halli-galli apps/server/test/hg-rooms.test.ts`
2. `npm run verify:hg-browsers`，连跑 5 遍
3. `npm run verify:hg-ring`，连跑 3 遍，抄下每种延迟的胜率
4. `npm run verify:hg-looks`
5. `npm run verify:hg-stuck`，连跑 3 遍
6. `npm run verify:offline -- hg`
7. `npm run verify:lobby`
8. `npm run verify:refresh`
9. `npm run check`，最慢，放最后

## 自己开浏览器玩
手机竖屏 390×844、360×640，电脑 1920×1080。每种玩法至少一整局，人数从 2 到最多都碰到一次：

| 玩法 | 该按 | 不该按 |
|---|---|---|
| 经典 | 一种水果正好 5 个 | 4 个、6 个，不同水果凑成 5 个 |
| 小丑 | 两张同色笑脸 | 一笑一哭，两张哭脸 |
| 极限 | 猪；两张一样的水果牌；象配香蕉、李子、青柠；猴配香蕉、李子、草莓 | 有象又有草莓、有猴又有青柠，这时有猪也不能按 |
| 音乐派对 | 水果、颜色、乐器有两样相同；唱歌的李子 | 只有一样相同 |

每种玩法故意按错 3 次、按对 3 次，核对说明写的原因对不对、牌数对不对。再查：
- 随时能说清：轮到谁、刚才发生了什么、我能做什么。说不清就截图。
- 抢铃时屏幕有没有东西乱动、挡牌、挡铃，或提前露出答案。
- 连点铃 20 下，不能连着罚很多次。长按、两只手指同时按、按住空格不放，都只算一次。
- 两个窗口同时按，只有一个人拿到牌，另一个不罚。
- 一个窗口断网 10 秒再连、断网 60 秒再连、直接刷新，都能回到原座位继续。
- 翻完最后一张还能抢；没有暗牌又按错会出局；只剩两人出现“最后一次铃”。
- 全程所有人牌数加起来：经典、小丑、音乐派对 56，极限 72（要算桌上和铃下面的）。
- 静音、左右对调、减少动态、规则页、说话、再来一局都有效。

## 报告
写 `D:\claude-tmp\hg-qa\报告.md`：版本号；每一条写通过、没通过或没跑；没通过的写玩法、人数、屏幕、步骤、原始报错和截图路径。最后一行只写 `结论：全部通过` 或 `结论：有问题`。
