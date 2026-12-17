// Only factual counts/labels, not copied cards, art or prose. Source links
// and evidence of disagreements are maintained in docs/threshold/配方来源与边界.md.
import { recipeProfiles, type RecipeProfile } from "./recipes.ts";
import type { Card } from "./engine.ts";

/** Physical capacity of the 04APR2025 121-card Field Guide, pp. 1–2. */
export const recipePhysical: Partial<Record<Card, number>> = {
  hazard: 6,
  recover: 8,
  implodeDown: 4,
  scan: 6,
  scan5: 3,
  share3: 4,
  mark: 4,
  arrange: 3,
  now3: 2,
  bark: 2,
  hold: 1,
  block: 8,
  mix: 5,
  garbage: 2,
  swap: 3,
  bottom: 3,
  cat1: 4,
  cat2: 4,
  cat3: 4,
  cat4: 4,
  wild: 6,
  pressure: 6,
  advance: 5,
  super: 2,
  wipe: 1,
  bury: 4,
  reverse: 5,
  takeThat: 4,
  personal: 4,
  targeted: 4,
};

const making = (
  start: number,
  protection: number,
  hazards: number,
  implodes: number,
  copies: RecipeProfile["copies"],
): RecipeProfile => ({ start, protection, hazards, implodes, copies });

const releases: Record<string, Record<number, RecipeProfile>> = {
  "attack-2-to-4-printable": Object.fromEntries(
    [2, 3, 4].map((n) => [
      n,
      making(7, 1, n - 1, 0, {
        recover: n + 1,
        pressure: 6,
        targeted: 4,
        advance: 4,
        super: 2,
        reverse: 3,
        scan: 3,
        cat1: 4,
        cat2: 4,
        cat3: 4,
        block: 4,
        wipe: 1,
      }),
    ]),
  ),
  "black-hole-duo-printable": {
    2: making(7, 0, 0, 1, {
      arrange: 2,
      bottom: 1,
      wild: 4,
      block: 3,
      cat1: 2,
      cat2: 2,
      mix: 2,
      advance: 3,
      swap: 1,
    }),
  },
  "power-play-duo-printable": {
    2: making(7, 1, 1, 1, {
      recover: 4,
      pressure: 2,
      bottom: 1,
      wild: 4,
      garbage: 1,
      block: 2,
      scan5: 1,
      share3: 1,
      advance: 1,
      hold: 1,
      super: 1,
      cat1: 2,
    }),
  },
  "sharing-duo-printable": {
    2: making(7, 1, 1, 0, {
      recover: 3,
      bark: 2,
      wild: 4,
      takeThat: 1,
      mark: 2,
      cat1: 2,
      cat2: 2,
      share3: 2,
      advance: 3,
    }),
  },
  "sticky-five-paper": {
    5: making(5, 1, 5, 0, {
      recover: 6,
      pressure: 4,
      advance: 4,
      takeThat: 4,
      mark: 4,
      hold: 1,
      cat1: 4,
      cat2: 4,
      cat3: 4,
      cat4: 4,
      wild: 6,
    }),
  },
};
export const recipeSheet = (id: string, n: number): RecipeProfile | undefined =>
  (Object.hasOwn(releases, id) ? releases[id][n] : undefined) ??
  (Object.hasOwn(recipeProfiles, id) ? recipeProfiles[id][n] : undefined);

// The misspelled slug is the publisher's web identifier, not the display name.
// In particular, the unattainable web Attack rows are NOT in this allowlist.
export const recipeMenu = {
  "exploding-kittens-classic-mode": "经典配方 · 网页",
  "lightning-kittens": "闪电局 · 网页",
  "attack-2-to-4-printable": "追加接力 · 2–4 人配方库",
  "black-hole-duo-printable": "全内爆 · 双人配方库",
  "black-hole": "全内爆 · 3–5 人",
  "nope-sauce": "否决加量 · 网页",
  "danger-mode": "危险加量 · 网页",
  "mind-games": "牌底猜心 · 网页",
  "card-hoarders": "囤牌长局 · 网页",
  "cat-fight": "接力对阵 · 网页",
  "eye-for-an-eye": "互看牌顶 · 网页",
  "power-play-duo-printable": "重动作局 · 双人配方库",
  "power-play": "重动作局 · 3–5 人",
  "sharing-duo-printable": "轮流分享 · 双人配方库",
  "sharing-is-caring": "轮流分享 · 3–5 人",
  "sticky-fingers": "换手夺牌 · 网页",
  "sticky-five-paper": "换手夺牌 · 五人纸册",
  "the-purrrge": "清扫牌堆 · 网页",
  meowsochist: "自己加手 · 网页",
} as const;
export type SiteRecipe = keyof typeof recipeMenu;
export const isSiteRecipe = (key: unknown): key is SiteRecipe =>
  typeof key === "string" && Object.hasOwn(recipeMenu, key);

export function siteRecipeStock(id: unknown, n: number) {
  if (!isSiteRecipe(id) || !Number.isInteger(n) || n < 2 || n > 5)
    return undefined;
  const p = recipeSheet(id, n);
  if (!p) return undefined;
  const caps = recipePhysical;
  if (
    p.hazards > caps.hazard! ||
    p.implodes > caps.implodeDown! ||
    Object.entries(p.copies).some(([k, v]) => {
      const max = caps[k as Card];
      return max === undefined || !Number.isInteger(v) || v < 0 || v > max;
    })
  )
    return undefined;
  const ordinary = Object.values(p.copies).reduce((sum, x) => sum + x, 0);
  const protect = (p.copies.recover ?? 0) - n * p.protection;
  return protect >= 0 &&
    ordinary >= n * (p.start + p.protection) &&
    // Keeping an ordinary hazard harmless must not consume the last
    // required eliminating card; face-up risks cannot be held.
    p.hazards + p.implodes - (p.copies.hold ?? 0) >= n - 1
    ? p
    : undefined;
}

export const siteRecipesForSeats = (n: number) =>
  (Object.keys(recipeMenu) as SiteRecipe[]).filter(
    (id) => !!siteRecipeStock(id, n),
  );

/** Stored options cannot bring in even a different supported edition's profile. */
export const siteRecipeSave = (
  value: unknown,
  n: number,
): value is {
  id: SiteRecipe;
  profile: RecipeProfile;
} => {
  if (!value || typeof value !== "object") return false;
  const { id, profile } = value as { id?: unknown; profile?: RecipeProfile };
  const want = siteRecipeStock(id, n);
  if (
    !profile ||
    !want ||
    profile.start !== want.start ||
    profile.protection !== want.protection ||
    profile.hazards !== want.hazards ||
    profile.implodes !== want.implodes ||
    !profile.copies ||
    typeof profile.copies !== "object" ||
    Array.isArray(profile.copies)
  )
    return false;
  const entries = Object.entries(want.copies);
  return (
    Object.keys(profile.copies).length === entries.length &&
    entries.every(
      ([k, v]) =>
        Object.hasOwn(profile.copies, k) && profile.copies[k as Card] === v,
    )
  );
};
