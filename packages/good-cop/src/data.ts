/** 牌表。只收 docs/good-cop/规则.md 里核对过的牌；没核全的牌不放进来，也就不可能被抽到。 */
export type Module = "base" | "undercover" | "promoted" | "zombies";
export const MODULES: Record<Module, { name: string; short: string; text: string }> = {
  base: { name: "基础版", short: "基础", text: "24 张底细、19 张装备。第一次玩先选这个。" },
  undercover: { name: "潜伏战线", short: "潜伏", text: "每人多一个卧底身份：一项一直有效的本事，还能挡住一张底细不让人查。" },
  promoted: { name: "晋升", short: "晋升", text: "赢了拿勋章，两枚换一张晋升牌，本事留到以后每一局。适合连着玩几局。" },
  zombies: { name: "僵尸", short: "僵尸", text: "中枪不出局，变成僵尸接着玩，咬死受伤的首领就算僵尸赢。" },
};
export const MODULE_IDS = Object.keys(MODULES) as Module[];

export type EquipId =
  | "Blackmail" | "Coffee" | "Defibrillator" | "Disguise" | "EvidenceBag" | "K9Unit" | "MedKit" | "MetalDetector" | "PlantedEvidence" | "Polygraph" | "RestrainingOrder" | "RiotShield" | "SmokeGrenade" | "SurveillanceCamera" | "Taser" | "TruthSerum" | "WalkieTalkie" | "Wiretap"
  | "Helmet" | "InspectionGloves" | "SecurityWand"
  | "Baton" | "DuffelBag" | "ExplodingRounds" | "Gunshield" | "PenetratingRounds" | "SecretPlans" | "TaintedEvidence" | "Trenchcoats" | "TwoWayMirror"
  | "Chainsaw" | "Crossbow" | "Flamethrower" | "Machete" | "TransfusionTube" | "WeaponsCrate" | "ZombieMask" | "ZombieSerum";
