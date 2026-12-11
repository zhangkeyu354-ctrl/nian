# 吹牛酒馆 · 游戏内插画素材

使用内置 image_gen 逐资产生成；封面 `../tavern-master.png` 为画风和人物参考。人物表情以各自 idle 原稿继续编辑，锁定脸型、发型和服装。

网页文件位于 `apps/web/public/assets/lt/`；本目录 `*-source.webp` 为未缩放无损 WebP 原稿，不发布。`contact-sheet.png` 为检查总览。

共 35 张网页 WebP，总计 1,659,744 bytes（1.660 MB），低于 2.5 MB。

处理：保留生成的真实 alpha；清理游离微小杂点，透明 RGB 归零；Lanczos 缩放，人物居中并留顶边、统一底边；纸牌圆角外透明。WebP 图像质量 90，背景 88，alpha 无损。

人物编号：0 红头巾姑娘；1 大胡子壮汉；2 红发瘦高个；3 秃顶胖子。表情：idle 平常、think 思考、smug 得意、shock 被拆穿、dead 搞笑中毒、win 举杯大笑。

## 文件清单

| 文件 | 尺寸 | bytes |
| --- | --- | ---: |
| `bg-tavern.webp` | 780×1100 | 241,242 |
| `patron-0-idle.webp` | 360×400 | 55,540 |
| `patron-0-think.webp` | 360×400 | 46,608 |
| `patron-0-smug.webp` | 360×400 | 48,640 |
| `patron-0-shock.webp` | 360×400 | 47,458 |
| `patron-0-dead.webp` | 360×400 | 49,746 |
| `patron-0-win.webp` | 360×400 | 49,900 |
| `patron-1-idle.webp` | 360×400 | 59,730 |
| `patron-1-think.webp` | 360×400 | 54,130 |
| `patron-1-smug.webp` | 360×400 | 55,404 |
| `patron-1-shock.webp` | 360×400 | 53,736 |
| `patron-1-dead.webp` | 360×400 | 49,918 |
| `patron-1-win.webp` | 360×400 | 57,618 |
| `patron-2-idle.webp` | 360×400 | 46,824 |
| `patron-2-think.webp` | 360×400 | 44,318 |
| `patron-2-smug.webp` | 360×400 | 41,184 |
| `patron-2-shock.webp` | 360×400 | 42,626 |
| `patron-2-dead.webp` | 360×400 | 41,914 |
| `patron-2-win.webp` | 360×400 | 49,246 |
| `patron-3-idle.webp` | 360×400 | 60,854 |
| `patron-3-think.webp` | 360×400 | 52,262 |
| `patron-3-smug.webp` | 360×400 | 54,658 |
| `patron-3-shock.webp` | 360×400 | 51,650 |
| `patron-3-dead.webp` | 360×400 | 51,302 |
| `patron-3-win.webp` | 360×400 | 60,830 |
| `card-bread.webp` | 240×336 | 25,762 |
| `card-cheese.webp` | 240×336 | 27,284 |
| `card-apple.webp` | 240×336 | 27,848 |
| `card-rat.webp` | 240×336 | 27,836 |
| `card-back.webp` | 240×336 | 30,912 |
| `devil-mark.webp` | 120×120 | 8,152 |
| `cup-full.webp` | 96×120 | 6,840 |
| `cup-poison.webp` | 96×120 | 6,786 |
| `cup-empty.webp` | 96×120 | 8,460 |
| `poison-splash.webp` | 400×200 | 22,526 |

## 实际提示词

共同风格：复古绘本／木刻版画、哑光水粉纸纹、暖暗木酒馆，保留手工墨线；不生成文字、商标、水印、枪械或现有电子游戏角色。以下为每张实际使用的英文提示词。

### bg-tavern.webp

原稿：`bg-tavern-source.webp`（1056×1490）。

Create bg-tavern game background only. Reference image defines exact original vintage storybook woodcut / midcentury lithograph style, matte gouache paper grain, warm dim amber wooden tavern, ink #2a211c paper #f3e6c9 vermilion #c2452d mustard #d69a35 teal #3f6b67 wood #8a5631. Portrait 780:1100 composition. View from table edge toward back wall. Upper half wall, small window, bottles on shelves, hanging oil lamp; lower half broad wooden tabletop extending all the way to bottom. Middle and especially lower middle quiet low contrast sparse texture to overlay cards and text. Absolutely no people, no cards, no cups on table, no text letters logo watermark firearms. Handmade print texture, no glossy 3D.

### patron-0-idle.webp

原稿：`patron-0-idle-source.webp`（1190×1322）。

Original vintage storybook woodcut / mid-century lithograph, matte gouache and visible paper grain, rough dark brown carved ink contours, flat warm muted ochre cream vermilion teal, match reference image exactly. No plastic glossy airbrush 3D, no text letters numbers logos watermark firearms. Correct expressive caricature anatomy, clean transparent alpha edges no white halo, no background or ground shadow. Chest-up portrait centered in 360:400 canvas, entire head and shoulders visible with a little top padding. Patron 0, the leftmost woman in reference: young sly cheerful woman with thick wavy dark brown hair, vermilion red tied headscarf, large gold hoop earrings, cream puff sleeve blouse and red-brown bodice. Keep exact reference face, arched black brows, almond eyes, rosy cheeks. Expression: Relaxed everyday expression, mild smile, arms relaxed below chest, no object. Single isolated character only, no table. Match reference costume and portrait identity. True transparent background.

