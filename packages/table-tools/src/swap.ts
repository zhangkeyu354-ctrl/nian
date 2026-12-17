/**
 * Neutral, atomic exchange against a public reclamation pool. All terms, the
 * active owner and the item inventory are supplied by a trusted caller.
 * Lookups use identity, not array indexes, even when labels repeat.
 */
export type Piece = Readonly<{
  id: string;
  family: string;
  locked?: boolean;
}>;
export type Snapshot<T extends Piece> = Readonly<{
  version: number;
  owner: string;
  tray: readonly T[];
  pool: readonly T[];
}>;
export type Offer = Readonly<{ revision: number; ids: readonly string[] }>;
export type Terms = Readonly<{ payCount: number }>;

function nonblank(s: unknown): s is string {
  return typeof s === "string" && s.trim() === s && s.length > 0;
}
function review<T extends Piece>(
  data: Snapshot<T>,
  actor: string,
  terms: Terms,
  offer: Offer,
) {
  if (!nonblank(actor) || actor !== data?.owner) throw Error("非当前席位");
  if (
    !Number.isSafeInteger(data.version) ||
    data.version < 0 ||
    data.version >= Number.MAX_SAFE_INTEGER ||
    offer?.revision !== data.version
  )
    throw Error("盘面已变化，请重新选择");
  if (!Array.isArray(data.tray) || !Array.isArray(data.pool))
    throw Error("容器无效");
  const required = terms?.payCount;
  if (
    !Number.isSafeInteger(required) ||
    required <= 0 ||
    !Array.isArray(offer.ids) ||
    offer.ids.length !== required
  )
    throw Error("支付件数不符");
  const seen = new Set<string>();
  for (const p of [...data.tray, ...data.pool]) {
    if (
      !p ||
      !nonblank(p.id) ||
      !nonblank(p.family) ||
      seen.has(p.id) ||
      (p.locked !== undefined && typeof p.locked !== "boolean")
    )
      throw Error("物件标识或分组无效");
    seen.add(p.id);
  }
  const tray = new Map(data.tray.map((p) => [p.id, p]));
  const families = new Set<string>();
  const paid: T[] = [];
  for (const id of offer.ids) {
    const item = tray.get(id);
    if (!item || item.locked) throw Error("不可提交此件");
    if (families.has(item.family)) throw Error("请从不同分组各选一件");
    paid.push(item);
    families.add(item.family);
  }
  const targets = data.pool.filter((p) => !p.locked);
  if (!targets.length) throw Error("公共区没有可换取物件");
  return { paid, targets };
}

// This optional preflight neither reserves nor shows private inventory.
export function selectable<T extends Piece>(
  data: Snapshot<T>,
  actor: string,
  terms: Terms,
  offer: Offer,
): string[] {
  return review(data, actor, terms, offer).targets.map((p) => p.id);
}

export function exchange<T extends Piece>(
  data: Snapshot<T>,
  actor: string,
  terms: Terms,
  offer: Offer,
  retrieve: string,
): Snapshot<T> {
  const { paid, targets } = review(data, actor, terms, offer);
  const selected = targets.find((p) => p.id === retrieve);
  if (!selected) throw Error("请从原有公共区选择一件");
  const spent = new Set(paid.map((p) => p.id));
  return {
    version: data.version + 1,
    owner: data.owner,
    tray: [...data.tray.filter((p) => !spent.has(p.id)), selected],
    pool: [...data.pool.filter((p) => p.id !== retrieve), ...paid],
  };
}
