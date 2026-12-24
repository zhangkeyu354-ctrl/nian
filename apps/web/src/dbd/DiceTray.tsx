import { useEffect } from "react";
import type { GameState } from "../../../../packages/shared/src/types.ts";
import { actorName, roomName } from "../../../../packages/game-engine/src/index.ts";
import { Dice } from "../Dice.tsx";
import { checkNames, faceName } from "../labels.ts";
import { actorColor } from "../playerColors.ts";
import { playCue } from "../game-sound.ts";
import { useSettings } from "../Settings.tsx";
import { DICE_GAP, type TrayShow } from "./playback.ts";
import { Standee } from "./Standee.tsx";

const WORDS: Record<string, string> = { great_success: "大成功！", success: "成功", failure: "失败" };

/** 骰盘：贴在地图下沿，掷的人站在旁边；落定后原地写出结果，地图一直看得见 */
export function DiceTray({ state, tray, skip }: { state: GameState; tray: TrayShow; skip: () => void }) {
  const { roll, verdict, landed } = tray;
  const { sound, vibration } = useSettings();
  useEffect(() => {
    if (!landed) playCue("dice", sound, vibration);
  }, [roll?.seq]);
  const actorId = verdict?.actorId ?? roll!.actorId;
  const kind = verdict?.kind ?? roll!.kind;
  const locker = kind === "locker";
  const carry = kind === "carry";
  const faces = roll?.faces ?? [];
  const best = Math.max(...faces, 0);
  const tone = !landed ? "rolling" : verdict ? verdict.result : roll?.spawn ? "spawn" : best === 5 ? "great_success" : best && !carry ? "success" : "failure";
  const word = roll?.spawn
    ? `出生在「${roomName(state, roll.room!)}」`
    : verdict
      ? carry
        ? verdict.result === "great_success" ? "挣脱成功！" : "没能挣脱"
        : (WORDS[verdict.result] ?? "已结算")
      : faces.map(faceName).join("、");
  const note = verdict?.details.length
    ? verdict.details.join("，")
    : roll?.spawn
      ? `掷出 ${faces[0]}`
      : carry && landed
        ? best === 5 ? "掷出大成功，当场挣脱" : `没有大成功，杀手最多扛着走 ${faces.length} 个房间`
        : "";
  return (
    <div className={"dt-tray dice-overlay tone-" + tone} role="status" aria-label="掷骰结果" onClick={skip}>
      {!locker && <Standee id={actorId} className="dt-tray-who" />}
      <div className="dt-tray-main">
        <p className="dt-tray-title">
          <b style={{ color: actorColor(state, actorId) }}>{locker ? "搜查储物柜" : actorName(actorId)}</b>
          {!locker && <span>{roll?.spawn ? "掷出生骰" : (checkNames[kind] ?? "检定")}</span>}
        </p>
        <div className="dt-tray-dice">
          {faces.map((f, i) => (
            <Dice key={roll!.seq + "-" + i} rollKey={roll!.seq + "-" + i} face={f} danger={roll!.danger} spawn={roll!.spawn} delay={i * DICE_GAP} still={landed} />
          ))}
        </div>
        <div className="dt-tray-result" data-testid={landed ? "dice-result" : undefined} data-result={verdict?.result}>
          {landed && (
            <>
              <strong data-testid={verdict ? "verdict" : undefined}>{word}</strong>
              {note && <span>{note}</span>}
            </>
          )}
        </div>
      </div>
      {landed && (
        <button type="button" className="dt-tray-go" data-testid="ack-dice" onClick={(e) => { e.stopPropagation(); skip(); }}>
          继续
        </button>
      )}
    </div>
  );
}
