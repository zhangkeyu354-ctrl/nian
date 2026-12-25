/** 离线版：代替 node:crypto。房间代码只用到随机数、随机串和一个不涉及安全的指纹。 */
class Bytes extends Uint8Array {
  override toString(kind?: string): string {
    if (kind === "hex") return Array.from(this, b => b.toString(16).padStart(2, "0")).join("");
    const b64 = btoa(String.fromCharCode(...this));
    return kind === "base64url" ? b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : b64;
  }
  readUInt32BE(at = 0) { return new DataView(this.buffer, this.byteOffset).getUint32(at); }
  readUInt32LE(at = 0) { return new DataView(this.buffer, this.byteOffset).getUint32(at, true); }
}
export const randomBytes = (n: number) => crypto.getRandomValues(new Bytes(n));
export function randomInt(a: number, b?: number): number {
  const min = b === undefined ? 0 : a, size = (b === undefined ? a : b) - min;
  if (!(size > 0)) throw new RangeError("randomInt");
  // 53 位随机数取模，偏差小到可以忽略
  const [hi, lo] = crypto.getRandomValues(new Uint32Array(2));
  return min + ((hi & 0x1fffff) * 2 ** 32 + lo) % size;
}
export const randomUUID = () => { const h = randomBytes(16).toString("hex"); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20)}`; };
function hash() {
  let text = "";
  const it = {
    update(x: unknown) { text += String(x); return it; },
    digest(kind = "hex") {
      const out = new Bytes(32), view = new DataView(out.buffer);
      for (let k = 0; k < 8; k++) { let h = 0x811c9dc5 ^ Math.imul(k + 1, 0x9e3779b1); for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193); view.setUint32(k * 4, h >>> 0); }
      return out.toString(kind);
    },
  };
  return it;
}
export const createHash = (_kind: string) => hash();
export const createHmac = (_kind: string, key: unknown) => hash().update(key);
