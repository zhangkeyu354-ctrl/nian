import { useMemo, useState } from "react";
import type { Command, GameState } from "../../../../packages/shared/src/types.ts";
import { commandFields, getControls, paramActions } from "../../../../packages/game-engine/src/index.ts";
import { TapButton } from "../TapButton.tsx";
import { skillRouteActions } from "../ui-actions.ts";
import { Pages } from "./parts.tsx";

/** 技能、杀手力量要选目标时的弹出面板；能在地图上点房间的，就只留一条提示 */
export function Parameters({ state, kind, id, send, close }: { state: GameState; kind: string; id: string; send: (c: Command) => void; close: () => void }) {
  const fields = commandFields(state, kind, id);
  const [values, setValues] = useState<Record<string, string>>({});
  const [index, setIndex] = useState(0);
  const [group, setGroup] = useState<string[]>([]);
  const routes = useMemo(() => skillRouteActions(state, kind, id), [state, kind, id]);
  const complete = useMemo(() => (routes.length ? null : paramActions(state, kind, id)), [state, kind, id, routes.length]);
  const field = fields[index];
  function submit() {
    const actorId = getControls(state).actorId!;
    const c: Command =
      kind === "PERK"
        ? { type: "USE_PERK", actorId, perkId: id }
        : kind === "POWER"
          ? { type: "INTERACT", actorId, action: "power" }
          : kind === "PHANTASM"
            ? { type: "SELECT", actorId, option: "teleport" }
            : { type: "REVISE_INTERACTION", actorId };
    for (const f of fields) {
      const v = values[f.key] ?? (f.optional ? "" : (f.options[0]?.value ?? ""));
      if (f.optional && !v) continue;
      const val = f.number ? Number(v) : f.boolean ? v === "true" : v;
      if (f.key.startsWith("choices.")) c.choices = { ...(c.choices as Record<string, unknown>), [f.key.slice(8)]: val };
      else c[f.key] = val;
    }
    send(c);
  }
  if (routes.length)
    return (
      <div className="dt-route-prompt" role="region" aria-label="选择技能路线">
        <p>点地图上发光的房间使用技能</p>
        <TapButton onClick={close}>取消</TapButton>
      </div>
    );
  if (complete) {
    // 选项多时按标签逐段分组（先选队友，再选交互，再选对象），每层最多 8 个
    const seg = (l: string) => l.split(" · ");
    const inGroup = complete.filter((a) => group.every((g, i) => seg(a.label)[i] === g));
    const next = [...new Set(inGroup.filter((a) => seg(a.label).length > group.length + 1).map((a) => seg(a.label)[group.length]))];
    const text = (a: (typeof inGroup)[number]) => seg(a.label).slice(group.length).join(" · ") || a.label;
    const ends = (a: (typeof inGroup)[number]) => seg(text(a)).filter((x) => !x.includes("↔")).join();
    const grouped = inGroup.length > 8 && next.length > 1;
    return (
      <div className="phone-sheet" role="dialog" aria-modal="true" aria-label="选择技能目标">
        <div className="sheet-heading">
          <h2>{!complete.length ? "现在没有可用目标" : group.length ? group.join(" · ") : "选择要执行的效果"}</h2>
          {group.length ? <TapButton onClick={() => setGroup(group.slice(0, -1))}>返回</TapButton> : <TapButton onClick={close}>取消</TapButton>}
        </div>
        {grouped ? (
          <Pages
            key={"groups" + group.join("|")}
            size={8}
            items={next}
            render={(g) => (
              <TapButton
                key={g}
                data-group={g}
                data-group-commands={JSON.stringify(inGroup.filter((a) => seg(a.label)[group.length] === g).map((a) => a.command))}
                onClick={() => setGroup([...group, g])}
              >
                {g}
              </TapButton>
            )}
          />
        ) : (
          <Pages
            key={"list" + group.join("|")}
            size={8}
            items={inGroup}
            render={(a, i) => (
              <TapButton key={i} data-command={JSON.stringify(a.command)} onClick={() => send(a.command)}>
                <RouteLabel text={text(a)} full={inGroup.filter((b) => ends(b) === ends(a)).length > 1} />
              </TapButton>
            )}
          />
        )}
      </div>
    );
  }
  return (
    <div className="phone-sheet" role="dialog" aria-modal="true" aria-label="选择技能目标">
      <div className="sheet-heading">
        <h2>{field?.label ?? "确认使用"}</h2>
        <TapButton onClick={close}>取消</TapButton>
      </div>
      {field && (
        <Pages
          key={field.key}
          size={8}
          items={[...(field.optional ? [{ value: "", label: "不选择" }] : []), ...field.options]}
          render={(o, i) => (
            <TapButton
              key={i}
              data-field-option={field.key}
              data-value={o.value}
              aria-pressed={(values[field.key] ?? (field.optional ? "" : field.options[0]?.value)) === o.value}
              onClick={() => setValues((v) => ({ ...v, [field.key]: o.value }))}
            >
              {o.label}
            </TapButton>
          )}
        />
      )}
      <div className="dock-pagination">
        <TapButton disabled={!index} onClick={() => setIndex(index - 1)}>
          上一步
        </TapButton>
        <span>
          {Math.min(index + 1, fields.length)}/{fields.length}
        </span>
        {index < fields.length - 1 ? (
          <TapButton className="primary" onClick={() => setIndex(index + 1)}>
            下一步
          </TapButton>
        ) : (
          <TapButton className="primary" data-testid="submit-parameters" onClick={submit}>
            确认使用
          </TapButton>
        )}
      </div>
    </div>
  );
}

/** 路线类的选项先说去哪，再说用哪张牌；同一张牌有两条路去同一个房间时才写明是哪条 */
function RouteLabel({ text, full }: { text: string; full: boolean }) {
  const parts = text.split(" · "), at = parts.findIndex((x) => x.includes("↔"));
  if (at < 0) return <>{text}</>;
  const rest = [...parts.slice(0, at).map((x) => `用${x.split("（")[0]}`), full ? `连着${parts[at].replaceAll(" ↔ ", "、")}的路` : ""].filter(Boolean);
  return (
    <>
      <strong>去{parts.at(-1)}</strong>
      {!!rest.length && <small>{rest.join("，")}</small>}
    </>
  );
}
