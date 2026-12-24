import type { ReactNode } from "react";
import type { Command, GameState } from "../../../../packages/shared/src/types.ts";
import { actorName, availableSkills, itemActions, roomName } from "../../../../packages/game-engine/src/index.ts";
import { chars } from "../../../../packages/game-engine/src/data.ts";
import { EventJournal } from "../EventJournal.tsx";
import { itemInfo } from "../labels.ts";
import { skillReason } from "../experience-model.ts";
import { TapButton } from "../TapButton.tsx";
import { Pages, statusText } from "./parts.tsx";
import { Standee } from "./Standee.tsx";

export type SheetKind = "actor" | "journal" | "items" | "more";

function Sheet({ label, title, close, children }: { label: string; title: string; close: () => void; children: ReactNode }) {
  return (
    <div className="phone-sheet" role="dialog" aria-modal="true" aria-label={label}>
      <div className="sheet-heading">
        <h2>{title}</h2>
        <TapButton onClick={close}>关闭</TapButton>
      </div>
      <div className="dt-sheet-body">{children}</div>
    </div>
  );
}

/** 从顶栏或自己的角色卡点开的资料 */
export function Sheets({
  sheet, close, state, mine, own, canUse, busy, send, castSkill, more,
}: {
  sheet: SheetKind;
  close: () => void;
  state: GameState;
  mine: GameState["actors"][string][];
  own?: GameState["actors"][string];
  /** 现在轮到自己的这个角色操作 */
  canUse: boolean;
  busy: boolean;
  send: (c: Command) => void;
  castSkill: (perkId: string) => void;
  more: ReactNode;
}) {
  if (sheet === "more")
    return (
      <Sheet label="更多" title="更多" close={close}>
        {more}
      </Sheet>
    );
  if (sheet === "journal")
    return (
      <Sheet label="事件日志" title="发生过的事" close={close}>
        <EventJournal state={state} events={state.events} />
      </Sheet>
    );
  if (sheet === "items")
    return (
      <Sheet label="我的物品" title="我的物品" close={close}>
        <Pages
          items={mine}
          size={1}
          render={(a) => {
            const item = itemInfo(a.item), uses = itemActions(state, a.id);
            return (
              <div key={a.id} className="inventory-page">
                {mine.length > 1 && <strong>{actorName(a.id)}</strong>}
                {item ? (
                  <>
                    <div className="dt-item">
                      <img src={`/assets/cards/items/${item.id}.webp`} alt="" />
                      <div>
                        <strong>{item.name_zh}</strong>
                        <p>{item.text_original_zh}</p>
                      </div>
                    </div>
                    <Pages
                      items={uses}
                      size={6}
                      render={(action, i) => (
                        <TapButton
                          key={i}
                          disabled={busy}
                          data-command={JSON.stringify(action.command)}
                          onClick={() => {
                            send(action.command);
                            close();
                          }}
                        >
                          {action.label}
                        </TapButton>
                      )}
                    />
                    {!uses.length && <p className="dt-muted">现在还不能用，到了能用的时候这里会出现按钮。</p>}
                  </>
                ) : (
                  <p className="dt-muted">还没有物品。搜索箱子可以抽到一件。</p>
                )}
              </div>
            );
          }}
        />
      </Sheet>
    );
  if (!own) return null;
  const card = chars.characters.find((c) => c.id === own.id) as any;
  const item = itemInfo(own.item);
  return (
    <Sheet label="我的角色资料" title={actorName(own.id)} close={close}>
      <div className="dt-me-top">
        <Standee id={own.id} />
        <dl>
          <dt>血点</dt>
          <dd>{own.blood}</dd>
          <dt>状态</dt>
          <dd>{statusText(own)}</dd>
          <dt>位置</dt>
          <dd>{own.room ? roomName(state, own.room) : "准备入场"}</dd>
          <dt>物品</dt>
          <dd>{item?.name_zh ?? "没有"}</dd>
        </dl>
      </div>
      <div className="dt-skills">
        {availableSkills(state, own.id).map((s) => {
          const why = s.status === "CHECK_REQUIRED" ? "还没做好" : (skillReason(s, own.blood, state.usedPerks) ?? (canUse ? null : "还没轮到你"));
          return (
            <article key={s.id}>
              <h3>
                {s.name}
                <small>{s.cost} 血点</small>
              </h3>
              <p>{s.text}</p>
              <TapButton className={why ? "" : "primary"} disabled={!!why || busy} data-perk={s.id} onClick={() => castSkill(s.id)}>
                {why ?? "使用"}
              </TapButton>
            </article>
          );
        })}
        {card?.power && (
          <article>
            <h3>力量：{card.power.name_zh}</h3>
            <p>{card.power.text_original_zh}</p>
          </article>
        )}
        {card?.passive?.text_original_zh && (
          <article>
            <h3>被动</h3>
            <p>{card.passive.text_original_zh}</p>
          </article>
        )}
      </div>
    </Sheet>
  );
}
