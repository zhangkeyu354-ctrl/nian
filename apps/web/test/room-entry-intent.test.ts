import { describe, expect, it } from "vitest";
import { hasRoomInvitation, invalidRoomInvitation, invitedRoomCode } from "../src/room-entry-intent.ts";
describe("room invitation intent", () => {
  it("keeps normal entry and new-room links unchanged", () => {
    for (const url of ["", "?game=jx", "?game=ct&new=1", "?party=new", "?game=tt&launch=123"]) {
      expect(hasRoomInvitation(url)).toBe(false);
      expect(invalidRoomInvitation(url)).toBe(false);
    }
  });
  it("treats a supplied room as join-only even if a new-room flag is present", () => {
    for (const url of ["?game=jx&room=abcd", "?game=ct&new=1&room=ABCD", "?room=ABCDEF", "?room=ABCD1234"]) {
      expect(hasRoomInvitation(url)).toBe(true);
      expect(invalidRoomInvitation(url)).toBe(false);
    }
    expect(invitedRoomCode("?game=jx&room=abcd")).toBe("ABCD");
  });
  it("does not interpret malformed/empty room parameters as permission to create a new room", () => {
    for (const url of ["?room", "?room=", "?room=%20", "?room=abc", "?room=ABCD%20", "?room=AB-CD", "?room=123456789", "?game=ct&new=1&room="]) {
      expect(hasRoomInvitation(url)).toBe(true);
      expect(invalidRoomInvitation(url)).toBe(true);
    }
  });
});

import { vi } from "vitest";
import { resumeIfDropped } from "../src/resume-guard.ts";
it("does not let an explicitly empty invite silently resume an old room", () => {
  const replace = vi.fn();
  vi.stubGlobal("location", { href: "https://example.test/?game=jx&room=", replace });
  vi.stubGlobal("localStorage", { getItem: () => JSON.stringify({ href: "/?game=jx&room=ABCD", game: "jx", at: Date.now() }) });
  try {
    expect(resumeIfDropped()).toBe(false);
    expect(replace).not.toHaveBeenCalled();
    vi.stubGlobal("location", { href: "https://example.test/?game=jx", replace });
    expect(resumeIfDropped()).toBe(true);
    expect(replace).toHaveBeenCalledWith("/?game=jx&room=ABCD");
  } finally { vi.unstubAllGlobals(); }
});
