import { expect, it } from 'vitest';
import { achieved, type Trick } from '../tasks.ts';

// 第三批 边界测试.csv，保持原行序。普通连续2是任务85的别名。
const cases: [number, 3|4|5, string, Trick[], boolean][] = [
  [48, 3, '总值23-无潜艇', [sum(23, false)], false],
  [48, 3, '总值24-无潜艇', [sum(24, false)], true],
  [48, 4, '总值28-无潜艇', [sum(28, false)], false],
  [48, 4, '总值29-无潜艇', [sum(29, false)], true],
  [48, 5, '总值31-无潜艇', [sum(31, false)], false],
  [48, 5, '总值32-无潜艇', [sum(32, false)], true],
  [48, 5, '彩色卡数字总值32但另含潜艇', [sum(32, true)], false],
  [88, 4, '赢第2/3/4墩', wins(2, 3, 4), true],
  [88, 4, '赢第2/3/5墩', wins(2, 3, 5), false],
  [88, 4, '赢第2/3/4/7墩', wins(2, 3, 4, 7), false],
  [88, 4, '赢第2/3/4/5墩', wins(2, 3, 4, 5), false],
  [89, 4, '赢第2/3墩', wins(2, 3), true],
  [89, 4, '赢第2/4墩', wins(2, 4), false],
  [89, 4, '赢第2/3/7墩', wins(2, 3, 7), false],
  [89, 4, '赢第2/3/4墩', wins(2, 3, 4), false],
  [85, 4, '赢第2/3/7墩', wins(2, 3, 7), true],
  [85, 4, '赢第2/3/4墩', wins(2, 3, 4), true],
  [85, 4, '赢第2/4/6墩', wins(2, 4, 6), false],
  [50, 4, '总值21-无潜艇', [sum(21, false)], false],
  [50, 4, '总值22-无潜艇', [sum(22, false)], true],
  [50, 4, '总值23-无潜艇', [sum(23, false)], true],
  [50, 4, '总值24-无潜艇', [sum(24, false)], false],
  [50, 4, '总值22但含潜艇', [sum(22, true)], false],
  [10, 4, '以彩色5获胜', [winning(5)], true],
  [10, 4, '自己以9获胜并收走别人彩色5', [winning(9)], false],
  [85, 4, '赢第2/3/7墩', wins(2, 3, 7), true],
  [85, 4, '赢第2/4/6墩', wins(2, 4, 6), false],
  [86, 4, '赢第2/3/4/7墩', wins(2, 3, 4, 7), true],
  [86, 4, '赢第2/3/4/5墩', wins(2, 3, 4, 5), true],
  [86, 4, '赢第2/3/5墩', wins(2, 3, 5), false],
];
function sum(colorTotal: number, hasSubmarine: boolean): Trick {
  return { winner: 0, winningRank: hasSubmarine ? 1 : 9, colorTotal, hasSubmarine };
}
function winning(winningRank: number): Trick {
  return { ...sum(18, false), winningRank };
}
function wins(...positions: number[]): Trick[] {
  return Array.from({length: 10}, (_, i) => ({
    ...winning(8), winner: positions.includes(i + 1) ? 0 : 1,
  }));
}
it.each(cases)('#%# 任务%i / %i人 / %s', (id, n, _, tricks, expected) => {
  expect(achieved(id, 0, n, tricks)).toBe(expected);
});
it('只检查任务持有者赢的墩', () => {
  const history = [sum(29, false), {...sum(22, false), winner: 1}];
  expect(achieved(48, 1, 4, history)).toBe(false);
  expect(achieved(50, 1, 4, history)).toBe(true);
});
it('未实现的任务显式报错', () => {
  expect(() => achieved(51, 0, 4, [])).toThrow('CHECK_REQUIRED');
});
