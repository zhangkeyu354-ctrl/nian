# 幸运四叶草大厅封面

用原创四叶草与四张方形词卡插画替换大厅占位 SVG。原稿在 `art-originals/so-clover/cover-source.png`。网页尺寸：`sc-card.webp` 720×540、31,270 字节；`sc-wide.webp` 1120×630、37,082 字节。大厅通过现有 `Cover` 组件按内容指纹加载，`GameHall.tsx` 的后备图也指向新素材。

390×844 大厅实测截图：[cover-hall-390.png](cover-hall-390.png)。自动化确认 `sc-card.webp` 成功解码，实际地址带内容指纹 `?v=d74e3467`。封面与其他游戏卡片并排显示时没有裁切主体。

检查：`npm run build` 通过；`npm run typecheck` 通过。`npm test` 全仓运行超过 12 分钟，已报告忍者之夜 3 项、狗运当骰 1 项人机测试失败，均不在本次改动范围；因这些失败已使全仓检查无法通过，终止该次运行，没有完整测试汇总。封面本身由浏览器实测加载与解码确认。
