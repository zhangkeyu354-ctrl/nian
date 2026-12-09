import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Socket } from "socket.io-client";
import "./seat-reclaim.css";

type Offer = { game: string; code: string; id: string; name: string; deadline: number; originalDevice?: boolean };

export function SeatReclaimDialog({ socket, game, code }: { socket: Socket; game: string; code: string }) {
  const [offers, setOffers] = useState<Offer[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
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
    socket.on("disconnect", clear);
    return () => { socket.off("seat:reclaim-offer", add); socket.off("seat:reclaim-closed", remove); socket.off("seat:reclaim-error", failed); socket.off("disconnect", clear); };
  }, [socket, game, code]);
  useEffect(() => {
    if (!offer) return;
    const timer = setTimeout(() => setOffers(queue => queue.filter(item => item.deadline > Date.now())), Math.max(0, offer.deadline - Date.now()));
    return () => clearTimeout(timer);
  }, [offer]);
  if (!offer && !error) return null;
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
      {offer && <>
      <h2 id="seat-reclaim-title">确认座位认领</h2>
      <p>{offer.originalDevice ? "有人用新设备认领你的座位，是你本人吗？" : `「${offer.name}」请求用新设备接回座位。确认是本人后再同意。`}</p>
      <div>
        <button type="button" disabled={busy} onClick={() => void respond(false).catch(() => {})}>拒绝</button>
        <button type="button" disabled={busy} onClick={() => void respond(true).catch(() => {})}>同意</button>
      </div>
      </>}
    </section>
  </div>, document.body);
}
