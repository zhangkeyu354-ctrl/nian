# 奥秘小队 Présages：牌面严格复刻（给 Codex）

## 一句话
把原版《Présages》的牌面**逐张照原版描摹复刻**。这是复刻，不是再创作：**构图、造型、线条、配色、金色烫金部分、星点装饰、边框花纹全部和原版一致**，原版没有的东西一样都不能加，原版有的一样都不能少。**不允许自由发挥、不允许「风格相近」的替代、不允许 AI 生图/AI 放大。**

## 要交的东西
`apps/web/public/assets/presages/art/` 下：

| 文件 | 内容 |
|---|---|
| `1.webp` … `35.webp` | 35 张牌的**无文字牌面**（30–35 号插画相同，只是角上数字不同） |
| `back.webp` | 牌背 |
| `aid-star.webp` `aid-moon.webp` `aid-diamond.webp` | 三种玩家提示卡（星 / 月 / 菱形） |
| `../../hall/ps-card.webp`（1200×900）、`../../hall/ps-wide.webp`（1600×900） | 大厅封面：参照原版盒子正面重画（不是直接贴照片） |

- 牌面尺寸 **700×1200**，WebP，每张 ≤ 120 KB。
- **「无文字牌面」= 原版牌面去掉所有文字**：保留边框、两个角的数字圆圈（**数字要画**，衬线体，和原版一样）、顶部中间的花色图标、插画、星点、彩色名称条（**条里留空**）、奶油色效果框（**框里留空**，但左边的 ⚡ 或 ⌛ 小图标要画，颜色同花色）。中文名称和效果文字由网页叠上去。
- **名称条和效果框必须放在这两个位置**（网页按这个坐标叠字，偏了字就会压到画上）：
  - 名称条：x 42–658，y 742–826（高 84）
  - 效果框：x 42–658，y 826–1150；⌛/⚡ 图标放在 x 42–120 这一竖条里，垂直居中
  - 其余部分（边框、数字圈、插画）照原版比例排布在这个框架里。

## 原版的样子（务必照着看）
参考图都在仓库 `docs/presages/ref/`（分支 `claude/presages`）：

- **整体风格**：深靛蓝底（约 #1d1e57）、四色花色边框（绿 1–8、黄 9–16、红 18–25、蓝 26–35，17 号四色渐变边）、插画是扁平填色 + 局部金色烫金（照片里反光的金色部分），四周散布小星点和彩色小雨滴形装饰，边框内角有细线花纹与月亮、太阳小图案。**看 `official-cards-x4.jpg`、`official-material.jpg`：这两张是官方印刷原图，最清楚。**
- 五张官方手机壁纸是**无文字的原版插画大图**，可以直接拿来对照细节：`wallpaper-absolue`（绝对）、`wallpaper-calme`（平静 4）、`wallpaper-malice`（狡黠 17）、`wallpaper-mirroir`（镜子 14）、`wallpaper-orgueil`（骄傲 22）。
- 新天鹅堡繁中版的两张平铺牌面图（16 张，正面平铺，最适合描摹）：
  - https://cdn.prod.website-files.com/575714cc825e8dbc6c83b98a/6915573550ab3067812efa9f_PRESAGES_Play1.jpg
  - https://cdn.prod.website-files.com/575714cc825e8dbc6c83b98a/69155737b2ddf5247e7be019_PRESAGES_Play2.jpg
- 评测照片（较清晰）：
  - https://geekdad.com/wp-content/uploads/2026/11/Omens-Opposites.jpg （1、8、18、25）
  - https://geekdad.com/wp-content/uploads/2026/11/Omens-colors.jpg （19、2、27、17）
  - https://geekdad.com/wp-content/uploads/2026/11/Omens-Effects.jpg （26、14、15、23）
  - https://geekdad.com/wp-content/uploads/2026/11/Omens-AllDiscard.jpg （20、30、11、4）
  - https://whatsericplaying.com/wp-content/uploads/2026/06/Cards-1-1.jpg （全部 35 张围成一圈）
  - https://whatsericplaying.com/wp-content/uploads/2026/06/Cards-2.jpg