/** when：any 随时；shot 有人开枪时；turn 只能在自己回合；auto 不用自己打 */
export interface Equip { name: string; en: string; module: Module; copies: number; when: "any" | "shot" | "turn" | "auto"; text: string; stays?: true }
const e = (name: string, en: string, module: Module, when: Equip["when"], text: string, more: Partial<Equip> = {}): Equip => ({ name, en, module, copies: 1, when, text, ...more });
export const EQUIPS: Record<EquipId, Equip> = {
  Blackmail: e("勒索信", "Blackmail", "base", "any", "挑另外两个人各一张底细，互相换掉。"),
  Coffee: e("咖啡", "Coffee", "base", "any", "现在这个回合一结束，马上轮到你。"),
  Defibrillator: e("除颤器", "Defibrillator", "base", "any", "让另一个出局的人回到场上。", { copies: 2 }),
  Disguise: e("伪装", "Disguise", "base", "any", "放在一个人面前，这局再也不能调查这个人。", { stays: true }),
  EvidenceBag: e("证物袋", "Evidence Bag", "base", "any", "把一个人手里的装备交给另一个人，不能给自己。"),
  K9Unit: e("警犬", "K-9 Unit", "base", "any", "让一个人放下手里的枪。"),
  MedKit: e("急救包", "Med Kit", "base", "any", "拿掉一个受伤标记。"),
  MetalDetector: e("安检门", "Metal Detector", "base", "any", "调查每个手里有枪的人，各看一张底细。"),
  PlantedEvidence: e("栽赃", "Planted Evidence", "base", "any", "放在一个人面前，他的忠诚都算变节，变节都算忠诚。首领不受影响。", { stays: true }),
  Polygraph: e("测谎仪", "Polygraph", "base", "any", "你看遍一个人的底细，他也看遍你的。"),
  RestrainingOrder: e("限制令", "Restraining Order", "base", "shot", "有人开枪时用：他必须先改瞄别人，再开这一枪。"),
  RiotShield: e("防暴盾", "Riot Shield", "base", "shot", "有人中枪时用：中枪的人改让左边或右边的人挨这一枪。"),
  SmokeGrenade: e("烟雾弹", "Smoke Grenade", "base", "any", "从现在起，轮转方向反过来。", { stays: true }),
  SurveillanceCamera: e("监控", "Surveillance Camera", "base", "any", "放在自己面前：以后谁调查你，你就调查谁。", { stays: true }),
  Taser: e("电击枪", "Taser", "base", "turn", "只能在自己回合用：抢走一个人的枪并瞄准，这回合不能开。"),
  TruthSerum: e("吐真剂", "Truth Serum", "base", "any", "翻开任意一张底细。"),
  WalkieTalkie: e("对讲机", "Walkie Talkie", "base", "any", "挑一个人，所有拿枪的人都瞄准他。"),
  Wiretap: e("监听车", "Wiretap", "base", "any", "调查两个人，各看一张底细。"),
  Helmet: e("防弹头盔", "Helmet", "undercover", "shot", "有人中枪时用：这一枪不算，开枪的人要翻开自己全部底细。"),
  InspectionGloves: e("检查手套", "Inspection Gloves", "undercover", "any", "挑一个人，把他没被卧底盖住的底细给大家看一眼，再盖回去。"),
  SecurityWand: e("安检棒", "Security Wand", "undercover", "any", "调查一个人，顺便看他的装备，还能盖回自己一张底细。"),
  Baton: e("警棍", "Baton", "promoted", "any", "改掉任意一把枪的目标。"),
  DuffelBag: e("装备包", "Duffel Bag", "promoted", "any", "挑一两个人各摸一张装备，不能挑自己。"),
  ExplodingRounds: e("爆裂弹", "Exploding Rounds", "promoted", "shot", "你开枪时用：目标旁边再有一个人一起中枪。"),
  Gunshield: e("带枪盾牌", "Gunshield", "promoted", "shot", "别人朝你开枪时用：开枪的人也中枪。"),
  PenetratingRounds: e("穿甲弹", "Penetrating Rounds", "promoted", "auto", "你开完枪时用：刚中枪的人再中一枪。开枪后会问你用不用。"),
  SecretPlans: e("机密图纸", "Secret Plans", "promoted", "auto", "一直拿在手里。游戏结束或你出局时还在，就得一枚勋章。", { copies: 2 }),
  TaintedEvidence: e("做手脚的证物", "Tainted Evidence", "promoted", "any", "压在一张底细上：忠诚变成变节，变节变成忠诚。", { stays: true }),
  Trenchcoats: e("风衣", "Trenchcoats", "promoted", "any", "挑几个人，把他们的底细全部盖回去并打乱，不能挑自己。"),
  TwoWayMirror: e("单向镜", "Two Way Mirror", "promoted", "any", "调查一张底细，再挑几个人一起看。"),
  Chainsaw: e("电锯", "Chainsaw", "zombies", "any", "翻开别人一张底细：是首领，你挑一个没受伤的人中枪；不是，你中枪。"),
  Crossbow: e("弩", "Crossbow", "zombies", "any", "挑一个正瞄准你、没受伤的人，他中枪。"),
  Flamethrower: e("喷火器", "Flamethrower", "zombies", "any", "所有僵尸的手都转回去指着自己。"),
  Machete: e("砍刀", "Machete", "zombies", "any", "挑一个拿着枪或伸着手、还没翻出首领的人，他中枪。"),
  TransfusionTube: e("输血管", "Transfusion Tube", "zombies", "any", "两张首领都翻开以后才能用：把两张首领对换。"),
  WeaponsCrate: e("武器箱", "Weapons Crate", "zombies", "any", "底细全翻开的人都能拿一把枪或改瞄准。刚拿枪的人这回合不能开。"),
  ZombieMask: e("僵尸面具", "Zombie Mask", "zombies", "any", "挑一个僵尸变回人，再把他的三张底细和另一个人整组对换。"),
  ZombieSerum: e("僵尸血清", "Zombie Serum", "zombies", "any", "你中枪。然后点名一种首领，拿着它的人必须翻开。"),
};
export const EQUIP_IDS = Object.keys(EQUIPS) as EquipId[];

export type CoverId = "ArmsDealer" | "Bodyguard" | "Hustler" | "IdentityThief" | "Infiltrator" | "Informant" | "Interrogator" | "LoanShark" | "Looter" | "Mole" | "Sniper" | "Spy" | "Transporter" | "Smuggler";
export const COVERS: Record<CoverId, { name: string; en: string; text: string; promo?: true }> = {
  ArmsDealer: { name: "军火贩子", en: "Arms Dealer", text: "你调查完一个人，可以让他拿一把枪。" },
  Bodyguard: { name: "保镖", en: "Bodyguard", text: "你拿装备时，可以改让别人来摸这张。" },
  Hustler: { name: "老千", en: "Hustler", text: "你的回合开始时，可以把自己盖着的底细打乱。" },
  IdentityThief: { name: "身份窃贼", en: "Identity Thief", text: "你查到忠诚或变节后，可以拿自己一张底细跟它换。" },
  Infiltrator: { name: "渗透者", en: "Infiltrator", text: "你瞄准谁、调查谁，就能看谁的装备。" },
  Informant: { name: "线人", en: "Informant", text: "你调查以后，可以让任意几个人也看这张底细。" },
  Interrogator: { name: "审讯官", en: "Interrogator", text: "你调查时，可以再查同一个人一张。" },
  LoanShark: { name: "放贷人", en: "Loan Shark", text: "你拿枪时，可以用手里的装备跟别人换枪。" },
  Looter: { name: "扒手", en: "Looter", text: "你拿装备时，可以从别人手里抽。" },
  Mole: { name: "内鬼", en: "Mole", text: "你的回合开始时，可以盖回自己一张翻开的底细。" },
  Sniper: { name: "狙击手", en: "Sniper", text: "你的回合开始时，可以先改瞄准，再开枪。" },
  Spy: { name: "间谍", en: "Spy", text: "你改瞄准时，可以调查新的目标。" },
  Transporter: { name: "送货员", en: "Transporter", text: "你的回合开始和结束时，可以挪动一个人的卧底牌。" },
  Smuggler: { name: "走私客", en: "Smuggler", text: "你拿枪时不用翻底细。", promo: true },
};
export const COVER_IDS = Object.keys(COVERS) as CoverId[];

