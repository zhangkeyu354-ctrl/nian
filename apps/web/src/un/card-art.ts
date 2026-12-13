/** Art-only lookup. Deliberately independent of the UNO engine and its types. */
export const UN_COLORS = ['red', 'yellow', 'green', 'blue'] as const;
export const UN_FACES = ['0','1','2','3','4','5','6','7','8','9','skip','reverse','draw2'] as const;
export type UNColor = typeof UN_COLORS[number];
export type UNFace = typeof UN_FACES[number] | 'wild' | 'wild-draw4' | 'back';
export function cardArt(color: UNColor | null, face: UNFace): string {
  if (face === 'wild' || face === 'wild-draw4' || face === 'back') return `/assets/un/cards/${face}.svg`;
  if (!color || !UN_COLORS.includes(color) || !UN_FACES.includes(face)) throw new Error('UN_ART_UNKNOWN_CARD');
  return `/assets/un/cards/${color}-${face}.svg`;
}
export const UN_SOUNDS = ['shuffle','deal','play','draw','draw-many','reverse','skip','wild','uno','caught','penalty-big','win','turn'] as const;