### patron-0-think.webp

原稿：`patron-0-think-source.webp`（1190×1322）。

Edit the isolated character reference. Identity-preserve: exact same face, hair arrangement, clothing, ink line style, palette and paper texture, only change expression and one hand gesture. Original vintage storybook woodcut / mid-century lithograph, matte gouache and visible paper grain, rough dark brown carved ink contours, flat warm muted ochre cream vermilion teal, match reference image exactly. No plastic glossy airbrush 3D, no text letters numbers logos watermark firearms. Correct expressive caricature anatomy, clean transparent alpha edges no white halo, no background or ground shadow. Chest-up portrait centered in 360:400 canvas, entire head and shoulders visible with a little top padding. Patron 0, the leftmost woman in reference: young sly cheerful woman with thick wavy dark brown hair, vermilion red tied headscarf, large gold hoop earrings, cream puff sleeve blouse and red-brown bodice. Keep exact reference face, arched black brows, almond eyes, rosy cheeks. Thinking hesitantly, narrowed eyes and pursed lips, one correct hand supporting chin, other hand out of frame. Keep full head and shoulders visible, centered chest-up, true transparent background.

### patron-0-smug.webp

原稿：`patron-0-smug-source.webp`（1190×1322）。

Edit the isolated character reference. Identity-preserve: exact same face proportions, hair arrangement, costume, ink line style, palette and paper texture; only change expression and specified gesture. Original vintage storybook woodcut / mid-century lithograph, matte gouache and visible paper grain, rough dark brown carved ink contours, flat warm muted ochre cream vermilion teal, match reference image exactly. No plastic glossy airbrush 3D, no text letters numbers logos watermark firearms. Correct expressive caricature anatomy, clean transparent alpha edges no white halo, no background or ground shadow. Chest-up portrait centered in 360:400 canvas, entire head and shoulders visible with a little top padding. Patron 0, the leftmost woman in reference: young sly cheerful woman with thick wavy dark brown hair, vermilion red tied headscarf, large gold hoop earrings, cream puff sleeve blouse and red-brown bodice. Keep exact reference face, arched black brows, almond eyes, rosy cheeks. Smug sly mischievous closed mouth grin, knowing sideways glance, one eyebrow raised, arms folded low at chest. Full head and shoulders visible, centered chest-up, true transparent background.

### patron-0-shock.webp

原稿：`patron-0-shock-source.webp`（1190×1322）。

Edit the isolated character reference. Identity-preserve: exact same face proportions, hair arrangement, costume, ink line style, palette and paper texture; only change expression and specified gesture. Original vintage storybook woodcut / mid-century lithograph, matte gouache and visible paper grain, rough dark brown carved ink contours, flat warm muted ochre cream vermilion teal, match reference image exactly. No plastic glossy airbrush 3D, no text letters numbers logos watermark firearms. Correct expressive caricature anatomy, clean transparent alpha edges no white halo, no background or ground shadow. Chest-up portrait centered in 360:400 canvas, entire head and shoulders visible with a little top padding. Patron 0, the leftmost woman in reference: young sly cheerful woman with thick wavy dark brown hair, vermilion red tied headscarf, large gold hoop earrings, cream puff sleeve blouse and red-brown bodice. Keep exact reference face, arched black brows, almond eyes, rosy cheeks. Comically exposed bluff, eyes wide, eyebrows raised, mouth open with surprise, hands out of frame. Full head and shoulders visible, centered chest-up, true transparent background.

### patron-0-dead.webp

原稿：`patron-0-dead-source.webp`（1190×1322）。

Edit isolated character reference. Identity-preserve exact same face shape, hair, clothing and handmade woodcut texture. Change only expression and specified gesture. Original vintage storybook woodcut / mid-century lithograph, matte gouache and visible paper grain, rough dark brown carved ink contours, flat warm muted ochre cream vermilion teal, match reference image exactly. No plastic glossy airbrush 3D, no text letters numbers logos watermark firearms. Correct expressive caricature anatomy, clean transparent alpha edges no white halo, no background or ground shadow. Chest-up portrait centered in 360:400 canvas, entire head and shoulders visible with a little top padding. Patron 0, the leftmost woman in reference: young sly cheerful woman with thick wavy dark brown hair, vermilion red tied headscarf, large gold hoop earrings, cream puff sleeve blouse and red-brown bodice. Keep exact reference face, arched black brows, almond eyes, rosy cheeks. Comically poisoned, sick teal-green face, closed X shaped eyes, tongue sticking out to one side, shoulders slumped. Funny harmless cartoon, no injury blood horror or scary imagery, keep face identity recognizable. No extra limbs or fingers. Keep FULL head and raised cup inside canvas, centered chest-up, top padding, true transparent background.

### patron-0-win.webp

原稿：`patron-0-win-source.webp`（1190×1322）。

