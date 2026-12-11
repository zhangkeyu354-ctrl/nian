# 吹牛酒馆封面制作记录

画法：内置 image_gen 原创复古绘本／木刻版画插画；Pillow 后期排字，思源宋体 850 字重，纸色标题与朱红阴影。无模型生成文字。

生成提示词核心：16:9 original storybook woodcut / mid-century lithograph tavern poster, matte gouache and paper grain, four expressive human patrons (sly laughing woman, suspicious mustached man, startled red-haired man, nervous man trembling with a tiny cup), warm dim wooden tavern. Three red gingham facedown cards; four faceup cards with bread, cheese, apple and mouse icons. Four groups of six small liquor cups, one teal poison cup per group. Upper quarter quiet dark wall for later typesetting. Ink #2a211c, paper #f3e6c9, vermilion #c2452d, mustard #d69a35, teal #3f6b67, wood #8a5631. No text, English, logos, animal patrons, firearms, glossy 3D or watermark. Simple correct anatomy, uncluttered composition, central storytelling suitable for 4:3.

- tavern-master.png：内置生图原稿。
- lt-card.png / lt-wide.png：2 倍尺寸排字原稿。
- build-covers.py：运行 `python art-originals/liars-tavern/build-covers.py` 重建；依赖 Pillow 和 Windows 思源宋体。
- 发布文件：720×540 card（117836 bytes）、1120×630 wide（139820 bytes）。
- card 使用完整横向场景，上方扩展同一墙面纹理，保留四人；标题避开左上 120×90 区域。
- 两张 WebP 已逐张目视检查，中文正确、人物正常、未裁掉关键游戏元素。

未切分支、未提交、未推送。只替换封面与本目录制作资料。

大厅检查：已运行 npm.cmd run verify:lobby；退出 1，仅报告仓库已有 itb、jx、ba 各缺 card/wide 共 6 个封面文件。本任务 lt 两图没有报告问题。已查看 home.png 截图；未修改任务范围外游戏。
