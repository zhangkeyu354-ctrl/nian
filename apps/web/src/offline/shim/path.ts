/** 离线版：代替 node:path，只用到拼路径 */
export const join = (...parts: string[]) => {
  const out: string[] = [];
  for (const s of parts.join("/").split("/")) { if (s === "..") out.pop(); else if (s && s !== ".") out.push(s); }
  return (parts[0]?.startsWith("/") ? "/" : "") + out.join("/");
};
export const resolve = (...parts: string[]) => join("/", ...parts);
export const normalize = (p: string) => join(p);
export const dirname = (p: string) => join(p, "..");
export const basename = (p: string) => p.split("/").pop() ?? "";
export const extname = (p: string) => /\.[^./]+$/.exec(p)?.[0] ?? "";
