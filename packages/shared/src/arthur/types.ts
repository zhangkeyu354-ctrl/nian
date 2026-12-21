/** Client-facing contract. Never send the engine state over Socket.IO. All seats zero-based. */
export type Side = "good" | "evil";
export type Mode = "avalon" | "quest";
export interface Proposal {
  mission: number;
  attempt: number;
  leader: number;
  team: number[];
  ballots: boolean[];
  approved: boolean;
}
export interface Mission {
  mission: number;
  team: number[];
  fails: number;
  success: boolean;
  required: number;
}
export interface ArthurQuestMeta {
  magic: number | null;
  veterans: number[];
  holders: number[];
  checked: number[];
  amuletHolder: number | null;
  amuletDue: boolean;
  actor: number | null;
  canSucceed: boolean;
  arrows?: (number | null)[][];
  canHunt?: boolean;
  canPassHunt?: boolean;
  huntRoles?: string[];
  adjustRole?: string;
}
export interface ArthurView {
  mode: Mode;
  phase: string;
  me: number;
  players: { name: string }[];
  leader: number;
  mission: number;
  attempt: number;
  size: number;
  failsRequired: number;
  team: number[];
  submitted: number[];
  votesHistory: Proposal[];
  missions: Mission[];
  private: {
    role: string;
    side: Side;
    knowledge: { seat: number; label: string }[];
    canFail: boolean;
  };
  winner: Side | null;
  reason: string;
  roles?: string[];
  /** Public only after a confirmed assassination, never the pending selection. */
  assassinationTarget?: number;
  eligible: number[];
  quest?: ArthurQuestMeta;
  lady?: { holder: number; used: number[] };
}
export type ArthurAction =
  | { type: "PROPOSE"; team: number[]; magic?: number }
  | { type: "VOTE"; approve: boolean }
  | { type: "MISSION"; fail: boolean }
  | { type: "NEXT" }
  | { type: "ASSASSINATE" | "INSPECT"; target: number }
  | { type: "HANDOFF"; leader: number; amulet?: number }
  | { type: "ACCUSE"; targets: number[] }
  | { type: "ADJUST"; from?: number; hand?: number; to?: number }
  | { type: "HUNT"; guesses?: { seat: number; role: string }[] };
