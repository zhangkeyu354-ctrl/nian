import { useEffect, useRef, useState } from "react";
import clues from "../../../../data/crime-scene/clues.json" with { type: "json" };
import means from "../../../../data/crime-scene/means.json" with { type: "json" };
import cardArt from "./card-art.json" with { type: "json" };
import MeansIcon from "./MeansIcon.tsx";

const clueIds = new Map(clues.map((card) => [card.name, card.id]));
const meansIds = new Map(means.map((card) => [card.name, card.id]));
const availableArt = new Set<string>(cardArt);

export default function EvidenceCard({ name, kind, selected, important, excluded, noted, recommended, teamPressed, teamPending, onToggleNote, onClick }: { name: string; kind: "clue" | "means"; selected?: boolean; important?: boolean; excluded?: boolean; noted?: boolean; recommended?: boolean; teamPressed?: boolean; teamPending?: boolean; onToggleNote?: () => void; onClick?: () => void }) {
  const [loaded, setLoaded] = useState(false);
  const tap = useRef<number | undefined>(undefined);
  const clickRef = useRef(onClick);
  useEffect(() => { clickRef.current = onClick; }, [onClick]);
  useEffect(() => () => {
    window.clearTimeout(tap.current);
    tap.current = undefined;
  }, [!!onClick]);
  const cardClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (!onToggleNote) { onClick?.(); return; }
    if (event.detail === 0) { onToggleNote(); return; }
    // Chromium can coalesce two fast touch clicks into one event with detail 2.
    if (event.detail === 2 || tap.current !== undefined) {
      window.clearTimeout(tap.current);
      tap.current = undefined;
      onToggleNote();
      return;
    }
    tap.current = window.setTimeout(() => {
      tap.current = undefined;
      clickRef.current?.();
    }, 330);
  };
  const className = `cs-evidence ${kind} ${selected ? "selected" : ""} ${important ? "important" : ""} ${excluded ? "excluded" : ""} ${recommended ? "recommended" : ""}`;
  const id = (kind === "clue" ? clueIds : meansIds).get(name);
  const image = id && availableArt.has(id) ? `/assets/crime-scene/cards/${id}-512.webp` : null;
  const content = <><span className="cs-evidence-name">{name}</span>{image ? <><span className={`cs-evidence-placeholder ${loaded ? "loaded" : ""}`} aria-hidden="true" /><img className={loaded ? "loaded" : ""} src={image} alt="" loading="eager" onLoad={() => setLoaded(true)} /></> : id?.startsWith("means-") ? <MeansIcon id={id} /> : <span className="cs-evidence-glyph" aria-hidden="true">{name.slice(0, 1)}</span>}</>;
  const face = onToggleNote || noted ? <span className={`cs-note-turn ${noted ? "is-noted" : ""}`}>
    <span className="cs-note-front" aria-hidden={noted}>{content}</span>
    <span className="cs-note-back" aria-hidden={!noted}><span aria-hidden="true">×</span><b>已排除</b><strong>{name}</strong></span>
  </span> : content;
  const teamStatus = teamPressed !== undefined && (selected || recommended)
    ? <span className="cs-team-card-tags">{selected && <span>已选择</span>}{recommended && <span>推荐</span>}</span>
    : null;
  return onClick || onToggleNote
    ? <button type="button" className={`${className} ${onToggleNote ? "cs-note-card" : ""}`} disabled={teamPending || (excluded && !onToggleNote)} onClick={cardClick} onDoubleClick={onToggleNote ? (event) => event.preventDefault() : undefined} aria-label={noted ? `${name}，已排除` : name} aria-description={teamStatus ? [selected && "已选择", recommended && "推荐"].filter(Boolean).join("，") : undefined} aria-pressed={teamPressed ?? (onToggleNote ? !!noted : !!selected)}>{face}{teamStatus}</button>
    : <div className={className}>{face}</div>;
}
