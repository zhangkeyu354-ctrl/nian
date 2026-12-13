# UNO 美术组件（无规则与联机）

入口：`/?view=un-art`。仅 main.tsx 增加一个 lazy 预览路由，大厅列表未修改。

```tsx
import { cardArt } from '../card-art.ts';
// URL helper accepts art IDs, not game-engine types.
<img src={cardArt('red', '7')} alt="红色7" />
<img src={cardArt(null, 'wild-draw4')} alt="万能+4" />
```

需要控制色盲层时使用 `ArtCard`（可信本仓库 SVG 内联，无网络请求）：父元素添加 `.un-no-colorblind`，隐藏 `.colorblind-mark`。每次实例用 React useId 重写 SVG 内部 ID，避免多个数字牌共用路径。外部 `<img>` 的内部图层不会受到父页 CSS 控制；不要声称只改 img 的 class 就能关图层。

`ColorWheel` 仅调用 onChoose；`UnoBurst` 按 serial 变化重播 0.6 秒动画；`ResultDraft` 的胜者、头像、分数与剩余牌均由调用者提供，本组件不计算胜负。`Fan` 是可选牌的验收样稿：卡宽 100px，步距 28px；20 张时仅手牌区域横向滑动。

音效位于 `/assets/un/sfx/{id}.mp3`。预览仅响应用户点击播放、不自动播放，同时只播放一个声音；提示音不是人声喊话。Claude 接入时沿用全站静音设置，本次不添加游戏音频行为。

方向环与桌布分开，保证弃牌/摸牌区域没有印死的占位图：`direction-ring.svg` 可用 transform 旋转/镜像；`table.webp` 仅提供平滑暗色毡面光照，无噪点。

第二轮无情版成品位于 `assets/un/cards/no-mercy-*.svg`：3 种彩色牌各四色，以及 4 种万能牌，共16种实用组合；3个无颜色后缀的旧文件名为兼容别名。`cardArt(color, 'no-mercy-colored-draw4' | 'no-mercy-discard-color' | 'no-mercy-skip-all')` 需要颜色；`cardArt(null, 'no-mercy-draw6' | 'no-mercy-draw10' | 'no-mercy-reverse-draw4' | 'no-mercy-color-roulette')` 取万能图。Flip 仍在 drafts，未定稿；旧 No Mercy 草稿留作对比，游戏应取 cards。

本轮六张返工经典牌的 URL 附 `?v=art-r2-20261214`，避免手机继续命中旧 SVG 缓存。49 张已通过牌的图像字节及 URL 都不变。ArtCard 内联读取会去掉 URL 查询参数。

第二轮只运行 `python scripts/build-un-art-round2.py`，保留通过的49张牌。若从第一轮全部重建，则先运行 build-un-art.py、再运行 build-un-art-round2.py。音频生成脚本保持原样，本轮不修改声音、封面或桌布。第二轮检查：启动本地预览后 `npx tsx scripts/verify-un-art-round2.ts`；可用 UN_ART_URL 指定静态构建验收服务。证据在 docs/uno/round2/。Python 需 Pillow、numpy、opencv-python-headless，不改 npm 依赖。

**视觉状态仍待 Claude/用户审核。** 原始照片分辨率不足，不能把“程序验收通过”当作“1:1 视觉验收通过”。详见交接报告。
