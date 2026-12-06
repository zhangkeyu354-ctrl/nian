import React, { useEffect, useRef, useState } from "react";

export function staggerStyle(index: number): React.CSSProperties {
  return { "--i": index } as React.CSSProperties;
}

export interface PhaseTransitionProps {
  phaseKey: string | number;
  className?: string;
  children: React.ReactNode;
  /**
   * smooth（默认）：旧内容不阻塞新内容，立即切到新阶段并以 250ms 淡入上移 8px 登场；
   * cross：演示/纯展示场景，旧内容淡出 150ms 后新内容淡入上移 8px 250ms。
   * 注意：默认 smooth 保证任何动画期间按钮都立即可点。
   */
  mode?: "smooth" | "cross";
}

/** 阶段切换过渡：只动 transform 和 opacity，不挡操作。 */
export function PhaseTransition({
  phaseKey,
  className = "",
  children,
  mode = "smooth",
}: PhaseTransitionProps) {
  const [shownKey, setShownKey] = useState(phaseKey);
  const [shownChildren, setShownChildren] = useState(children);
  const [stage, setStage] = useState<"in" | "out">("in");
  const latestChildren = useRef(children);
  latestChildren.current = children;

  useEffect(() => {
    if (phaseKey === shownKey) {
      setShownChildren(children);
      return;
    }
    if (mode === "smooth") {
      setShownKey(phaseKey);
      setShownChildren(children);
      setStage("in");
      return;
    }
    setStage("out");
    const timer = setTimeout(() => {
      setShownKey(phaseKey);
      setShownChildren(latestChildren.current);
      setStage("in");
    }, 150);
    return () => clearTimeout(timer);
  }, [phaseKey, shownKey, children, mode]);

  const cls = stage === "out" ? "feel-phase-out" : "feel-phase-in";
  return (
    <div key={shownKey} className={`${cls}${className ? ` ${className}` : ""}`}>
      {mode === "smooth" ? children : shownChildren}
    </div>
  );
}
