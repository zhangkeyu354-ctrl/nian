export const CS_EVENTS = {
  create: "cs:create",
  claim: "cs:claim",
  join: "cs:join",
  lobby: "cs:lobby",
  command: "cs:command",
  chat: "cs:chat",
  update: "cs:update",
  nightAssist: "cs:night-assist",
} as const;

export const CS_NIGHT_MESSAGE_LIMIT = 100;
export type CSNightRole = "killer" | "accomplice";
export type CSNightCard = "clue" | "means";
export type CSNightPick = Partial<Record<CSNightCard, string>>;
export type CSNightAction = { type: "pick"; kind: CSNightCard; card: string } | { type: "message"; text: string };
export type CSNightMessage = { id: number; role: CSNightRole; text: string };
export type CSNightAssist = {
  deadline: number;
  serverNow: number;
  selected: CSNightPick;
  recommended: CSNightPick;
  messages: CSNightMessage[];
};
