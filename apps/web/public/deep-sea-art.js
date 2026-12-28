// 深海任务样张的全部图画。每种花色是一头完整的巨兽，横着画成 900×140，切成 1–9 九张牌：1 是尾巴尖，9 是眼睛。
const SUIT = {
  p: { name: '粉', bg: '#f2557f', body: '#a3154a', lite: '#ffc9d3', num: '#fffaf0' },
  y: { name: '黄', bg: '#f8bb1a', body: '#e07412', lite: '#fff0b8', num: '#1b1410' },
  g: { name: '绿', bg: '#2aa866', body: '#0c5642', lite: '#b9f0b4', num: '#fffaf0' },
  b: { name: '蓝', bg: '#3d82f2', body: '#12348f', lite: '#d3e3ff', num: '#fffaf0' },
  s: { name: '潜艇', bg: '#15191e', body: '#f3e6c8', lite: '#ff6a3d', num: '#fffaf0' },
};
const f1 = v => v.toFixed(1);
function ribbon(f, w, a, b, step = 6) {
  const L = [], R = [];
  for (let x = a; x <= b; x += step) { const [px, py] = f(x), [qx, qy] = f(x + 1), l = Math.hypot(qx - px, qy - py), nx = -(qy - py) / l, ny = (qx - px) / l, k = w(x); L.push([px + nx * k, py + ny * k]); R.push([px - nx * k, py - ny * k]); }
  return 'M' + L.concat(R.reverse()).map(p => p.map(f1).join(' ')).join('L') + 'Z';
}
const eye = (x, y, r, iris, pupil) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fffaf0"/><circle cx="${x + r * .12}" cy="${y}" r="${r * .68}" fill="${iris}"/>${pupil}`;
const WHALE_BODY = 'M196 88C262 74 330 40 450 30C600 17 762 20 846 44C886 56 906 74 912 96V160H330C272 144 226 122 196 110Z', WHALE_TAIL = 'M216 86C170 88 140 66 112 22C76 10 34 14 4 34C44 42 72 66 84 96C74 122 48 140 20 152C66 160 116 146 140 118C164 108 190 112 216 114Z';
const PAN = {
  b() { const c = SUIT.b; let g = ''; for (let i = 0; i < 7; i++) g += `<path d="M${470 + i * 26} 162C${560 + i * 16} ${118 + i * 6} ${700} ${108 + i * 8} 912 ${106 + i * 8}" fill="none" stroke="${c.body}" stroke-width="3.2"/>`;
    const scar = [[446, 84, 40, 16], [452, 98, 34, 14], [462, 110, 24, 10], [372, 112, 22, -14], [553, 92, 30, 12]].map(([x, y, a, b]) => `<path d="M${x} ${y}q${a / 2} ${b / 2 - 5} ${a} ${b}" fill="none" stroke="${c.bg}" stroke-width="4"/>`).join('');
    const bar = [[272, 96], [283, 106], [269, 112], [566, 58], [580, 50], [578, 66], [590, 60], [771, 44], [784, 38], [783, 51]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 ? 4 : 6}" fill="none" stroke="${c.lite}" stroke-width="3"/>`).join('');
    return `<path d="M372 50C380 26 402 12 424 10C416 24 418 34 426 40Z" fill="${c.body}"/><path d="${WHALE_TAIL}" fill="${c.body}"/><path d="${WHALE_BODY}" fill="${c.body}"/><path d="M430 162C540 112 660 98 790 104C846 106 884 102 912 98V162Z" fill="${c.lite}"/>${g}<path d="M640 92C632 120 600 146 566 166H640C676 144 700 118 704 90Z" fill="#0a2166"/><path d="M912 98C880 104 830 110 796 100C782 96 774 88 770 78" fill="none" stroke="#0a2166" stroke-width="5"/>${bar}${scar}${eye(872, 72, 17, '#f8bb1a', `<ellipse cx="874" cy="72" rx="5" ry="9" fill="#0a1230"/>`)}`; },
  p() { const c = SUIT.p, a = x => [x, 92 + 30 * Math.sin(x / 58 + .4)], wa = x => 5 + x * .046, b = x => [x, 58 + 40 * Math.sin(x / 46 + 2.4)], wb = x => 3 + x * .022; let s = '';
    for (let x = 24; x < 690; x += 13 + x * .018) { if (x > 200 && x % 100 < 44) continue; const [px, py] = a(x), [qx, qy] = a(x + 1), l = Math.hypot(qx - px, qy - py), k = wa(x) * .5, X = px - (qy - py) / l * k, Y = py + (qx - px) / l * k, r = 2 + x * .0135; s += `<circle cx="${f1(X)}" cy="${f1(Y)}" r="${f1(r)}" fill="${c.lite}"/><circle cx="${f1(X)}" cy="${f1(Y)}" r="${f1(r * .45)}" fill="${c.body}"/>`; }
    const dots = [[727, 118, 9], [748, 92, 6], [770, 122, 12], [762, 44, 7], [785, 70, 5], [805, 118, 7], [838, 128, 10]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#c93266"/>`).join('');
    return `<path d="${ribbon(b, wb, 0, 700)}" fill="#cf3469"/><path d="${ribbon(a, wa, 6, 720)}" fill="${c.body}"/>${s}<path d="M640 164C650 70 700 2 796 0C876 -2 914 44 914 164Z" fill="${c.body}"/>${dots}${eye(872, 74, 25, '#f8bb1a', `<rect x="856" y="69" width="36" height="10" fill="#2a0414"/>`)}`; },
  y() { const c = SUIT.y, a = x => [x, 92 + (24 - x * .016) * Math.sin(x / 76 + 2.2)], w = x => 6 + 44 * Math.min(1, x / 640); let s = '', h = 5; const rnd = () => (h = h * 48271 % 2147483647) / 2147483647;
    for (let i = 0; i < 420; i++) { const x = 30 + rnd() * 770, t = rnd() * 2 - 1, k = w(x), y = a(x)[1] + t * k * .8, r = 2.5 + rnd() * k * .14; if (x % 100 < 50 && y < 96) continue; if (s.split('|').some(q => { const m = q.match(/cx="([\d.]+)" cy="([\d.]+)" rx="([\d.]+)"/); return m && Math.hypot(m[1] - x, m[2] - y) < +m[3] + r + 3; })) continue; s += `|<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(r)}" ry="${f1(r * .8)}" fill="#7c2608"/>`; }
    let teeth = ''; for (let i = 0; i < 6; i++) teeth += `<path d="M${820 + i * 16} 100l6 15l7 -15z" fill="#fffaf0"/><path d="M${826 + i * 16} 129l6 -13l6 13z" fill="#fffaf0"/>`;
    return `<path d="${ribbon(x => [a(x)[0], a(x)[1] - w(x) * .75], x => 6 + x * .022, 10, 780)}" fill="${c.lite}"/><path d="${ribbon(a, w, 0, 800)}" fill="${c.body}"/><path d="M690 164V46C750 26 830 24 884 48C904 58 914 76 914 98L806 100C796 104 796 124 806 130L914 128V164Z" fill="${c.body}"/><path d="M914 98L806 100C796 104 796 124 806 130L914 128Z" fill="#5a1406"/>${teeth}${s.replaceAll('|', '')}${eye(876, 66, 17, '#2aa866', `<circle cx="878" cy="66" r="5" fill="#101010"/>`)}`; },
  g() { const c = SUIT.g; let hex = ''; const R = 44; for (let q = 0; q < 10; q++) for (let r = -1; r < 3; r++) { const x = 170 + q * R * 1.5, y = 26 + r * R * 1.732 + (q % 2) * R * .866, P = k => [...Array(6)].map((_, i) => f1(x + k * Math.cos(i * Math.PI / 3)) + ' ' + f1(y + k * Math.sin(i * Math.PI / 3))).join('L'); hex += `<path d="M${P(R - 4)}Z" fill="${(q + r) % 3 ? '#127257' : '#0f6650'}"/><path d="M${P(R - 18)}Z" fill="none" stroke="#2aa866" stroke-width="3"/>`; }
    const sc = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c.lite}"/>`;
    return `<defs><clipPath id="shell"><path d="M118 164C132 66 280 8 430 8C590 8 690 62 708 164Z"/></clipPath></defs><path d="M150 164C110 150 60 156 12 128C2 118 10 102 30 104C80 104 130 92 172 116Z" fill="${c.body}"/>${sc(44, 116, 5)}${sc(62, 124, 7)}${sc(82, 120, 5)}${sc(92, 132, 6)}${sc(34, 124, 4)}<path d="M118 164C132 66 280 8 430 8C590 8 690 62 708 164Z" fill="${c.body}"/><g clip-path="url(#shell)">${hex}</g><path d="M690 120C740 96 770 66 800 44C850 22 900 44 914 80V122C880 140 800 132 770 164H690Z" fill="${c.body}"/><path d="M914 96C892 98 872 108 850 106" fill="none" stroke="#2aa866" stroke-width="5"/>${[[742, 116, 9], [762, 100, 7], [760, 124, 6], [780, 112, 9], [782, 88, 6], [798, 104, 5]].map(p => sc(...p)).join('')}<path d="M610 164C640 126 690 118 726 138L738 164Z" fill="#083f31"/>${sc(656, 146, 6)}${sc(678, 138, 7)}${sc(694, 150, 6)}${eye(872, 74, 18, '#f8bb1a', `<circle cx="874" cy="74" r="6" fill="#04251c"/>`)}`; },
  s() { const c = SUIT.s; let r = ''; for (let i = 0; i < 9; i++) r += `<circle cx="${78 + i * 34}" cy="${107}" r="2.4" fill="${c.bg}"/>`;
    return `<path d="M400 96L352 108V130L400 146Z" fill="#f8bb1a"/><path d="M46 122C70 100 110 97 150 97H330C362 97 382 108 382 124C382 142 360 156 330 160H120C86 156 60 144 46 130Z" fill="${c.body}"/><path d="M252 98L260 62H290L298 98Z" fill="${c.body}"/><path d="M272 62V30H292" fill="none" stroke="${c.body}" stroke-width="7"/><path d="M28 100C48 108 48 116 40 124C48 132 48 142 28 150C16 142 18 132 32 124C18 116 16 108 28 100Z" fill="${c.lite}"/>${r}${[170, 226, 326].map(x => `<circle cx="${x}" cy="128" r="12" fill="${c.bg}"/><circle cx="${x}" cy="128" r="6" fill="#f8bb1a"/>`).join('')}<path d="M88 160L70 138H106L118 160Z" fill="${c.lite}"/>`; },
};
// 数字自己画：粗、切口平，6 和 9 靠下面的花色分上下
const DIGIT = { 1: 'M7 21L20 10V54', 2: 'M7 19C7 2 35 2 34 18C33 29 9 38 8 48H38', 3: 'M6 7H32L19 24C38 23 40 48 19 48C12 48 8 46 4 42', 4: 'M26 54V8L7 37H40', 5: 'M35 7H12L10 26C22 20 36 23 35 36C34 50 15 51 5 44', 6: 'M31 5C17 9 8 22 8 35A13 13 0 1 0 34 35A13 13 0 0 0 9 31', 7: 'M4 7H34L17 54', 8: 'M20.500 6.500A10 8.700 0 1 0 20.600 6.500ZM20.500 24A13.500 12 0 1 0 20.600 24Z', 9: 'M11 49C25 45 34 32 34 19A13 13 0 1 0 8 19A13 13 0 0 0 33 23' };
const digit = (n, col, sw = 11.5) => `<path d="${DIGIT[n]}" fill="none" stroke="${col}" stroke-width="${sw}" stroke-miterlimit="3"/>`;
// 花色记号取自巨兽身上的一处：吸盘、尖牙、龟甲、尾鳍、潜望镜。24×24
const GLYPH = { p: c => `<circle cx="12" cy="12" r="8" fill="none" stroke="${c}" stroke-width="6"/>`, y: c => `<path d="M1 3H23L17 22L12 9L7 22Z" fill="${c}"/>`, g: c => `<path d="M12 0L23 6V18L12 24L1 18V6Z" fill="${c}"/>`, b: c => `<path d="M12 23C11 15 5 12 0 4C6 2 10 5 12 9C14 5 18 2 24 4C19 12 13 15 12 23Z" fill="${c}"/>`, s: c => `<path d="M0 16C2 11 6 11 8 11V4H16V11C20 11 23 13 24 16C23 20 19 22 14 22H8C4 22 1 20 0 16Z" fill="${c}"/>` };
const glyph = (s, size, col) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24">${GLYPH[s](col || SUIT[s].bg)}</svg>`;
const defs = () => `<svg width="0" height="0" style="position:absolute"><defs>${Object.keys(PAN).map(s => `<g id="pan-${s}">${PAN[s]()}</g>`).join('')}<clipPath id="chin"><path d="M-9 -9H900C909 60 914 80 910 97C898 134 820 156 640 158C480 159 390 152 330 142L240 170H-9Z"/></clipPath><g id="whale" clip-path="url(#chin)"><path d="${WHALE_TAIL}"/><path d="${WHALE_BODY}"/><path d="M372 50C380 26 402 12 424 10C416 24 418 34 426 40Z"/></g></defs></svg>`;
// Silhouettes are confined to the right of the rank and suit strip.
const detail = {
  b4:'<path fill="#fffaf0" d="M57 32q12-14 25-4l9-5-3 10 3 8-10-5q-11 5-24-4Z"/><circle fill="#12348f" cx="64" cy="31" r="2"/>',
  b5:'<path fill="#d3e3ff" d="M59 103q9-12 22-6l11-8-3 15-11-3q-8 6-19 2M67 119q9-9 15-4l7-4v8l-7-1Z"/>',
  g4:'<path fill="#b9f0b4" d="M58 31l9-14 14 6 6 14-17 7Z"/><path fill="#0c5642" d="M64 31l5-9 9 5 2 7-9 5Z"/>',
  g5:'<path fill="#fffaf0" d="M57 78l10-2 5-12 5 12 12 2-10 8 3 12-10-7-10 7 4-12Z"/><circle cx="72" cy="82" r="4" fill="#2aa866"/>',
  g6:'<path fill="#b9f0b4" d="M65 124q-11-17-5-30 12 6 10 19 0-26 20-35-1 22-16 35l17-9-10 18Z"/>'
};
const face = c => { const s = c[0], n = +c[1], S = SUIT[s]; return `<svg viewBox="0 0 100 140"><rect width="100" height="140" fill="${S.bg}"/><svg x="0" y="0" width="100" height="140" viewBox="${(n - 1) * 100} 0 100 140"><use href="#pan-${s}"/></svg>${detail[c]||""}<g transform="translate(7 7) scale(1.02)">${digit(n, S.num)}</g><g transform="translate(11 67) scale(.96)">${GLYPH[s](S.num)}</g></svg>`; };
// 潜水的人。眼睛会看向正在出牌的人（--ex/--ey）
const K = '#15191e', EY = (x, y, d = 9, r = 3.4) => `<g class="ey"><circle cx="${x - d}" cy="${y}" r="${r}" fill="${K}"/><circle cx="${x + d}" cy="${y}" r="${r}" fill="${K}"/></g>`;
const HEAD = [
  `<path d="M12 60L16 48H48L52 60Z" fill="#c4470f"/><circle cx="32" cy="29" r="24" fill="#ff6a3d"/><circle cx="6" cy="30" r="5" fill="#c4470f"/><circle cx="58" cy="30" r="5" fill="#c4470f"/><circle cx="32" cy="30" r="16" fill="#fffaf0"/>${EY(32, 30, 6)}`,
  `<path d="M54 40V8H60V46C60 54 52 56 46 54" fill="none" stroke="#f8bb1a" stroke-width="6"/><circle cx="30" cy="36" r="23" fill="#8a5a3c"/><path d="M7 32C8 6 52 6 53 32Z" fill="${K}"/><path d="M9 26H51V38C51 46 38 47 30 40C22 47 9 46 9 38Z" fill="#f8bb1a"/><path d="M14 30H46V36C44 41 36 40 30 34C24 40 16 41 14 36Z" fill="#fffaf0"/>${EY(30, 34, 10, 3)}`,
  `<path d="M10 6H54L49 58H15Z" fill="#7fb7c9"/><path d="M9 6H55L54 15H10Z" fill="#3d7288"/><path d="M13 48H51L50 58H14Z" fill="#3d7288"/><rect x="16" y="21" width="32" height="18" fill="#fffaf0"/>${EY(32, 30, 8)}`,
  `<path d="M14 52H50V60H14Z" fill="#a3154a"/><circle cx="32" cy="29" r="25" fill="#cdeee6"/><path d="M8 34H56A25 25 0 0 1 8 34Z" fill="#79c9ba"/><path d="M14 34C22 22 36 22 44 32L53 24V46L44 38C36 48 22 46 14 34Z" fill="#f2557f"/><circle cx="24" cy="33" r="5" fill="#fffaf0"/><g class="ey"><circle cx="24" cy="33" r="2.600" fill="${K}"/></g>`,
  `<path d="M32 0C38 6 41 12 42 18C54 24 58 40 56 60H8C6 40 12 22 30 16C31 10 31 6 32 0Z" fill="#5c6f86"/><path d="M14 38C14 26 50 26 50 38C50 52 14 52 14 38Z" fill="#fffaf0"/><path d="M15 34l5 7l5-9l5 7l4-8l5 8l4-7l6 8c-2-14-32-14-34-6Z" fill="#5c6f86"/>${EY(32, 43, 8)}`,
];
const head = i => `<svg viewBox="0 0 64 62" class="head">${HEAD[i]}</svg>`;
