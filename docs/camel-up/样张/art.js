// 骆驼大赛样张的全部图画。平涂，不描边。骆驼背是平的，叠上去的收起腿趴着；背得越多，底下那只腿越弯、脸越臭。
const NIGHT = '#3a1d3f', CREAM = '#fff6e6', TOMATO = '#e8452c';
const CAMEL = [
  { name: '白', c: '#fff6e6', d: '#d3b9a6', b: '#e8452c', p: '#ffd23e', ink: NIGHT },
  { name: '蓝', c: '#48a7ff', d: '#1c68c4', b: '#ffd23e', p: '#e8452c', ink: NIGHT },
  { name: '绿', c: '#4ccf7e', d: '#1b8a52', b: '#fff6e6', p: '#7a3fa0', ink: NIGHT },
  { name: '黄', c: '#ffd23e', d: '#d08f0c', b: '#7a3fa0', p: '#4ccf7e', ink: NIGHT },
  { name: '橙', c: '#ff8338', d: '#c24a10', b: '#1c68c4', p: '#fff6e6', ink: NIGHT },
];
const eyeN = (x, y, r, px = 2, py = 0) => `<g class="en"><circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/><circle cx="${x + px}" cy="${y + py}" r="${r * .48}" fill="${NIGHT}"/></g>`;
const eyeS = (x, y, r) => `<path class="es" d="M${x - r} ${y - r * .8}L${x + r * .7} ${y}L${x - r} ${y + r * .8}" fill="none" stroke="${NIGHT}" stroke-width="3.600" stroke-linejoin="round" stroke-linecap="round"/>`;
const snout = (x, y, c, l = 27) => `<path d="M${x - 9} ${y - 9}C${x - 2} ${y - 14} ${x + 8} ${y - 11} ${x + l - 7} ${y - 6}C${x + l + 3} ${y - 4} ${x + l + 3} ${y + 9} ${x + l - 5} ${y + 11}C${x + 6} ${y + 14} ${x - 8} ${y + 12} ${x - 11} ${y + 2}Z" fill="${c}"/>`;
const neck = (d, c, w) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const HEADS = [
  // 白：高傲，下巴抬着，闭眼
  (k) => neck('M76 62C92 62 90 40 95 18', k.c, 14) + `<path d="M84 6l-3-13l11 8z" fill="${k.d}"/>` + `<g transform="rotate(-14 97 13)">${snout(97, 13, k.c)}<path d="M112 20h12" stroke="${k.d}" stroke-width="3" stroke-linecap="round"/><g class="en"><path d="M94 9q6 6 12 0M95 12l-3 4M100 14l-1 5M105 12l2 4" fill="none" stroke="${NIGHT}" stroke-width="2.800" stroke-linecap="round"/></g>${eyeS(101, 9, 5)}</g><circle cx="91" cy="-3" r="6.500" fill="${k.b}"/>`,
  // 蓝：胖，没睡醒
  (k) => neck('M74 64C90 70 94 54 96 40', k.c, 20) + `<path d="M84 27l-9-6l4 12z" fill="${k.d}"/>` + snout(98, 34, k.c, 29) + `<path d="M108 42q8 3 15-1" fill="none" stroke="${k.d}" stroke-width="3" stroke-linecap="round"/><g class="en"><circle cx="102" cy="27" r="7" fill="#fff"/><circle cx="104" cy="29" r="3.200" fill="${NIGHT}"/><path d="M94 28a8 8 0 0 1 16 0z" fill="${k.d}"/></g>${eyeS(102, 28, 5.5)}`,
  // 绿：紧张，两眼外凸，刘海，咬牙
  (k) => neck('M76 62C93 64 88 44 94 26', k.c, 13) + snout(97, 24, k.c) + `<rect x="107" y="25" width="17" height="7" fill="#fff"/><path d="M111 25v7M115.500 25v7M120 25v7M107 28.500h17" stroke="${k.d}" stroke-width="1.500"/>` + `<path d="M84 21l-1-13l6 5l2-9l6 7l5-8l3 9l6-5l-3 11z" fill="${k.d}"/>` + eyeN(98, 14, 7.5, 3, 0) + eyeN(110, 13, 6.5, 2.5, 0) + eyeS(103, 15, 6),
  // 黄：瘦，长脖子打弯，吐舌头
  (k) => neck('M76 62C98 66 80 44 92 34C100 28 92 18 97 10', k.c, 10) + `<path d="M87 1l-9-7l12 1z" fill="${k.d}"/>` + `<path d="M112 16c8 2 10 8 8 17c-1 5-8 4-8 0z" fill="${TOMATO}"/>` + snout(99, 9, k.c, 26) + `<rect x="117" y="17" width="6" height="7" fill="#fff"/>` + eyeN(101, 2, 7, 1, -2.5) + eyeN(112, 2, 5, -1.500, 2) + eyeS(104, 4, 5.5),
  // 橙：暴躁，压眉，地包天，鼻环
  (k) => neck('M76 64C92 66 90 48 95 32', k.c, 17) + `<path d="M84 20l-10-1l7 10z" fill="${k.d}"/>` + snout(98, 28, k.c, 28) + `<path d="M104 38c8 4 18 3 20-3l3 5c-3 8-18 9-24 4z" fill="${k.d}"/><path d="M116 37l2-9l4 8z" fill="#fff"/><circle cx="126" cy="31" r="4.500" fill="none" stroke="#ffd23e" stroke-width="2.800"/>` + eyeN(103, 21, 6.5, 2, 1) + `<path class="en" d="M93 12L112 19" stroke="#7a2606" stroke-width="5.500" stroke-linecap="round"/>` + eyeS(103, 22, 5.5),
];
const BLANKET = [
  k => `<path d="M46 40L56 51L46 62L36 51Z" fill="${k.p}"/>`,
  k => `<path d="M28 45H66M28 55H66" stroke="${k.p}" stroke-width="5"/>`,
  k => `<path d="M28 58l6.300-10l6.300 10l6.300-10l6.300 10l6.300-10l6.300 10" fill="none" stroke="${k.p}" stroke-width="4.500"/>`,
  k => [35, 47, 59].map(x => `<circle cx="${x}" cy="50" r="4.500" fill="${k.p}"/>`).join(''),
  k => `<path d="M42 38h10v26h-10zM28 46h38v8h-38z" fill="${k.p}"/>`,
];
const LEG = [[18, 26, 34, 64, 73], [20, 30, 44, 60, 70], [18, 27, 34, 64, 73], [20, 27, 32, 66, 73], [18, 28, 36, 62, 73]];
const camel = i => { const k = CAMEL[i], fat = [0, 7, 0, -4, 2][i], w = [9, 12, 8, 6, 11][i];
  const leg = (x, c, cls) => `<path class="${cls}" d="M${x} 66V92H${x + 5}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="square"/>`;
  return `<svg class="cm" viewBox="0 0 128 100"><g class="legs">${leg(27, k.d, 'l2')}${leg(74, k.d, 'l1')}${leg(18, k.c, 'l1')}${leg(65, k.c, 'l2')}</g><g class="lie"><path d="M14 73H40V66H10ZM56 73H86V64H56Z" fill="${k.d}"/></g><g class="up"><path d="M12 52C2 52 2 64 5 72" fill="none" stroke="${k.d}" stroke-width="4.500" stroke-linecap="round"/><g class="hd">${HEADS[i](k)}</g><path d="M9 66C8 50 14 40 25 38H69C80 40 86 50 86 62C86 ${72 + fat} 74 ${74 + fat} 48 ${74 + fat}C22 ${74 + fat} 10 ${74 + fat} 9 66Z" fill="${k.c}"/><path d="M20 42C27 36 31 17 47 17S67 36 74 42Z" fill="${k.c}"/><path d="M31 31Q47 26 63 31L67 40V62L62 68L57 62L52 68L47 62L42 68L37 62L32 68L27 62V40Z" fill="${k.b}"/>${BLANKET[i](k)}</g></svg>`; };
