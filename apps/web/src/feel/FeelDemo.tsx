import React, { useEffect, useRef, useState } from "react";
import {
  haptic,
  useHapticSetting,
  toast,
  rejectFeedback,
  useTurnAlert,
  RollingNumber,
  PhaseTransition,
  staggerStyle,
  WaitingBanner,
  useSubmitLock,
} from "./index.ts";
import "./feel-demo.css";

const DEMO_PHASES = [
  { key: "pick", verb: "挑选一张手牌准备打出", detail: "阶段一：暗选卡牌（旧内容 150ms 淡出，新内容 250ms 淡入上移 8px）" },
  { key: "reveal", verb: "查看大家亮出的卡牌", detail: "阶段二：同步揭晓（只动 transform 与 opacity，动画期间按钮立即可点）" },
  { key: "score", verb: "核对本轮得分并继续", detail: "阶段三：回合结算（分数平滑滚动，名次依次出场）" },
];

const DEMO_CARDS = ["黑桃 A · 先手", "红桃 7 · 幸运", "方块 K · 压制", "梅花 9 · 过牌", "王牌 · 反转"];

export function FeelDemo() {
  useEffect(() => {
    document.title = "全站交互质感演示 · 再来一局";
  }, []);

  // 2. 震动开关
  const [hapticOn, setHapticOn] = useHapticSetting();

  // 3. 轻提示与拒绝抖动
  const rejectRef = useRef<HTMLButtonElement>(null);

  // 4. 轮到你提醒
  const [myTurn, setMyTurn] = useState(false);
  const bannerRef = useRef<HTMLDivElement>(null);
  const { turnFlash } = useTurnAlert(myTurn, { bannerRef });

  // 5. 数字滚动
  const [score, setScore] = useState(120);

  // 6. 阶段切换
  const [phaseIdx, setPhaseIdx] = useState(0);
  const phase = DEMO_PHASES[phaseIdx];

  // 7. 列表依次出场
  const [listSeed, setListSeed] = useState(1);

  // 9. 等待状态
  const [doneMask, setDoneMask] = useState([true, true, false, false, false]);
  const waitPlayers = [
    { id: "1", name: "阿明", done: doneMask[0] },
    { id: "2", name: "小红", done: doneMask[1] },
    { id: "3", name: "小明", done: doneMask[2] },
    { id: "4", name: "豆包", done: doneMask[3] },
    { id: "5", name: "可可", done: doneMask[4] },
  ];

  // 提交中防连点 + 赢家庆祝
  const submit = useSubmitLock();
  const [winSeed, setWinSeed] = useState(1);

  return (
    <main className="feel-demo" data-testid="feel-demo">
      <header className="feel-demo-head">
        <a href="/">‹ 回大厅</a>
        <h1>全站交互与动效演示</h1>
      </header>

      {/* 1. 按压反馈 + 提交中防连点 + 呼吸描边 */}
      <section className="feel-demo-card">
        <h2>1. 按压反馈 · 提交中防连点 · 可点呼吸描边</h2>
        <p>按下 100ms 缩放 0.96 或下沉 3px，禁用变灰，手机无点击蓝框；可点主操作带 1.1s 缓慢呼吸。</p>
        <div className="feel-demo-row">
          <button
            type="button"
            className="feel-demo-btn primary tap-sink feel-can-act"
            data-testid="demo-tap-primary"
            disabled={submit.isBusy("demo")}
            onClick={() =>
              submit.run(
                "demo",
                () =>
                  new Promise<void>((resolve) =>
                    setTimeout(() => {
                      toast("提交成功", "success");
                      resolve();
                    }, 700),
                  ),
                { successHaptic: true },
              )
            }
          >
            {submit.isBusy("demo") ? "提交中…" : "下沉主按钮（防连点）"}
          </button>
          <button
            type="button"
            className="feel-demo-btn tap"
            data-testid="demo-tap-scale"
            onClick={() => haptic("tap")}
          >
            缩放按压 .tap
          </button>
          <button type="button" className="feel-demo-btn tap" disabled>
            禁用态（不呼吸）
          </button>
        </div>
      </section>

      {/* 2. 震动 */}
      <section className="feel-demo-card">
        <h2>2. 震动反馈与开关</h2>
        <p>内部调用 navigator.vibrate?.()，iPhone 不支持时静默跳过；开关持久化到 localStorage。</p>
        <div className="feel-demo-row" style={{ marginBottom: 10 }}>
          <label className="feel-demo-toggle">
            <input
              type="checkbox"
              data-testid="demo-haptic-toggle"
              checked={hapticOn}
              onChange={(e) => setHapticOn(e.target.checked)}
            />
            启用震动（当前：{hapticOn ? "开" : "关"}）
          </label>
        </div>
        <div className="feel-demo-row">
          <button type="button" className="feel-demo-btn tap" onClick={() => haptic("tap")}>tap</button>
          <button type="button" className="feel-demo-btn tap" onClick={() => haptic("success")}>success</button>
          <button type="button" className="feel-demo-btn tap" onClick={() => haptic("error")}>error</button>
          <button type="button" className="feel-demo-btn tap" onClick={() => haptic("turn")}>turn</button>
        </div>
      </section>

      {/* 3. 轻提示 + 拒绝抖动 */}
      <section className="feel-demo-card">
        <h2>3. 轻提示（最多 1 条）与操作被拒绝反馈</h2>
        <p>顶部滑下，2 秒自动消失；被拒绝时轻提示说明原因 + 左右抖 3 次共 300ms + haptic("error")。</p>
        <div className="feel-demo-row">
          <button
            type="button"
            className="feel-demo-btn tap"
            data-testid="demo-toast-info"
            onClick={() => toast("已复制到剪贴板", "info")}
          >
            普通提示
          </button>
          <button
            type="button"
            className="feel-demo-btn tap"
            onClick={() => toast("得分 +15！", "success")}
          >
            成功提示
          </button>
          <button
            ref={rejectRef}
            type="button"
            className="feel-demo-btn danger tap"
            data-testid="demo-reject"
            onClick={() => rejectFeedback("现在还没轮到你出牌", rejectRef.current)}
          >
            触发拒绝抖动
          </button>
        </div>
      </section>

      {/* 4. 轮到你提醒 */}
      <section className="feel-demo-card">
        <h2>4. 轮到你提醒</h2>
        <p>轮到自己时顶部阶段条闪一下（200ms 主色描边）+ 轻提示音 + 震动；切到后台标签页标题变「● 轮到你了」。</p>
        <div
          ref={bannerRef}
          className={`feel-demo-banner${myTurn ? " my-turn" : ""}${turnFlash ? " feel-turn-flash" : ""}`}
          data-testid="demo-turn-banner"
        >
          {myTurn ? "轮到你了 · 请选择一张牌打出" : "等待其他玩家行动…"}
        </div>
        <div className="feel-demo-row">
          <button
            type="button"
            className="feel-demo-btn primary tap-sink"
            data-testid="demo-turn-toggle"
            onClick={() => setMyTurn((v) => !v)}
          >
            {myTurn ? "结束我的回合" : "模拟轮到我"}
          </button>
        </div>
      </section>

      {/* 5. 数字滚动 */}
      <section className="feel-demo-card">
        <h2>5. 数字滚动（400–600ms · tabular-nums）</h2>
        <p>加分短暂变绿放大，扣分变红，数字等宽不抖动。</p>
        <div className="feel-demo-row">
          <span className="feel-demo-score" data-testid="demo-score">
            <RollingNumber value={score} suffix=" 分" />
          </span>
          <button
            type="button"
            className="feel-demo-btn primary tap-sink"
            data-testid="demo-score-up"
            onClick={() => {
              setScore((s) => s + 25);
              haptic("success");
            }}
          >
            +25 分
          </button>
          <button
            type="button"
            className="feel-demo-btn danger tap-sink"
            data-testid="demo-score-down"
            onClick={() => {
              setScore((s) => Math.max(0, s - 15));
              haptic("error");
            }}
          >
            −15 分
          </button>
        </div>
      </section>

      {/* 6. 阶段切换过渡 */}
      <section className="feel-demo-card">
        <h2>6. 阶段切换过渡</h2>
        <p>旧内容淡出 150ms，新内容淡入并上移 8px（250ms），只动 transform 和 opacity。</p>
        <div className="feel-demo-row">
          {DEMO_PHASES.map((p, idx) => (
            <button
              key={p.key}
              type="button"
              className={`feel-demo-btn tap${idx === phaseIdx ? " primary" : ""}`}
              data-testid={`demo-phase-${p.key}`}
              onClick={() => setPhaseIdx(idx)}
            >
              阶段 {idx + 1}
            </button>
          ))}
        </div>
        <PhaseTransition phaseKey={phase.key} mode="cross">
          <div className="feel-demo-phase-box">
            <strong>{phase.verb}</strong>
            <p style={{ margin: "6px 0 0" }}>{phase.detail}</p>
          </div>
        </PhaseTransition>
      </section>

      {/* 7. 列表依次出场 + 赢家一次庆祝 */}
      <section className="feel-demo-card">
        <h2>7. 列表依次出场（45ms 间隔）与赢家一次庆祝</h2>
        <p>使用 --i 变量错峰出场；赢家庆祝 ≤1.5 秒且只播一次。</p>
        <div className="feel-demo-row">
          <button
            type="button"
            className="feel-demo-btn tap"
            data-testid="demo-stagger-replay"
            onClick={() => {
              setListSeed((n) => n + 1);
              setWinSeed((n) => n + 1);
            }}
          >
            重播列表与赢家庆祝
          </button>
        </div>
        <div key={`win-${winSeed}`} className="feel-demo-winner feel-win-celebrate">
          <span>冠军 · 阿明</span>
          <span>215 分</span>
        </div>
        <ul key={`list-${listSeed}`} className="feel-demo-list feel-stagger">
          {DEMO_CARDS.map((card, i) => (
            <li key={card} style={staggerStyle(i)}>
              <span>{card}</span>
              <span style={{ color: "var(--mute)" }}>#{i + 1}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* 8. 减少动态 */}
      <section className="feel-demo-card">
        <h2>8. 减少动态（prefers-reduced-motion）</h2>
        <p>系统开启「减少动态效果」或应用关闭动画时，自动关闭位移、缩放、呼吸与抖动，仅保留颜色与透明度变化。</p>
      </section>

      {/* 9. 等待状态 */}
      <section className="feel-demo-card">
        <h2>9. 通用等待状态组件</h2>
        <p>显示未完成名单与进度，已完成玩家头像自动打勾。</p>
        <WaitingBanner players={waitPlayers} verb="提交" />
        <div className="feel-demo-row" style={{ marginTop: 10 }}>
          {waitPlayers.map((p, idx) => (
            <button
              key={p.id}
              type="button"
              className="feel-demo-btn tap"
              onClick={() =>
                setDoneMask((prev) => prev.map((v, i) => (i === idx ? !v : v)))
              }
            >
              {p.name}：{p.done ? "已交" : "未交"}
            </button>
          ))}
        </div>
      </section>
    </main>
  );
}