export type PromoId = "Ambassador" | "Coroner" | "CrimeSceneAnalyst" | "Decoy" | "Deputy" | "Dispatcher" | "EvidenceManager" | "Inspector" | "Instructor" | "LabTechnician" | "Negotiator" | "PaperPusher" | "Paramedic" | "PeaceOfficer" | "Prosecutor" | "Psychologist" | "Recruiter" | "Sharpshooter" | "Sheriff" | "SwatOfficer" | "Translator" | "Warden";
export const PROMOS: Record<PromoId, { name: string; en: string; text: string; passive?: true }> = {
  Ambassador: { name: "外交官", en: "Ambassador", text: "摸一张装备，看过以后交给任意一个人，也能自己留。" },
  Coroner: { name: "法医", en: "Coroner", text: "拿自己一张忠诚或变节，跟出局的人换一张底细。" },
  CrimeSceneAnalyst: { name: "现场勘查员", en: "Crime Scene Analyst", text: "把一个人手里的装备交给另一个人。" },
  Decoy: { name: "活靶子", en: "Decoy", text: "所有拿枪的人都瞄准你。" },
  Deputy: { name: "副警长", en: "Deputy", text: "弃掉一张装备，让场上任意一把枪开火。" },
  Dispatcher: { name: "调度员", en: "Dispatcher", text: "让另一个人替你行动一次。" },
  EvidenceManager: { name: "证物管理员", en: "Evidence Manager", text: "拿装备时多摸一张，再留一张。" },
  Inspector: { name: "督察", en: "Inspector", text: "调查两个人，各看一张。" },
  Instructor: { name: "教官", en: "Instructor", text: "指定一个人，他必须去拿枪。" },
  LabTechnician: { name: "化验员", en: "Lab Technician", text: "调查同一个人两次。" },
  Negotiator: { name: "谈判专家", en: "Negotiator", text: "用手里的装备换走别人的枪。" },
  PaperPusher: { name: "文书", en: "Paper Pusher", text: "把自己的枪、装备或两样一起交给别人。" },
  Paramedic: { name: "急救员", en: "Paramedic", text: "让另一个出局的人回到场上。" },
  PeaceOfficer: { name: "和事佬", en: "Peace Officer", text: "放下自己的枪，让另一个人也放下。" },
  Prosecutor: { name: "检察官", en: "Prosecutor", text: "翻开任意一张底细。" },
  Psychologist: { name: "心理医生", en: "Psychologist", text: "改掉任意一把枪的目标。" },
  Recruiter: { name: "招募官", en: "Recruiter", text: "弃掉一张装备，对换两张翻开的忠诚或变节。" },
  Sharpshooter: { name: "神枪手", en: "Sharpshooter", text: "开枪前可以先改瞄准。" },
  Sheriff: { name: "警长", en: "Sheriff", text: "开完枪，把枪交给另一个人。" },
  SwatOfficer: { name: "特警", en: "S.W.A.T. Officer", text: "你能拿两张装备。一直有效，不占行动。", passive: true },
  Translator: { name: "翻译", en: "Translator", text: "调查一张底细，再给最多两个人看。" },
  Warden: { name: "典狱长", en: "Warden", text: "挑一个人，弃掉他的装备。" },
};
export const PROMO_IDS = Object.keys(PROMOS) as PromoId[];

/** 按人数配的底细（首领两张另算）。出处见规则文档第 2 节。 */
export const MIX: Record<number, number> = { 4: 5, 5: 7, 6: 8, 7: 10, 8: 11 };
export const MIN = 4, MAX = 8, GUNS = 8, ARMS = 6, MEDALS = 16;
/** 默认按第四版；经典限枪仅替换枪池数量，不替换其他规则。 */
export const gunSupply = (n: number, classic = false) => classic ? Math.ceil(n / 2) : GUNS;
export type Kind = "honest" | "crooked" | "agent" | "kingpin";
export const KINDS: Record<Kind, string> = { honest: "忠诚", crooked: "变节", agent: "探长", kingpin: "黑帮头目" };
export type Side = "honest" | "crooked" | "zombie";
export const SIDES: Record<Side, string> = { honest: "忠诚方", crooked: "变节方", zombie: "僵尸" };
/** 这一局洗进装备牌堆的牌 */
export const deckOf = (m: Module) => EQUIP_IDS.filter(id => EQUIPS[id].module === "base" || EQUIPS[id].module === m).flatMap(id => Array<EquipId>(EQUIPS[id].copies).fill(id));
