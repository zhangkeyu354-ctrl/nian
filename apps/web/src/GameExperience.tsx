import { useEffect, useRef, useState } from "react";
import type { GameState } from "../../../packages/shared/src/types.ts";
import { threatFor } from "./experience-model.ts";
import { useSettings } from "./Settings.tsx";
import { playCue, setMusic } from "./game-sound.ts";
export function GameExperience({
  state,
  seat,
  masked,
}: {
  state: GameState;
  seat: string | null;
  masked: boolean;
}) {
  const settings = useSettings();
  const previous = useRef(state);
  const danger = threatFor(state, masked ? null : seat);
  const previousDanger = useRef<string>(danger.level);
  const [hurt, setHurt] = useState(false);
  useEffect(() => {
    const prev = previous.current;
    previous.current = state;
    if (prev === state) return;
    const fresh = state.events.slice(prev.events.length);
    if (
      fresh.some(
        (e) =>
          e.type === "WOUNDED" &&
          state.actors[String(e.data.actorId)]?.ownerId === seat,
      )
    )
      setHurt(true);
    for (const e of fresh) {
      const cue =
        // 骰子声在骰盘开始滚的时候放
        e.type === "CHECK_RESOLVED"
            ? e.data.kind === "carry" && e.data.result !== "great_success"
              ? "failure"
              : String(e.data.result)
            : e.type === "WOUNDED"
              ? "injury"
              : null;
      if (cue && !masked) playCue(cue, settings.sound, settings.vibration);
    }
  }, [state, seat, masked, settings.sound, settings.vibration]);
  useEffect(() => {
    if (!hurt) return;
    const t = setTimeout(() => setHurt(false), 1000);
    return () => clearTimeout(t);
  }, [hurt]);
  useEffect(() => {
    if (danger.level === "same" && previousDanger.current !== "same" && !masked)
      playCue("danger", settings.sound, settings.vibration);
    previousDanger.current = danger.level;
  }, [danger.level, masked]);
  // 背景音乐：准备/计划 = 平静，行动 = 紧张，杀手在身边 = 危险，结束 = 钢琴
  const track = state.winner
    ? "bgm_piano"
    : danger.level !== "none"
      ? "bgm_danger"
      : state.phase === "ACTING" || state.phase === "BONUS_OFFER"
        ? "bgm_tense"
        : "bgm_calm";
  useEffect(() => {
    setMusic(track, !state.winner);
  }, [track, state.winner]);
  useEffect(() => () => setMusic(null), []);
  if (masked) return null;
  return (
    <>
      {danger.level !== "none" && (
        <div
          className={"danger-edge danger-" + danger.level}
          data-testid="danger-warning"
          aria-label={
            danger.level === "same" ? "杀手与你同处一室" : "杀手在相邻房间"
          }
        >
          <span>
            {danger.level === "same" ? "杀手和你同一个房间" : "杀手就在隔壁"}
          </span>
        </div>
      )}
      {hurt && (
        <div className="injury-edge" data-testid="injury-stamp">
        </div>
      )}
    </>
  );
}
