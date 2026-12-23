import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { Overlay } from "../src/ma/MagicalAthlete.tsx";
import { Die } from "../src/ma/Die.tsx";
import { PLAYER_COLORS } from "../src/ma/Track.tsx";
import { testRace } from "../../../packages/magical-athlete/src/engine.ts";
import { viewForMA } from "../../../packages/magical-athlete/src/privacy.ts";
it("all eight player dice match their player colors, including seats seven and eight", () => {
  const view = viewForMA(
    testRace({ racers: ["banana", "alchemist"], skipSetup: true }),
    "p1",
  );
  view.seats = Array.from({ length: 8 }, (_, i) => "p" + (i + 1));
  for (let i = 0; i < 8; i++) {
    const html = renderToStaticMarkup(
      <Overlay
        show={{
          kind: "roll",
          player: view.seats[i],
          racer: "banana",
          value: 3,
          rolling: false,
        }}
        view={view}
        name={(id) => id}
        colorOf={() => PLAYER_COLORS[i]}
        me="p1"
        onSkip={() => {}}
      />,
    );
    expect(html, `seat ${i + 1}`).toContain(`fill="${PLAYER_COLORS[i]}"`);
  }
});

it("the cube shows the server's number in front from the first frame, so nothing is swapped when it lands", () => {
  // 每一面相对立方体的朝向，和 table.css 的 .f1–.f6 一致
  const at: Record<number, [number, number]> = { 1: [0, 0], 2: [0, 90], 3: [90, 0], 4: [-90, 0], 5: [0, -90], 6: [0, 180] };
  const css = readFileSync("apps/web/src/ma/table.css", "utf8");
  for (let value = 1; value <= 6; value++) {
    const pose = (rolling: boolean) => /rotateX\((-?\d+)deg\) rotateY\((-?\d+)deg\)/.exec(renderToStaticMarkup(<Die seat={1} value={value} rolling={rolling} />))!.slice(1).map(Number);
    const [fx, fy] = at[value];
    expect(css).toContain(`.f${value} { --f: ${fx ? `rotateX(${fx}deg)` : `rotateY(${fy}deg)`}; }`);
    expect(pose(true)).toEqual(pose(false));
    expect((pose(false)[0] + fx) % 360).toBe(0);
    expect((pose(false)[1] + fy) % 360).toBe(0);
  }
});
