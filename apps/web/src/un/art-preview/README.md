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

第二阶段文件在 `assets/un/drafts/`：Flip 为现模板的四种暗色调色稿，含 0–9/skip/reverse/draw2；其中 draw2 不代表 Flip 的正式牌组。No Mercy 七张仅为构图/符号草稿，不能当作最终实物复刻或规则数据。

生成：`python scripts/build-un-art.py`；音频：`python scripts/build-un-audio.py`（Python 需 Pillow、numpy、opencv-python-headless、imageio-ffmpeg）。不改 npm 依赖。启动 Vite 后 `npx tsx scripts/verify-un-art.ts`，会渲染 cover.svg 成 720×540 的 cover.webp，并生成浏览器证据与全部对比页。

**视觉状态仍待 Claude/用户审核。** 原始照片分辨率不足，不能把“程序验收通过”当作“1:1 视觉验收通过”。详见交接报告。
