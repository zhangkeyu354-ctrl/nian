import { useState, type ReactNode } from "react";
import { actorName } from "../../../../packages/game-engine/src/index.ts";
import { maps } from "../../../../packages/game-engine/src/data.ts";
import { characterInfo } from "../CharacterDetail.tsx";
import type { useRoom } from "../net.ts";
import { TapButton } from "../TapButton.tsx";
import { Standee } from "./Standee.tsx";
import "./table.css";

/** 选角：上面站着能选的人，下面直接读技能，一屏看完再决定 */
export function Draft({ room, roomAction }: { room: ReturnType<typeof useRoom>; roomAction?: ReactNode }) {
  const [error, setError] = useState("");
  const [tab, setTab] = useState<number | null>(null);
  /** 每个名额当前正在看的角色 */
  const [looking, setLooking] = useState<Record<string, string>>({});
  const snap = room.snap!, d = snap.lobby.draft!;
  const name = (id: string) => snap.lobby.players.find((p) => p.playerId === id)?.name ?? "玩家";
  const mine = d.slots.filter((s) => s.playerId === snap.mySeat);
  // 选完一个自动翻到下一个还没选的
  const open = mine.findIndex((s) => !s.pick);
  const at = tab !== null && mine[tab] && !mine[tab].pick ? tab : open < 0 ? (tab ?? 0) : open;
  const slot = mine[at];
  const seen = slot && (slot.pick ?? looking[slot.slotId] ?? slot.options?.[0]);
  const c = seen ? characterInfo(seen) : null;
  const mapName = maps.maps.find((m) => m.id === d.mapId)?.name_zh;
  const left = d.slots.filter((s) => !s.pick).length;
  return (
    <main className="dt-root dt-draft" data-testid="draft-room">
      <header>
        <div>
          <h1>
            {!slot ? "大家在选角色" : slot.pick ? "你选好了" : slot.side === "killer" ? `选一个杀手，${slot.options?.length ?? 0} 选 1` : `选${mine.length > 1 ? `第 ${at + 1} 个` : "一个"}逃生者，${slot.options?.length ?? 0} 选 1`}
          </h1>
          <p>
            {mapName} · 杀手是{d.killerPlayer === snap.mySeat ? "你" : name(d.killerPlayer)}
          </p>
        </div>
        {roomAction}
      </header>
      {mine.length > 1 && (
        <div className="dt-tabs">
          {mine.map((s, i) => (
            <TapButton key={s.slotId} aria-pressed={at === i} onClick={() => setTab(i)}>
              第 {i + 1} 个{s.pick ? `：${actorName(s.pick)}` : ""}
            </TapButton>
          ))}
        </div>
      )}
      {slot && (
        <div className="dt-cast">
          {(slot.pick ? [slot.pick] : (slot.options ?? [])).map((id) => (
            <TapButton
              key={id}
              data-testid={`look-${slot.slotId}-${id}`}
              className={seen === id ? "is-on" : ""}
              aria-pressed={seen === id}
              disabled={!!slot.pick}
              onClick={() => setLooking((v) => ({ ...v, [slot.slotId]: id }))}
            >
              <Standee id={id} />
              <strong>{actorName(id)}</strong>
            </TapButton>
          ))}
        </div>
      )}
      {c && (
        <article className="dt-bio" key={seen} data-testid={"character-detail-" + seen}>
          <p className="dt-bio-top">
            {[c.subtitle, c.difficulty && `难度${c.difficulty}`, c.blood !== undefined && `开局 ${c.blood} 血点，最多 ${c.bloodMax}`].filter(Boolean).join(" · ")}
          </p>
          {c.power && (
            <section>
              <h2>
                {c.power.name}
                <small>杀手力量</small>
              </h2>
              <p>{c.power.text}</p>
            </section>
          )}
          {c.passive && (
            <section>
              <h2>被动</h2>
              <p>{c.passive}</p>
            </section>
          )}
          {c.perks.map((p) => (
            <section key={p.id}>
              <h2>
                {p.name}
                <small>{p.cost} 血点</small>
              </h2>
              <p>{p.text}</p>
            </section>
          ))}
        </article>
      )}
      <footer>
        {error && (
          <p role="alert" className="dt-error">
            {error}
          </p>
        )}
        {slot && seen && !slot.pick ? (
          <TapButton
            className="primary draft-confirm"
            data-testid={`pick-${slot.slotId}-${seen}`}
            onClick={async () => setError((await room.lobby({ type: "PICK", slotId: slot.slotId, characterId: seen })) ?? "")}
          >
            就选{actorName(seen)}
          </TapButton>
        ) : (
          <p className="dt-wait">{left ? `还有 ${left} 个角色没选好` : "马上开始"}</p>
        )}
        <ul>
          {d.slots.map((s) => (
            <li key={s.slotId} className={s.side} title={name(s.playerId)}>
              {s.pick ? <Standee id={s.pick} head /> : <i />}
              <span>{s.playerId === snap.mySeat ? "你" : name(s.playerId)}</span>
            </li>
          ))}
        </ul>
      </footer>
    </main>
  );
}
