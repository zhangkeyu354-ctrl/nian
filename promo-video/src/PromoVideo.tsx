import React from "react";
import {
  AbsoluteFill,
  Easing,
  Img,
  OffthreadVideo,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

export const FPS = 30;
export const TOTAL_FRAMES = 1500; // 50.0 秒 @ 30fps

// 阶段三替换为用户提供的商用音乐（例如 staticFile("audio/bgm.mp3")）
// export const MUSIC_SRC: string | null = null;

const FONT_TITLE = '"ZailaiTitle", "Microsoft YaHei", "PingFang SC", sans-serif';
const FONT_BODY = '"Microsoft YaHei", "PingFang SC", "Noto Sans SC", "Hiragino Sans GB", sans-serif';

const FontLoader: React.FC = () => (
  <style>{`
    @font-face {
      font-family: "ZailaiTitle";
      src: url("${staticFile("brand/title.woff2")}") format("woff2");
      font-weight: 400 900;
      font-display: block;
    }
    * { box-sizing: border-box; }
  `}</style>
);

/** 深棕暖木纹背景（与大厅风格统一，不用纯黑、无颗粒噪点） */
const WoodBackground: React.FC<{ warmShift?: number }> = ({ warmShift = 0 }) => {
  const frame = useCurrentFrame();
  const drift = Math.sin(frame / 45) * 18;
  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(110% 70% at ${50 + warmShift}% ${24 + drift * 0.15}%, #3d2a1c 0%, #261911 52%, #19100b 100%)`,
        overflow: "hidden",
      }}
    >
      {/* 细腻木纹层次 */}
      <div
        style={{
          position: "absolute",
          inset: -60,
          opacity: 0.16,
          backgroundImage:
            "repeating-linear-gradient(96deg, rgba(236,192,120,0.08) 0px, rgba(236,192,120,0.08) 2px, transparent 2px, transparent 28px, rgba(0,0,0,0.22) 28px, rgba(0,0,0,0.22) 32px)",
          transform: `translateY(${drift * 0.5}px)`,
        }}
      />
      {/* 顶部柔暖台灯光晕 */}
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: -180,
          width: 1100,
          height: 680,
          transform: "translateX(-50%)",
          background: "radial-gradient(ellipse at center, rgba(244,193,104,0.18) 0%, rgba(244,193,104,0) 70%)",
          pointerEvents: "none",
        }}
      />
    </AbsoluteFill>
  );
};

/** 0–3s 开场 */
const OpeningScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const logoPop = spring({ frame, fps, config: { damping: 12, stiffness: 120 } });
  const titlePop = spring({ frame: Math.max(0, frame - 8), fps, config: { damping: 14, stiffness: 110 } });
  const subOpacity = interpolate(frame, [24, 42], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const subY = interpolate(frame, [24, 42], [28, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const exitOpacity = interpolate(frame, [78, 90], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: exitOpacity }}>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 36,
          transform: `translateY(${interpolate(frame, [0, 90], [10, -14])}px)`,
        }}
      >
        <div
          style={{
            width: 220,
            height: 220,
            borderRadius: 52,
            background: "linear-gradient(145deg, #3c2a1d, #241810)",
            border: "2px solid rgba(244, 198, 120, 0.35)",
            boxShadow: "0 28px 70px rgba(0,0,0,0.55)",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            transform: `scale(${logoPop})`,
          }}
        >
          <Img src={staticFile("brand/logo.svg")} style={{ width: 148, height: 148 }} />
        </div>

        <h1
          style={{
            margin: 0,
            fontFamily: FONT_TITLE,
            fontSize: 128,
            fontWeight: 700,
            letterSpacing: "0.08em",
            color: "#f7e7c8",
            textShadow: "0 10px 30px rgba(0,0,0,0.45)",
            transform: `scale(${0.86 + titlePop * 0.14})`,
            opacity: titlePop,
          }}
        >
          再来一局
        </h1>

        <div
          style={{
            width: 140,
            height: 4,
            borderRadius: 2,
            background: "linear-gradient(90deg, transparent, #e8b55d, transparent)",
            opacity: subOpacity,
          }}
        />

        <p
          style={{
            margin: 0,
            fontFamily: FONT_BODY,
            fontSize: 52,
            fontWeight: 700,
            letterSpacing: "0.06em",
            color: "#e8c488",
            opacity: subOpacity,
            transform: `translateY(${subY}px)`,
          }}
        >
          和朋友，再来一局。
        </p>
      </div>
    </AbsoluteFill>
  );
};

