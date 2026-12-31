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

it("agrees with the strict room parsers of Cascadia, Pokémon, Love Letter and Exploding Kittens", () => {
  for (const game of ["ca", "pkm", "ll"]) {
    for (const code of ["abcd", "A2H9"]) expect(invalidRoomInvitation(`?game=${game}&room=${code}`)).toBe(false);
    for (const code of ["ABCDE", "A0B1", "AIO9"]) expect(invalidRoomInvitation(`?game=${game}&room=${code}&new=1`)).toBe(true);
  }
  expect(invalidRoomInvitation("?game=ek&room=ABCD")).toBe(false);
  expect(invalidRoomInvitation("?game=ek&room=ABCDEF")).toBe(true);
  // Existing five-, six- and eight-character games are not narrowed to four.
  for (const url of ["?game=itb&room=ABCDE", "?game=tp&room=ABCDEF", "?game=di&room=ABCDEF", "?game=wt&room=ABCDEF12"]) {
    expect(invalidRoomInvitation(url)).toBe(false);
  }
});

it("keeps real party subtables authoritative, but blocks contradictory room creation URLs", () => {
  for (const url of ["?party=ABCD&room=ABCD", "?party=ABCD&game=ds&room=123456789abcdef012345678", "?party=ABCD&room="]) {
    expect(invalidRoomInvitation(url)).toBe(false);
  }
  for (const url of ["?party=new&room=ABCD", "?party=&room=ABCD", "?party=NEW&room="]) {
    expect(invalidRoomInvitation(url)).toBe(true);
  }
  expect(invalidRoomInvitation("?party=new&choose=1")).toBe(false);
});

it("never resumes from a previously remembered malformed invite", () => {
  const replace=vi.fn(), removeItem=vi.fn();
  vi.stubGlobal("location", { href:"https://example.test/?game=ca",replace });
  vi.stubGlobal("localStorage", {getItem:()=>JSON.stringify({href:"/?game=ca&room=ABCDE",game:"ca",at:Date.now()}),removeItem});
  try {expect(resumeIfDropped()).toBe(false);expect(replace).not.toHaveBeenCalled();expect(removeItem).toHaveBeenCalledWith("resume:last");}
  finally {vi.unstubAllGlobals();}
});

import { watchRoom } from "../src/resume-guard.ts";
it("does not overwrite an existing resume record while rendering a malformed invite", () => {
  const setItem=vi.fn(), handlers:Record<string,()=>void>={};
  vi.stubGlobal("location",{href:"https://example.test/?game=ca&room=ABCDE"});
  vi.stubGlobal("localStorage",{setItem});
  vi.stubGlobal("document",{visibilityState:"visible",addEventListener:vi.fn()});
  vi.stubGlobal("addEventListener",(event:string, fn:()=>void)=>{handlers[event]=fn;});
  vi.useFakeTimers();
  try {watchRoom();handlers.pagehide();vi.advanceTimersByTime(15_000);expect(setItem).not.toHaveBeenCalled();}
  finally {vi.clearAllTimers();vi.useRealTimers();vi.unstubAllGlobals();}
});
