# Gemini 全站找 bug（第四轮 · 真人视角）— 2026-12-07

- 工作树 / 分支：`E:\DBD-bug-hunt-4` / `gemini/bug-hunt-4`（基于最新 `origin/main` `78c28c9b`）
- 遵守边界：**仅新增测试脚本与本报告，未修改任何游戏代码**；未合并、未推 `main`。
- 测试脚本目录：`scripts/bug-hunt-4/`（含 `ui-audit.ts`、`proof-rk-54f0e5c.ts`、`proof-dc-818cc76.ts`、`hunt-timers.ts`、`repro-stale-deadlines.ts`、`hunt-visual-all32.ts`、`hunt-midgame-all32.ts`）。
- 本地截图目录：`docs/bug-hunt-4/`（未入库，避免膨胀 `main`）。

---

## 一、检查有效性证明（旧版本复现）

在正式检查 `origin/main`（`78c28c9b`）前，先用独立 detached 工作树在指定旧提交上验证检查能力，两条均实测命中：

### 1. `54f0e5c` 拉密（牌旁冒出「暂离 / 解散房间」）
- 命令：`scripts/bug-hunt-4/proof-rk-54f0e5c.ts`（`390×844` 房主 + 普通玩家双视角）
- 截图：`docs/bug-hunt-4/proof/54f0e5c-rk-host.png`、`docs/bug-hunt-4/proof/54f0e5c-rk-guest.png`
- 真实输出节选：
```text
=== PROOF RK (54f0e5c) ===
Host issues:
  - [P1 DUPLICATE_BUTTON] 54f0e5c-rk-host: 按钮「暂离」在页面上重复出现 15 次
  - [P1 DUPLICATE_BUTTON] 54f0e5c-rk-host: 按钮「解散房间」在页面上重复出现 15 次
  - [P0 STRAY_ROOM_BTN] 54f0e5c-rk-host: 房间操作按钮异常出现在牌/卡区域旁 (28处，如 暂离 inside <div.rk-rack-tiles>; 解散房间 inside <div.rk-rack-tiles>)
Guest issues:
  - [P1 DUPLICATE_BUTTON] 54f0e5c-rk-guest: 按钮「暂离」在页面上重复出现 15 次
  - [P0 STRAY_ROOM_BTN] 54f0e5c-rk-guest: 房间操作按钮异常出现在牌/卡区域旁 (14处，如 暂离 inside <div.rk-rack-tiles>)
```

### 2. `818cc76` 截码战（超时后下一轮一开局即被跳过、线索全空）
- 命令：`scripts/bug-hunt-4/proof-dc-818cc76.ts`（第 1 轮 0 队交线索、1 队拖到 180s 超时 -> 猜码 -> 结算页无人点继续等 90s 自动进入第 2 轮）
- 真实输出：
```text
[Round 1 CLUE] Team 0 submitted. deadline=1180000 (delta=180000ms, DC_SAND_MS=180000)
[Round 1 CLUE timeout] fired at +180s -> phase=GUESS round=1
[Round 1 GUESS done] -> phase=RESULT round=1 deadline=1450000
[Round 1 RESULT auto-advance] fired at +90s -> phase=CLUE round=2 deadline=1450000
[Round 2 entry] round=2 phase=CLUE clues=[null,null] deadline=1450000 now=1450000
=== PROOF DC (818cc76) ===
Detected bugs: [
  "BUG: 第 2 轮 CLUE 刚开局无人交线索却残留过期 deadline=1450000 (now=1450000)",
  "BUG: 第 2 轮刚开局 1 秒就被立刻超时跳过！(2:CLUE -> 2:GUESS, clues=[[\"\",\"\",\"\"],[\"\",\"\",\"\"]])"
]
```

---

## 二、最新 `origin/main`（`78c28c9b`）发现的 Bug 清单（按严重程度排序）

### 【规则/计时错误 · 严重】

