# UNO 牌桌：画面和演出怎么拼起来的

- **场景图**：`scripts/un-stage/scene.py`（Blender）渲染竖版 `p`、横版 `w` 两张派对桌，各分三层放在 `apps/web/src/un/props`：`table` 桌子本体，`light` 灯光（只有透明度，网页当遮罩染成当前颜色），`core` 灯管白芯。重新渲染：`bash scripts/un-stage/render.sh <临时目录>`。
- **坐标**：桌子在图里的位置写在 `un/track.ts`，`Scene.tsx` 按它摆图和方向箭头，`layout.ts` 按它摆座位、牌堆。改了模型要一起改。
- **座位和手牌**：全部由 `layoutTable()` 算，CSS 只管样子。手牌放不下时分两三行，每张左上角的数字始终露着。
- **演出顺序**：`staged.ts` 把服务器的每一步排队，`before`（牌飞过去）→ 换画面 → `after`（落地效果）。积压超过 4 步直接跳到最新。减弱动态时不排队，立刻更新。
- **动画和灯光**：都在 `director.ts`，只动位移、旋转、透明度；灯光跟着动作走，没有常亮的追光。动画变长时，人机等待时间（`apps/server/src/un-rooms.ts` 的 `showTime`）要一起改。
- **牌面**：沿用 `/assets/un/cards`，没有改。
- **全部打完才结束**：规则开关 `playOut`，默认关。
- **验收**：`npm run build` 后跑 `OUT=output/un-playout npx tsx scripts/verify-un-playout.ts`（可加 `ONLY=play` 或 `ONLY=watch` 只跑一半）。它打完普通房、派对房整局，并从残局检查观战、人多时的座位名字和结算。
- **Flip 牌面要知道朝上的是哪一面**：演出里取牌图前先 `dress(view)`，刚刷新页面就出牌也一样。