/** 3–10s 大滑屏（39 款桌游整页长截图 ease-in-out + 3D 透视 + 轻微动态模糊 + 39 款桌游冲屏） */
const HallScrollScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const duration = 210; // 7s

  // 先慢后快再慢滑过整张长截图（0..162 帧完成滑动，162..210 帧定格并冲出「39 款桌游」）
  const scrollProgress = interpolate(frame, [6, 162], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });

  // 估算长图在 900px 宽时的滚动距离（39 张卡带约 20 行，高约 5000px）
  const translateY = interpolate(scrollProgress, [0, 1], [0, -3550]);

  // 速度越快，轻微动态模糊越明显（中段最快时约 3.2px，首尾为 0）
  const velocity = Math.sin(scrollProgress * Math.PI);
  const blurPx = velocity * 3.2;

  const badgeFrame = Math.max(0, frame - 146);
  const badgeSpring = spring({ frame: badgeFrame, fps, config: { damping: 11, stiffness: 150 } });
  const badgeOpacity = interpolate(frame, [144, 158], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const dimBg = interpolate(frame, [144, 164], [0, 0.76], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const enterOpacity = interpolate(frame, [0, 10], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const exitX = interpolate(frame, [198, duration], [0, -1080], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.in(Easing.cubic),
  });

  return (
    <AbsoluteFill style={{ opacity: enterOpacity, transform: `translateX(${exitX}px)` }}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          justifyContent: "center",
          alignItems: "flex-start",
          paddingTop: 70,
          perspective: 1400,
        }}
      >
        <div
          style={{
            width: 880,
            height: 1760,
            borderRadius: 52,
            overflow: "hidden",
            background: "#1c1510",
            border: "8px solid #3c2b1e",
            boxShadow: "0 40px 90px rgba(0,0,0,0.65)",
            transform: `rotateX(8deg) scale(${0.96 + velocity * 0.03})`,
            transformOrigin: "center 40%",
          }}
        >
          <Img
            src={staticFile("recordings/00-hall-full.png")}
            style={{
              width: "100%",
              height: "auto",
              display: "block",
              transform: `translateY(${translateY}px)`,
              filter: blurPx > 0.15 ? `blur(${blurPx.toFixed(2)}px)` : undefined,
            }}
          />
        </div>
      </div>

      {/* 滑到底时「39 款桌游」又大又醒目地冲到屏幕中央 */}
      <AbsoluteFill
        style={{
          backgroundColor: `rgba(14, 9, 6, ${dimBg})`,
          justifyContent: "center",
          alignItems: "center",
          opacity: badgeOpacity,
        }}
      >
        <div
          style={{
            padding: "58px 88px",
            borderRadius: 44,
            background: "linear-gradient(155deg, rgba(64, 41, 24, 0.98), rgba(28, 18, 11, 0.98))",
            border: "3px solid #f3c46b",
            boxShadow: "0 36px 100px rgba(0,0,0,0.85)",
            transform: `scale(${0.6 + badgeSpring * 0.4})`,
            textAlign: "center",
            minWidth: 780,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "baseline",
              justifyContent: "center",
              gap: 18,
              lineHeight: 1,
            }}
          >
            <span
              style={{
                fontFamily: FONT_TITLE,
                fontSize: 256,
                fontWeight: 900,
                color: "#ffd578",
                textShadow: "0 14px 36px rgba(0,0,0,0.65)",
              }}
            >
              39
            </span>
            <span
              style={{
                fontFamily: FONT_TITLE,
                fontSize: 118,
                fontWeight: 700,
                color: "#fff5e0",
                letterSpacing: "0.06em",
                textShadow: "0 10px 28px rgba(0,0,0,0.6)",
              }}
            >
              款桌游
            </span>
          </div>
          <div
            style={{
              marginTop: 26,
              fontFamily: FONT_BODY,
              fontSize: 52,
              fontWeight: 800,
              color: "#f5cb78",
              letterSpacing: "0.08em",
            }}
          >
            打开浏览器就能玩
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

interface GameClipSpec {
  id: string;
  name: string;
  tagline: string;
  file: string;
  durationFrames: number;
  startSec: number;
  /** 高潮推镜开始与峰值（相对本片段帧数） */
  zoomStartFrame: number;
  zoomScale: number;
  /** 推镜焦点（百分比） */
  focusX: number;
  focusY: number;
  /** 1=原始录屏已满屏；3=Playwright 录屏在左上角 1/3×1/3，需 300% 铺满 */
  fillScale: 1 | 3;
  playbackRate?: number;
  transition: "slide" | "flip";
}

const GAME_CLIPS: GameClipSpec[] = [
  {
    id: "01-lt",
    name: "骗子酒馆",
    tagline: "一句假话，全桌飙戏",
    file: "recordings/01-lt.webm",
    durationFrames: 150, // 5.0s
    startSec: 5.5,
    zoomStartFrame: 68,
    zoomScale: 1.44,
    focusX: 50,
    focusY: 48,
    fillScale: 3,
    transition: "slide",
  },
  {
    id: "02-dbd",
    name: "黎明杀机",
    tagline: "一人追猎，四人逃生",
    file: "recordings/02-dbd.webm",
    durationFrames: 150, // 5.0s
    startSec: 13.4,
    zoomStartFrame: 78,
    zoomScale: 1.38,
    focusX: 50,
    focusY: 42,
    fillScale: 3,
    transition: "flip",
  },
  {
    id: "03-ma",
    name: "魔法运动员",
    tagline: "神仙打架，胡闹冲线",
    file: "recordings/03-ma.webm",
    durationFrames: 150, // 5.0s
    startSec: 75.5,
    zoomStartFrame: 65,
    zoomScale: 1.38,
    focusX: 50,
    focusY: 36,
    fillScale: 3,
    transition: "slide",
  },
  {
    id: "04-wm",
    name: "文字麻将",
    tagline: "凑词造句，全桌判胡",
    file: "recordings/04-wm.webm",
    durationFrames: 150, // 5.0s
    startSec: 8.4,
    zoomStartFrame: 78,
    zoomScale: 1.34,
    focusX: 50,
    focusY: 38,
    fillScale: 3,
    transition: "flip",
  },
  {
    id: "05-dc",
    name: "截码战",
    tagline: "暗语传情，隔墙偷听",
    file: "recordings/05-dc.webm",
    durationFrames: 105, // 3.5s
    startSec: 2.3,
    zoomStartFrame: 52,
    zoomScale: 1.4,
    focusX: 50,
    focusY: 52,
    fillScale: 3,
    transition: "slide",
  },
  {
    id: "06-un",
    name: "UNO",
    tagline: "反手叠加四，剩一张喊 UNO",
    file: "recordings/06-un.webm",
    durationFrames: 99, // 3.3s
    startSec: 2.4,
    zoomStartFrame: 48,
    zoomScale: 1.5,
    focusX: 50,
    focusY: 47,
    fillScale: 3,
    transition: "flip",
  },
  {
    id: "07-cb",
    name: "卡波",
    tagline: "暗牌盲换，凭记忆喊停",
    file: "recordings/07-cb.webm",
    durationFrames: 96, // 3.2s
    startSec: 10.2,
    zoomStartFrame: 46,
    zoomScale: 1.38,
    focusX: 50,
    focusY: 58,
    fillScale: 3,
    transition: "slide",
  },
];

/** 精致手机外框 + 推镜/缓移 + 左上角大字游戏名与卖点 */
const GameClipScene: React.FC<{ clip: GameClipSpec; index: number }> = ({ clip, index }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const d = clip.durationFrames;

  // 入场/退场转场（不超过 0.35s = 10 帧）
  const inProg = interpolate(frame, [0, 10], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const outProg = interpolate(frame, [d - 10, d], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.in(Easing.cubic),
  });

  const sceneTransform =
    clip.transition === "flip"
      ? `perspective(1400px) rotateY(${(1 - inProg) * 52 - outProg * 52}deg) scale(${0.92 + inProg * 0.08 - outProg * 0.08})`
      : `translateX(${(1 - inProg) * 1080 - outProg * 1080}px)`;
  const sceneOpacity = interpolate(frame, [0, 6, d - 6, d], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // 外框轻微浮动 + 缓慢平移
  const floatY = Math.sin((frame + index * 19) / 18) * 10;
  const panX = interpolate(frame, [0, d], [-8, 8]);

  // 关键瞬间推镜（1.38–1.50x）
  const zoomP = interpolate(frame, [clip.zoomStartFrame, clip.zoomStartFrame + 20], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });
  const mediaScale = 1 + zoomP * (clip.zoomScale - 1);

  const captionPop = spring({ frame: Math.max(0, frame - 4), fps, config: { damping: 15, stiffness: 140 } });

  return (
    <AbsoluteFill style={{ opacity: sceneOpacity, transform: sceneTransform }}>
      {/* 左上角游戏名（大字）+ 一句话卖点（小字 >= 44px） */}
      <div
        style={{
          position: "absolute",
          top: 86,
          left: 64,
          right: 64,
          zIndex: 10,
          transform: `translateY(${(1 - captionPop) * 24}px)`,
          opacity: captionPop,
        }}
      >
        <div
          style={{
            display: "inline-flex",
            flexDirection: "column",
            gap: 10,
            padding: "22px 34px",
            borderRadius: 26,
            background: "linear-gradient(135deg, rgba(44, 30, 20, 0.88), rgba(26, 17, 11, 0.84))",
            border: "1.5px solid rgba(235, 189, 112, 0.35)",
            boxShadow: "0 16px 40px rgba(0,0,0,0.45)",
          }}
        >
          <div
            style={{
              fontFamily: FONT_TITLE,
              fontSize: 68,
              fontWeight: 700,
              color: "#f9e7c3",
              lineHeight: 1.1,
              letterSpacing: "0.04em",
            }}
          >
            {clip.name}
          </div>
          <div
            style={{
              fontFamily: FONT_BODY,
              fontSize: 44,
              fontWeight: 700,
              color: "#e6be78",
              lineHeight: 1.25,
            }}
          >
            {clip.tagline}
          </div>
        </div>
      </div>

      {/* 精致浮动手机外框 */}
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: 345,
          transform: `translateX(calc(-50% + ${panX}px)) translateY(${floatY}px)`,
        }}
      >
        <div
          style={{
            width: 720,
            height: 1500,
            padding: 18,
            borderRadius: 68,
            background: "linear-gradient(160deg, #4b382a 0%, #2a1e16 45%, #1c130d 100%)",
            border: "2px solid rgba(242, 204, 140, 0.32)",
            boxShadow: "0 44px 100px rgba(0,0,0,0.68), 0 12px 28px rgba(0,0,0,0.45)",
            position: "relative",
          }}
        >
          {/* 听筒灵动岛装饰 */}
          <div
            style={{
              position: "absolute",
              top: 28,
              left: "50%",
              transform: "translateX(-50%)",
              width: 126,
              height: 22,
              borderRadius: 12,
              background: "#120c08",
              zIndex: 5,
            }}
          />
          <div
            style={{
              width: "100%",
              height: "100%",
              borderRadius: 52,
              overflow: "hidden",
              background: "#120d0a",
              position: "relative",
            }}
          >
            <div
              style={{
                width: "100%",
                height: "100%",
                position: "relative",
                transform: `scale(${mediaScale})`,
                transformOrigin: `${clip.focusX}% ${clip.focusY}%`,
              }}
            >
              {/* Playwright 在 390×844 @3x 下录制 1170×2532 webm 时，有效画面位于左上角 1/3×1/3，用 300%×300% 精准铺满手机屏 */}
              <OffthreadVideo
                src={staticFile(clip.file)}
                startFrom={Math.round(clip.startSec * FPS)}
                playbackRate={clip.playbackRate ?? 1}
                muted
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  width: `${clip.fillScale * 100}%`,
                  height: `${clip.fillScale * 100}%`,
                  maxWidth: "none",
                  objectFit: "fill",
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

/** 40–46s 派对房 */
const PartyScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const d = 180; // 6.0s

  const inOpacity = interpolate(frame, [0, 12, d - 12, d], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const floatY = Math.sin(frame / 20) * 9;
  const zoomP = interpolate(frame, [70, 120], [1, 1.18], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });
  const textPop = spring({ frame: Math.max(0, frame - 8), fps, config: { damping: 14, stiffness: 120 } });

  return (
    <AbsoluteFill style={{ opacity: inOpacity }}>
      {/* 顶部标题卡 */}
      <div
        style={{
          position: "absolute",
          top: 82,
          left: 56,
          right: 56,
          textAlign: "center",
          zIndex: 10,
          transform: `translateY(${(1 - textPop) * 24}px)`,
          opacity: textPop,
        }}
      >
        <div
          style={{
            display: "inline-block",
            padding: "24px 36px",
            borderRadius: 28,
            background: "linear-gradient(135deg, rgba(48, 32, 21, 0.92), rgba(28, 18, 12, 0.9))",
            border: "1.5px solid rgba(238, 190, 108, 0.4)",
            boxShadow: "0 18px 46px rgba(0,0,0,0.48)",
          }}
        >
          <div style={{ fontFamily: FONT_TITLE, fontSize: 60, color: "#f9e7c3", marginBottom: 10 }}>
            语音派对房
          </div>
          <div style={{ fontFamily: FONT_BODY, fontSize: 44, fontWeight: 700, color: "#e8be76", lineHeight: 1.3 }}>
            开一个房间，语音不断，一局接一局。
          </div>
        </div>
      </div>

      {/* 手机外框中的派对房真实录屏 */}
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: 365,
          transform: `translateX(-50%) translateY(${floatY}px)`,
        }}
      >
        <div
          style={{
            width: 720,
            height: 1480,
            padding: 18,
            borderRadius: 68,
            background: "linear-gradient(160deg, #4b382a 0%, #2a1e16 45%, #1c130d 100%)",
            border: "2px solid rgba(242, 204, 140, 0.35)",
            boxShadow: "0 44px 100px rgba(0,0,0,0.68)",
          }}
        >
          <div style={{ width: "100%", height: "100%", borderRadius: 52, overflow: "hidden", background: "#120d0a", position: "relative" }}>
            <div
              style={{
                width: "100%",
                height: "100%",
                position: "relative",
                transform: `scale(${zoomP})`,
                transformOrigin: "50% 24%",
              }}
            >
              <OffthreadVideo
                src={staticFile("recordings/08-party.webm")}
                startFrom={Math.round(6.2 * FPS)}
                muted
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  width: "300%",
                  height: "300%",
                  maxWidth: "none",
                  objectFit: "fill",
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

