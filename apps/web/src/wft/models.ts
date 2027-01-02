import * as THREE from "three";

/** 读 scripts/wandering-towers/kit.py 写出的模型包：长度 + JSON 说明 + 整数坐标。 */
export async function loadModels(url: string, signal?: AbortSignal): Promise<Record<string, THREE.BufferGeometry>> {
  const r = await fetch(url, { signal }); if (!r.ok) throw Error("模型没有下载下来");
  const buf = await r.arrayBuffer(), n = new DataView(buf).getUint32(0, true), base = 4 + n;
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) as Record<string, { n: number; r: number; p: number; o: number; u: number; i: number; c: number }>;
  const out: Record<string, THREE.BufferGeometry> = {};
  for (const [name, m] of Object.entries(head)) {
    const g = new THREE.BufferGeometry(), q = new Int16Array(buf, base + m.p, m.n * 3), p = new Float32Array(m.n * 3); for (let i = 0; i < q.length; i++) p[i] = q[i] / 32767 * m.r;
    g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(buf, base + m.o, m.n * 3), 3, true)); g.setAttribute("uv", new THREE.BufferAttribute(new Uint16Array(buf, base + m.u, m.n * 2), 2, true));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, base + m.i, m.c), 1)); g.computeBoundingSphere(); out[name] = g;
  }
  return out;
}
