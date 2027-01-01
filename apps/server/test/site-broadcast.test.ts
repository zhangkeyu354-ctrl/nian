import { describe, it, expect } from "vitest";
import { readBroadcast } from "../src/site-broadcast.ts";

describe("manual site notices", () => {
  it("retains the legacy maintenance format and default deadline", () => {
    expect(readBroadcast({ text: "预计 15 分钟", minutes: "15" }, 2000)).toMatchObject({ kind: "maintenance", text: "预计 15 分钟", until: 902000 });
    expect(readBroadcast({ text: "测试" }, 0)?.until).toBe(900000);
  });
  it("publishes exact custom words and optional short titles with an expiry, not a maintenance type", () => {
    expect(readBroadcast({ kind: "message", title: " 今日上新 ", text: " 第一句\r\n第二句～ ", minutes: 5 }, 100))
      .toMatchObject({ title: "今日上新", text: "第一句\n第二句～", kind: "message", until: 300100 });
    expect(readBroadcast({ kind: "message", title: " ", text: "无标题" })).not.toHaveProperty("title");
  });
  it("treats punctuation as plain information and only an explicit boolean as a withdrawal", () => {
    expect(readBroadcast({ kind: "message", text: "第二轮 < 第一轮，A & B" })?.text).toBe("第二轮 < 第一轮，A & B");
    expect(readBroadcast({ clear: true })).toBeNull();
    expect(() => readBroadcast({ clear: "true" })).toThrow();
  });
  it("validates both text boundaries", () => {
    expect(readBroadcast({ text: "字".repeat(200), title: "题".repeat(32), kind: "message" })?.text.length).toBe(200);
  });
  it.each([null, [], { text: " " }, { text: "字".repeat(201) }, { text: "x", title: "字".repeat(33) }, { text: "x", title: "多\n行" }, { text: "x", minutes: 0 }, { text: "x", minutes: 181 }, { text: "x", minutes: 1.5 }, { text: "x", minutes: "oops" }, { text: "x", kind: "other" }])("rejects invalid notices without fallback %j", body => {
    expect(() => readBroadcast(body)).toThrow();
  });
  it("republishing after a dismissal gets a fresh identity even when the deadline is equal", () => {
    const b = { text: "同一条" };
    expect(readBroadcast(b, 0)?.id).not.toBe(readBroadcast(b, 0)?.id);
  });
});
