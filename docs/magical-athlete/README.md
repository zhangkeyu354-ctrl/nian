# 魔法运动员（第二款游戏）· 交接说明（2026-10-20，Claude）

## 先说结论：为什么没有直接用 cameronnayeri/magical-athlete
那个仓库是「数字桌面」：不自动结算任何能力，玩家自己拖棋子；联机靠 Supabase；
最关键的是它的 30 张「官方」角色是作者**凭记忆写的**（代码注释自己也这么说）——
和 2025 版 36 人对比，24 个名字根本不存在（刺客、炸弹人、吸血鬼……），剩下 6 个能力也都写错。
所以只参考了它的流程（选秀 → 出场 → 比赛 → 结算），代码和数据都没有用。

## 入口
- 首页 `/` 现在是**桌游合集大厅**（`apps/web/src/GameLobby.tsx`），选黎明杀机或魔法运动员。
- 魔法运动员：`/?game=ma`（建房/加入），`/?game=ma&room=XXXX`（房间）。
- 黎明杀机原有入口不变：`/?online=1`、`/?room=XXXX`、`/?hotseat=1`、`/?view=...`、测试 `preset`。
  唯一变化：本机打开根地址不再直接进热座（改用 `/?hotseat=1`；三个 verify 脚本已同步）。

## 结构
| 位置 | 内容 |
|---|---|
| `packages/magical-athlete/src/racers.ts` | 36 名选手数据（中英名、技能、说明、来源、状态）。飞艇 CHECK_REQUIRED，不进选秀。 |
| `packages/magical-athlete/src/tracks.ts` | 两面赛道；狂野赛道格子位置待确认（填好 `specials` 并改 status 即开放）。 |
| `packages/magical-athlete/src/engine.ts` | 规则引擎，纯函数 `reduceMA(state, command)`。 |
| `packages/magical-athlete/src/privacy.ts` | `viewForMA`：隐藏牌堆、随机数、重放快照、别人的秘密出场选择、别人的待决定选项。 |
| `packages/shared/src/ma-protocol.ts` | 联机协议，事件名 `ma:*`。 |
| `apps/server/src/ma-rooms.ts` | 房间：昵称加入 → 房主设分值 → 开始；存档 = 种子 + 命令列表，重启重放。存到 `data/ma-rooms/`（`MA_DATA_DIR` 可改）。 |
| `apps/web/src/ma/` | 界面：建房/加入、房间、选秀、秘密出场、跑道、决定面板、记录、最终成绩。 |

和黎明杀机**完全不共用**规则代码与房间存档；只共用同一个 Node/Socket.IO 服务器（`main.ts` 加了一行 `attachMagicalAthlete`）。
文档建议的「房间加 game 字段」改成了「事件名加 ma: 前缀的独立房间」，这样一行黎明杀机的 rooms.ts/protocol.ts 都不用改。

## 引擎怎么处理中途选择
每个「单元」（赛前结算、某人的一个回合）从快照开始确定性执行。需要有人选择（重掷？决斗？跟上？）时抛出 Need，
状态停在那里并给出 `pending`。回答后从快照带全部回答重放这个单元——随机数也在快照里，所以结果一样。
新增能力时只需在相应时机调用 `ask(...)`，不用写「从中间继续」。

结算顺序按规则书：赛道格 → 当前玩家 → 顺时针其他人。能力发动统一走 `fire()`（顺便让挪挪蹭 1 格，并做循环保护）。

谁都动不了时本场立刻结束，没冲线的不拿剩下的分（规则书 p23 Fiddly Details #5）。`raceIsStalled()` 把所有选项和随机骰点推演完，确认局面闭环且没人移动才结束，不按回合数截断。同一局面再次出现（或固定骰）时，来回移动也算：只要全部闭环、没人能冲线就结束，这是 2026-11-25 的房规，不是规则书原文。推演额度包含嵌套的插队推演，保证单步不会卡住服务器。只对有 `settings.endStalledRace` 的新局生效，旧存档照旧重放。

## 测试
- `packages/magical-athlete/test/racers.test.ts`：36 人的能力逐个测试（固定骰子点数）。
- `packages/magical-athlete/test/simulation.test.ts`：3–6 人各 25 局随机整局打完；隐私检查；可重放。
- `apps/server/test/ma-rooms.test.ts`：房间流程、防重复提交、重启恢复。
- `npm run verify:ma-browsers`：两部手机浏览器从首页点进去打完整整四场并再开一局；`MA_PARTY=1` 走派对房，其他选项见脚本开头。

## 待办
见 `RULE_QUESTIONS.md`：奖牌分值、狂野赛道格子、第二弯道（飞艇）、2/3 人双选手变体，以及几条需要裁定的边界情况。
中文译名来自第三方图鉴，标 DRAFT，等你确认。

## 美术（2026-10-20 接入 Codex 美术包）
- 来源包：`assets/magical-athlete-production-v1/`（只提交了说明、清单、坐标与校验脚本；图片在下面的运行时目录，避免重复）。Codex 交接：`docs/handoff/魔法运动员_美术资源交接_2026-10-20.md`。
- 运行时素材：`apps/web/public/assets/magical-athlete/`（中英卡 WebP、头像、透明棋子、两面棋盘 WebP + 手机版、坐标 JSON、骰面、标记、卡背、大厅封面、技能书 PDF），共约 14 MB。
- 原版插画：CMYK / Angela Kirkwood。用户决定公开上线（见 RULE_QUESTIONS MA-ART）。
- `Track.tsx` 改为原版横长棋盘 + `boards/coordinates.json` 定位；手机上棋盘左右滑动并自动跟随当前选手。棋子身份始终用 `racer`（神秘蛋/双胞胎/山寨猫不换棋子）。
- `assets/magical-athlete-generated-v1/`（原创风格候选）没有提交，仍留在用户电脑。

