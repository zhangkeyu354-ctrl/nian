import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { GAMES } from "../src/GameHall.tsx";

it("大厅标题字体收齐了每款游戏名的字（缺字会混两种字体，重跑 scripts/hall-title/font.py）", () => {
  const { chars } = JSON.parse(readFileSync(resolve(__dirname, "../../../scripts/hall-title/chars.json"), "utf8"));
  const lack = GAMES.map((g) => [g.title, [...g.title].filter((c) => !/\d/.test(c) && !chars.includes(c)).join("")]).filter(([, c]) => c);
  expect(lack).toEqual([]);
});
