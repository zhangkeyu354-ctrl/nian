/** 平涂图标：只有几块大色，没有描边、渐变和高光。水果照封面那一套：奶白的籽像水滴，瓜皮和瓜瓤分开，橙子瓣圆鼓鼓。水果、骰面、能力牌、界面共用。 */
const spin = (n: number, f: (angle: number, i: number) => string) => Array.from({ length: n }, (_, i) => f(i * 360 / n, i)).join("");
const LEAF = "#1f6b45", RED = "#d93a2b", CREAM = "#fbefd5", INK = "#3b1d2c", GOLD = "#f2a922", KIWI = "#5c9440", BERRY = "#5f2850";
/** 水滴籽，尖头朝上。 */
const drop = (x: number, y: number, r = 0, c = CREAM, k = 1) => `<path d="M0-5C1.800-2 3 0 3 1.800a3 3 0 0 1-6 0C-3 0-1.800-2 0-5Z" transform="translate(${x} ${y}) rotate(${r}) scale(${k})" fill="${c}"/>`;
const CROWN = (y: number) => `<path transform="translate(32 ${y})" fill="${LEAF}" stroke="${LEAF}" stroke-width="1.500" stroke-linejoin="round" d="M0 0C-3 5-6 9-11 11c-1-4 0-7 2-10-5 2-10 2-14-1 4-5 10-7 16-6-3-3-4-6-4-9 5 0 9 3 11 7 2-4 6-7 11-7 0 3-1 6-4 9 6-1 12 1 16 6-4 3-9 3-14 1 2 3 3 6 2 10-5-2-8-6-11-11Z"/>`;
export const ICONS = {
  orange: `<circle cx="32" cy="32" r="29.500" fill="#ea8413"/><circle cx="32" cy="32" r="24.500" fill="${CREAM}"/>${spin(7, a => `<path d="M32 26.500 26 14.500Q32 9.500 38 14.500Z" transform="rotate(${a} 32 32)" fill="${GOLD}" stroke="${GOLD}" stroke-width="3" stroke-linejoin="round"/>`)}`,
  watermelon: `<path d="M32 6 56 42Q32 54 8 42Z" fill="${RED}" stroke="${RED}" stroke-width="5" stroke-linejoin="round"/>${drop(32, 23, 0)}${drop(23, 38, 10)}${drop(41, 38, -10)}${drop(32, 40, 0)}<path d="M4.500 49.500Q32 64 59.500 49.500" fill="none" stroke="${LEAF}" stroke-width="7.500"/>`,
  kiwi: `<path d="M32 2.500c18 0 29.500 12 29.500 29S50 61.500 32 61.500 2.500 49 2.500 31.500 14 2.500 32 2.500Z" fill="${KIWI}"/><path d="M31 20c6-1 9 3 11 7s4 7 1 11-8 7-13 6-9-5-9-11 4-12 10-13Z" fill="${CREAM}"/>${spin(11, a => drop(32, 11.500, 180, INK, .92).replace("translate(", `rotate(${a} 32 32) translate(`))}`,
  strawberry: `<path d="M32 62C20 57 5 41 5.500 28 6 17 17 13 32 13s26 4 26.500 15C59 41 44 57 32 62Z" fill="${RED}"/>${drop(18, 34, 8)}${drop(46, 34, -8)}${drop(32, 37)}${drop(25, 48, 5)}${drop(39, 48, -5)}${CROWN(15)}`,
  blackberry: `<g fill="${BERRY}"><circle cx="16" cy="28" r="10.500"/><circle cx="48" cy="28" r="10.500"/><circle cx="32" cy="25" r="11"/><circle cx="14.500" cy="42" r="9.500"/><circle cx="49.500" cy="42" r="9.500"/><circle cx="24" cy="53" r="9.500"/><circle cx="40" cy="53" r="9.500"/><circle cx="32" cy="42" r="13"/></g><g fill="none" stroke="#a8628f" stroke-width="2.600" stroke-linecap="round"><path d="M10 30a7 7 0 0 1 5-7M9 43a6 6 0 0 1 3-5M27 39a8 8 0 0 1 6-5M42 32a7 7 0 0 1 5-6M18 54a6 6 0 0 1 4-6M35 53a6 6 0 0 1 4-5"/></g>${CROWN(15)}`,
  wild: `<rect x="5" y="10" width="54" height="44" rx="20" fill="#fff8ea"/><path d="M5 34c0-13 8-22 17-24h12C31 25 21 38 7 43.500A20 20 0 0 1 5 34ZM46 10.500C44 28 34 43 18 53c3 .8 5 1 8 1h6c13-9 22-22 24-37-2.500-3.500-6-5.500-10-6.500Z" fill="#ef8fa0"/>`,
  cross: `<path d="M16 7 32 23 48 7l9 9-16 16 16 16-9 9-16-16-16 16-9-9 16-16L7 16Z" fill="${INK}"/>`,
  heart: `<path d="M32 59C12 45 3 34 3 21.500 3 11.500 10.500 5 19 5c5.500 0 10.500 3 13 8 2.500-5 7.500-8 13-8 8.500 0 16 6.500 16 16.500C61 34 52 45 32 59Z" fill="${RED}"/>`,
  star: `<path d="m32 2 9 19.500 21 2.700-15.500 14.500L50.500 60 32 49.500 13.500 60l4-21.300L2 24.200l21-2.700Z" fill="${GOLD}"/>`,
  red: `<rect x="5" y="5" width="54" height="54" rx="10" fill="${RED}"/><path d="M27 17h10v10h10v10H37v10H27V37H17V27h10Z" fill="${CREAM}"/>`,
  reroll: `<circle cx="32" cy="32" r="29" fill="#2b6c8f"/><path d="M43.500 23.500a14.500 14.500 0 1 0 3 9.500" stroke="${CREAM}" stroke-width="7" fill="none"/><path d="M50 13v16.500L35 26Z" fill="${CREAM}"/>`,
  die: `<rect x="5" y="5" width="54" height="56" rx="11" fill="${INK}"/><rect x="10" y="10" width="44" height="42" rx="6" fill="#fff8ea"/>`,
};
export type IconName = keyof typeof ICONS;
