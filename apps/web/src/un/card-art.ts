/** Art-only lookup. Deliberately independent of the UNO engine and its types. */
export const UN_COLORS = ['red', 'yellow', 'green', 'blue'] as const;
export const UN_FACES = ['0','1','2','3','4','5','6','7','8','9','skip','reverse','draw2'] as const;
export type UNColor = typeof UN_COLORS[number];
export const UN_NOMERCY_FACES = ['no-mercy-colored-draw4','no-mercy-draw6','no-mercy-draw10','no-mercy-discard-color','no-mercy-skip-all','no-mercy-reverse-draw4','no-mercy-color-roulette'] as const;
export type UNNoMercyFace = typeof UN_NOMERCY_FACES[number];
export type UNFace = typeof UN_FACES[number] | 'wild' | 'wild-draw4' | 'back' | UNNoMercyFace;
const reworkedUrl = (name: string) => `/assets/un/cards/${name}.svg?v=art-r2-20261214`;
export function cardArt(color: UNColor | null, face: UNFace): string {
  if ((UN_NOMERCY_FACES as readonly string[]).includes(face)) {
    const colored = ['no-mercy-colored-draw4','no-mercy-discard-color','no-mercy-skip-all'].includes(face);
    if (colored && (!color || !UN_COLORS.includes(color))) throw new Error('UN_ART_COLOR_REQUIRED');
    return `/assets/un/cards/${face}${colored ? `-${color}` : ''}.svg`;
  }
  if (face === 'wild') return `/assets/un/cards/${face}.svg`;
  if (face === 'wild-draw4' || face === 'back') return reworkedUrl(face);
  if (!color || !UN_COLORS.includes(color) || !(UN_FACES as readonly string[]).includes(face)) throw new Error('UN_ART_UNKNOWN_CARD');
  return face === 'draw2' ? reworkedUrl(`${color}-${face}`) : `/assets/un/cards/${color}-${face}.svg`;
}
export const UN_SOUNDS = ['shuffle','deal','play','draw','draw-many','reverse','skip','wild','uno','caught','penalty-big','win','turn'] as const;
