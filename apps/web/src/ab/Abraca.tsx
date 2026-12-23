import { useRef, type RefObject } from "react";
import type { WhatMove, WhatOptions, WhatView } from "../../../../packages/abraca/src/what.ts";
import { StoneFace, Wizard } from "./art.tsx";
import { GameRoot, type GameKit, type PlayProps } from "./kit.tsx";
import { Result } from "./Result.tsx";
import { useStaged } from "./rig.ts";
import { Rules } from "./Rules.tsx";
import { WhatShow } from "./show.ts";
import { Table } from "./Table.tsx";

const Hero = () => <div className="ab-hero" aria-hidden="true"><div className="ab-hero-stones">{[4, 7, 1, 8, 2].map((n, i) => <StoneFace key={n} n={n} style={{ "--k": i } as React.CSSProperties}/>)}</div><div className="ab-hero-heads">{[0, 2, 4, 1, 3].map(i => <Wizard key={i} i={i}/>)}</div></div>;
function Play({ snap: latest, me, host, party, go, busy, root, say }: PlayProps<WhatView, WhatOptions, WhatMove>) {
  const rig = useRef<WhatShow>(null), { shown, playing } = useStaged(latest, rig.current ??= new WhatShow(() => (root as RefObject<HTMLElement | null>).current)), v = shown.view!;
  // 演出中桌面停在旧的一步，倒计时和掉线用最新的
  const snap = { ...shown, wait: latest.wait, now: latest.now, players: latest.players };
  return v.phase === "play" ? <Table snap={snap} me={me} go={go} busy={busy} playing={playing} root={root} say={say}/> : <Result key={v.round} snap={snap} me={me} host={host} party={party} go={go} busy={busy}/>;
}
const kit: GameKit<WhatView, WhatOptions, WhatMove> = {
  game: "ab", title: "出包魔法师", min: 2, max: 5, Hero, Rules, Play,
  pitch: "自己的法术石自己看不见，别人全看得见。大声念一个法术，手里有就放出去，没有就炸到自己。2 到 5 人，一局约 20 分钟，人不够可以加电脑。",
  options: [{ key: "easy", title: "简易玩法", text: "接着念时不用从小到大，第一次玩可以打开" }, { key: "last", title: "最后幸存", text: "有人倒下也不停，打到只剩一个人" }],
};
export function Abraca(props: { code?: string; token?: string } = {}) { return <GameRoot kit={kit} {...props}/>; }
