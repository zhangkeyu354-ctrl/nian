// Narrow first-release policy. Research inventory remains separately testable.
import { isSiteEdition, type SiteEdition } from "./site-editions.ts";
import { siteRecipeSave, siteRecipeStock, type SiteRecipe } from "./site-recipes.ts";

export const releaseEditions = [
  "original", "duel", "party120", "imploding", "nsfwRules", "partySlapReverse",
  "partySlapNoReverse", "party122Attack", "zombie", "fourth", "goodEvil", "recipe",
] as const satisfies readonly SiteEdition[];

export const releaseRecipes = [
  "attack-2-to-4-printable", "black-hole-duo-printable", "lightning-kittens",
] as const satisfies readonly SiteRecipe[];

export function isReleaseEdition(id: unknown): id is (typeof releaseEditions)[number] {
  return isSiteEdition(id) && (releaseEditions as readonly SiteEdition[]).includes(id);
}
export function releaseRecipeStock(id: unknown, n: number) {
  return (releaseRecipes as readonly unknown[]).includes(id) ? siteRecipeStock(id, n) : undefined;
}
export function releaseRecipesForSeats(n: number): SiteRecipe[] {
  return releaseRecipes.filter(id => !!releaseRecipeStock(id, n));
}
export function releaseRecipeSave(value: unknown, n: number): value is Parameters<typeof siteRecipeSave>[0] & { id: SiteRecipe } {
  return siteRecipeSave(value, n) && !!releaseRecipeStock(value.id, n);
}

// These are online room mechanics, not assertions about any physical print.
export const siteTurnMs = 90_000;
export const siteResponseMs = 15_000;
