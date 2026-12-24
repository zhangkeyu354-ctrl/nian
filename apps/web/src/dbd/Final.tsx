import type { GameState } from "../../../../packages/shared/src/types.ts";
import { actorName } from "../../../../packages/game-engine/src/index.ts";
import { actorColor } from "../playerColors.ts";
import { TapButton } from "../TapButton.tsx";
import type { NetBinding } from "../net.ts";
import { statusText } from "./parts.tsx";
import { Standee } from "./Standee.tsx";

/** 每个人这一局做了什么，全部从公开事件里数出来 */
export function tally(s: GameState) {
  const out = Object.fromEntries(Object.keys(s.actors).map((id) => [id, { repair: 0, help: 0, wounded: 0, hooked: 0, items: 0 }]));
  for (const e of s.events) {
    const t = out[String(e.data.actorId ?? "")];
    if (!t) continue;
    if (e.type === "CHECK_RESOLVED" && e.data.result !== "failure") {
      if (e.data.kind === "generator" || e.data.kind === "exit") t.repair++;
      if (e.data.kind === "heal" || e.data.kind === "totem") t.help++;
    }
    if (e.type === "WOUNDED") t.wounded++;
    if (e.type === "HOOKED") t.hooked++;
    if (e.type === "ITEM_USED") t.items++;
  }
  return out;
}

export function Final({ state, net, mine, leave, look }: { state: GameState; net?: NetBinding; mine: string[]; leave: () => void; look: () => void }) {
  const killerWon = state.winner === "killer";
  const t = tally(state), k = state.killerId;
  const sum = (key: "wounded" | "hooked") => state.survivors.reduce((n, id) => n + t[id][key], 0);
  const side = mine.length ? (mine.includes(k) ? "killer" : "survivor") : null;
  const who = (id: string) => net?.seats.find((x) => x.actors.includes(id))?.name ?? (net?.seats.find((x) => x.actors.includes(id))?.bot ? "人机" : "");
  const row = (id: string, cells: Array<[string, number]>) => (
    <li key={id} className={mine.includes(id) ? "is-me" : ""} style={{ ["--c" as string]: actorColor(state, id) }}>
      <Standee id={id} head />
      <div>
        <strong>{actorName(id)}</strong>
        <small>{[who(id), id === k ? "" : statusText(state.actors[id])].filter(Boolean).join(" · ")}</small>
      </div>
      <dl>
        {cells.map(([label, n]) => (
          <div key={label}>
            <dd>{n}</dd>
            <dt>{label}</dt>
          </div>
        ))}
      </dl>
    </li>
  );
  return (
    <section
      className={"dt-final " + (killerWon ? "is-killer" : "is-survivor")}
      data-testid="final"
      aria-label="对局结算"
      style={{ backgroundImage: `linear-gradient(180deg, #06090b55, #06090bf2 46%), url(/assets/cc0/bg/${killerWon ? "killer_win" : "escape_road"}.webp)` }}
    >
      <div className="dt-final-hero">
        <div className="dt-final-cast">
          {(killerWon ? [k] : state.survivors).map((id) => (
            <Standee key={id} id={id} />
          ))}
        </div>
        <h2>{killerWon ? "杀手获胜" : "逃生者获胜"}</h2>
        <p>
          {killerWon ? "献祭进度走满了 8 格" : "出口大门打开，逃生者逃了出去"}
          {side && <b className={(side === "killer") === killerWon ? "" : "is-lost"}>{(side === "killer") === killerWon ? "你赢了" : "你输了"}</b>}
        </p>
        <p className="dt-final-facts">
          打了 {state.round} 轮 · 修好发电机 {state.completedGenerators}/4 · 献祭 {Math.min(8, state.sacrifice)}/8
        </p>
      </div>
      <ul>
        {row(k, [["打伤", sum("wounded")], ["挂钩", sum("hooked")]])}
        {state.survivors.map((id) => row(id, [["修理", t[id].repair], ["救治", t[id].help], ["受伤", t[id].wounded], ["挂钩", t[id].hooked]]))}
      </ul>
      <div className="dt-final-go">
        <TapButton onClick={look}>看看地图</TapButton>
        <TapButton className="primary" data-testid="new-game" onClick={leave}>
          {net ? "返回联机大厅" : "再开一局"}
        </TapButton>
      </div>
    </section>
  );
}
