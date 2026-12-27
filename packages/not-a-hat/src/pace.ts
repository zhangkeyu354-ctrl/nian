export const pace = {
  memo: 0,
  show: 1900,
  bind: 60000,
  named: 1900,
  choose: 60000,
  write: 60000,
  offer: 30000,
  pause: 650,
  reveal: 2330,
  judge: 20000,
  appeal: 20000,
  vote: 20000,
  accept: 600,
  penalty: 1300,
  round: 2500,
  end: 0,
} as const;
export type Phase = keyof typeof pace;
export const offline = 45000;
