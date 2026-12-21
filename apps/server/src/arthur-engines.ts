import {
  createClassicGame,
  applyClassicAction,
  viewClassic,
  type ClassicState,
} from "../../../packages/shared/src/arthur/classic.ts";
import {
  createQuest,
  applyQuest,
  viewQuest,
  type QuestState,
} from "../../../packages/shared/src/arthur/quest.ts";
import type { ArthurRules } from "./arthur-rooms.ts";
export const avalonRules: ArthurRules<ClassicState> = {
  mode: "avalon",
  min: 5,
  create: createClassicGame,
  apply: applyClassicAction,
  view: viewClassic,
};
export const questRules: ArthurRules<QuestState> = {
  mode: "quest",
  min: 4,
  create: (names, opts, rand) =>
    createQuest(
      names,
      {
        preset: opts.hunter ? "hunter" : "standard",
        fourBoard: opts.alternateFour ? "B" : "A",
      },
      rand,
    ),
  apply: applyQuest,
  view: viewQuest,
};