1. **`jx` 撞词大作战 — 超时进 `ROUND_END` 未清 `deadline`，1 秒后立刻跳轮（与 `5894770e` 截码战根因完全相同）**
   - **视角**：服务端（全体玩家受影响）
   - **根因**：`apps/server/src/jx-rooms.ts:184-193`，`tick()` 先写 `this.file.deadlineKey = ""` 再调 `this.resetDeadline(now)`；当 `timeoutJX()` 把状态推进到 `ROUND_END`（此时 `nextReady.length === 0`，计算出的 `key` 为 `""`）或 `CHOOSE`/`WRITE`/`FINISHED` 时，`key === this.file.deadlineKey`（`"" === ""`）直接 `return`，**未把 `this.file.deadline` 清为 `null`**。
   - **复现步骤**：4 人局正常选题写词进入 `MATCH` -> 拖延到 `MATCH` 超时 -> 进入 `ROUND_END` 后无人点继续，下一秒 `tick()` 立即再次触发 `timeoutJX()` 跳过 `ROUND_END` 直接进入下一轮 `CHOOSE`。
   - **复现脚本**：`npx tsx scripts/bug-hunt-4/repro-stale-deadlines.ts`

2. **`md` 妙语点睛 / `tw` 双胞胎 / `ww` 一智千金 / `fl` Flip 7 / `hd` 犯人在跳舞 / `nn` 忍者之夜（共 6 款）— 超时终局后未清 `deadline`，服务端每秒死循环触发 `tick()` 写盘并广播**
   - **视角**：服务端 + 全体玩家（终局页 & 再来一局大厅）
   - **根因**：同上！这 6 个房间文件（`md-rooms.ts:184-209`、`tw-rooms.ts:218-295`、`ww-rooms.ts:183-246`、`fl-rooms.ts:157-168`、`hd-rooms.ts:159-170`、`nn-rooms.ts:151-162`）均在 `tick()` 里先置 `deadlineKey = ""` 再调 `resetDeadline(now)`（`md` 的 `voteKey`/`voteDeadline` 同样问题），导致超时进入 `FINISHED` 时 `key === ""` 短路、过期 `deadline` 永久残留。
   - **实测结果**：`repro-stale-deadlines.ts` 在 6 款进入 `FINISHED` 后再推进 5 秒，**6 款全部 5/5 连续触发 `tick()`**（每 1 秒 `version++`、写 JSON 文件落盘、广播 `*:update`），且房主点「再来一局」回大厅后 `deadline` 仍非空。
   - **复现脚本**：`npx tsx scripts/bug-hunt-4/repro-stale-deadlines.ts`

### 【显示错误 · 较重】

3. **`ss` 汽水走私犯 — 派对房准备页「随机指定」按钮被座位区截断/遮挡**
   - **视角**：房主视角（`390×844` 派对房进入）
   - **复现步骤**：派对房 3 人选「汽水走私犯」进入准备页，查看设置卡片底部「首位警长」下方。
   - **现象**：「随机指定」按钮被下方 `div.ss-seat` 盖住，只露出一小条顶部紫色边框，玩家无法看清或点击。
   - **截图**：`docs/bug-hunt-4/screens/ss/02-party-host.png`

4. **`wt` 女巫镇 — 派对房准备页「📖 规则说明」被底栏挡住、「开始游戏」黑字配深底看不清、座位角标轻微重叠**
   - **视角**：房主 + 普通玩家双视角（`390×844` 派对房进入）
   - **复现步骤**：派对房 4 人选「女巫镇」进入准备页。
   - **现象**：① 「📖 规则说明」被 `div.wt-dock-hint` 遮挡（房主与普通玩家均被 `elementFromPoint` 检出）；② 房主底部「开始游戏」按钮深色字配深蓝底几乎无法辨认；③ 12 人圆桌 1 号位与 2/12 号位角标轻微重叠。
   - **截图**：`docs/bug-hunt-4/screens/wt/02-party-host.png`、`docs/bug-hunt-4/screens/wt/03-party-guest.png`

5. **`dd` 秒懂 — 局中画图界面红色主提交按钮被挤出 390×844 首屏**
   - **视角**：房主视角（`390×844` 派对房局中画图阶段）
   - **复现步骤**：派对房 3 人开局进入 `DRAW` 阶段（画手视角）。
   - **现象**：倒计时提示下方红色提交按钮仅露出顶部约 8px 边缘，玩家在限时抢画时必须先下滑页面才能点击完成。
   - **截图**：`docs/bug-hunt-4/screens/dd/04-mid-host.png`

### 【显示错误 · 轻度】

