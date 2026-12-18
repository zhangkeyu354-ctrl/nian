import { afterEach, describe, expect, it, vi } from "vitest";
import { requestPartyMic } from "../src/voice/party-mic-intent.ts";

const track = () => ({ enabled: true, stop: vi.fn() });
const media = (t: ReturnType<typeof track>) => ({
  getTracks: () => [t], getAudioTracks: () => [t],
} as unknown as MediaStream);
const captureWith = (getUserMedia: () => Promise<MediaStream>) => {
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
  vi.stubGlobal("RTCPeerConnection", function () {});
};
afterEach(() => vi.unstubAllGlobals());

describe("派对主动开麦", () => {
  it("在点击调用栈里立刻申请，获得的音轨先保持闭麦", async () => {
    const t = track(), stream = media(t);
    const acquire = vi.fn(async () => stream); captureWith(acquire);
    const intent = requestPartyMic();
    expect(acquire).toHaveBeenCalledTimes(1);
    expect(await intent.result).toEqual({stream});
    expect(t.enabled).toBe(false);
    intent.cancel();
    expect(t.stop).toHaveBeenCalledTimes(1);
  });
  it("离开时权限还没返回，晚到的音轨直接关闭", async () => {
    const t = track();
    let respond!: (s: MediaStream) => void;
    captureWith(() => new Promise(resolve => { respond = resolve; }));
    const intent = requestPartyMic(); intent.cancel();
    respond(media(t));
    expect(await intent.result).toEqual({stream:null});
    expect(t.stop).toHaveBeenCalledTimes(1);
  });
  it("拒绝、缺麦克风接口都给出明确原因，不让进房失败", async () => {
    captureWith(() => Promise.reject(new DOMException("拒绝开启麦克风", "NotAllowedError")));
    expect(await requestPartyMic().result).toEqual({stream:null,error:"NotAllowedError"});
    vi.stubGlobal("navigator", {});
    expect(await requestPartyMic().result).toEqual({stream:null,error:"NotSupportedError"});
  });
});
