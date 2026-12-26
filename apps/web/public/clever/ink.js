// 牌桌上的小图：狐狸头、行动图标、手划的圈和叉。画法跟主视觉一致，全是矢量。
const symbols = `
<filter id="rough" x="-2%" y="-2%" width="104%" height="104%"><feTurbulence type="fractalNoise" baseFrequency=".07" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="2.2" xChannelSelector="R" yChannelSelector="G"/></filter>
<symbol id="i-fox" viewBox="0 0 32 32">
  <path d="M2.2 1.5 11.4 8.6Q16 7.2 20.6 8.6L29.8 1.5 31 17.2 25 23.6 16 31.2 7 23.6 1 17.2Z" fill="#e8481a"/>
  <path d="M5 6.4 9.8 10.4 5.8 14.4ZM27 6.4 22.2 10.4 26.2 14.4Z" fill="#141d38"/>
  <path d="M1 17.2 9.6 18.4 13.4 25.4 13 28.7 7 23.6ZM31 17.2 22.4 18.4 18.6 25.4 19 28.7 25 23.6Z" fill="#fdeecb"/>
  <path d="M7.4 14.2 14 18.4 9.6 18.2ZM24.6 14.2 18 18.4 22.4 18.2ZM12.9 26.6H19.1L16 31.2Z" fill="#141d38"/>
</symbol>
<symbol id="i-reroll" viewBox="0 0 24 24"><path d="M19.6 9.2A8.2 8.2 0 0 0 5.2 7.6M4.4 14.8A8.2 8.2 0 0 0 18.8 16.4" fill="none" stroke="currentColor" stroke-width="3.4"/><path d="M2.6 2.8 3.4 11 10.6 7.4ZM21.4 21.2 20.6 13 13.4 16.6Z" fill="currentColor"/></symbol>
<symbol id="i-return" viewBox="0 0 24 24"><path d="M8 8.6H15A5 5 0 0 1 15 18.8H6" fill="none" stroke="currentColor" stroke-width="3.4"/><path d="M10.4 2.6V14.6L2 8.6Z" fill="currentColor"/></symbol>
<symbol id="i-joker" viewBox="0 0 24 24"><path d="M12 1.6 14.8 9.2 22.4 12 14.8 14.8 12 22.4 9.2 14.8 1.6 12 9.2 9.2Z" fill="currentColor"/></symbol>
<symbol id="i-loco" viewBox="0 0 40 26">
  <path d="M3 3H15V9H27V5H33V9H36Q38.6 13 37 18H3Z" fill="#e8481a"/><path d="M1.6 1H16.4V4.4H1.6ZM25.6 2.6H34.4V6H25.6Z" fill="currentColor"/><path d="M6 6.4H12V11.4H6Z" fill="#141d38"/>
  <path d="M2 16.4H38L39.6 20H2Z" fill="currentColor"/><g fill="currentColor"><circle cx="9" cy="20.6" r="4.6"/><circle cx="20.4" cy="21.6" r="3.6"/><circle cx="30" cy="21.6" r="3.6"/></g><g fill="#141d38"><circle cx="9" cy="20.6" r="1.7"/><circle cx="20.4" cy="21.6" r="1.2"/><circle cx="30" cy="21.6" r="1.2"/></g>
</symbol>
<symbol id="i-car" viewBox="0 0 46 26"><path d="M1 3H44V18H1Z" fill="#1450b4"/><path d="M0 1H45V4.6H0ZM0 16H46V19.6H0Z" fill="currentColor"/><path d="M4.5 6.6H12V13H4.5ZM15 6.6H22.5V13H15ZM25.5 6.6H33V13H25.5ZM36 6.6H41V13H36Z" fill="#141d38"/><path d="M16.4 7 18 8.8H19.6L21.2 7 21.4 11.4 18.8 13.6 16.2 11.4Z" fill="#e8481a"/><g fill="currentColor"><circle cx="10" cy="21.4" r="3.6"/><circle cx="36" cy="21.4" r="3.6"/></g><g fill="#141d38"><circle cx="10" cy="21.4" r="1.2"/><circle cx="36" cy="21.4" r="1.2"/></g></symbol>
<symbol id="i-zoom" viewBox="0 0 16 16"><circle cx="6.6" cy="6.6" r="4.4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10 10 14.4 14.4" stroke="currentColor" stroke-width="2.6"/></symbol>
<symbol id="ring0" viewBox="0 0 60 44" preserveAspectRatio="none"><path pathLength="100" vector-effect="non-scaling-stroke" d="M41 5C24 0 5 7 4 21 3 37 21 41 35 39 50 37 58 29 56 18 54 8 41 3 26 5"/></symbol>
<symbol id="ring1" viewBox="0 0 60 44" preserveAspectRatio="none"><path pathLength="100" vector-effect="non-scaling-stroke" d="M18 6C6 11 1 22 6 31 13 42 36 42 48 36 60 29 58 12 46 6 35 1 20 3 11 9"/></symbol>
<symbol id="ring2" viewBox="0 0 60 44" preserveAspectRatio="none"><path pathLength="100" vector-effect="non-scaling-stroke" d="M30 3C12 3 2 14 4 25 6 38 24 42 38 39 54 35 60 22 54 12 49 4 38 2 24 5"/></symbol>
<symbol id="cross0" viewBox="0 0 40 40"><path pathLength="100" d="M7 8C15 14 25 25 33 33"/><path pathLength="100" d="M33 6C25 15 15 25 6 34"/></symbol>
<symbol id="cross1" viewBox="0 0 40 40"><path pathLength="100" d="M8 5C14 15 24 24 34 31"/><path pathLength="100" d="M31 8C26 16 14 24 8 35"/></symbol>
<symbol id="cross2" viewBox="0 0 40 40"><path pathLength="100" d="M5 10C15 15 26 23 34 34"/><path pathLength="100" d="M34 9C24 14 16 26 9 32"/></symbol>`;
const box = document.createElement("div");
box.innerHTML =
  '<svg width="0" height="0" style="position:absolute" aria-hidden="true">' +
  symbols +
  "</svg>";
document.body.append(box.firstChild);
export const icon = (name, cls = "") =>
  '<svg class="' + cls + '" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
// 同一格每次重画都是同一种笔迹
export const ring = (seed) =>
  '<svg class="ring" aria-hidden="true"><use href="#ring' + (seed % 3) + '"/></svg>';
export const cross = (seed) =>
  '<svg class="cross" aria-hidden="true"><use href="#cross' + (seed % 3) + '"/></svg>';