6. **`nd` 脑洞量表 — 局中「换一题」按钮被拉伸成巨型椭圆 + 准备页底部标注重叠/穿线**
   - **视角**：房主视角（`390×844` 派对房）
   - **现象**：① 局中选题页「两题都玩过，换一张（还剩 2 次）」虚线按钮被纵向拉成 ~150px 高的大椭圆穿进底栏（`docs/bug-hunt-4/screens/nd/04-mid-host.png`）；② 准备页底部 1 号位「我」标与队长皇冠重叠、右侧「一起赢」被黄色横线穿过（`docs/bug-hunt-4/screens/nd/02-party-host.png`）。

7. **`hd` 犯人在跳舞 — 局中行动玩家头像顶部「思考中」角标被裁切**
   - **视角**：房主视角（`390×844` 派对房局中）
   - **现象**：顶部玩家「可可」头像上方的黄色「思考中」标签上半截被容器切掉。
   - **截图**：`docs/bug-hunt-4/screens/hd/04-mid-host.png`

8. **`ps` 奥秘小队 — 右侧手牌最末行文字被裁切 + 顶栏标题竖排 + 表情钮叠压玩家卡片**
   - **视角**：房主视角（`390×844` 派对房局中）
   - **现象**：底部第 4 张牌「愤怒 (28)」末行「牌」字被卡片底边截半；顶栏「奥秘小队」挤成 4 行竖排单字；右侧浮动表情按钮 😊 压在 3 号玩家卡片右上角。
   - **截图**：`docs/bug-hunt-4/screens/ps/04-mid-host.png`

9. **`tp` 传情画意 & `fa` 纽约伪画家 — 准备页房主昵称「（我)」被「• 已准备」截断**
   - **视角**：房主视角（`390×844` 派对房准备页）
   - **现象**：1 号座位卡片内「葡萄（我)」/「柚子（我)」右半截被「• 已准备」挤掉。
   - **截图**：`docs/bug-hunt-4/screens/tp/04-mid-host.png`、`docs/bug-hunt-4/screens/fa/04-mid-host.png`

### 【体验与文案问题】

10. **`xb` 瞎掰王 — 从派对房刚进入即弹出「操作太快，请稍候」误报**
    - **视角**：房主视角（`390×844` 派对房进入）
    - **现象**：未做任何连续点击，刚切入准备页顶部即出现「操作太快，请稍候」错误条。
    - **截图**：`docs/bug-hunt-4/screens/xb/02-party-host.png`

11. **`ma` 魔法运动员 — 派对房内暴露局域网 IP 链接及开发测试文案**
    - **视角**：房主视角（`390×844` 派对房准备页）
    - **现象**：房间号下方直接显示 `http://192.168.x.x:3352/?game=ma&room=...`，且界面保留「人机会很快地随机做选择，主要用来测试。」「来自评测文章，待核对」等开发说明。
    - **截图**：`docs/bug-hunt-4/screens/ma/04-mid-host.png`

12. **多款游戏（`dc`/`md`/`jx`/`fl`/`hd`/`cs`/`dm`/`cn`/`tp`/`fa` 等）— 派对房内仍显示「< 大厅」/「离开」入口**
    - **视角**：房主 + 普通玩家（派对房内）
    - **现象**：顶部已有派对栏「< 派对房」，游戏内部仍显示「< 大厅」「< 桌游合集」「离开」，玩家误点易脱离派对房。

---

## 三、32 款游戏截图清单与人工看图记录（「看到了什么」）

> 每款本地均保留 `docs/bug-hunt-4/screens/<id>/` 下的 `01-lobby.png`、`02-party-host.png`、`03-party-guest.png`、`04-mid-host.png`、`05-mid-guest.png`（部分游戏结算截图亦见 `docs/deep-test/<id>/`）。以下为人工逐款查看截图后的真实记录：

