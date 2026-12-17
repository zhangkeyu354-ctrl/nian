// Primitive card identities kept usable by the server and the browser.
export const revivalCats = ["zCat1", "zCat2", "zCat3", "zCat4"] as const;
export const isOrdinaryCat = (card: unknown): card is string =>
  typeof card === "string" && /^(?:cat[1-5]|zCat[1-4])$/.test(card);
