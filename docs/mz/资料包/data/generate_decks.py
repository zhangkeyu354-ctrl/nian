"""生成原创替代牌库；没有将任何估计当作原版实测。"""
import json,csv,random
from pathlib import Path
from collections import Counter
P=Path(__file__).resolve().parent
groups={}; section=None
for line in (P/'concepts.txt').read_text().splitlines():
    if line.startswith("["):
        section=line[1:-1]; groups[section]=[]
    elif line.strip():
        cat,*items=line.split("|")
        assert len(items)==11,(cat,len(items))
        groups[section] += [(cat,i) for i in items]
assert set(groups)=={"base","pop","incognito"}
aliases={"汤匙":["勺子","汤勺"],"餐叉":["叉子"],"茶杯":["杯子"],"礼帽":["高礼帽","帽子"],"小猫":["猫"],"小狗":["狗"],"小猪":["猪"],"金鱼":["鱼"],"挂钟":["钟"],"浇水壶":["洒水壶"],"自行车":["单车","脚踏车"],"公交车":["公共汽车"],"小提琴":["提琴"],"磁带":["卡带"],"老式电视":["电视机","电视"],"游戏手柄":["手柄"],"掌上游戏机":["掌机"],"机械计算器":["计算器"],"滴漏":[], "玻璃弹珠":["弹珠"],"拨号电话":["转盘电话"],"熔岩灯":["岩浆灯"],"溜溜球":["悠悠球"],"纸质派对帽":["生日帽","派对帽"],"风格化路牌":["路牌"]}
for i,(edition,items) in enumerate(groups.items()):
    assert len(items)==110 and len(set(t[1] for t in items))==110
    # 固定、可审计的 **原创** 配方；两种颜色都含全部方向。
    counts={("black","left"):28,("black","right"):27,("white","left"):27,("white","right"):28} if edition=="base" else {("black","left"):20,("black","right"):20,("white","left"):20,("white","right"):20,("black","any"):15,("white","any"):15}
    # 绿版30万向是官方数值，蓝版30是建议的原创配方；方向、颜色交叉频数均非官方逐牌证据。
    backs=[b for b,k in counts.items() for _ in range(k)]
    random.Random(20261227+i).shuffle(backs)
    cards=[]
    for n,((category,concept),(color,direction)) in enumerate(zip(items,backs),1):
        ident=f"{edition}-{n:03d}"
        terms=[concept]+aliases.get(concept,[]) if edition!="incognito" else []
        cards.append(dict(id=ident,edition=edition,category=category,concept_zh=concept,accepted_zh=terms,back_color=color,direction=direction,art_path=f"assets/tnah/{edition}/{ident}.svg",art_brief_zh=f"只画{concept}，轮廓清晰、主体居中；无字、无场景、无商标。",art_status="待绘制",origin="original_replacement",direction_assignment="original_balanced_not_verified_physical"))
    data=dict(schema_version=1,edition=edition,count=110,original_deck=True,physical_card_mapping_verified=False,card_back_recipe_verified=edition=="pop",note_zh="仅绿版30张万向数量确认；每张正反对应、黑白及左右细分均为原创配方；蓝版万向数量亦为原创提案。",cards=cards)
    # 单独字段避免误读「verified」为全配比确定
    data.pop("card_back_recipe_verified")
    data["official_any_count"]=30 if edition=="pop" else (0 if edition=="base" else None)
    data["proposed_back_counts"]={f"{c}_{d}":k for (c,d),k in counts.items()}
    (P/f"{edition}.json").write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n")
    with (P/f"{edition}.csv").open("w",encoding="utf-8-sig",newline="") as f:
        w=csv.DictWriter(f,fieldnames=cards[0].keys());w.writeheader();w.writerows({**c,"accepted_zh":"|".join(c["accepted_zh"])} for c in cards)
