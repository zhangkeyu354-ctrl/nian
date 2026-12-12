import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Socket } from "socket.io-client";
import "./seat-reclaim.css";

type Offer = { game: string; code: string; id: string; name: string; deadline: number; originalDevice?: boolean; needed?: number };

export function SeatReclaimDialog({ socket, game, code }: { socket: Socket; game: string; code: string }) {
  const [offers, setOffers] = useState<Offer[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const offer = offers[0];
  useEffect(() => {
    const add = (item: Offer) => {
      if (item.game === game && item.code === code) setOffers(queue => queue.some(current => current.id === item.id) ? queue : [...queue, item]);
    };
    const remove = (item: Offer) => setOffers(queue => queue.filter(current => current.id !== item.id));
    const clear = () => setOffers([]);
    socket.on("seat:reclaim-offer", add);
    socket.on("seat:reclaim-closed", remove);
    const failed = (item: { game: string; code: string; error: string }) => {
      if (item.game === game && item.code === code) setError(item.error);
    };
    socket.on("seat:reclaim-error", failed);
    const noticed = (item: { game: string; code: string; name: string }) => {
      if (item.game === game && item.code === code) setNotice(`「${item.name}」的座位刚刚换到了另一台设备上。如果不是本人在换设备，请马上告诉房主。`);
    };
    socket.on("seat:reclaim-notice", noticed);
    socket.on("disconnect", clear);
    return () => { socket.off("seat:reclaim-offer", add); socket.off("seat:reclaim-closed", remove); socket.off("seat:reclaim-error", failed); socket.off("seat:reclaim-notice", noticed); socket.off("disconnect", clear); };
  }, [socket, game, code]);
  useEffect(() => {
    if (!offer) return;
    const timer = setTimeout(() => setOffers(queue => queue.filter(item => item.deadline > Date.now())), Math.max(0, offer.deadline - Date.now()));
    return () => clearTimeout(timer);
  }, [offer]);
  if (!offer && !error && !notice) return null;
  const respond = async (allow: boolean) => {
    setBusy(true);
    try { await socket.timeout(5000).emitWithAck("seat:reclaim-decide:" + game, { game, code, id: offer.id, allow }); }
    finally {
      setOffers(queue => queue.filter(item => item.id !== offer.id));
      setBusy(false);
    }
  };
  return createPortal(<div className="seat-reclaim-backdrop">
    <section className="seat-reclaim-dialog" role="alertdialog" aria-modal="true" aria-labelledby="seat-reclaim-title">
      {error && <><p role="alert">座位认领失败：{error}</p><button type="button" onClick={() => setError("")}>知道了</button></>}
      {!offer && !error && notice && <><p role="status">{notice}</p><button type="button" onClick={() => setNotice("")}>知道了</button></>}
      {offer && <>
      <h2 id="seat-reclaim-title">确认座位认领</h2>
      <p>{offer.originalDevice
        ? "有人想用另一台设备接管你的座位。只有你本人在换手机/换浏览器时才点同意，否则请点拒绝。"
        : `有人自称「${offer.name}」，想用新设备接回这个座位（本人现在不在线）。请当面或私聊确认是本人后再同意，不确定就点拒绝。${(offer.needed ?? 1) > 1 ? "需要两位玩家都同意。" : ""}`}</p>
      <div>
        <button type="button" disabled={busy} onClick={() => void respond(false).catch(() => {})}>拒绝</button>
        <button type="button" disabled={busy} onClick={() => void respond(true).catch(() => {})}>同意</button>
      </div>
      </>}
    </section>
  </div>, document.body);
}