/** 46–50s 结尾 */
const EndingScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const pop = spring({ frame, fps, config: { damping: 13, stiffness: 120 } });
  const fade = interpolate(frame, [0, 14], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: fade }}>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 34,
          padding: "0 60px",
          textAlign: "center",
          transform: `scale(${0.92 + pop * 0.08})`,
        }}
      >
        <div
          style={{
            width: 196,
            height: 196,
            borderRadius: 46,
            background: "linear-gradient(145deg, #3c2a1d, #241810)",
            border: "2px solid rgba(244, 198, 120, 0.4)",
            boxShadow: "0 24px 64px rgba(0,0,0,0.55)",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
          }}
        >
          <Img src={staticFile("brand/logo.svg")} style={{ width: 130, height: 130 }} />
        </div>

        <h2
          style={{
            margin: 0,
            fontFamily: FONT_TITLE,
            fontSize: 112,
            color: "#f7e7c8",
            letterSpacing: "0.08em",
          }}
        >
          再来一局
        </h2>

        <div
          style={{
            padding: "20px 40px",
            borderRadius: 22,
            background: "rgba(244, 198, 120, 0.14)",
            border: "1.5px solid rgba(244, 198, 120, 0.42)",
            fontFamily: FONT_BODY,
            fontSize: 44,
            fontWeight: 700,
            color: "#f3d49b",
          }}
        >
          dbd-boardgame-8qky.onrender.com
        </div>

        <div
          style={{
            fontFamily: FONT_BODY,
            fontSize: 54,
            fontWeight: 700,
            color: "#f8e4bc",
            marginTop: 8,
          }}
        >
          微信搜群：再来一局
        </div>

        <div
          style={{
            fontFamily: FONT_BODY,
            fontSize: 44,
            fontWeight: 700,
            color: "#d4b078",
          }}
        >
          打开浏览器就能玩，不用下载。
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const PromoVideo: React.FC = () => {
  let cursor = 300; // 10.0s 起放 7 款游戏实机画面
  return (
    <AbsoluteFill>
      <FontLoader />
      <WoodBackground />

      {/* 0–3s 开场 */}
      <Sequence from={0} durationInFrames={90}>
        <OpeningScene />
      </Sequence>

      {/* 3–10s 39 款游戏大滑屏 */}
      <Sequence from={90} durationInFrames={210}>
        <HallScrollScene />
      </Sequence>

      {/* 10–40s 7 款实机精彩画面 */}
      {GAME_CLIPS.map((clip, i) => {
        const from = cursor;
        cursor += clip.durationFrames;
        return (
          <Sequence key={clip.id} from={from} durationInFrames={clip.durationFrames}>
            <GameClipScene clip={clip} index={i} />
          </Sequence>
        );
      })}

      {/* 40–46s 派对房 */}
      <Sequence from={1200} durationInFrames={180}>
        <PartyScene />
      </Sequence>

      {/* 46–50s 结尾 */}
      <Sequence from={1380} durationInFrames={120}>
        <EndingScene />
      </Sequence>
    </AbsoluteFill>
  );
};