| 游戏 | 截图目录 | 人工看图：「看到了什么」 |
|---|---|---|
| `sc` 幸运四叶草 | `screens/sc/` | 准备页清晰显示 3 人座位、人数/干扰卡设置与准备按钮；无重叠截断（派对入座未自动准备属规则/适配器设计）。 |
| `fl` Flip 7 | `screens/fl/` | 局中牌桌清晰展示第 1 轮牌堆 92、翻出的粉色「第二次机会」卡、底部 1–7 槽位与表情/剩余牌/规则按钮，无遮挡。 |
| `hd` 犯人在跳舞 | `screens/hd/` | 局中 4 张手牌（谣言/犯人/不在场证明/交易）与牌桌清晰，但顶部玩家「可可」头像上方「思考中」角标被裁切（见 Bug #7）。 |
| `sp` 狗运当骰 | `screens/sp/` | 局中首次进入弹出 4 步教学卡（含「下一步」「跳过」），背景把戏板清晰无溢出。 |
| `dc` 截码战 | `screens/dc/` | 准备页清晰展示白队/黑队分组、词库难度切换（标准/进阶）与随机分队按钮；派对内仍显示「< 大厅」「离开」（见 Bug #12）。 |
| `tw` 双胞胎 | `screens/tw/` | 局中 11 张配对图片、88s 圆形倒计时、顶部 3 名玩家进度与底部 5 对+烂苹果槽位清晰完整，无裁切。 |
| `dd` 秒懂 | `screens/dd/` | 局中画布、题目「鸵鸟埋头」、画笔工具栏与 149s 倒计时清晰，但底部红色提交按钮被挤出首屏仅露约 8px（见 Bug #5）。 |
| `nn` 忍者之夜 | `screens/nn/` | 局中轮抽 3 张忍者牌（密探 1 / 隐士 1 / 隐士 5）、顶部 5 阶段条与 43s 倒计时完整清晰，无重叠。 |
| `ps` 奥秘小队 | `screens/ps/` | 局中 4 人出牌区与 4 张手牌清晰，但第 4 张「愤怒」末字「牌」被底边裁切、顶栏「奥秘小队」竖排 4 行、表情按钮压住 3 号玩家卡片右上角（见 Bug #8）。 |
| `tc` 巨嘴鸟 | `screens/tc/` | 局中 3 列水果牌（椰子/石榴）与堆叠点数表清晰可读，顶部对手状态与底部手牌区无遮挡。 |
| `du` 反转王牌 | `screens/du/` | 局中弹出 1/4 教学卡（含「下一步」「跳过」），背景牌桌与底部翻转/出牌区布局整齐。 |
| `sk` 骷髅王 | `screens/sk/` | 派对准备页完整展示人数/计分/轮数模式与 4 项扩展开关，无重叠（开始按钮在折叠区下方可滚达）。 |
| `ww` 一智千金 | `screens/ww/` | 局中第 1/7 题「Hello Kitty 诞生于哪一年？」、58s 倒计时、数字键盘与「亮出答案」按钮布局整洁无裁切。 |
| `md` 妙语点睛 | `screens/md/` | 局中挑词页清晰展示「故事」「口琴」两张大词卡、88s 倒计时与圆角虚线换词按钮，排版美观无遮挡。 |
| `jx` 撞词大作战 | `screens/jx/` | 局中选题页清晰展示 3 条候选话题按钮与下方 3×3 九宫格答题板，色彩明快无裁切。 |
| `ba` 黑A 510K | `screens/ba/` | 局中 13 张扑克手牌双排完整显示、角标清晰不重叠，桌中出牌区、41s 倒计时与提示/过牌/出牌按钮整齐。 |
| `cs` 犯罪现场 | `screens/cs/` | 局中鉴证专家身份卡与 4 块案发地点板清晰可读，无遮挡。 |
| `bf` 魔王试炼 | `screens/bf/` | 派对进入后展示「序章·城堡来信」剧情立绘与「点击屏幕继续」提示，画面完整无裁切。 |
| `ta` 星际威胁 | `screens/ta/` | 局中选角轮播卡片「席格蒙」、身份提示与「选 席格蒙」主按钮清晰可读，无溢出。 |
| `kb` 卡里巴湖 | `screens/kb/` | 局中水塘 1–8 号动物站位、中间老鼠赶大象提示与底部 5 张动物手牌清晰，无角标遮挡。 |
| `nd` 脑洞量表 | `screens/nd/` | 局中「换一张」虚线按钮被拉成大椭圆穿进底栏；准备页 1 号位「我」标与皇冠重叠、「一起赢」被黄线穿过（见 Bug #6）。 |
| `ss` 汽水走私犯 | `screens/ss/` | 局中警长视角两只手提箱与底部玩家瓶盖状态清晰；但准备页「随机指定」按钮被座位区截断遮挡（见 Bug #3）。 |
| `rk` 拉密 | `screens/rk/` | 局中 14 张数字牌与公共桌面干净清晰，已确认 `78c28c9` 修复后牌旁不再出现任何「暂离/解散房间」按钮。 |
| `xb` 瞎掰王 | `screens/xb/` | 局中 7s 闭眼倒计时画面清晰；但从派对房刚进入准备页即在顶部弹出「操作太快，请稍候」错误条（见 Bug #10）。 |
| `wt` 女巫镇 | `screens/wt/` | 局中 4 人黎明界面清晰；但准备页「📖 规则说明」被底栏挡住、「开始游戏」深色字几乎不可读、12 人圆桌 1/2/12 号角标轻微重叠（见 Bug #4）。 |
| `tp` 传情画意 | `screens/tp/` | 准备页主视觉与人数选择清晰，但 1 号房主昵称「葡萄（我)」被右侧「• 已准备」截断（见 Bug #9）。 |
| `fa` 纽约伪画家 | `screens/fa/` | 准备页主视觉与人数选择清晰，但 1 号房主昵称「柚子（我)」被右侧「• 已准备」截断（见 Bug #9）。 |
| `rr` 眼疾手快 | `screens/rr/` | 局中大圆盘题图与底部 5 个物品按钮清晰无遮挡（右上退出按钮为英文 `EXIT`）。 |
| `dm` 请留遗言 | `screens/dm/` | 准备大厅 4 人圆桌与随机排座按钮布局整齐无裁切。 |
| `dbd` 黎明杀机 | `screens/dbd/` | 准备页阵营选择（逃生者/杀手）、3 名玩家列表、地图选择与人数切换清晰无遮挡。 |
| `cn` 行动代号 | `screens/cn/` | 准备页房间号、队长规则切换、红/蓝两队加入卡片清晰无溢出。 |
| `ma` 魔法运动员 | `screens/ma/` | 准备页结构清晰，但在派对房内仍显示局域网 IP 链接且残留「主要用来测试」「待核对」等开发文案（见 Bug #11）。 |