const bust = i => `<svg class="bust" viewBox="70 -13 62 62"><g>${HEADS[i](CAMEL[i])}</g></svg>`;
// 数字：粗圆头，和骆驼的腿一样粗
const NUM = { 0: 'M20 8C6 8 6 48 20 48S34 8 20 8Z', 1: 'M12 16L22 8V48', 2: 'M8 18C9 4 33 4 32 18C31 28 10 36 8 48H33', 3: 'M8 9H31L19 24C36 23 37 48 19 48C13 48 9 46 7 43', 4: 'M27 48V8L7 36H35', 5: 'M31 8H12L10 26C20 20 34 24 33 36C32 50 13 51 7 42', 6: 'M29 8C16 12 8 24 8 35A12.500 12.500 0 1 0 33 35A12.500 12.500 0 0 0 9 32', 7: 'M7 8H33L18 48', 8: 'M20 8A9.500 8.500 0 1 0 20.100 8ZM20 26A12 11 0 1 0 20.100 26Z', 9: 'M12 48C25 44 32 32 32 20A12.500 12.500 0 1 0 7 20A12.500 12.500 0 0 0 31 24' };
const num = (n, col, sw = 10) => { const s = String(n), g = [...s].map((c, i) => c === '-' ? `<path transform="translate(${i * 38})" d="M10 28H28" />` : c === '+' ? `<path transform="translate(${i * 38})" d="M8 28H32M20 16V40"/>` : `<path transform="translate(${i * 38})" d="${NUM[c]}"/>`).join(''); return `<svg class="num" viewBox="0 0 ${s.length * 38 + 2} 56"><g fill="none" stroke="${col}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round">${g}</g></svg>`; };
const PIP = { 1: [[20, 20]], 2: [[12, 12], [28, 28]], 3: [[11, 11], [20, 20], [29, 29]] };
const die = (i, v) => `<svg class="die" viewBox="0 0 40 44"><path d="M3 5H37V39L33 43H7L3 39Z" fill="${CAMEL[i].d}"/><path d="M3 2H37V36H3Z" fill="${CAMEL[i].c}"/>${PIP[v].map(p => `<circle cx="${p[0]}" cy="${p[1] - 1}" r="4.800" fill="${NIGHT}"/>`).join('')}</svg>`;
// 金字塔就是掷骰的机器：五扇窗亮着的是还没跑的骆驼
const pyramid = left => `<svg class="pyr" viewBox="0 0 200 176"><path d="M100 52L190 166H10Z" fill="${TOMATO}"/><path d="M100 52L190 166H128Z" fill="#b32d1b"/><path d="M61 101H139M36 133H164" stroke="${NIGHT}" stroke-width="4" opacity=".28"/><path d="M4 164H196V176H4Z" fill="${NIGHT}"/><g class="cap"><path d="M100 6L139 58H61Z" fill="#ffd23e"/><path d="M100 6L139 58H112Z" fill="#d08f0c"/></g>${[[78, 112], [109, 112], [49, 143], [81, 143], [113, 143]].map(([x, y], i) => `<path d="M${x - 11} ${y + 11}V${y - 3}A11 11 0 0 1 ${x + 11} ${y - 3}V${y + 11}Z" fill="${left.includes(i) ? CAMEL[i].c : NIGHT}"/>`).join('')}</svg>`;
const OASIS = `<svg viewBox="0 0 90 60"><path d="M6 44C6 32 22 32 34 34C48 28 86 32 84 46C82 58 8 58 6 44Z" fill="#48a7ff"/><path d="M24 47H42M52 43H68" stroke="${CREAM}" stroke-width="4" stroke-linecap="round"/><path d="M62 42C60 30 60 24 64 14" fill="none" stroke="#c24a10" stroke-width="6" stroke-linecap="round"/><path d="M64 15C54 4 44 8 42 18C50 12 56 14 64 15C58 20 54 24 54 32C62 28 65 22 64 15C72 18 76 24 76 31C84 24 78 12 64 15C68 6 78 2 84 8C78 8 70 10 64 15Z" fill="#4ccf7e"/></svg>`;
const MIRAGE = `<svg viewBox="0 0 90 60"><path d="M4 50C14 42 22 58 32 50S50 42 60 50S78 58 88 50" fill="none" stroke="#ff9fb0" stroke-width="6"/><path d="M4 38C14 30 22 46 32 38S50 30 60 38S78 46 88 38" fill="none" stroke="#ffd23e" stroke-width="6"/><path d="M4 26C14 18 22 34 32 26S50 18 60 26S78 34 88 26" fill="none" stroke="#fff6e6" stroke-width="6"/><path d="M4 14C14 6 22 22 32 14S50 6 60 14S78 22 88 14" fill="none" stroke="#ff9fb0" stroke-width="6"/></svg>`;
// 看台上下注的是沙漠里的小动物
const E2 = (a, b, y, r = 4) => `<circle cx="${a}" cy="${y}" r="${r}" fill="${NIGHT}"/><circle cx="${b}" cy="${y}" r="${r}" fill="${NIGHT}"/>`;
const FAN = [
  `<path d="M4 2L26 26L12 44ZM60 2L38 26L52 44Z" fill="#c24a10"/><path d="M10 12L24 27L15 37ZM54 12L40 27L49 37Z" fill="#ffc7a0"/><path d="M8 34C16 20 48 20 56 34L34 61H30Z" fill="#ff8338"/><path d="M8 34C18 34 28 44 30 61H34C36 44 46 34 56 34C54 48 42 58 34 61H30C22 58 10 48 8 34Z" fill="#fff6e6"/>${E2(22, 42, 38)}<circle cx="32" cy="58" r="4" fill="${NIGHT}"/>`,
  `<path d="M8 62C8 44 56 44 56 62Z" fill="#fff6e6"/><path d="M20 54V22C20 4 48 4 48 22C48 32 42 34 42 54Z" fill="#c2506e"/><path d="M42 18H56C62 18 60 32 54 34C54 28 48 28 42 28Z" fill="#ffd23e"/><circle cx="37" cy="19" r="8" fill="#fff"/><circle cx="39" cy="19" r="3.600" fill="${NIGHT}"/><path d="M27 12h20" stroke="${NIGHT}" stroke-width="4"/>`,
  `<path d="M6 36C6 14 58 14 58 36C58 54 46 60 32 60S6 54 6 36Z" fill="#4ccf7e"/><circle cx="14" cy="20" r="11" fill="#4ccf7e"/><circle cx="50" cy="20" r="11" fill="#4ccf7e"/><circle cx="14" cy="20" r="7" fill="#fff"/><circle cx="50" cy="20" r="7" fill="#fff"/><circle cx="17" cy="20" r="3.400" fill="${NIGHT}"/><circle cx="47" cy="22" r="3.400" fill="${NIGHT}"/><path d="M12 42Q32 54 52 42" fill="none" stroke="#1b8a52" stroke-width="4.500"/>`,
  `<path d="M10 30C2 2 24 2 26 24ZM54 30C62 2 40 2 38 24Z" fill="#a9714b"/><circle cx="32" cy="40" r="21" fill="#d9a877"/>${E2(23, 41, 36, 6)}<circle cx="25" cy="34" r="2" fill="#fff"/><circle cx="43" cy="34" r="2" fill="#fff"/><path d="M27 50h10v9h-4.500v-6h-1v6h-4.500z" fill="#fff"/><circle cx="32" cy="48" r="4" fill="#e8452c"/>`,
  `<path d="M32 2l6 9l9-5l1 11l11 0l-4 10l9 7l-9 6l4 10H5l4-10l-9-6l9-7l-4-10h11l1-11l9 5z" fill="#7a4a34"/><path d="M12 40C12 24 52 24 52 40C52 56 40 62 32 62S12 56 12 40Z" fill="#ffc7a0"/>${E2(23, 41, 40)}<circle cx="32" cy="51" r="5" fill="${NIGHT}"/>`,
  `<path d="M12 62V26C12 8 52 8 52 26V62Z" fill="#7a3fa0"/><path d="M12 62H52V52H12Z" fill="#5b2a7c"/>${[24, 40].map(x => `<circle cx="${x}" cy="28" r="7" fill="#ffd23e"/><path d="M${x} 22v12" stroke="${NIGHT}" stroke-width="3.600"/>`).join('')}<path d="M32 40v10l-6 6M32 50l6 6" stroke="${TOMATO}" stroke-width="4" fill="none"/>`,
  `<path d="M8 34C8 4 56 4 56 34C56 56 46 62 32 62S8 56 8 34Z" fill="#1c68c4"/><path d="M32 26V62" stroke="${NIGHT}" stroke-width="4"/><path d="M10 26H54C52 8 12 8 10 26Z" fill="${NIGHT}"/><circle cx="22" cy="19" r="5" fill="#fff"/><circle cx="42" cy="19" r="5" fill="#fff"/><path d="M22 6L14 0M42 6L50 0" stroke="${NIGHT}" stroke-width="4"/>`,
  `<path d="M10 4L24 14H40L54 4V44C54 56 44 62 32 62S10 56 10 44Z" fill="#a9714b"/><circle cx="21" cy="28" r="11" fill="#fff6e6"/><circle cx="43" cy="28" r="11" fill="#fff6e6"/>${E2(22, 42, 28, 5)}<path d="M32 34l6 7l-6 8l-6-8z" fill="#ffd23e"/>`,
];
const fan = i => `<svg class="fan" viewBox="0 0 64 64">${FAN[i]}</svg>`;