Edit isolated character reference. Identity-preserve exact same face shape, hair, clothing and handmade woodcut texture. Change only expression and specified gesture. Original vintage storybook woodcut / mid-century lithograph, matte gouache and visible paper grain, rough dark brown carved ink contours, flat warm muted ochre cream vermilion teal, match reference image exactly. No plastic glossy airbrush 3D, no text letters numbers logos watermark firearms. Correct expressive caricature anatomy, clean transparent alpha edges no white halo, no background or ground shadow. Chest-up portrait centered in 360:400 canvas, entire head and shoulders visible with a little top padding. Patron 0, the leftmost woman in reference: young sly cheerful woman with thick wavy dark brown hair, vermilion red tied headscarf, large gold hoop earrings, cream puff sleeve blouse and red-brown bodice. Keep exact reference face, arched black brows, almond eyes, rosy cheeks. Joyful victorious open mouth laugh, raise ONE tiny amber liquor shot glass beside shoulder with ONE anatomically correct hand and five fingers, other hand out of frame. No extra limbs or fingers. Keep FULL head and raised cup inside canvas, centered chest-up, top padding, true transparent background.

### patron-1-idle.webp

原稿：`patron-1-idle-source.webp`（1190×1322）。

Original vintage storybook woodcut / mid-century lithograph, matte gouache and visible paper grain, rough dark brown carved ink contours, flat warm muted ochre cream vermilion teal, match reference image exactly. No plastic glossy airbrush 3D, no text letters numbers logos watermark firearms. Correct expressive caricature anatomy, clean transparent alpha edges no white halo, no background or ground shadow. Chest-up portrait centered in 360:400 canvas, entire head and shoulders visible with a little top padding. Patron 1, second from left in reference: broad muscular middle-aged man, wavy dark brown hair receding at temples, thick curled dark moustache and stubbled jaw, broad nose, heavy black eyebrows, cream rolled sleeve shirt, dark teal waistcoat, small red neckerchief. Preserve exactly this face and costume. Expression: Relaxed everyday expression, mild smile, arms relaxed below chest, no object. Single isolated character only, no table. Match reference costume and portrait identity. True transparent background.

### patron-1-think.webp

原稿：`patron-1-think-source.webp`（1190×1322）。

Edit the isolated character reference. Identity-preserve: exact same face, hair arrangement, clothing, ink line style, palette and paper texture, only change expression and one hand gesture. Original vintage storybook woodcut / mid-century lithograph, matte gouache and visible paper grain, rough dark brown carved ink contours, flat warm muted ochre cream vermilion teal, match reference image exactly. No plastic glossy airbrush 3D, no text letters numbers logos watermark firearms. Correct expressive caricature anatomy, clean transparent alpha edges no white halo, no background or ground shadow. Chest-up portrait centered in 360:400 canvas, entire head and shoulders visible with a little top padding. Patron 1, second from left in reference: broad muscular middle-aged man, wavy dark brown hair receding at temples, thick curled dark moustache and stubbled jaw, broad nose, heavy black eyebrows, cream rolled sleeve shirt, dark teal waistcoat, small red neckerchief. Preserve exactly this face and costume. Thinking hesitantly, narrowed eyes and pursed lips, one correct hand supporting chin, other hand out of frame. Keep full head and shoulders visible, centered chest-up, true transparent background.

### patron-1-smug.webp

原稿：`patron-1-smug-source.webp`（1190×1322）。

Edit the isolated character reference. Identity-preserve: exact same face proportions, hair arrangement, costume, ink line style, palette and paper texture; only change expression and specified gesture. Original vintage storybook woodcut / mid-century lithograph, matte gouache and visible paper grain, rough dark brown carved ink contours, flat warm muted ochre cream vermilion teal, match reference image exactly. No plastic glossy airbrush 3D, no text letters numbers logos watermark firearms. Correct expressive caricature anatomy, clean transparent alpha edges no white halo, no background or ground shadow. Chest-up portrait centered in 360:400 canvas, entire head and shoulders visible with a little top padding. Patron 1, second from left in reference: broad muscular middle-aged man, wavy dark brown hair receding at temples, thick curled dark moustache and stubbled jaw, broad nose, heavy black eyebrows, cream rolled sleeve shirt, dark teal waistcoat, small red neckerchief. Preserve exactly this face and costume. Smug sly mischievous closed mouth grin, knowing sideways glance, one eyebrow raised, arms folded low at chest. Full head and shoulders visible, centered chest-up, true transparent background.

### patron-1-shock.webp

原稿：`patron-1-shock-source.webp`（1190×1322）。

Edit the isolated character reference. Identity-preserve: exact same face proportions, hair arrangement, costume, ink line style, palette and paper texture; only change expression and specified gesture. Original vintage storybook woodcut / mid-century lithograph, matte gouache and visible paper grain, rough dark brown carved ink contours, flat warm muted ochre cream vermilion teal, match reference image exactly. No plastic glossy airbrush 3D, no text letters numbers logos watermark firearms. Correct expressive caricature anatomy, clean transparent alpha edges no white halo, no background or ground shadow. Chest-up portrait centered in 360:400 canvas, entire head and shoulders visible with a little top padding. Patron 1, second from left in reference: broad muscular middle-aged man, wavy dark brown hair receding at temples, thick curled dark moustache and stubbled jaw, broad nose, heavy black eyebrows, cream rolled sleeve shirt, dark teal waistcoat, small red neckerchief. Preserve exactly this face and costume. Comically exposed bluff, eyes wide, eyebrows raised, mouth open with surprise, hands out of frame. Full head and shoulders visible, centered chest-up, true transparent background.

