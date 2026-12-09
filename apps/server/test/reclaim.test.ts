import { afterEach, expect, it, vi } from "vitest";
import type { Socket } from "socket.io";
import { SeatReclaim } from "../src/reclaim.ts";

afterEach(() => vi.useRealTimers());

function setup() {
  vi.useFakeTimers();
  const owner = { id: "owner", name: "Rj", online: false, token: "original", score: 6 };
  const host = { id: "host", name: "H", online: false, token: "host-token" };
  const guest = { id: "guest", name: "G", online: false, token: "guest-token" };
  const bot = { id: "bot", name: "Bot", online: false, token: "bot-token", bot: true };
  const client = (id: string) => ({ id, connected: true, emit: vi.fn() });
  const requesting = client("new-device"), approving = client("host-device"), original = client("original-device"), fallback = client("guest-device");
  const asSocket = (c: ReturnType<typeof client>) => c as unknown as Socket;
  const rotate = vi.fn((id: string, previous: string) => {
    expect(id).toBe(owner.id);
    expect(previous).toBe(owner.token);
    owner.token = "new-token";
    return owner.token;
  });
  const reclaim = new SeatReclaim({ game: "test", code: "TEST" }, () => [owner, host, bot, guest], () => host.id,
    id => id === host.id ? [asSocket(approving)] : id === owner.id ? [asSocket(original)] : id === guest.id ? [asSocket(fallback)] : [], rotate);
  return { owner, host, guest, requesting, approving, original, fallback, asSocket, rotate, reclaim };
}

it("waits indefinitely until an approver connects, then times out without changing the credential", () => {
  const { reclaim, host, requesting, approving, asSocket, rotate } = setup();
  expect(reclaim.request(" rJ ", asSocket(requesting))).toBe(true);
  vi.advanceTimersByTime(120_000);
  expect(requesting.emit).not.toHaveBeenCalled();
  expect(approving.emit).not.toHaveBeenCalled();
  host.online = true;
  reclaim.refresh();
  expect(approving.emit).toHaveBeenCalledWith("seat:reclaim-offer", expect.objectContaining({ deadline: Date.now() + 60_000 }));
  vi.advanceTimersByTime(60_000);
  expect(requesting.emit).toHaveBeenCalledWith("seat:reclaim-result", expect.objectContaining({ error: "房主未同意" }));
  expect(rotate).not.toHaveBeenCalled();
});

it("transfers an existing request after the host disconnects without restarting the timer", () => {
  const { reclaim, host, guest, requesting, approving, fallback, asSocket } = setup();
  host.online = true;
  guest.online = true;
  reclaim.request("RJ", asSocket(requesting));
  const offer = approving.emit.mock.calls[0][1];
  vi.advanceTimersByTime(15_000);
  host.online = false;
  reclaim.refresh();
  expect(approving.emit).toHaveBeenCalledWith("seat:reclaim-closed", expect.objectContaining({ id: offer.id }));
  expect(fallback.emit).toHaveBeenCalledWith("seat:reclaim-offer", expect.objectContaining({ id: offer.id, deadline: offer.deadline }));
  expect(reclaim.decide(offer.id, asSocket(approving), true)).toBe(false);
  expect(reclaim.decide(offer.id, asSocket(fallback), true)).toBe(true);
});

it("restricts approval to an authenticated approver and only rotates once", () => {
  const { reclaim, host, owner, requesting, approving, asSocket, rotate } = setup();
  host.online = true;
  reclaim.request("RJ", asSocket(requesting));
  expect(() => reclaim.request("rj", asSocket(requesting))).toThrow("已有");
  const id = approving.emit.mock.calls[0][1].id;
  expect(reclaim.decide(id, asSocket(requesting), true)).toBe(false);
  expect(reclaim.decide(id, asSocket(approving), true)).toBe(true);
  expect(reclaim.decide(id, asSocket(approving), true)).toBe(false);
  expect(rotate).toHaveBeenCalledTimes(1);
  expect(owner).toMatchObject({ score: 6, token: "new-token" });
  expect(requesting.emit).toHaveBeenCalledWith("seat:reclaim-result", expect.objectContaining({ token: "new-token" }));
});

