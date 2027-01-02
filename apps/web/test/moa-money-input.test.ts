import { describe, expect, it } from "vitest";
import { bidDraftValue, editBidDraft } from "../src/moa/money-input.ts";
describe("现代艺术输入金额", () => {
  it("误加20后第一位数字替代原价；可快速输入", () => {
    expect(editBidDraft("70", "2", true)).toBe("2");
    expect(editBidDraft("2", "5", false)).toBe("25");
    expect(bidDraftValue("25", 21, 70)).toBe(25);
  });
  it("允许暂时低于最低价的草稿、最终才检查", () => {
    expect(editBidDraft("", "3", false)).toBe("3");
    expect(bidDraftValue("3", 31, 70)).toBeNull();
    expect(bidDraftValue(editBidDraft("3", "5", false), 31, 70)).toBe(35);
  });
  it("清空、删除、零、无效内容", () => {
    expect(editBidDraft("70", "Delete", true)).toBe("");
    expect(editBidDraft("70", "Backspace", true)).toBe("7");
    expect(editBidDraft("0", "0", false)).toBe("0");
    expect(editBidDraft("0", "4", false)).toBe("4");
    for (const v of ["", "-1", "1.5", "1e2", "NaN", " 10", "1000000000"]) expect(bidDraftValue(v, 0, 100)).toBeNull();
    expect(bidDraftValue("0", 0, 70)).toBe(0);
    expect(bidDraftValue("0", 1, 70)).toBeNull();
  });
  it("别的玩家加价后必须重新验证，不悄悄抬价或超现金", () => {
    expect(bidDraftValue("25", 26, 70)).toBeNull();
    expect(bidDraftValue("70", 26, 70)).toBe(70);
    expect(bidDraftValue("71", 26, 70)).toBeNull();
  });
});
