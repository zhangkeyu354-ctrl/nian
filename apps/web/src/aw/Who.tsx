import { useRef } from "react";
import { ROLES, type WhoMove, type WhoOptions, type WhoView } from "../../../../packages/abraca/src/who.ts";
import { GameRoot, type GameKit, type PlayProps } from "../ab/kit.tsx";
import { useStaged } from "../ab/rig.ts";
import "./aw.css";
import { RoleArt } from "./art.tsx";
import { Result } from "./Result.tsx";
import { Rules } from "./Rules.tsx";
import { WhoShow } from "./show.ts";
import { Table } from "./Table.tsx";

const Strip = () => <>{ROLES.map(n => <RoleArt key={n} n={n}/>)}</>;
function Play({ snap: latest, me, host, party, go, busy, root, say }: PlayProps<WhoView, WhoOptions, WhoMove>) {
  const rig = useRef<WhoShow>(null), { shown, playing } = useStaged(latest, rig.current ??= new WhoShow(() => root.current)), snap = { ...shown, wait: latest.wait, now: latest.now, players: latest.players };
  return shown.view!.phase === "play" ? <Table snap={snap} me={me} go={go} busy={busy} playing={playing} say={say}/> : <Result key={shown.view!.round} snap={snap} me={me} host={host} party={party} go={go} busy={busy}/>;
}
const kit: GameKit<WhoView, WhoOptions, WhoMove> = {
  game: "aw", title: "出包魔法师：我是谁", min: 3, max: 6, Strip, Rules, Play, options: [],
  pitch: "闯进幽灵宅邸，头上多了一个只有别人看得见的身份。猜出自己是谁就能用他的本事，也可以拉人决斗。3 到 6 人，一局约 15 分钟，人不够可以加电脑。",
};
export function Who(props: { code?: string; token?: string } = {}) { return <GameRoot kit={kit} {...props}/>; }
