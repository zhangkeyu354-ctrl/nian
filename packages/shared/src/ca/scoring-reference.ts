import type {Animal,CaMode,Letter} from './types.ts';
import {EXTRA_WILDLIFE_TEXT} from './extra-wildlife.ts';
/** Paraphrases; documented numeric provenance in docs/cascadia/规则引擎.md. */
export const FAMILY_TEXT='连在一起的同种动物算一群。1 只得 2 分，2 只得 5 分，3 只或更多得 9 分。同一群不能拆开。';
export const INTERMEDIATE_TEXT='连在一起的同种动物算一群，不能拆开。落单不得分，2 只得 5 分，3 只得 8 分，4 只或更多得 12 分。';
export const CA_MODE_LABELS:Record<CaMode,string>={standard:'标准玩法',family:'家庭玩法',intermediate:'中级玩法'};
export const GROUPED_SCORING_TEXT={family:FAMILY_TEXT,intermediate:INTERMEDIATE_TEXT};
export const CARD_TEXT:Record<Animal,Record<Letter,string>>={
  bear:{
    ...EXTRA_WILDLIFE_TEXT.bear,
    A:'熊必须恰好两只相邻，与别的熊分开。1、2、3、4 对及以上，合计得 4、11、19、27 分。',
    B:'每群恰好 3 只熊得 10 分。群和群不能接触。',
    C:'每群 1、2、3 只熊分别得 2、5、8 分。每凑齐一套这三种大小，再加 3 分。',
    D:'每群恰好 2、3、4 只熊分别得 5、8、13 分。其他大小不计。'},
  elk:{
    ...EXTRA_WILDLIFE_TEXT.elk,
    A:'1 至 4 只马鹿排成直线，分别得 2、5、9、13 分。可以拆成不同的队列，保留最高总分。',
    B:'单只、相邻两只、紧密三角形、四格小菱形，分别得 2、5、9、13 分。形状可旋转，每只只算一次。',
    C:'同一群相连马鹿有 1 至 8 只，依次得 2、4、7、10、14、18、23、28 分。8 只以上仍得 28 分。',
    D:'沿同一个六格圆环占 1 至 6 格，分别得 2、5、8、12、16、21 分。环上可以有空格，每只只计一次。'},
  salmon:{
    ...EXTRA_WILDLIFE_TEXT.salmon,
    A:'一只鲑鱼挨着三只或更多鲑鱼时，只把它排除，再计算剩下的鱼群。1 至 7 只依次得 2、5、8、12、16、20、25 分，7 只以上仍得 25 分。',
    B:'每条合格鱼群有 1 至 5 只，依次得 2、4、9、11、17 分。5 只以上仍得 17 分。',
    C:'每条合格鱼群有 3、4、5 只及以上，分别得 10、12、15 分；不足 3 只不计。',
    D:'每条至少 3 只的合格鱼群，每只鲑鱼得 1 分，贴着这群鱼的其他动物每只再得 1 分。同一只邻居在同一群内只算一次。'},
  hawk:{
    ...EXTRA_WILDLIFE_TEXT.hawk,
    A:'只算周围没有其他鹰的鹰。1 至 8 只依次得 2、5、8、11、14、18、22、26 分，8 只以上仍得 26 分。',
    B:'只算既不挨着其他鹰，又能沿六边形直线看见另一只鹰的鹰。2 至 8 只依次得 5、9、12、16、20、24、28 分。',
    C:'两只鹰隔至少一格直线相望，得 3 分。中间的鹰会挡住视线；其他动物、空格不会。一只鹰可参与多条视线。',
    D:'两只鹰直线相望，按中间其他动物的种类数得分：1、2、3 种及以上分别得 4、7、9 分。每只鹰只能计入一对。'},
  fox:{
    ...EXTRA_WILDLIFE_TEXT.fox,
    A:'每只狐狸周围每种动物得 1 分，别的狐狸也算，最多 5 分。',
    B:'每只狐狸周围有哪几种动物至少出现两只？有 1、2、3 种，分别得 3、5、7 分。不算狐狸；同种再多也只算一对。',
    C:'每只狐狸只数周围数量最多的一种其他动物，每只得 1 分。不算狐狸。',
    D:'两只相邻狐狸合看四周八格。不算狐狸，每种至少两只的动物计一对；有 1 至 4 种，分别得 5、7、9、11 分。每只狐狸只配一对。'}
};


export const RULE_SOURCES = [
 {label:'出版社基础规则书',detail:'第 4–7 页：开局和轮抽。第 8–9 页：廊道、并列与总分。第 10 页：单人与家庭。第 11 页：20 张野生动物计分卡。',url:'https://www.alderac.com/wp-content/uploads/2025/02/Cascadia-Rulebook.pdf'},
 {label:'中文规则对照',detail:'村了吗收录的中文规则资料，供对照术语。',url:'https://cunlema.cn/rules/060_295947_cascadia.html'},
 {label:'设计师答疑：熊群和熊对',detail:'第五对熊不倒扣；每套完整的三种熊群都能得到额外分。',url:'https://boardgamegeek.com/thread/2860822/bear-and-salmon-scoring'},
 {label:'设计师答疑：马鹿圆环',detail:'同一圈可以留空位，不要求整段相连。',url:'https://boardgamegeek.com/thread/2707110/elk-rings-scoring-card-d'},
 {label:'设计师答疑：鲑鱼群',detail:'遇到分岔，只排除挨着三只或更多其他鲑鱼的那只，再算余下鱼群。',url:'https://boardgamegeek.com/thread/2512694/clarification-on-scoring-salmon-run'},
 {label:'设计师答疑：免费更换',detail:'花松果后出现三同，如本回合未免费更换，仍可以换。',url:'https://boardgamegeek.com/thread/3220417/free-replacement-after-using-nature-token'},
 {label:'规则编辑答疑：标记放回的时机',detail:'每次更换单独完成：先放在一边，抽齐替代标记，再还回袋里。',url:'https://boardgamegeek.com/thread/2920284/when-to-return-tokens-to-bag'},
] as const;

export const LANDMARK_RULE_SOURCES = [
 {label:'地标扩展官方规则书',detail:'第 2–3 页给出组件/人数，第 5 页是新动物牌，第 6–8 页是地标开局、行动与计分。',url:'https://www.alderac.com/wp-content/uploads/2025/02/Cascadia_Landmarks_Rulebook.pdf'},
 {label:'地标扩展勘误与人数奖励',detail:'狐狸 F 为 4 分、5–6 人延用多人多数、每块地不得放两地标。',url:'https://boardgamegeek.com/thread/3129692/four-questions'},
 {label:'地标 F 的占用范围',detail:'一块板只放一种棋子；动物与地标都占用地块。',url:'https://boardgamegeek.com/thread/3160305/card-f-scoring-card-does-a-landmark-occupy-a-tile'},
] as const;
