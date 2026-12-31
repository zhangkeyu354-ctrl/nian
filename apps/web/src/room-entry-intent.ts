// An invitation is a join-only entry, even before the first room snapshot arrives.
// The editable manual join field is deliberately not the source of this intent.
export function hasRoomInvitation(search = typeof location === "undefined" ? "" : location.search): boolean {
  return new URLSearchParams(search).has("room");
}
export function invitedRoomCode(search = typeof location === "undefined" ? "" : location.search): string {
  return (new URLSearchParams(search).get("room") ?? "").trim().toUpperCase();
}
export function invalidRoomInvitation(search: string): boolean {
  const params = new URLSearchParams(search);
  if (!params.has("room")) return false;
  // A real party owns its subtable route (including Deep Sea's longer
  // code). A conflicting "new party + existing room" link must not create.
  if (params.has("party")) {
    const parent = params.get("party") ?? "";
    return !parent || parent.toUpperCase() === "NEW";
  }
  const code = params.get("room") ?? "";
  // These clients reject a wider generic room code and then show their
  // normal creation screen. Mirror their existing parser, not a new rule.
  switch (params.get("game")) {
    case "ca": case "pkm": case "ll":
      return !/^[A-HJ-NP-Z2-9]{4}$/i.test(code);
    case "ek":
      return !/^[A-Z0-9]{4}$/i.test(code);
    default:
      return !/^[A-Z0-9]{4,8}$/i.test(code);
  }
}