### 每张牌看哪张参考图
| 号 | 名称 | 插画内容 | 参考 |
|---|---|---|---|
| 1 | 生命 | 土堆上的嫩芽（金色叶） | Play1、Omens-Opposites |
| 2 | 爱 | 燃烧的红心（叶状火焰） | Omens-colors、promo-green |
| 3 | 友谊 | 三只手交握 | photo-friendship-3-en、Play1 |
| 4 | 平静 | 睡莲 + 蜻蜓 | wallpaper-calme、photo-16-cards-grid、Play1 |
| 5 | 宴会 | （没有清晰照片：在 Cards-1-1 / Cards-2 里找绿色 5 号，看不清的部分**停下来报告**，不要编） | Cards-1-1、Cards-2 |
| 6 | 希望 | 浪中的灯塔 | photo-espoir-6-it、photo-16-cards-grid |
| 7 | 春 | 手托雏菊 | official-cards-x4、promo-green、Play1 |
| 8 | 死亡 | 带角骷髅 + 叶子 | Omens-Opposites、photo-table2 |
| 9 | 谎言 | 圆环里盘绕的蛇 | photo-16-cards-grid、Play1 |
| 10 | 谜题 | 不可能立方体 | promo-yellow、photo-enigme-10-it |
| 11 | 夏 | 向日葵 + 蓝色莲叶 | Omens-AllDiscard、Play1 |
| 12 | 恐惧 | 獠牙面具 | photo-16-cards-grid |
| 13 | 幸运 | 四叶草瓢虫 | official-cards-x4、official-material |
| 14 | 镜子 | 镜像倒映的树与根 | wallpaper-mirroir、photo-16-cards-grid |
| 15 | 律法 | 卷轴 | Play1、Omens-Effects |
| 16 | 正义 | 天秤（只露出一部分：Cards-1-1、Cards-2、photo-malice-17-it / photo-espoir-6-it 背景左下角有模糊的 16 号；看不清的部分**停下来报告**） | promo-yellow 左侧、以上背景 |
| 17 | 狡黠 | 狐狸 + 两束花 | wallpaper-malice、photo-malice-17-it |
| 18 | 白昼 | 太阳中的眼 + 月 | promo-red、Omens-Opposites |
| 19 | 秋 | 枫叶 + 乌鸦 | Play2、Omens-colors、box-back |
| 20 | 和谐 | 竖琴 | official-cards-x4、official-material |
| 21 | 梦 | 灵摆 + 同心圆 | photo-dream-21-en、Play2 |
| 22 | 骄傲 | 孔雀 | wallpaper-orgueil、photo-16-cards-grid |
| 23 | 嫉妒 | 鸟爪抓宝石 | photo-16-cards-grid、Play2 |
| 24 | 秘密 | 带钥匙孔的挂锁 | photo-secret-24、photo-16-cards-grid |
| 25 | 黑夜 | 闭眼的月 + 日冕 | Play2、Omens-Opposites |
| 26 | 悲伤 | 流泪的眼 + 云 | official-cards-x4 |
| 27 | 冬 | 雪花 + 鹿角 | promo-blue、Omens-colors |
| 28 | 愤怒 | 雷云 + 闪电 | photo-16-cards-grid |
| 29 | 背叛 | 蛇缠匕首 | photo-16-cards-grid、Play2 |
| 30–35 | 绝对 | 漩涡星系 + 带环行星 | wallpaper-absolue、photo-absolu-35-it、box-back |
| 牌背 | | 金色眼睛 + 光芒 + 月相 | official-back |
| 提示卡 | | 紫色月桂环 + 星 / 月 / 菱形 + 颜色区间表 | photo-aid-moon-it、photo-aid-moon2-it、official-material |

## 方法（必须照做）
1. 每张牌：从参考图里找到**最正、最清楚**的那张，透视校正成正面，放大做底图垫在最下层。
2. 在上面**手工描**：矢量路径或逐层手绘均可，颜色用吸管从原图取（取色块中间，不取边缘反光）。金色烫金部分用平涂金色（约 #c9a640 / #e0bd5a 两档），不要加渐变高光、噪点、纹理。
3. 线条粗细、星点数量和位置、雨滴装饰都照原图；不加描边、阴影、发光。
4. 角上数字用衬线粗体（如 Playfair Display Black），白色，和原图一样居中在圆圈里。
5. 删掉底图层导出 700×1200。

## 自查（必须做，附在报告里）
1. `docs/presages/art-check/<号>.png`：左边参考图（裁正）、右边你的成品，同尺寸并排。
2. `docs/presages/art-check/all.png`：35 张成品按 7×5 排开 + 牌背 + 三张提示卡。
3. 把成品放进游戏打开 `/?game=ps`（开 4 人房，加 3 个人机），截一张手牌和桌面的手机竖屏截图，确认中文名称、效果文字刚好落在名称条和效果框里，没有压到画。

## 禁止
- AI 生图、AI 放大、自动描摹直接出结果（自动描摹只能参考，最终必须是整理过的干净色块）。
- 改动构图、造型、颜色、比例；添加原图没有的元素；在牌面上写任何字（数字除外）；水印签名。
- 参考图看不清的地方自己脑补——**停下来，在报告里列出哪张牌哪里看不清**。
- 改动任何代码（`apps/web/src`、`packages` 等）。只往上面列出的素材路径里放文件。

## 交付
在分支 `claude/presages` 上提交（不要推 `main`），报告里列出每张牌用了哪张参考图、哪些地方看不清。可以分批：先交 4、7、13、20、26 这 5 张（有官方原图，最好对照），确认方法没问题再交其余。

## 补充（2026-12-01，回应 `art-check/REFERENCE_AUDIT.md`）
1. **新增两张原分辨率参考**（之前给的是缩小版）：
   - `ref/photo-16-cards-grid-FULL.jpg`：官方摄影原图，16 张牌正面平铺，**每张约 800 像素宽**（4、6、9、12、13、14、17、22、23、24、28、29 都在里面），足够逐点描摹。
   - `ref/official-cards-x4-FULL.jpg`：官方印刷图原分辨率（7、13、20、26，宽 3543）。
2. **边框是共用模板**：同一颜色的所有牌，边框、角圈、内角花纹、名称条、效果框完全相同。先从最清楚的一张（`photo-16-cards-grid-FULL` 里的 4 平静、9 谎言、22 骄傲、28 愤怒）做出绿、黄、红、蓝 4 套边框模板，再套到同色的每张牌上。17 号单独做。
3. **看得清的部分必须一致**：主体造型、构图、配色、金色部分、明显的装饰。
4. **小到看不清的细节**（个别星点、雨滴装饰的确切位置）：用**同一套牌里同类装饰的画法和密度**补齐（照 FULL 图里看得清的牌学），不要发明新元素。在报告里注明哪几处是这样补的。
5. 只有**主体造型本身看不清**时才停下报告（目前只有 5 号和 16 号可能是这种情况）。
6. 第一批仍是 4、7、13、20、26；可以把 4 换成 FULL 图里更清楚的 9 或 22。