## 比赛动画与可读性（2026-10-20 晚，按试玩反馈）
- 引擎每条记录可带结构化事件 `fx`（`types.ts` 的 `Fx`）：掷骰、决斗、技能发动、移动（起点/终点）、传送/位置调整、摔倒、淘汰、冲线、开场。`text` 为空的条目只给动画用，记录区不显示。
- 界面 `apps/web/src/ma/playback.ts`：把新到的事件排队依次播放 —— 屏幕中央大骰子（先转动再落定，大字「掷出 N」）、顶部横幅「谁的谁发动技能【技能名】+ 效果」、棋子逐格走（每格一跳，镜头跟着走的人）、冲线与开场提示。播放时棋盘显示动画位置，播完对齐服务器状态；点屏幕可跳过。打开页面时不重播历史。
- 自己的棋子脚下有玩家颜色光环和「我」字；比赛中顶部常驻「我的选手」（头像 + 技能全文，点开看卡）；点任何棋子或选手行也能看卡。
- 棋盘上方显示「第 N 场 · 温和/狂野赛道」和特殊格图例；狂野赛道（第二张地图）开场有专门提示。
- 比赛结束时等冲线动画播完再切到下一场选人。
- 用户房规 HR-MA-01：所有人数每人每场 1 名、每人选秀 4 名（2 人局不再选 8 张）。房间不再提供双选手选项。
- HR-MA-02 随机模式：`Settings.deal = "random"`（房间动作 `SET_DEAL`），开局直接每人随机发 4 名、全场不重复，跳过选秀。浏览器验证：`MA_DEAL=random MA_PLAYERS=n npm run verify:ma-browsers`。
- 手机竖屏默认「看整条赛道」：竖版棋盘按屏幕高度缩放到一屏内；「🔍 放大赛道」切换到放大可滑动模式。「我的选手」「场上选手」「比赛记录」都可以收起/展开（手机默认收起，选择会记住）；比赛中比分条压成一行。

## 界面更新（2026-10-21，用户试玩反馈）
- 棋子：按「脚」对准格子中心（`.ma-pawn` 的 transform 原点 84%），不再站在格线上；同格多人缩小错开（`crowd()`）。
- 手机竖屏默认「清晰棋盘」（`Track layout="grid"`）：每格从原版棋盘图上裁切，5 列；0–14 从左到右、15–29 从右到左（与原版两条长边方向一致，箭头格方向不反）；格子带编号与特殊格标签；最下一行是终点领奖台。可切回「原版棋盘」（放大、上下滑）。
- 引擎新增展示事件：每场结束 `fx.kind = "podium"`（1、2 名拿分；第 3 名 = 场上最靠前的未冲线选手，不计分；军师猜中自己时同一选手占 1、2 名），全部结束 `fx.kind = "champion"`。界面播放领奖台与总冠军（彩带 + 号角 + 欢呼）。
- 音效与震动：`apps/web/src/ma/sfx.ts`，Web Audio 现场合成（无音频文件），顶栏 🔊/🔇 开关；点按钮有声音/震动；按钮点下后转圈防重复点；轮到你时响铃、震动、顶部提示条；点屏幕只跳过当前一段动画（领奖台不会被连带跳过）。


## 立体赛场（2026-12-23）
规则和联机协议没改，只换画面和操作。
- 镜头：`camera3.ts` 是几何，`arena.ts` 每帧摆放（棋盘、草地各一层 `matrix3d`，纸板人按透视缩放，都是普通 DOM，不用 WebGL），`Arena.tsx` 决定看哪里。竖屏站在起点往远处看，横屏正对棋盘。
- 竖屏时操作区长高会盖住赛道下沿，赛道不重排，由镜头让位（`setCover`）。
- `Table.tsx` 比赛桌面，`Pick.tsx` 选秀和派选手，`Show.tsx` 全部演出，样式在 `table.css`；首页、候场和平面赛道的样式在 `ma.css`。
- `playback.ts` 仍是唯一的演出排程。分数、玩家条要等演完才变，不提前剧透。
- 平面赛道（`Track.tsx`）保留，菜单里可切换。骰子按站长决定用平面图。
- 立牌：`scripts/ma-stage/props.py`；标题字：`scripts/ma-stage/font.py`（得意黑，许可见 `title-font-OFL.txt`）。**界面加了新汉字要重跑字体脚本**，不然那个字会变成系统字体。
- 旧画面的一次性检查和截图脚本（`verify-ma-polish`、`verify-ma-motion-*`、`verify-ma-playback-release`、`verify-ma-first-three-art`、`capture-ma-*` 等）按旧页面元素写的，新画面不适用；现行的是 `verify-ma-browsers` 和 `verify-ma-afk`。

## 骰子和场内（2026-12-23，玩家反馈 3725）
- 骰子是 `ma/Die.tsx` 的立方体：六面一直都在，`table.css` 的 `mg-tumble` 只负责转，停下的朝向从第一帧就由服务器点数定好。**不要再在转动时换骰面图**，那就是「掷出 5 却先显示 2」的原因。骰面直接画在页面里，不下载图片。
- 立体赛道竖着看时，场内是 `props/<赛道>-ground.webp`（手绘地面）加标题大字 `t1`/`t2` 和小布景 `a`–`d`，由 `scripts/ma-stage/props.py`、`infield.py` 生成，位置写在 `board3.ts` 的 `SCENE`。横着看直接用原版棋盘图。
