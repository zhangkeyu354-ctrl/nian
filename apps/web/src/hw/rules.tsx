/** 画物语的玩法名称和规则说明 */
import type { HWVariant } from "../../../../packages/hua-wu-yu/src/index.ts";

export const VNAME: Record<HWVariant, string> = { classic: "经典", double: "双票", party: "派对", teams: "组队" };
export const VDESC: Record<HWVariant, string> = {
  classic: "说书人出一张图，大家混进一张，猜哪张是说书人的",
  double: "每人两票，可以分开投，也可以押同一张翻倍",
  party: "说书人先说线索，所有人都交图，投「最多人会选」的那张；说书人还会埋陷阱",
  teams: "两人一队共用分数，一人交图、队友投票",
};

function VariantRules({ variant }: { variant: HWVariant }) {
  if (variant === "double")
    return <ol><li>流程和经典一样，但猜的人每人有<b>两票</b>：可以投两张不同的图求稳，也可以两票押同一张。不能投自己的图。</li><li><b>计分</b>：所有票都投中说书人的图，说书人 0 分，其他人各 4 分；一票都没投中，说书人 0 分，其他人各 2 分；否则说书人 3 分，每张投中的票 3 分（两票都中就是 6 分）。你的图每得一票，你加 1 分。</li></ol>;
  if (variant === "party")
    return <ol><li>每人 4 张图。说书人<b>先说线索、不出图</b>，然后所有人（包括说书人）各交一张最像的图。</li><li>所有人都投一票，投给你觉得<b>最多人会选</b>的那张，可以投自己的图。说书人再暗中给一张图埋<b>陷阱</b>。</li><li><b>计分</b>：投中陷阱的人 0 分；一张图只有你一个人投，0 分；其他人得「自己投的那张图的票数」。</li><li>每轮补满手牌后，所有人把手牌<b>传给下一位</b>。</li></ol>;
  if (variant === "teams")
    return <ol><li>两人一队，队友坐对面，<b>共用分数</b>，每人 4 张图。</li><li>说书人出图说线索后，说书人的队友交一张图；其他每队商量好由谁交图（谁先交就是谁），另一个人负责投票。说书人那队不投票，不能投自己队的图。</li><li><b>计分</b>（记到队伍）：全中或全不中，说书人队 0 分，其他队各 2 分；否则说书人队和投中的队各 3 分。每张图每得一票，交图那队加 1 分。</li></ol>;
  return null;
}

export function RulesText({ variant = "classic" }: { variant?: HWVariant }) {
  return (
    <>
      {variant !== "classic" && <><h3 className="hw-h">本局玩法：{VNAME[variant]}</h3><VariantRules variant={variant} /><h3 className="hw-h">经典玩法</h3></>}
      <ol>
        <li>每人 6 张图卡（3 人局 7 张），只有自己看得到。大家轮流当<b>说书人</b>。</li>
        <li>说书人从手里选一张图，说<b>一句线索</b>：一个词、一句诗、一个声音都行。</li>
        <li>其他人从自己手里挑一张最像这句线索的图，暗中交出（3 人局每人交 2 张）。</li>
        <li>所有交出的图和说书人的图洗乱摊开。除说书人外每人投一票，猜哪张是说书人的；不能投自己的图。</li>
        <li><b>计分</b>：所有人都猜中，或没有一个人猜中，说书人 0 分，其他人各 2 分；否则说书人和猜中的人各 3 分。另外，你的图每骗到一票，你加 1 分。</li>
        <li>有人到达终局分数（20 / 30 / 40，房主选），或牌不够补时，看完这一轮就结束，分数最高的人获胜。</li>
      </ol>
      <p className="hw-note"><b>窍门</b>：线索太直白，大家都猜中，你一分没有；太玄，没人懂，也是 0 分。要说得「有人懂、有人不懂」。<b>打字模式</b>线索写在手机上；<b>语音模式</b>开着语音直接说，线索也可以顺手写一下。</p>
      {variant === "classic" && <p className="hw-note"><b>其他玩法</b>（房间里选）：双票 3–12 人、派对 6–12 人、组队 8/10/12 人，规则来自官方。</p>}
      <p className="hw-note"><b>操作</b>：点一张图把它放上说书台，再点一下看大图；往上拖也行，长按随时放大。投票时点图，或者把选票拖到图上。揭晓时点一下画面可以跳过演出。天上的月亮会随着领先的分数越来越圆。</p>
      <p className="hw-note">部分卡图来自开源游戏 Card Stories（Farsides，画师 Tartaruga Feliz），按 CC BY-SA 3.0 授权使用，已裁成竖版卡面。</p>
    </>
  );
}
