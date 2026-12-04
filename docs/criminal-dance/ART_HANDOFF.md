# 犯人在跳舞：牌面美术交接（2026-12-04）

本次仅改美术资源、牌面与大厅接线、开发者公告和手机截图脚本。规则引擎与房间协议未改。参考图位于本机 `reference/criminal-dance/`，已被 `.gitignore` 排除；提交中没有原版照片。

插画按中文版参考的主体重新绘制，另用日本第三版公开商品资料核对版本。参考：<https://andyventure.com/wp-content/uploads/boardgame/criminal_dance/>；<https://sugorokuya.mom/p/hannin-ha-odoru>。全部图片为新绘制与导出，不是照片裁切。原稿在 `art-originals/criminal-dance/`，网页素材在 `apps/web/public/assets/`。

## 网页素材大小

| 文件 | 尺寸 | 字节 |
|---|---:|---:|
| cards/first.webp | 512×512 | 15,634 |
| cards/culprit.webp | 512×512 | 11,318 |
| cards/detective.webp | 512×512 | 14,446 |
| cards/alibi.webp | 512×512 | 19,664 |
| cards/accomplice.webp | 512×512 | 11,722 |
| cards/dog.webp | 512×512 | 9,188 |
| cards/witness.webp | 512×512 | 12,750 |
| cards/normal.webp | 512×512 | 9,444 |
| cards/info.webp | 512×512 | 17,720 |
| cards/rumor.webp | 512×512 | 16,274 |
| cards/trade.webp | 512×512 | 15,114 |
| cards/boy.webp | 512×512 | 12,094 |
| back.webp | 720×1036 | 16,064 |
| hall/hd-card.webp | 720×540 | 34,806 |
| hall/hd-wide.webp | 1120×630 | 49,670 |

## 截图

- [12 张牌并排](art-screens/12-card-contact-sheet.png)
- [390×844 入口](art-screens/1-entry.png)
- [390×844 规则 11 张牌](art-screens/1-rules-11-cards.png)
- [390×844 对局手牌](art-screens/3-turn-a.png)
- [390×844 结算](art-screens/9-finished.png)

自动化从入口点击至结算，结果 `done: true`、`errors: []`。截图均由 `scripts/verify-hd-browsers.ts` 生成。资源限制：12 张牌均低于 60 KB，牌背低于 60 KB，大厅两图均低于 120 KB。
