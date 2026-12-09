declare const __APP_VERSION__: string;
import { TapButton } from "./TapButton.tsx";
import { setUiSound, setMusicEnabled } from "./game-sound.ts";
import { getHapticEnabled, setHapticEnabled } from "./feel/haptic.ts";
import React, { createContext, useContext, useEffect, useState } from "react";
type Settings = {
  animations: boolean;
  art: boolean;
  sound: boolean;
  vibration: boolean;
  tilt: boolean;
  music: boolean;
};
const Context = createContext({
  animations: true,
  art: true,
  sound: true,
  vibration: true,
  tilt: true,
  music: true,
  effectiveAnimations: true,
  set: (_k: keyof Settings, _v: boolean) => {},
});
export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<Settings>(() => {
    try {
      return {
        animations: true,
        art: true,
        sound: true,
        vibration: getHapticEnabled(),
        tilt: true,
        music: true,
        ...JSON.parse(localStorage.getItem("dbd-visual-settings") ?? "{}"),
      };
    } catch {
      return { animations: true, art: true, sound: true, vibration: true, tilt: true, music: true };
    }
  });
  const [reduced, setReduced] = useState(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    const m = matchMedia("(prefers-reduced-motion: reduce)"),
      f = () => setReduced(m.matches);
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  const effectiveAnimations = settings.animations && !reduced;
  useEffect(() => {
    document.documentElement.dataset.motion = effectiveAnimations
      ? "on"
      : "off";
    setUiSound(settings.sound);
    setMusicEnabled(settings.music);
    setHapticEnabled(settings.vibration);
    document.documentElement.dataset.tilt = settings.tilt ? "on" : "off";
    try {
      localStorage.setItem("dbd-visual-settings", JSON.stringify(settings));
    } catch {
      /* Settings remain usable when browser storage is unavailable. */
    }
  }, [settings, effectiveAnimations]);
  return (
    <Context
      value={{
        ...settings,
        effectiveAnimations,
        set: (k, v) => setSettings((s) => ({ ...s, [k]: v })),
      }}
    >
      {children}
    </Context>
  );
}
export const useSettings = () => useContext(Context);
export function SettingsButton() {
  const s = useSettings(),
    [open, setOpen] = useState(false);
  return (
    <>
      <TapButton data-testid="settings" onClick={() => setOpen(true)}>
        设置
      </TapButton>
      {open && (
        <div
          className="settings-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="界面设置"
        >
          <section>
            <h2>界面设置</h2>
            <label>
              <input
                data-testid="animations-setting"
                type="checkbox"
                checked={s.animations}
                onChange={(e) => s.set("animations", e.target.checked)}
              />
              启用动画
            </label>
            <label>
              <input
                data-testid="art-setting"
                type="checkbox"
                checked={s.art}
                onChange={(e) => s.set("art", e.target.checked)}
              />
              使用原创美术
            </label>
            <label>
              <input
                type="checkbox"
                checked={s.sound}
                onChange={(e) => s.set("sound", e.target.checked)}
              />
              游戏音效
            </label>
            <label>
              <input
                type="checkbox"
                data-testid="music-setting"
                checked={s.music}
                onChange={(e) => s.set("music", e.target.checked)}
              />
              背景音乐
            </label>
            <label>
              <input
                type="checkbox"
                checked={s.vibration}
                onChange={(e) => s.set("vibration", e.target.checked)}
              />
              游戏震动
            </label>
            <label>
              <input
                type="checkbox"
                data-testid="tilt-setting"
                checked={s.tilt}
                onChange={(e) => s.set("tilt", e.target.checked)}
              />
              立体地图（2.5D 倾斜视角）
            </label>
            <p className="muted">
              设置保存在本设备。关闭动画仍显示静态结果，系统减少动态效果设置优先。
            </p>
            <a href="/?view=props" target="_blank" rel="noreferrer">
              查看道具状态一览 ↗
            </a>
            <TapButton
              onClick={() => setOpen(false)}
              data-testid="close-settings"
            >
              完成
            </TapButton>
            <small className="app-version">版本 {__APP_VERSION__}</small>
          </section>
        </div>
      )}
    </>
  );
}