### patron-1-dead.webp

原稿：`patron-1-dead-source.webp`（1189×1323）。

Edit isolated character reference. Identity-preserve exact same face shape, hair, clothing and handmade woodcut texture. Change only expression and specified gesture. Original vintage storybook woodcut / mid-century lithograph, matte gouache and visible paper grain, rough dark brown carved ink contours, flat warm muted ochre cream vermilion teal, match reference image exactly. No plastic glossy airbrush 3D, no text letters numbers logos watermark firearms. Correct expressive caricature anatomy, clean transparent alpha edges no white halo, no background or ground shadow. Chest-up portrait centered in 360:400 canvas, entire head and shoulders visible with a little top padding. Patron 1, second from left in reference: broad muscular middle-aged man, wavy dark brown hair receding at temples, thick curled dark moustache and stubbled jaw, broad nose, heavy black eyebrows, cream rolled sleeve shirt, dark teal waistcoat, small red neckerchief. Preserve exactly this face and costume. Comically poisoned, sick teal-green face, closed X shaped eyes, tongue sticking out to one side, shoulders slumped. Funny harmless cartoon, no injury blood horror or scary imagery, keep face identity recognizable. No extra limbs or fingers. Keep FULL head and raised cup inside canvas, centered chest-up, top padding, true transparent background.
Targeted revision: Edit ONLY to remove the cup and its holding hand. Keep exactly the same character face, X eyes, tongue out, sick green face, hairstyle, clothes and costume, woodcut linework, matte gouache paper texture, chest-up framing and transparent background as this reference. Both arms relaxed down below chest with hands OUT OF FRAME. NO cup, mug, glass, bubbles, vessel, additional props, text, logo, shadow or background. Preserve exact identity, palette and clean cutout. Funny cartoon poisoning, not scary.

### patron-1-win.webp

原稿：`patron-1-win-source.webp`（1190×1322）。

Edit isolated character reference. Identity-preserve exact same face shape, hair, clothing and handmade woodcut texture. Change only expression and specified gesture. Original vintage storybook woodcut / mid-century lithograph, matte gouache and visible paper grain, rough dark brown carved ink contours, flat warm muted ochre cream vermilion teal, match reference image exactly. No plastic glossy airbrush 3D, no text letters numbers logos watermark firearms. Correct expressive caricature anatomy, clean transparent alpha edges no white halo, no background or ground shadow. Chest-up portrait centered in 360:400 canvas, entire head and shoulders visible with a little top padding. Patron 1, second from left in reference: broad muscular middle-aged man, wavy dark brown hair receding at temples, thick curled dark moustache and stubbled jaw, broad nose, heavy black eyebrows, cream rolled sleeve shirt, dark teal waistcoat, small red neckerchief. Preserve exactly this face and costume. Joyful victorious open mouth laugh, raise ONE tiny amber liquor shot glass beside shoulder with ONE anatomically correct hand and five fingers, other hand out of frame. No extra limbs or fingers. Keep FULL head and raised cup inside canvas, centered chest-up, top padding, true transparent background.

### patron-2-idle.webp

原稿：`patron-2-idle-source.webp`（1190×1322）。

Original vintage storybook woodcut / mid-century lithograph, matte gouache and visible paper grain, rough dark brown carved ink contours, flat warm muted ochre cream vermilion teal, match reference image exactly. No plastic glossy airbrush 3D, no text letters numbers logos watermark firearms. Correct expressive caricature anatomy, clean transparent alpha edges no white halo, no background or ground shadow. Chest-up portrait centered in 360:400 canvas, entire head and shoulders visible with a little top padding. Patron 2, third from left in reference: skinny lanky red-haired man, unruly flame-orange hair, very long narrow face and pointed hooked nose, freckles, tiny chin stubble, ochre mustard jacket over cream laced shirt. Preserve exactly this face and costume. Expression: Relaxed everyday expression, mild smile, arms relaxed below chest, no object. Single isolated character only, no table. Match reference costume and portrait identity. True transparent background.

### patron-2-think.webp

原稿：`patron-2-think-source.webp`（1190×1322）。

Edit the isolated character reference. Identity-preserve: exact same face, hair arrangement, clothing, ink line style, palette and paper texture, only change expression and one hand gesture. Original vintage storybook woodcut / mid-century lithograph, matte gouache and visible paper grain, rough dark brown carved ink contours, flat warm muted ochre cream vermilion teal, match reference image exactly. No plastic glossy airbrush 3D, no text letters numbers logos watermark firearms. Correct expressive caricature anatomy, clean transparent alpha edges no white halo, no background or ground shadow. Chest-up portrait centered in 360:400 canvas, entire head and shoulders visible with a little top padding. Patron 2, third from left in reference: skinny lanky red-haired man, unruly flame-orange hair, very long narrow face and pointed hooked nose, freckles, tiny chin stubble, ochre mustard jacket over cream laced shirt. Preserve exactly this face and costume. Thinking hesitantly, narrowed eyes and pursed lips, one correct hand supporting chin, other hand out of frame. Keep full head and shoulders visible, centered chest-up, true transparent background.

### patron-2-smug.webp

原稿：`patron-2-smug-source.webp`（1190×1322）。

