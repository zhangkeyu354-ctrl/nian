import { afterEach, expect, it, vi } from "vitest";
import type { Socket } from "socket.io";
import { SeatReclaim } from "../src/reclaim.ts";

afterEach(() => vi.useRealTimers());

function setup(hostOf?: () => string) {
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
  const reclaim = new SeatReclaim({ game: "test", code: "TEST" }, () => [owner, host, bot, guest], hostOf ?? (() => host.id),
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

it("waits for the host instead of letting other players approve when the host disconnects", () => {
  const { reclaim, host, guest, requesting, approving, fallback, asSocket, rotate } = setup();
  host.online = true;
  guest.online = true;
  reclaim.request("RJ", asSocket(requesting));
  const offer = approving.emit.mock.calls[0][1];
  vi.advanceTimersByTime(15_000);
  host.online = false;
  reclaim.refresh();
  expect(approving.emit).toHaveBeenCalledWith("seat:reclaim-closed", expect.objectContaining({ id: offer.id }));
  expect(fallback.emit).not.toHaveBeenCalledWith("seat:reclaim-offer", expect.anything());
  expect(reclaim.decide(offer.id, asSocket(fallback), true)).toBe(false);
  expect(rotate).not.toHaveBeenCalled();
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

it("rejects robot seats and drops a pending request when the original player comes back", () => {
  const { reclaim, host, owner, requesting, approving, asSocket, rotate } = setup();
  expect(() => reclaim.request("Bot", asSocket(requesting))).toThrow("机器人");
  host.online = true;
  reclaim.request("RJ", asSocket(requesting));
  const id = approving.emit.mock.calls[0][1].id;
  owner.online = true;
  expect(reclaim.decide(id, asSocket(approving), true)).toBe(false);
  expect(requesting.emit).toHaveBeenCalledWith("seat:reclaim-result", expect.objectContaining({ error: "座位本人已经回来了" }));
  expect(rotate).not.toHaveBeenCalled();
});

it("does not prompt anyone when the seat is online; the requester is told the name is in use", () => {
  const { reclaim, owner, host, original, approving, requesting, asSocket, rotate } = setup();
  owner.online = true;
  host.online = true;
  expect(() => reclaim.request("RJ", asSocket(requesting))).toThrow("正在线上");
  expect(original.emit).not.toHaveBeenCalled();
  expect(approving.emit).not.toHaveBeenCalled();
  expect(rotate).not.toHaveBeenCalled();
});

it("blocks a new request for a minute after the host refuses", () => {
  const { reclaim, host, approving, requesting, asSocket } = setup();
  host.online = true;
  reclaim.request("RJ", asSocket(requesting));
  const id = approving.emit.mock.calls[0][1].id;
  expect(reclaim.decide(id, asSocket(approving), false)).toBe(true);
  expect(() => reclaim.request("RJ", asSocket(requesting))).toThrow("1 分钟");
  vi.advanceTimersByTime(60_000);
  expect(reclaim.request("RJ", asSocket(requesting))).toBe(true);
});

it("never offers the approval to the requesting device, even when it holds another seat", () => {
  const { reclaim, host, guest, fallback, asSocket, rotate } = setup(() => "owner");
  host.online = true;
  guest.online = true;
  // 房主（owner）离线、被认领；发起人用的是 guest 座位所在的设备
  reclaim.request("RJ", asSocket(fallback));
  expect(fallback.emit).not.toHaveBeenCalledWith("seat:reclaim-offer", expect.anything());
  expect(rotate).not.toHaveBeenCalled();
});

it("needs two other players when the offline seat is the host's", () => {
  const { reclaim, host, guest, requesting, approving, fallback, asSocket, rotate } = setup(() => "owner");
  host.online = true;
  reclaim.request("RJ", asSocket(requesting));
  expect(approving.emit).not.toHaveBeenCalledWith("seat:reclaim-offer", expect.anything());
  guest.online = true;
  reclaim.refresh();
  const offer = approving.emit.mock.calls.find(([event]) => event === "seat:reclaim-offer")![1];
  expect(offer.needed).toBe(2);
  expect(reclaim.decide(offer.id, asSocket(approving), true)).toBe(true);
  expect(rotate).not.toHaveBeenCalled();
  expect(reclaim.decide(offer.id, asSocket(approving), true)).toBe(false);
  expect(reclaim.decide(offer.id, asSocket(fallback), true)).toBe(true);
  expect(rotate).toHaveBeenCalledOnce();
  expect(fallback.emit).toHaveBeenCalledWith("seat:reclaim-notice", expect.objectContaining({ name: "Rj" }));
});

it("ends a waiting request with the closed-room reason", () => {
  const { reclaim, requesting, asSocket } = setup();
  reclaim.request("RJ", asSocket(requesting));
  reclaim.cancel();
  expect(requesting.emit).toHaveBeenCalledWith("seat:reclaim-result", expect.objectContaining({ error: "房间已解散" }));
});

