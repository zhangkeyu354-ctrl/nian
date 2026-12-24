/**
 * 浏览器的随机编号（不含任何个人信息），放在 cookie zl_d 里：`编号.第一次来的日期`。
 * 放 cookie 是因为每条游戏连接都会自动带上它，不用逐款游戏改；由服务器再写一遍，
 * 是因为苹果手机会把网页自己写的 cookie 和 localStorage 在 7 天没来后清掉，服务器写的能留更久，七日留存才准。
 */
export interface Device { id: string; /** YYYY-MM-DD；不知道哪天第一次来的是 old */ first: string }

const ID = /^[a-z0-9]{16,40}$/i;
const DAY = /^\d{4}-\d\d-\d\d$/;

/** 日期不对的当作老设备；比今天还晚（手机时钟快了）的算今天 */
export function cleanDevice(id: unknown, first: unknown, today: string): Device | null {
  if (typeof id !== "string" || !ID.test(id)) return null;
  if (typeof first !== "string" || !DAY.test(first)) return { id, first: "old" };
  return { id, first: first > today ? today : first };
}

export function deviceFromCookie(header: string | undefined, today: string): Device | null {
  const hit = (header ?? "").split(/;\s*/).find((p) => p.startsWith("zl_d="));
  if (!hit) return null;
  const [id, first] = hit.slice(5).split(".");
  return cleanDevice(id, first, today);
}

/** 浏览器不让存 cookie 时的替代：网络地址加浏览器型号，只在内存里打乱后用来去重，不保存 */
export const stranger = (headers: Record<string, unknown>, address: string): Device =>
  ({ id: "?" + String(headers["x-forwarded-for"] ?? address).split(",")[0].trim() + "|" + String(headers["user-agent"] ?? ""), first: "" });
export const isStranger = (d: Device) => d.id.startsWith("?");

export const deviceCookie = (d: Device) => `zl_d=${d.id}.${d.first}; Path=/; Max-Age=34560000; SameSite=Lax`;
