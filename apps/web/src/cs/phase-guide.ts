import type { View } from "./CrimeScene.tsx";

export function phaseGuide(view: View): [string, string] {
  const { phase, board, myRole } = view;
  const expert = myRole === "forensic";
  if (phase === "setup") return [
    expert ? "准备案卷" : "等待鉴证专家选择案发地点", "从四块地点板中选择一块（还需选择 1 块）。",
  ];
  if (phase.startsWith("night")) return [
    expert ? "凶手选牌中" : myRole === "killer" && !view.answer ? "选择作案证据" : "等待调查开始",
    "等待夜晚结束，调查会自动开始。",
  ];
  if (phase.endsWith("_search") && board) {
    if (!expert) return ["等待鉴证专家放置线索", ""];
    if (board.round > 1 && !board.replaced) return [
      `第 ${board.round} 轮 · 替换场景板`,
      view.pendingDraw ? "选一块橙色场景板换掉，再给新板放标记（还需替换 1 块）。" : "抽 1 块新板，换掉 1 块橙色场景板，再给新板放标记。",
    ];
    const remaining = board.tiles.filter((tile) => board.markers[tile] === undefined).length;
    return [
      board.round === 1 && remaining === board.tiles.length ? "第一轮 · 放置死因、地点与场景标记" : `第 ${board.round} 轮 · 放置线索`,
      remaining ? `每张板只能选择一个选项，还需放置 ${remaining} 个标记。` : "标记已齐，点「开始简报」（还需 1 步）。",
    ];
  }
  if (phase.endsWith("_brief") && board) {
    const count = view.players.length;
    const remaining = (view.forensicSeat - board.speaker + count) % count;
    return [`第 ${board.round} 轮 · 玩家简报`, `听完当前发言后点「下一位」，含当前还剩 ${remaining} 位。`];
  }
  if (phase === "event") {
    const tasks: Record<string, string> = {
      "event-01": "等待目击者秘密指定 1 块橙色场景板。",
      "event-02": "从抽出的板中选 1 块线索板，再选 1 块场上的板进行替换。",
      "event-04": "选 1 个已有标记，将它移到同一块板的另一个选项。",
      "event-05": "等待玩家依次各翻面 1 张自己的线索牌。",
      "event-06": "再选 2 块橙色板替换，然后按提示完成本轮。",
    };
    return ["处理特殊事件", tasks[view.event?.id ?? ""] ?? "查看事件牌上的操作提示。"];
  }
  if (phase === "event_bonus") return ["额外破案机会", "等待获得额外机会的玩家指认或放弃。"];
  if (phase === "witness_hunt") return ["目击者反杀", "等待凶手方提交指认或倒计时结束。"];
  return ["结案", "查看答案和逐轮提示。"];
}
