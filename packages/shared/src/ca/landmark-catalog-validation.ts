import { distance } from "./hex.ts";
import { ANIMALS, HABITATS, type Tile } from "./types.ts";
import { LANDMARK_LETTERS, type LandmarkExpansionCatalog, type LandmarkCard } from "./landmark-types.ts";

function checkTile(tile: Tile) {
  if (!tile || typeof tile.id !== "string" || !tile.id.trim() || !Array.isArray(tile.edges) ||
    tile.edges.length !== 6 || tile.edges.some(h => !HABITATS.includes(h)) || !Array.isArray(tile.allows) ||
    tile.allows.some(a => !ANIMALS.includes(a)) || tile.allows.length < 1 || tile.allows.length > 3 ||
    tile.allows.length !== new Set(tile.allows).size || typeof tile.keystone !== "boolean" ||
    tile.keystone !== (tile.allows.length === 1)) throw Error("扩展地块的方向、动物或原生标记不完整");
  const habitats = new Set(tile.edges);
  const transitions = tile.edges.filter((h, i) => h !== tile.edges[(i + 1) % 6]).length;
  // The shared hex representation assumes each habitat within a single tile is contiguous.
  if (habitats.size > 3 || (habitats.size > 1 && transitions !== habitats.size)) throw Error("扩展地块的同种地形必须在单块内相连");
}

function validRule(card: LandmarkCard): boolean {
  const r = card.rule;
  if (!r) return false;
  if (["A", "B", "C", "D"].includes(card.letter)) {
    return r.kind === "wildlife" && r.points === 1 && Array.isArray(r.animals) &&
      r.animals.length === (card.letter === "D" ? 2 : 1) && new Set(r.animals).size === r.animals.length &&
      r.animals.every(a => ANIMALS.includes(a));
  }
  if (card.letter === "E") return r.kind === "diversity-largest" && r.points === 1;
  if (card.letter === "F") return r.kind === "keystone-pairs" && r.points === 3;
  if (card.letter === "G") return r.kind === "corridors" && r.minimum === 1 && r.points === 1;
  if (card.letter === "H") return r.kind === "corridors" && r.minimum === 2 && r.points === 2;
  if (card.letter === "I") return r.kind === "join-corridors";
  if (card.letter === "J") return r.kind === "increase-corridor" && r.bonus === 2;
  if (card.letter === "K") return r.kind === "limited-corridors" && r.total === 6;
  return card.letter === "L" && r.kind === "flat" && r.points === 3;
}

export function validateExpansionCatalog(c: LandmarkExpansionCatalog): void {
  if (!c || !Array.isArray(c.tiles) || c.tiles.length !== 45 ||
    !Array.isArray(c.starters) || c.starters.length !== 5 || !Array.isArray(c.cards) || c.cards.length !== 60)
    throw Error("地标扩展资料尚未核齐：需要 45 枚抽取板、5 块起始板、60 张地标卡");
  const ids = new Set<string>();
  function see(id: string) {
    if (ids.has(id)) throw Error("地标扩展编号重复");
    ids.add(id);
  }
  for (const tile of c.tiles) { checkTile(tile); see(tile.id); }
  if (c.tiles.filter(t => t.keystone).length !== 15 ||
    c.tiles.filter(t => t.keystone && new Set(t.edges).size > 1).length !== 10)
    throw Error("地标扩展的 15 枚原生板或其中的 10 枚多地形原生板未核齐");
  for (const start of c.starters) {
    if (!start || typeof start.id !== "string" || !start.id.trim() || !Array.isArray(start.cells) || start.cells.length !== 3)
      throw Error("地标扩展起始板资料不完整");
    see(start.id);
    for (const cell of start.cells) {
      if (!cell || !Number.isSafeInteger(cell.q) || !Number.isSafeInteger(cell.r) || !Number.isInteger(cell.rotation) ||
        cell.rotation < 0 || cell.rotation > 5 || start.cells.some(other => cell !== other && (!other || distance(cell, other) !== 1)))
        throw Error("地标扩展起始板的三格形状或方向不符");
      checkTile(cell.tile);
      see(cell.tile.id);
    }
  }
  const combinations = new Set<string>();
  for (const card of c.cards) {
    if (!card || typeof card.id !== "string" || !card.id.trim() || !HABITATS.includes(card.habitat) ||
      !LANDMARK_LETTERS.includes(card.letter) || combinations.has(card.habitat + card.letter) ||
      (card.title !== undefined && (typeof card.title !== "string" || !card.title.trim())) || !validRule(card))
      throw Error("地标卡的地形、编号或计分内容未核齐");
    see(card.id);
    combinations.add(card.habitat + card.letter);
  }
}
