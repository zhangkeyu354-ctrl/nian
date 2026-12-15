import { afterEach, describe, expect, it, vi } from "vitest";

function setup(settings: Record<string,string> = {}) {
  const storage = new Map(Object.entries(settings));
  const hits = { audio: 0, paper: 0, notes: 0, vibration: 0 };
  const page = { hidden: false };
  const clock = vi.fn(() => 500);
  const node = () => ({ connect: vi.fn(() => node()), disconnect: vi.fn() });
  const param = () => ({ value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() });
  class AudioMock {
    state = "running";
    currentTime = 1;
    sampleRate = 1000;
    destination = node();
    constructor() { hits.audio++; }
    resume() { return Promise.resolve(); }
    createOscillator() {
      return { ...node(), frequency: param(), stop: vi.fn(), start: () => { hits.notes++; } };
    }
    createGain() { return { ...node(), gain: param() }; }
    createBiquadFilter() { return { ...node(), frequency: param(), Q: param() }; }
    createBuffer(_: number, frames: number) { return { getChannelData: () => new Float32Array(frames) }; }
    createBufferSource() { return { ...node(), start: () => { hits.paper++; } }; }
  }
  vi.stubGlobal("performance", { now: clock });
  vi.stubGlobal("window", { AudioContext: AudioMock });
  vi.stubGlobal("document", page);
  vi.stubGlobal("navigator", { vibrate: () => { hits.vibration++; } });
  vi.stubGlobal("localStorage", { getItem: (k: string) => storage.get(k) ?? null });
  return { hits, page, storage, clock };
}

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

describe("猜字解底音效与触感", () => {
  it("未有用户手势时不创建音频，确认后才响，得分与锁定反馈不同", async () => {
    const { hits, clock } = setup();
    const { czFeedback, unlockCzSound } = await import("../src/cz/feedback.ts");
    czFeedback("deal");
    expect(hits.audio).toBe(0);
    expect(hits.notes).toBe(0);
    unlockCzSound();
    czFeedback("lock");
    // 同时到达的换阶段反馈优先，避免最后一人两声重叠。
    expect(hits.notes).toBe(0);
    clock.mockReturnValue(1000);
    czFeedback("lock");
    expect(hits).toMatchObject({ audio: 1, paper: 1, notes: 1 });
    clock.mockReturnValue(1500);
    czFeedback("score");
    expect(hits).toMatchObject({ audio: 1, paper: 2, notes: 5 });
    unlockCzSound();
    expect(hits.audio).toBe(1);
  });

  it("全站静音或游戏静音均不启动音频，且不覆盖震动开关", async () => {
    const { hits, storage } = setup({ "dbd-visual-settings": '{"sound":false,"vibration":false}' });
    const { czFeedback, unlockCzSound } = await import("../src/cz/feedback.ts");
    unlockCzSound();
    czFeedback("score");
    expect(hits).toMatchObject({ audio: 0, paper: 0, notes: 0, vibration: 0 });
    storage.set("dbd-visual-settings", '{"sound":true,"vibration":true}');
    storage.set("cz:sound", "off");
    unlockCzSound();
    czFeedback("error");
    expect(hits).toMatchObject({ audio: 0, paper: 0, notes: 0, vibration: 1 });
  });

  it("离开页面时不发声或震动", async () => {
    const { hits, page } = setup();
    const { czFeedback, unlockCzSound } = await import("../src/cz/feedback.ts");
    unlockCzSound();
    page.hidden = true;
    czFeedback("score");
    expect(hits).toMatchObject({ audio: 1, paper: 0, notes: 0, vibration: 0 });
  });
});
