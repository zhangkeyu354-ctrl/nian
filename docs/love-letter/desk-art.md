# 情书 · 夜书房牌桌

2026-12-22 重做。原来的 `court-desk.webp` 和六份叠加样式已删除。

## 画面
- `apps/web/src/ll/props/study-{p,w}.webp`：竖屏、宽屏各一张书房底图；`glow-{p,w}.webp` 是只有烛光的一层，网页叠上去改明暗，所以烛火能跟着演出一亮一暗。
- `seal.webp`：火漆印。全部由 `scripts/ll-stage/` 的 Blender 脚本自己建模渲染，没有用出版方的图。重渲：`bash scripts/ll-stage/render.sh <临时目录>`。
- `title.woff2`：思源宋体 Black 的子集，只含界面标题会用到的字，授权见 `title-font-OFL.txt`。标题里加了新字就重跑 `scripts/ll-stage/font.py`。玩家名字什么字都可能有，一律套 `.ll-name` 用系统字体。
- 牌面沿用原来的米色纸、编号、画像和规则文字，没有改样子。

## 代码
- `Table.tsx` 牌桌和操作；`cards.tsx` 牌面；`Study.tsx` 背景和拖牌手势；`table.css` 牌桌样式，`room.css` 入口、候场和规则，`fx.css` 演出层。
- `staged.ts`：服务器来的每一步排队，先在旧桌面上演完出牌，再换成新桌面，再演摸牌。私函没收起时停住。减少动态、页面在后台时直接显示最新一步。
- `director.ts`：每种角色的演出，只用公开记录和服务器发给本人的私函，别人的手牌公开前始终是牌背。
- `llBotPause`（`apps/server/src/ll-rooms.ts`）：人机的等待时间按上一张牌的演出长短来，改演出时长时一起看。

## 检查
- `scripts/verify-ll-browsers.mts`：默认关掉演出跑完整局，`LL_MOTION=1` 按真实速度带动画打。`LL_EDITION`、`LL_PEOPLE` 换版本和人数。
- `scripts/verify-ll-settlement.mts`：各版本的结算和特殊规则。
