from PIL import Image
from pathlib import Path

folder = Path("docs/mz/check/第一阶段")
def contact(name, sources, cols):
    sheet = Image.new("RGB", (390 * cols, 844 * (len(sources) // cols)), "#f6b52e")
    for i, source in enumerate(sources):
        with Image.open(folder / (source + ".png")) as frame:
            sheet.paste(frame, (390 * (i % cols), 844 * (i // cols)))
    sheet.save(folder / (name + ".png"))

contact("对比", ["对比左", "对比右"], 2)
contact("手机", ["手机-" + x for x in "入口 选玩法 候场 记牌 送 收 揭晓 结算".split()], 4)
