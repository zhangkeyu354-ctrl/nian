import { cardArt, type UNColor, type UNFace } from '../card-art.ts';
import { useId } from 'react';
// Inline first-party SVGs allow a parent .un-no-colorblind to hide the independent mark layer.
// This gallery module is lazy loaded; the game can instead use the URL helper with <img>.
const art = import.meta.glob<string>('/public/assets/un/cards/*.svg', { query: '?raw', import: 'default', eager: true });
export function ArtCard({ color = null, face, label }: { color?: UNColor | null; face: UNFace; label?: string }) {
  const prefix = useId().replace(/[^a-zA-Z0-9]/g, '');
  const raw = art[`/public${cardArt(color, face).split('?')[0]}`]
    .replace(/id="([^"]+)"/g, `id="${prefix}-$1"`)
    .replace(/href="#([^"]+)"/g, `href="#${prefix}-$1"`)
    .replace(/url\(#([^\)]+)\)/g, `url(#${prefix}-$1)`);
  return <span className="un-card" role="img" aria-label={label ?? `${color ?? ''} ${face}`} dangerouslySetInnerHTML={{ __html: raw }} />;
}
