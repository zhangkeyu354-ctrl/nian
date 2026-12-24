const graphemes = new Intl.Segmenter("zh", { granularity: "grapheme" });

/** 昵称最多 max 位，按整个字截：表情放不下就整个去掉，不留半个（半个会显示成问号）。 */
export function cutName(raw: string, max: number): string {
  const name = raw.trim();
  if (name.length <= max) return name;
  let out = "";
  for (const { segment } of graphemes.segment(name)) {
    if (out.length + segment.length > max) break;
    out += segment;
  }
  // 第一个字自己就超长（一长串拼接符）时，退回按长度截，但不劈开一对代码
  return (out || name.slice(0, max).replace(/[\ud800-\udbff]$/, "")).trim();
}
