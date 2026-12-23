import { useRef } from "react";
import type { WhoMove, WhoOptions, WhoView } from "../../../../packages/abraca/src/who.ts";
import { Wizard } from "../ab/art.tsx";
import { GameRoot, type GameKit, type PlayProps } from "../ab/kit.tsx";
import { useStaged } from "../ab/rig.ts";
import "./aw.css";
import { Card } from "./art.tsx";
import { Result } from "./Result.tsx";
import { Rules } from "./Rules.tsx";
import { WhoShow } from "./show.ts";
import { Table } from "./Table.tsx";
import { ROLE } from "./text.ts";

const Hero = () => <div className="ab-hero aw-hero" aria-hidden="true"><div>{[2, 4, 6, 5, 1].map((n, i) => <span key={n} style={{ "--k": i } as React.CSSProperties}><Card n={n} name={ROLE[n]!.name}/></span>)}</div><div className="ab-hero-heads">{[3, 5, 0, 2].map(i => <Wizard key={i} i={i}/>)}</div></div>;
function Play({ snap: latest, me, host, party, go, busy, root, say }: PlayProps<WhoView, WhoOptions, WhoMove>) {
  const rig = useRef<WhoShow>(null), { shown, playing } = useStaged(latest, rig.current ??= new WhoShow(() => root.current)), snap = { ...shown, wait: latest.wait, now: latest.now, players: latest.players };
  return shown.view!.phase === "play" ? <Table snap={snap} me={me} go={go} busy={busy} playing={playing} say={say}/> : <Result key={shown.view!.round} snap={snap} me={me} host={host} party={party} go={go} busy={busy}/>;
}
const kit: GameKit<WhoView, WhoOptions, WhoMove> = {
  game: "aw", title: "出包魔法师：我是谁", min: 3, max: 6, Hero, Rules, Play, options: [],
  pitch: "闯进幽灵宅邸，头上多了一个只有别人看得见的身份。猜出自己是谁就能用他的本事，也可以拉人决斗。3 到 6 人，一局约 15 分钟，人不够可以加电脑。",
};
export function Who(props: { code?: string; token?: string } = {}) { return <GameRoot kit={kit} {...props}/>; }
