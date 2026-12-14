# 「再来一局」宣传视频 · 阶段交接说明（HANDOFF）

更新时间：2026-12-14
分支：`antigravity/promo-video`（独立 worktree：`E:\DBD-BoardGame-Web\_wt\promo-video`，基于 `origin/main` `459e31ad`）
**铁律核对**：未改动任何游戏业务代码或仓库配置，所有新增文件均在 `promo-video/` 下。

## 1. 当前进度

- **阶段一：录素材（已完成，等待用户确认画面）**
  - 已完成全部 9 组真实网站本地联机录制（视口 `390×844`，`deviceScaleFactor: 3`，成片分辨率 `1170×2532`）。
  - 所有多人对局均由多个独立 Playwright `BrowserContext`（真人昵称：`阿猫`、`小熊`、`橙子`、`松果`、`栗子`）真实联机驱动，本地前后端通过 `vite.promo.config.ts` 动态分配空闲端口，不干扰其他进程，不连正式站。
- **阶段二：Remotion 粗剪 720p 预览（待用户确认阶段一后开始）**
- **阶段三：接入用户提供的商用音乐、重拍卡点精修并导出 1080×1920 H.264 成片（待做）**

## 2. 已产出的素材清单

目录：`promo-video/recordings/` 与 `promo-video/keyframes/`（时间轴元数据见 `promo-video/recordings/manifest.json`）：

| 编号 | 素材文件 | 关键帧截图 | 时长 / 高潮点 | 画面内容 |
|---|---|---|---|---|
| `00-hall` | `recordings/00-hall-full.png` | `keyframes/00-hall.png` | 整页高清长图 | 大厅全部 39 款桌游封面完整解码长截图（1170px 宽） |
| `01-lt` | `recordings/01-lt.webm` | `keyframes/01-lt.png` | 11.4s（高潮 @ 9.4s） | 骗子酒馆：4 人桌扣假牌 → 点揭穿翻出两张红桃 Q →「阿猫在吹牛！」试毒喝酒 |
| `02-dbd` | `recordings/02-dbd.webm` | `keyframes/02-dbd.png` | 20.5s（高潮 @ 17.5s） | 黎明杀机：地图全景 → 黑/红骰子翻滚检定 → 屠夫搬运移动与「挂上钩子」大横幅反馈 |
| `03-ma` | `recordings/03-ma.webm` | `keyframes/03-ma.png` | 35.5s（高潮 @ 31.5s） | 魔法运动员：赛道后段多人连续掷大骰子、技能触发并冲过黑白格终点线 |
| `04-wm` | `recordings/04-wm.webm` | `keyframes/04-wm.png` | 15.0s（高潮 @ 13.7s） | 文字麻将：手牌平滑拖动排牌 → 喊胡盖红章 → 全桌投票「准了」→ 作文本盖「优」亮牌 |
| `05-dc` | `recordings/05-dc.webm` | `keyframes/05-dc.png` | 7.6s（高潮 @ 5.2s） | 截码战：第 2 轮逐位点选对手密码并锁定 → 双队解码与「截获 +1」同屏揭晓 |
| `06-un` | `recordings/06-un.webm` | `keyframes/06-un.png` | 7.0s（高潮 @ 5.1s） | UNO：连续飞牌 → 对手打 +4 → 剩 2 张喊「UNO!」爆出徽章并反手叠 +4 升至「+8」 |
| `07-cb` | `recordings/07-cb.webm` | `keyframes/07-cb.png` | 14.5s（高潮 @ 13.1s） | 卡波：摸 7 偷看 → 对手摸 12 盲换飞牌 → 喊「Cabo」→ 全桌翻牌结算 |
| `08-party` | `recordings/08-party.webm` | `keyframes/08-party.png` | 13.4s（高潮 @ 10.0s） | 派对房：4 人依次入座、WebRTC 假麦克风驱动顶部语音圆环实时跳动 → 选游戏「带大家进入游戏」放大转场 |

## 3. 可直接运行的脚本

在 worktree 根目录（`E:\DBD-BoardGame-Web\_wt\promo-video`）执行：

```powershell
# 完整重录全部 9 组素材
npx tsx promo-video/scripts/record-all.ts

# 只重录某一个或几个片段（逗号分隔：hall,lt,dbd,ma,wm,dc,un,cb,party）
npx tsx promo-video/scripts/record-all.ts --only=lt
npx tsx promo-video/scripts/record-all.ts --only=dc,un
```

辅助文件：
- `promo-video/scripts/vite.promo.config.ts`：继承 `apps/web/vite.config.ts` 并注入动态空闲端口与本地代理。
- `promo-video/scripts/seed-hook.mjs`：仅在本地录制进程中按 `PROMO_SEED_FILE` 注入确定性开局种子，不碰正式服务器代码。
- `promo-video/scripts/find-seeds.ts`：内存快速筛选高光对局种子的工具脚本。

## 4. 下一阶段（阶段二 & 阶段三）待办

1. 在 `promo-video/` 下初始化独立 Remotion 工程（`1080×1920`, `30fps`），引用 `apps/web/public/assets/brand/title.woff2` 品牌标题字体与大厅深棕木纹暖色视觉体系。
2. 按分镜表拼装：
   - `0–3s` 开场（Logo +「再来一局」弹入 + 副标题「和朋友，再来一局。」）
   - `3–10s` 大滑屏（`00-hall-full.png` ease-in-out + `rotateX(8deg)` + 动态模糊 →「39 款桌游」冲屏）
   - `10–40s` 7 款实机画面（精致浮动手机外框 + 关键帧处 1.3x–1.6x 推镜 + 左上角大字游戏名与 ≤12 字卖点 + ≤0.4s 快速滑动/翻牌转场，后三款加速至 ~3s/款）
   - `40–46s` 派对房（`08-party.webm` +「开一个房间，语音不断，一局接一局。」）
   - `46–50s` 结尾（Logo、网址、「微信搜群：再来一局」、「打开浏览器就能玩，不用下载。」）
3. 阶段二先导出 **720p（720×1280）预览 MP4** 交用户审看并询问商用音乐文件；阶段三对齐音乐重拍导出 `promo-video/out/再来一局宣传片.mp4`。
