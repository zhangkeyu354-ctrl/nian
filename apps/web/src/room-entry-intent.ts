// An invitation is a join-only entry, even before the first room snapshot arrives.
// The editable manual join field is deliberately not the source of this intent.
export function hasRoomInvitation(search = typeof location === "undefined" ? "" : location.search): boolean {
  return new URLSearchParams(search).has("room");
}
export function invitedRoomCode(search = typeof location === "undefined" ? "" : location.search): string {
  return (new URLSearchParams(search).get("room") ?? "").trim().toUpperCase();
}
export function invalidRoomInvitation(search: string): boolean {
  return hasRoomInvitation(search) && !/^[A-Z0-9]{4,8}$/i.test(new URLSearchParams(search).get("room") ?? "");
}
