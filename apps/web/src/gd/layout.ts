/** 牌桌上每样东西放哪：全部按牌桌自己的宽高算，不量页面，所以横过来玩也不会歪 */
export interface Spot { x: number; y: number }
export interface Place extends Spot { /** 牌往哪边排开 */ side: -1 | 0 | 1; max: number }
export interface Frame {
  wide: boolean; w: number; h: number; big: boolean; cw: number; ch: number; tw: number; face: number;
  hand: { x: number; y: number; w: number; h: number; rows: number }; seats: Spot[]; plays: Place[]; mid: Spot; bar: number; me: Spot; acts: number; pile: Spot;
}
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export function frame(w: number, h: number, n: number, pad = { l: 0, r: 0, b: 0 }): Frame {
  const wide = w > h * 1.12, six = n === 6;
  if (wide) {
    const big = h > 620, cw = clamp(Math.min(w / 11.8, h * .2), 38, 124), ch = cw * 1.42, tw = clamp(cw * (six ? .6 : .68), 30, 82), face = clamp(h * .13, 40, 86), L = pad.l, R = w - pad.r, cx = w / 2, bar = clamp(h * .1, 44, 58);
    const top = face / 2 + (big ? 20 : 5), handH = h * (big ? .37 : .47), hx = L + face + (big ? 46 : 44), side = Math.max(.31 * h, bar + face * .5 + 12), room = h - handH - 8;
    const col = (R - L) * .5 - face - 40, me = { x: L + face / 2 + (big ? 24 : 15), y: h - pad.b - face / 2 - (big ? 84 : 70) };
    const px = Math.max(L + 250 + face / 2, cx - Math.min(w * .2, tw * 2.6 + face * .6)), up = bar + face / 2 + 12, low = Math.max(up + face + 34, room * .74);
    const seats: Spot[] = six ? [me, { x: R - face / 2 - 12, y: low }, { x: R - face / 2 - 12, y: up }, { x: px, y: top }, { x: L + face / 2 + 12, y: up }, { x: L + face / 2 + 12, y: low }]
      : [me, { x: R - face / 2 - 12, y: side }, { x: px, y: top }, { x: L + face / 2 + 12, y: side }];
    const th = tw * 1.42, acts = room - (big ? 34 : 22), arm = face / 2 + (big ? 56 : 48), own: Place = { x: cx, y: acts - (big ? 26 : 16) - th / 2, side: 0, max: w * (six ? .3 : .4) }, ty = Math.max(top, th / 2 + 6) + (big ? 6 : 0), beside = (s: Spot, side: -1 | 1, max: number): Place => ({ x: s.x + side * arm, y: s.y + (big ? 6 : 2), side, max });
    const plays: Place[] = six ? [own, beside(seats[1], -1, col * .56), beside(seats[2], -1, col * .56), { x: px + arm, y: ty, side: 1, max: w * .24 }, beside(seats[4], 1, col * .56), beside(seats[5], 1, col * .56)]
      : [own, beside(seats[1], -1, col * .68), { x: px + arm, y: ty, side: 1, max: w * .36 }, beside(seats[3], 1, col * .68)];
    return { wide, w, h, big, cw, ch, tw, face, hand: { x: hx, y: h - handH - pad.b - 6, w: R - hx - (big ? 40 : 10), h: handH, rows: 1 }, seats, plays, mid: { x: cx, y: room * .5 }, bar, me, acts, pile: { x: cx, y: -th } };
  }
  const cw = clamp(Math.min(w / 5.7, h * .1), 42, 100), ch = cw * 1.42, handH = h * .37, face = clamp(Math.min(w * .14, h * .075), 40, 76), tw = clamp(cw * (six ? .62 : h < 700 ? .68 : .8), 28, 66), th = tw * 1.42, bar = clamp(h * .065, 42, 56), top = bar + face / 2 + 10, base = h - handH - pad.b - 8, acts = base - 30, cx = w / 2, zone = acts - 112;
  const sy = six ? top + face + th + 34 : top + face * 1.25, seats: Spot[] = six ? [{ x: face / 2 + 15, y: acts - 4 }, { x: w - face / 2 - 8, y: sy }, { x: w * .82, y: top }, { x: cx, y: top }, { x: w * .18, y: top }, { x: face / 2 + 8, y: sy }] : [{ x: face / 2 + 15, y: acts - 4 }, { x: w - face / 2 - 10, y: sy }, { x: cx, y: top }, { x: face / 2 + 10, y: sy }];
  const py = top + face / 2 + 28 + th / 2, low = Math.min(acts - 74 - th * .5, Math.max(sy + face / 2 + 30 + th / 2, six ? 0 : py + th + 14));
  const plays: Place[] = six ? [{ x: cx, y: acts - 18 - th / 2, side: 0, max: w * .6 }, { x: w - 10, y: low, side: -1, max: w * .42 }, { x: w - 8, y: py, side: -1, max: w * .31 }, { x: cx, y: py, side: 0, max: w * .31 }, { x: 8, y: py, side: 1, max: w * .31 }, { x: 10, y: low, side: 1, max: w * .42 }]
    : [{ x: cx, y: acts - 18 - th / 2, side: 0, max: w * .56 }, { x: w - 12, y: low, side: -1, max: w * .45 }, { x: cx, y: py, side: 0, max: Math.min(w * .5, w - 2 * (face + 58)) }, { x: 12, y: low, side: 1, max: w * .45 }];
  return { wide, w, h, big: w > 620, cw, ch, tw, face, hand: { x: 8, y: base, w: w - 16, h: handH, rows: 2 }, seats, plays, mid: { x: cx, y: (py + zone) / 2 }, bar, me: seats[0], acts, pile: { x: cx, y: -th } };
}
export interface At { id: number; x: number; y: number; s: number; r: number; z: number; ix: number; /** 露出来多宽，点得到的范围 */ see?: number; /** 同一列里压在上面露边的那些牌，和每张露多高 */ over?: number[]; step?: number }
/** 手牌：一列一个点数（或一手牌型），列里往下叠，最下面那张整张露出来 */
export function fan(cols: number[][], f: Frame): At[] {
  const out: At[] = [], { hand, cw, ch } = f, cap = hand.rows === 1 ? 99 : Math.max(5, Math.ceil(cols.length / 2)), rows = hand.rows === 1 || cols.length <= 7 ? [cols] : [cols.slice(0, cap), cols.slice(cap)], rh = rows.length === 1 && hand.rows === 2 ? hand.h * .72 : hand.h / rows.length;
  // 两排的时候，哪排叠得高就多给哪排；实在挤，下排的牌可以盖住上排牌的下半截
  const full = cw * .36, deep = rows.map(r => Math.max(0, ...r.map(c => c.length - 1)) * full), want = deep.reduce((a, b) => a + b, 0) || 1, two = rows.length === 2, air = f.big ? 22 : 12, spare = hand.h - air - ch * rows.length + (two ? ch * .36 : 0), climb = two ? deep.map(d => Math.min(d, d / want * Math.max(0, spare))) : [Math.min(deep[0] ?? 0, rh - ch - air)], left = two ? Math.min(ch * .36 + 10, Math.max(0, spare - climb[0] - climb[1])) : 0;
  rows.forEach((row, ri) => {
    if (!row.length) return; const pitch = row.length < 2 ? 0 : Math.min(cw * (f.big ? .92 : 1.02), (hand.w - cw) / (row.length - 1)), width = cw + pitch * (row.length - 1), x0 = hand.x + (hand.w - width) / 2 + cw / 2, foot = hand.y + hand.h - ch / 2 - (two && !ri ? ch * .64 + climb[1] + left : 0);
    row.forEach((col, ci) => { const step = col.length < 2 ? 0 : Math.min(full, climb[ri] / (col.length - 1)); col.forEach((id, i) => out.push({ id, x: x0 + ci * pitch, y: foot - (col.length - 1 - i) * step, s: 1, r: 0, z: 100 + ri * 200 + ci * 10 + i, ix: Math.min(cw * .34, Math.max(11, (step || cw) * .8)), see: ci < row.length - 1 ? pitch : cw, over: col.slice(0, i), step })); });
  });
  return out;
}
/** 打出来的一手牌 */
export function spread(ids: number[], p: Place, f: Frame, z: number): At[] {
  const s = f.tw / f.cw, n = ids.length, pitch = n < 2 ? 0 : Math.min(f.tw * .56, (p.max - f.tw) / (n - 1)), width = f.tw + pitch * (n - 1), x0 = p.side === 0 ? p.x - width / 2 : p.side > 0 ? p.x : p.x - width;
  return ids.map((id, i) => ({ id, x: x0 + f.tw / 2 + i * pitch, y: p.y, s, r: 0, z: z + i, ix: 0 }));
}
