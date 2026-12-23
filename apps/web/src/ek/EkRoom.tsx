import React, { useEffect, useRef } from "react";
import type { EkView } from "./ek-net.ts";
import roomP from "./props/room-p.webp";
import roomW from "./props/room-w.webp";
import lampP from "./props/lamp-p.webp";
import lampW from "./props/lamp-w.webp";
import alarmP from "./props/alarm-p.webp";
import alarmW from "./props/alarm-w.webp";
import alert from "./props/bombcat-alert.webp";
import sleep from "./props/bombcat-sleep.webp";

/** 猫窝牌桌：整间房一张图，吊灯暖光和炸弹红光各一层，跟着演出变亮变暗（渲染脚本 scripts/ek-stage）。 */
export function EkRoom({ v }: { v?: EkView | null }) {
  const scene = useRef<HTMLDivElement>(null), d = v?.phase === "playing" ? v.info : null;
  const mood = v?.phase === "finished" ? "win" : d?.prompt === "danger" ? "danger" : d?.prompt === "response" ? "tense" : "calm";
  // 一束柔光跟着正在操作的人走；轮到自己时落在手牌上
  const seat = d?.actionSeat ?? null;
  useEffect(() => {
    const e = scene.current;
    if (!e || seat === null) return;
    const aim = () => {
      const at = (document.querySelector(seat === v?.me ? ".ek-hand-rail" : `.ek-room [data-seat="${seat}"]`) ?? document.querySelector(".ek-piles"))?.getBoundingClientRect(), box = e.getBoundingClientRect();
      if (!at || !box.width) return;
      e.style.setProperty("--lx", at.left + at.width / 2 - box.left + "px"); e.style.setProperty("--ly", at.top + at.height / 2 - box.top + "px");
    };
    aim(); addEventListener("resize", aim);
    return () => removeEventListener("resize", aim);
  }, [seat, v?.me, v?.phase]);
  return (
    <div ref={scene} data-aim={seat === null ? undefined : seat === v?.me ? "me" : "seat"} className="ek-scene" data-mood={mood} aria-hidden="true">
      {([["p", roomP, lampP, alarmP], ["w", roomW, lampW, alarmW]] as const).map(([k, room, lamp, alarm]) => (
        <div key={k} className="ek-scene-view" data-view={k}>
          <div className="ek-scene-room" style={{ backgroundImage: `url(${room})` }} />
          <div className="ek-scene-lamp" style={{ backgroundImage: `url(${lamp})` }} />
          <div className="ek-scene-alarm" style={{ backgroundImage: `url(${alarm})` }} />
        </div>
      ))}
      <div className="ek-scene-spot" />
      <div className="ek-scene-shade" />
    </div>
  );
}

/** 炸弹猫本尊。lit 时引线在烧。引线头位置来自 scripts/ek-stage/bomb.py 打印的 FUSE。 */
export function BombCat({ mood = "alert", lit = false, className = "" }: { mood?: "alert" | "sleep"; lit?: boolean; className?: string }) {
  return (
    <span className={"ek-bombcat " + className} data-lit={lit || undefined} data-mood={mood} aria-hidden="true">
      <img src={mood === "sleep" ? sleep : alert} alt="" width="480" height="480" draggable={false} />
      {lit && <i className="ek-fuse" />}
    </span>
  );
}
