import "./feel.css";

export {
  haptic,
  getHapticEnabled,
  setHapticEnabled,
  useHapticSetting,
  type HapticKind,
} from "./haptic.ts";
export {
  toast,
  dismissToast,
  shakeElement,
  rejectFeedback,
  useRoomErrorToast,
  FeelToastHost,
  type ToastKind,
} from "./toast.tsx";
export {
  triggerTurnAlert,
  flashTurnBanner,
  useTurnAlert,
} from "./turn.ts";
export { RollingNumber, type RollingNumberProps } from "./RollingNumber.tsx";
export {
  PhaseTransition,
  staggerStyle,
  type PhaseTransitionProps,
} from "./PhaseTransition.tsx";
export {
  WaitingBanner,
  type WaitingBannerProps,
  type WaitingPlayer,
} from "./WaitingBanner.tsx";
export { useSubmitLock } from "./useSubmitLock.ts";