Edit the isolated character reference. Identity-preserve: exact same face proportions, hair arrangement, costume, ink line style, palette and paper texture; only change expression and specified gesture. Original vintage storybook woodcut / mid-century lithograph, matte gouache and visible paper grain, rough dark brown carved ink contours, flat warm muted ochre cream vermilion teal, match reference image exactly. No plastic glossy airbrush 3D, no text letters numbers logos watermark firearms. Correct expressive caricature anatomy, clean transparent alpha edges no white halo, no background or ground shadow. Chest-up portrait centered in 360:400 canvas, entire head and shoulders visible with a little top padding. Patron 2, third from left in reference: skinny lanky red-haired man, unruly flame-orange hair, very long narrow face and pointed hooked nose, freckles, tiny chin stubble, ochre mustard jacket over cream laced shirt. Preserve exactly this face and costume. Smug sly mischievous closed mouth grin, knowing sideways glance, one eyebrow raised, arms folded low at chest. Full head and shoulders visible, centered chest-up, true transparent background.

### patron-2-shock.webp

原稿：`patron-2-shock-source.webp`（1190×1322）。

Edit the isolated character reference. Identity-preserve: exact same face proportions, hair arrangement, costume, ink line style, palette and paper texture; only change expression and specified gesture. Original vintage storybook woodcut / mid-century lithograph, matte gouache and visible paper grain, rough dark brown carved ink contours, flat warm muted ochre cream vermilion teal, match reference image exactly. No plastic glossy airbrush 3D, no text letters numbers logos watermark firearms. Correct expressive caricature anatomy, clean transparent alpha edges no white halo, no background or ground shadow. Chest-up portrait centered in 360:400 canvas, entire head and shoulders visible with a little top padding. Patron 2, third from left in reference: skinny lanky red-haired man, unruly flame-orange hair, very long narrow face and pointed hooked nose, freckles, tiny chin stubble, ochre mustard jacket over cream laced shirt. Preserve exactly this face and costume. Comically exposed bluff, eyes wide, eyebrows raised, mouth open with surprise, hands out of frame. Full head and shoulders visible, centered chest-up, true transparent background.

### patron-2-dead.webp

原稿：`patron-2-dead-source.webp`（1189×1323）。

Edit isolated character reference. Identity-preserve exact same face shape, hair, clothing and handmade woodcut texture. Change only expression and specified gesture. Original vintage storybook woodcut / mid-century lithograph, matte gouache and visible paper grain, rough dark brown carved ink contours, flat warm muted ochre cream vermilion teal, match reference image exactly. No plastic glossy airbrush 3D, no text letters numbers logos watermark firearms. Correct expressive caricature anatomy, clean transparent alpha edges no white halo, no background or ground shadow. Chest-up portrait centered in 360:400 canvas, entire head and shoulders visible with a little top padding. Patron 2, third from left in reference: skinny lanky red-haired man, unruly flame-orange hair, very long narrow face and pointed hooked nose, freckles, tiny chin stubble, ochre mustard jacket over cream laced shirt. Preserve exactly this face and costume. Comically poisoned, sick teal-green face, closed X shaped eyes, tongue sticking out to one side, shoulders slumped. Funny harmless cartoon, no injury blood horror or scary imagery, keep face identity recognizable. No extra limbs or fingers. Keep FULL head and raised cup inside canvas, centered chest-up, top padding, true transparent background.
Targeted revision: Edit ONLY to remove the cup and its holding hand. Keep exactly the same character face, X eyes, tongue out, sick green face, hairstyle, clothes and costume, woodcut linework, matte gouache paper texture, chest-up framing and transparent background as this reference. Both arms relaxed down below chest with hands OUT OF FRAME. NO cup, mug, glass, bubbles, vessel, additional props, text, logo, shadow or background. Preserve exact identity, palette and clean cutout. Funny cartoon poisoning, not scary.

### patron-2-win.webp

原稿：`patron-2-win-source.webp`（1189×1323）。

Edit isolated character reference. Identity-preserve exact same face shape, hair, clothing and handmade woodcut texture. Change only expression and specified gesture. Original vintage storybook woodcut / mid-century lithograph, matte gouache and visible paper grain, rough dark brown carved ink contours, flat warm muted ochre cream vermilion teal, match reference image exactly. No plastic glossy airbrush 3D, no text letters numbers logos watermark firearms. Correct expressive caricature anatomy, clean transparent alpha edges no white halo, no background or ground shadow. Chest-up portrait centered in 360:400 canvas, entire head and shoulders visible with a little top padding. Patron 2, third from left in reference: skinny lanky red-haired man, unruly flame-orange hair, very long narrow face and pointed hooked nose, freckles, tiny chin stubble, ochre mustard jacket over cream laced shirt. Preserve exactly this face and costume. Joyful victorious open mouth laugh, raise ONE tiny amber liquor shot glass beside shoulder with ONE anatomically correct hand and five fingers, other hand out of frame. No extra limbs or fingers. Keep FULL head and raised cup inside canvas, centered chest-up, top padding, true transparent background.

### patron-3-idle.webp

原稿：`patron-3-idle-source.webp`（1190×1322）。