it("reports a failed seat rotation to the requester", () => {
  const { reclaim, host, requesting, approving, asSocket, rotate } = setup();
  host.online = true;
  rotate.mockImplementation(() => { throw new Error("派对座位凭证同步失败"); });
  reclaim.request("RJ", asSocket(requesting));
  const id = approving.emit.mock.calls[0][1].id;
  expect(reclaim.decide(id, asSocket(approving), true)).toBe(true);
  expect(requesting.emit).toHaveBeenCalledWith("seat:reclaim-result", expect.objectContaining({ error: "派对座位凭证同步失败" }));
  expect(approving.emit).toHaveBeenCalledWith("seat:reclaim-error", expect.objectContaining({ error: "派对座位凭证同步失败" }));
});

it("returns to waiting when the last approver disconnects", () => {
  const { reclaim, host, requesting, approving, asSocket } = setup();
  host.online = true;
  reclaim.request("RJ", asSocket(requesting));
  const first = approving.emit.mock.calls[0][1];
  vi.advanceTimersByTime(15_000);
  host.online = false;
  reclaim.refresh();
  vi.advanceTimersByTime(120_000);
  expect(requesting.emit).not.toHaveBeenCalled();
  host.online = true;
  reclaim.refresh();
  const next = approving.emit.mock.calls.at(-1)?.[1];
  expect(next).toMatchObject({ deadline: Date.now() + 60_000 });
  expect(next.id).not.toBe(first.id);
  expect(reclaim.decide(first.id, asSocket(approving), true)).toBe(false);
  expect(reclaim.decide(next.id, asSocket(approving), true)).toBe(true);
});

it("rejects robot seats and moves a pending approval to the returning original device", () => {
  const { reclaim, host, owner, requesting, approving, original, asSocket, rotate } = setup();
  expect(() => reclaim.request("Bot", asSocket(requesting))).toThrow("机器人");
  owner.online = false;
  host.online = true;
  reclaim.request("RJ", asSocket(requesting));
  const id = approving.emit.mock.calls[0][1].id;
  owner.online = true;
  expect(reclaim.decide(id, asSocket(approving), true)).toBe(false);
  const next = original.emit.mock.calls.find(([event]) => event === "seat:reclaim-offer")?.[1];
  expect(next).toMatchObject({ originalDevice: true });
  expect(reclaim.decide(next.id, asSocket(original), false)).toBe(true);
  expect(rotate).not.toHaveBeenCalled();
});

it("asks the original device first and transfers a timed-out offer to the host", () => {
  const { reclaim, owner, host, original, approving, requesting, asSocket, rotate } = setup();
  owner.online = true;
  host.online = true;
  reclaim.request("RJ", asSocket(requesting));
  expect(approving.emit).not.toHaveBeenCalled();
  const first = original.emit.mock.calls[0][1];
  expect(first.originalDevice).toBe(true);
  expect(reclaim.decide(first.id, asSocket(approving), true)).toBe(false);
  vi.advanceTimersByTime(60_000);
  const second = approving.emit.mock.calls[0][1];
  expect(second).toMatchObject({ originalDevice: false, deadline: Date.now() + 60_000 });
  expect(second.id).not.toBe(first.id);
  expect(reclaim.decide(first.id, asSocket(original), true)).toBe(false);
  expect(reclaim.decide(second.id, asSocket(approving), true)).toBe(true);
  expect(rotate).toHaveBeenCalledOnce();
});

it("ends a waiting request with the closed-room reason", () => {
  const { reclaim, requesting, asSocket } = setup();
  reclaim.request("RJ", asSocket(requesting));
  reclaim.cancel();
  expect(requesting.emit).toHaveBeenCalledWith("seat:reclaim-result", expect.objectContaining({ error: "房间已解散" }));
});

it("offers the waiting request to the original player when they reconnect after timing out", () => {
  const { reclaim, owner, original, requesting, asSocket } = setup();
  owner.online = true;
  reclaim.request("RJ", asSocket(requesting));
  const initial = original.emit.mock.calls[0][1];
  vi.advanceTimersByTime(60_000);
  expect(requesting.emit).not.toHaveBeenCalled();
  owner.online = false;
  reclaim.refresh();
  owner.online = true;
  reclaim.refresh();
  const next = original.emit.mock.calls.at(-1)?.[1];
  expect(next).toMatchObject({ originalDevice: true, deadline: Date.now() + 60_000 });
  expect(next.id).not.toBe(initial.id);
  expect(reclaim.decide(next.id, asSocket(original), true)).toBe(true);
});
