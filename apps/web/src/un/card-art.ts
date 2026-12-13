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

export const FLIP_LIGHT_COLORS = UN_COLORS;
export const FLIP_DARK_COLORS = ['pink', 'teal', 'orange', 'purple'] as const;
export const FLIP_LIGHT_FACES = ['1','2','3','4','5','6','7','8','9','draw1','reverse','skip','flip'] as const;
export const FLIP_DARK_FACES = ['1','2','3','4','5','6','7','8','9','draw5','reverse','skip-everyone','flip'] as const;
export type FlipSide = 'light' | 'dark';
export type FlipColor = UNColor | typeof FLIP_DARK_COLORS[number];
export type FlipFace = typeof FLIP_LIGHT_FACES[number] | typeof FLIP_DARK_FACES[number] | 'wild' | 'wild-draw2' | 'wild-draw-color';
/** Art URL only: no dependency on rules, protocol, or server state. Wilds use null. */
export function flipArt(side: FlipSide, color: FlipColor | null, face: FlipFace): string {
  if (side !== 'light' && side !== 'dark') throw new Error('UN_FLIP_ART_UNKNOWN_SIDE');
  const wild = face === 'wild' || face === (side === 'light' ? 'wild-draw2' : 'wild-draw-color');
  if (wild) return `/assets/un/cards/flip/${side}-${face}.svg`;
  const colors: readonly string[] = side === 'light' ? FLIP_LIGHT_COLORS : FLIP_DARK_COLORS;
  const faces: readonly string[] = side === 'light' ? FLIP_LIGHT_FACES : FLIP_DARK_FACES;
  if (!color || !colors.includes(color) || !faces.includes(face)) throw new Error('UN_FLIP_ART_UNKNOWN_CARD');
  return `/assets/un/cards/flip/${side}-${color}-${face}.svg`;
}