Original vintage storybook woodcut / mid-century lithograph, matte gouache and visible paper grain, rough dark brown carved ink contours, flat warm muted ochre cream vermilion teal, match reference image exactly. No plastic glossy airbrush 3D, no text letters numbers logos watermark firearms. Correct expressive caricature anatomy, clean transparent alpha edges no white halo, no background or ground shadow. Chest-up portrait centered in 360:400 canvas, entire head and shoulders visible with a little top padding. Patron 3, rightmost in reference: plump round middle-aged balding man with bald crown, curly brown side hair, round red nose, rosy freckled cheeks, small dark moustache, cream gathered shirt and brown waistcoat. Preserve exactly this face and costume. Expression: Relaxed everyday expression, mild smile, arms relaxed below chest, no object. Single isolated character only, no table. Match reference costume and portrait identity. True transparent background.

### patron-3-think.webp

原稿：`patron-3-think-source.webp`（1190×1322）。

Edit the isolated character reference. Identity-preserve: exact same face, hair arrangement, clothing, ink line style, palette and paper texture, only change expression and one hand gesture. Original vintage storybook woodcut / mid-century lithograph, matte gouache and visible paper grain, rough dark brown carved ink contours, flat warm muted ochre cream vermilion teal, match reference image exactly. No plastic glossy airbrush 3D, no text letters numbers logos watermark firearms. Correct expressive caricature anatomy, clean transparent alpha edges no white halo, no background or ground shadow. Chest-up portrait centered in 360:400 canvas, entire head and shoulders visible with a little top padding. Patron 3, rightmost in reference: plump round middle-aged balding man with bald crown, curly brown side hair, round red nose, rosy freckled cheeks, small dark moustache, cream gathered shirt and brown waistcoat. Preserve exactly this face and costume. Thinking hesitantly, narrowed eyes and pursed lips, one correct hand supporting chin, other hand out of frame. Keep full head and shoulders visible, centered chest-up, true transparent background.

### patron-3-smug.webp

原稿：`patron-3-smug-source.webp`（1190×1322）。

Edit the isolated character reference. Identity-preserve: exact same face proportions, hair arrangement, costume, ink line style, palette and paper texture; only change expression and specified gesture. Original vintage storybook woodcut / mid-century lithograph, matte gouache and visible paper grain, rough dark brown carved ink contours, flat warm muted ochre cream vermilion teal, match reference image exactly. No plastic glossy airbrush 3D, no text letters numbers logos watermark firearms. Correct expressive caricature anatomy, clean transparent alpha edges no white halo, no background or ground shadow. Chest-up portrait centered in 360:400 canvas, entire head and shoulders visible with a little top padding. Patron 3, rightmost in reference: plump round middle-aged balding man with bald crown, curly brown side hair, round red nose, rosy freckled cheeks, small dark moustache, cream gathered shirt and brown waistcoat. Preserve exactly this face and costume. Smug sly mischievous closed mouth grin, knowing sideways glance, one eyebrow raised, arms folded low at chest. Full head and shoulders visible, centered chest-up, true transparent background.

### patron-3-shock.webp

原稿：`patron-3-shock-source.webp`（1190×1322）。

Edit the isolated character reference. Identity-preserve: exact same face proportions, hair arrangement, costume, ink line style, palette and paper texture; only change expression and specified gesture. Original vintage storybook woodcut / mid-century lithograph, matte gouache and visible paper grain, rough dark brown carved ink contours, flat warm muted ochre cream vermilion teal, match reference image exactly. No plastic glossy airbrush 3D, no text letters numbers logos watermark firearms. Correct expressive caricature anatomy, clean transparent alpha edges no white halo, no background or ground shadow. Chest-up portrait centered in 360:400 canvas, entire head and shoulders visible with a little top padding. Patron 3, rightmost in reference: plump round middle-aged balding man with bald crown, curly brown side hair, round red nose, rosy freckled cheeks, small dark moustache, cream gathered shirt and brown waistcoat. Preserve exactly this face and costume. Comically exposed bluff, eyes wide, eyebrows raised, mouth open with surprise, hands out of frame. Full head and shoulders visible, centered chest-up, true transparent background.

### patron-3-dead.webp

原稿：`patron-3-dead-source.webp`（1189×1323）。

Edit isolated character reference. Identity-preserve exact same face shape, hair, clothing and handmade woodcut texture. Change only expression and specified gesture. Original vintage storybook woodcut / mid-century lithograph, matte gouache and visible paper grain, rough dark brown carved ink contours, flat warm muted ochre cream vermilion teal, match reference image exactly. No plastic glossy airbrush 3D, no text letters numbers logos watermark firearms. Correct expressive caricature anatomy, clean transparent alpha edges no white halo, no background or ground shadow. Chest-up portrait centered in 360:400 canvas, entire head and shoulders visible with a little top padding. Patron 3, rightmost in reference: plump round middle-aged balding man with bald crown, curly brown side hair, round red nose, rosy freckled cheeks, small dark moustache, cream gathered shirt and brown waistcoat. Preserve exactly this face and costume. Comically poisoned, sick teal-green face, closed X shaped eyes, tongue sticking out to one side, shoulders slumped. Funny harmless cartoon, no injury blood horror or scary imagery, keep face identity recognizable. No extra limbs or fingers. Keep FULL head and raised cup inside canvas, centered chest-up, top padding, true transparent background.
Targeted revision: Edit ONLY to remove the cup and its holding hand. Keep exactly the same character face, X eyes, tongue out, sick green face, hairstyle, clothes and costume, woodcut linework, matte gouache paper texture, chest-up framing and transparent background as this reference. Both arms relaxed down below chest with hands OUT OF FRAME. NO cup, mug, glass, bubbles, vessel, additional props, text, logo, shadow or background. Preserve exact identity, palette and clean cutout. Funny cartoon poisoning, not scary.

