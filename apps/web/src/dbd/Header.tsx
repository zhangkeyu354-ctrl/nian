import type { GameState } from "../../../../packages/shared/src/types.ts";
import { actorName } from "../../../../packages/game-engine/src/index.ts";
import { Track } from "../Track.tsx";
import { TapButton } from "../TapButton.tsx";
import { nowDoing, OrderStrip, phaseTitle } from "../GameStatus.tsx";
import type { SheetKind } from "./Sheets.tsx";
import { Standee } from "./Standee.tsx";

/** 顶栏三行：第几轮和正在发生什么、行动顺序、两条胜负进度 */
export function Header({ state, own, offline, open, items }: { state: GameState; own?: string; offline: boolean; open: (s: SheetKind) => void; items: number }) {
  return (
    <>
      <header className={"dt-head" + (offline ? " is-offline" : "")}>
        <TapButton className="dt-avatar" aria-label="查看我的角色" onClick={() => open("actor")}>
          {own ? <Standee id={own} head /> : null}
          <span className="dt-sr">{own ? actorName(own) : "角色"}</span>
        </TapButton>
        <div className="dt-now">
          <strong data-testid="phase-title">{phaseTitle(state)}</strong>
          <small data-testid="now-doing">{offline ? "网络断了，正在重新连接…" : nowDoing(state)}</small>
        </div>
        <TapButton data-testid="my-items" aria-label="我的物品" onClick={() => open("items")}>
          物品{items ? <i>{items}</i> : null}
        </TapButton>
        <TapButton aria-label="更多" onClick={() => open("more")}>
          更多
        </TapButton>
      </header>
      <div className="dt-order">
        <OrderStrip state={state} />
      </div>
      <div className="dt-score" aria-label={`发电机 ${state.completedGenerators}/4，献祭 ${state.sacrifice}/8`}>
        <Track name="发电机" value={state.completedGenerators} max={4} mini />
        <Track name="献祭" value={state.sacrifice} max={8} mini />
      </div>
    </>
  );
}
