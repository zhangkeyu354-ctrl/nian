import { useLayoutEffect } from "react";

/** 换到新画面时回到最上面。候场页、结算页和对局共用一个滚动位置，不清掉的话新画面会从半截开始。 */
export function useScrollTop(screen: unknown) {
  useLayoutEffect(() => {
    document.querySelector(".party-game-frame")?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  }, [screen]);
}