### patron-3-win.webp

原稿：`patron-3-win-source.webp`（1190×1322）。

Edit isolated character reference. Identity-preserve exact same face shape, hair, clothing and handmade woodcut texture. Change only expression and specified gesture. Original vintage storybook woodcut / mid-century lithograph, matte gouache and visible paper grain, rough dark brown carved ink contours, flat warm muted ochre cream vermilion teal, match reference image exactly. No plastic glossy airbrush 3D, no text letters numbers logos watermark firearms. Correct expressive caricature anatomy, clean transparent alpha edges no white halo, no background or ground shadow. Chest-up portrait centered in 360:400 canvas, entire head and shoulders visible with a little top padding. Patron 3, rightmost in reference: plump round middle-aged balding man with bald crown, curly brown side hair, round red nose, rosy freckled cheeks, small dark moustache, cream gathered shirt and brown waistcoat. Preserve exactly this face and costume. Joyful victorious open mouth laugh, raise ONE tiny amber liquor shot glass beside shoulder with ONE anatomically correct hand and five fingers, other hand out of frame. No extra limbs or fingers. Keep FULL head and raised cup inside canvas, centered chest-up, top padding, true transparent background.

### card-bread.webp

原稿：`card-bread-source.webp`（1060×1484）。

Vintage storybook woodcut / midcentury lithograph illustrated playing card, matte gouache paper grain and dark brown ink contours matching reference. ONE isolated perfectly front facing rectangular card with softly rounded corners, 5:7 aspect ratio. Card fills canvas with tiny transparent margin, outside rounded corners actually transparent. Warm aged cream paper surface. A single rustic golden scored bread loaf. For face cards central emblem in lower middle, upper 20 percent clean blank cream strip for later Chinese typesetting. NO text letters numbers symbols resembling letters watermark logo, NO hands, table, scene, cast shadow, perspective or extra cards. Flat handprinted texture, no glossy plastic 3D. Reference is style and icon reference only. Transparent background.

### card-cheese.webp

原稿：`card-cheese-source.webp`（1060×1484）。

Vintage storybook woodcut / midcentury lithograph illustrated playing card, matte gouache paper grain and dark brown ink contours matching reference. ONE isolated perfectly front facing rectangular card with softly rounded corners, 5:7 aspect ratio. Card fills canvas with tiny transparent margin, outside rounded corners actually transparent. Warm aged cream paper surface. A single golden yellow wedge of cheese with round holes. For face cards central emblem in lower middle, upper 20 percent clean blank cream strip for later Chinese typesetting. NO text letters numbers symbols resembling letters watermark logo, NO hands, table, scene, cast shadow, perspective or extra cards. Flat handprinted texture, no glossy plastic 3D. Reference is style and icon reference only. Transparent background.

### card-apple.webp

原稿：`card-apple-source.webp`（1060×1484）。

Vintage storybook woodcut / midcentury lithograph illustrated playing card, matte gouache paper grain and dark brown ink contours matching reference. ONE isolated perfectly front facing rectangular card with softly rounded corners, 5:7 aspect ratio. Card fills canvas with tiny transparent margin, outside rounded corners actually transparent. Warm aged cream paper surface. A single vermilion red apple with small green leaf. For face cards central emblem in lower middle, upper 20 percent clean blank cream strip for later Chinese typesetting. NO text letters numbers symbols resembling letters watermark logo, NO hands, table, scene, cast shadow, perspective or extra cards. Flat handprinted texture, no glossy plastic 3D. Reference is style and icon reference only. Transparent background.

### card-rat.webp

原稿：`card-rat-source.webp`（1060×1484）。

Vintage storybook woodcut / midcentury lithograph illustrated playing card, matte gouache paper grain and dark brown ink contours matching reference. ONE isolated perfectly front facing rectangular card with softly rounded corners, 5:7 aspect ratio. Card fills canvas with tiny transparent margin, outside rounded corners actually transparent. Warm aged cream paper surface. A friendly gray-brown mouse with pink ear and curling tail, framed in DISTINCT mustard GOLD double decorative border and a small star flourish, signaling a special wild card. No crown on mouse. For face cards central emblem in lower middle, upper 20 percent clean blank cream strip for later Chinese typesetting. NO text letters numbers symbols resembling letters watermark logo, NO hands, table, scene, cast shadow, perspective or extra cards. Flat handprinted texture, no glossy plastic 3D. Reference is style and icon reference only. Transparent background.

### card-back.webp

原稿：`card-back-source.webp`（1060×1484）。