---

## 四、未覆盖 / 不适用项如实说明

- **无倒计时机制的游戏（B 项不适用）**：`tc`、`du`、`ps`、`sk`、`sp`、`bf`、`ta`、`dbd`、`ma` 等无强制阶段倒计时或由引擎按步推进，不适用 B 项拖延超时自动推进检查；本次 B 项重点实测了带服务端 `deadline`/`tick()` 的房间（`dc`、`jx`、`md`、`tw`、`ww`、`fl`、`hd`、`nn`、`nd`、`sc`、`ss`）。
- **C 项高阶操作**：房主踢人、解散房间、同昵称换设备重进（同意/拒绝）在 `scripts/deep-test/test-site-features.ts` 已实测；本轮 `hunt-visual-all32.ts` 在 32 款局中执行了可见规则/菜单/音效按钮点击与普通玩家中局刷新重检，但未对全部 32 款逐一执行「双人并发抢点同一按钮」压测。
- **结算页截图**：本轮重点补充了 32 款**准备页 + 局中牌桌**人工逐张看图；32 款结算页双视角截图已由第三轮在 `docs/deep-test/<id>/` 完整核查（其中 `cs`/`xb`/`cn` 经人工复核无遮挡）。

---

## 五、收尾校验

- `npm run typecheck`：
```text
> dbd-boardgame-private@0.2.2 typecheck
> tsc --noEmit

TYPECHECK_EXIT=0
```

- `npm test -- --maxWorkers=4 --testTimeout=30000 --reporter=dot`：
```text
 Test Files  223 passed | 1 skipped (224)
      Tests  2472 passed | 1 skipped (2473)
   Start at  17:55:36
   Duration  403.97s (tests 97%, import 2%, transform 1%)

TEST_EXIT=0
```

- `git diff --stat origin/main...HEAD`：仅包含 `scripts/bug-hunt-4/`、`docs/bug-hunt-4/*.json` 与本报告，**0 行游戏代码改动**（所有截图留存本地 `docs/bug-hunt-4/`，未入库）。