Vintage storybook woodcut / midcentury lithograph illustrated playing card, matte gouache paper grain and dark brown ink contours matching reference. ONE isolated perfectly front facing rectangular card with softly rounded corners, 5:7 aspect ratio. Card fills canvas with tiny transparent margin, outside rounded corners actually transparent. Warm aged cream paper surface. Card BACK only, tidy red and cream gingham checks exactly like reference, decorative dark vermilion double border, NO central illustration. For face cards central emblem in lower middle, upper 20 percent clean blank cream strip for later Chinese typesetting. NO text letters numbers symbols resembling letters watermark logo, NO hands, table, scene, cast shadow, perspective or extra cards. Flat handprinted texture, no glossy plastic 3D. Reference is style and icon reference only. Transparent background.
Targeted revision: Edit this single playing card BACK. Replace the blank cream panel at the top with the SAME red-and-cream gingham pattern already present below, seamlessly continued so checks fill the ENTIRE inside of the decorative red double border from top to bottom. Preserve exact 5:7 front facing card silhouette, cream rounded outer edges, vermilion double border, paper texture and vintage woodcut handprinted look. No blank title panel, no divider, no text, letters, numbers, logo, central emblem, hands, shadows or background. Outside rounded corners true transparent.

### devil-mark.webp

原稿：`devil-mark-source.webp`（1254×1254）。

Original vintage storybook woodcut / midcentury lithograph game prop, matte gouache paper grain, rough dark brown ink contours matching tavern reference. A tiny cute vermilion-red mischievous imp head stamp with two short rounded horns and little cheeky smile, simple readable silhouette, no religious occult symbolism or Satan, square composition 120:120. Center whole object with safe transparent padding, no cropping. Genuine transparent alpha background, no white halo, no cast shadow. Ink #2a211c cream #f3e6c9 vermilion #c2452d mustard #d69a35 teal #3f6b67. No text letters numbers logos watermark people firearms, no plastic glossy 3D or smooth digital vector.

### cup-full.webp

原稿：`cup-full-source.webp`（1122×1402）。

Original vintage storybook woodcut / midcentury lithograph game prop, matte gouache paper grain, rough dark brown ink contours matching tavern reference. ONE tiny simple tapered clear glass liquor shot cup filled with amber golden spirits, oval rim and thick bottom, no handle or stem, warm cream handprinted glass highlights, 96:120 upright composition. Center whole object with safe transparent padding, no cropping. Genuine transparent alpha background, no white halo, no cast shadow. Ink #2a211c cream #f3e6c9 vermilion #c2452d mustard #d69a35 teal #3f6b67. No text letters numbers logos watermark people firearms, no plastic glossy 3D or smooth digital vector.

### cup-poison.webp

原稿：`cup-poison-source.webp`（1122×1402）。

Original vintage storybook woodcut / midcentury lithograph game prop, matte gouache paper grain, rough dark brown ink contours matching tavern reference. ONE tiny simple tapered clear glass liquor shot cup filled with teal-green poison, 2 or 3 tiny rising bubbles above rim, oval rim and thick bottom, no handle or stem, 96:120 upright composition. Center whole object with safe transparent padding, no cropping. Genuine transparent alpha background, no white halo, no cast shadow. Ink #2a211c cream #f3e6c9 vermilion #c2452d mustard #d69a35 teal #3f6b67. No text letters numbers logos watermark people firearms, no plastic glossy 3D or smooth digital vector.

### cup-empty.webp

原稿：`cup-empty-source.webp`（1122×1402）。

Original vintage storybook woodcut / midcentury lithograph game prop, matte gouache paper grain, rough dark brown ink contours matching tavern reference. ONE EMPTY tiny simple tapered clear glass liquor shot cup, oval rim and thick bottom, no handle or stem, warm cream ink rim and a few sparse carved highlights, transparent glass interior, NO liquid, 96:120 upright composition. Center whole object with safe transparent padding, no cropping. Genuine transparent alpha background, no white halo, no cast shadow. Ink #2a211c cream #f3e6c9 vermilion #c2452d mustard #d69a35 teal #3f6b67. No text letters numbers logos watermark people firearms, no plastic glossy 3D or smooth digital vector.

### poison-splash.webp

原稿：`poison-splash-source.webp`（1774×887）。

Original vintage storybook woodcut / midcentury lithograph game prop, matte gouache paper grain, rough dark brown ink contours matching tavern reference. ONE dynamic irregular puddle splash of teal-green spilled poison liquor, low wide horizontal 2:1 composition 400:200, a few scattered drops and small bubbles, flat handprinted gouache pooled liquid with cream highlights. No cup or container, no surface or background. Center whole object with safe transparent padding, no cropping. Genuine transparent alpha background, no white halo, no cast shadow. Ink #2a211c cream #f3e6c9 vermilion #c2452d mustard #d69a35 teal #3f6b67. No text letters numbers logos watermark people firearms, no plastic glossy 3D or smooth digital vector.

## 检查记录

已打开最终 `contact-sheet.png` 逐行检查四位酒客的六种表情，脸型、发型、服装保持一致；深浅底未见明显白边、残留底色或多余手指。三位男酒客的中毒图已重画去掉陶杯；牌背已重画为整面红格纹。没有发现需要继续重画的明显问题。

自动检查见 `validation.json`：逐张解码、尺寸、透明格式、四角 alpha 及总流量。人物一致性、表情可读性、手部和透明边缘另以总览目视检查。

重建：`python art-originals/liars-tavern/game/build-assets.py`（Pillow、NumPy、SciPy；使用现有环境）。无须重新生图。没有修改游戏代码、切换分支、提交或推送。
