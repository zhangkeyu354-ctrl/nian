// 木头：材质、零件和拼装。所有模型都用这里的零件搭，画风才统一。
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
export const BEECH = "#e2b67e", WAL = "#7b4a2c", CREAM = "#f6ecd8", INK = "#2b1b16", GOLD = "#e8b93c", GLASS = "#f7d98a";
/** 棋子、地契、旗子用的八个颜色。 */
export const OWNER = ["#d5422f", "#3b6fb6", "#e3a02c", "#3f9160", "#7d54a8", "#d9709a", "#2f9a99", "#8c5f3c"];
/** 木纹贴图：红是木纹深浅，绿是边角磨损用的杂点。四边接得上。 */
const grainTex = (() => {
  const N = 256, r = new Float32Array(4096); let s = 11; for (let i = 0; i < 4096; i++) { s = (s * 16807) % 2147483647; r[i] = s / 2147483647; }
  const n = (u: number, v: number, a: number, b: number, k: number) => { const x = u * a, y = v * b, i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, F = f * f * (3 - 2 * f), G = g * g * (3 - 2 * g), q = (p: number, o: number) => r[((p % a) * 57 + (o % b) * 131 + k * 977) % 4096]; return (q(i, j) * (1 - F) + q(i + 1, j) * F) * (1 - G) + (q(i, j + 1) * (1 - F) + q(i + 1, j + 1) * F) * G; };
  const d = new Uint8Array(N * N * 4); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const u = i / N, v = j / N, ring = 0.5 + 0.5 * Math.sin(6.2832 * (v * 7 + n(u, v, 3, 4, 1) * 1.6 + n(u, v, 2, 9, 2) * 0.5)), g = ring * 0.42 + n(u, v, 6, 64, 3) * 0.36 + n(u, v, 14, 128, 4) * 0.22; d.set([g * 255, n(u, v, 24, 24, 5) * 255, 0, 255], (j * N + i) * 4); }
  const t = new T.DataTexture(d, N, N); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
})();
function wooden(m: T.MeshStandardMaterial, plain = false) {
  m.onBeforeCompile = (s) => {
    s.uniforms.grain = { value: grainTex };
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 gr;attribute vec4 ax;varying vec2 vGr;varying vec2 vAx;varying float vFoot;").replace("#include <begin_vertex>", `#include <begin_vertex>
      vGr=${plain ? "vec2(position.x*.25,(position.y+position.z*.73)*.5)" : "gr"};vAx=${plain ? "vec2(0.)" : "ax.xy"};vec4 fw=vec4(position,1.);vec3 fn=normal;
      #ifdef USE_INSTANCING
      fw=instanceMatrix*fw;fn=mat3(instanceMatrix)*fn;
      #endif
      fw=modelMatrix*fw;fn=normalize(mat3(modelMatrix)*fn);vFoot=fn.y>.6?1.:mix(.74,1.,smoothstep(.02,.6,fw.y));`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D grain;varying vec2 vGr;varying vec2 vAx;varying float vFoot;").replace("#include <color_fragment>", `#include <color_fragment>
      vec2 gt=texture2D(grain,vGr).rg;float g=gt.r;vec3 bare=vec3(.80,.56,.33)*mix(1.08,.70,g);
      float ed=smoothstep(.10,.34,vAx.y+(gt.g-.5)*.22)*(1.-vAx.x);vec3 paint=diffuseColor.rgb*mix(1.05,.88,g);
      diffuseColor.rgb=mix(mix(paint,mix(paint,bare,.6),ed),diffuseColor.rgb*mix(1.12,.68,g),vAx.x)*vFoot;`).replace("#include <roughnessmap_fragment>", "float roughnessFactor=roughness*mix(.84,1.14,g);");
  }; m.customProgramCacheKey = () => "wood" + plain; return m;
}
export const vert = wooden(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.52 }));
const lam: Record<string, T.MeshStandardMaterial> = {};
/** 单色的漆面，给不走 Kit 的零件用。 */
export const mat = (c: string) => (lam[c] ??= wooden(new T.MeshStandardMaterial({ color: tone(c), roughness: 0.52 }), true));
/** 把太艳的颜色压成牛奶漆那种颜色。 */
const hsl = { h: 0, s: 0, l: 0 }, tc: Record<string, T.Color> = {};
export function tone(c: string) { if (tc[c]) return tc[c]; const k = new T.Color(c); k.getHSL(hsl, T.SRGBColorSpace); if (hsl.l > 0.93) k.set(CREAM); else if (hsl.s > 0.66) k.setHSL(hsl.h, 0.66 + (hsl.s - 0.66) * 0.25, Math.min(0.82, hsl.l * 0.97), T.SRGBColorSpace); return (tc[c] = k); }
export interface O { rx?: number; ry?: number; rz?: number; sx?: number; sy?: number; sz?: number; s?: number; /** 原木不刷漆 */ raw?: boolean; /** 木纹方向 */ grain?: "x" | "y" | "z"; /** 木纹疏密 */ gs?: number; order?: T.EulerOrder }
let sd = 5; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
const M4 = (x: number, y: number, z: number, o: O) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, o.order ?? "XYZ")), new T.Vector3((o.s ?? 1) * (o.sx ?? 1), (o.s ?? 1) * (o.sy ?? 1), (o.s ?? 1) * (o.sz ?? 1)));
/** 往里加零件，最后合成一整块，一次画完。 */
export class Kit {
  private list: T.BufferGeometry[] = [];
  add(src: T.BufferGeometry, c: string, x = 0, y = 0, z = 0, o: O = {}) {
    const edge = src instanceof RoundedBoxGeometry || src instanceof T.ExtrudeGeometry, g = src.index ? src.toNonIndexed() : src.clone(); if (!g.attributes.normal) g.computeVertexNormals(); g.deleteAttribute("uv"); g.clearGroups(); const P = g.attributes.position, N = g.attributes.normal, n = P.count, gr = new Float32Array(n * 2), ax = new Uint8Array(n * 4), col = new Uint8Array(n * 4), k = tone(c), a = rnd(), b = rnd(), q = o.gs ?? 1, rgb = [k.r * 255, k.g * 255, k.b * 255, 255];
    for (let i = 0; i < n; i++) { const u = P.getX(i), v = P.getY(i), w = P.getZ(i), [l, m, d] = o.grain === "y" ? [v, w, u] : o.grain === "z" ? [w, u, v] : [u, v, w]; gr[i * 2] = l * 0.25 * q + a; gr[i * 2 + 1] = (m + d * 0.73) * 0.5 * q + b; ax[i * 4] = o.raw ? 255 : 0; ax[i * 4 + 1] = edge ? 255 * (1 - Math.max(Math.abs(N.getX(i)), Math.abs(N.getY(i)), Math.abs(N.getZ(i)))) : 0; col.set(rgb, i * 4); }
    g.setAttribute("gr", new T.BufferAttribute(gr, 2)); g.setAttribute("ax", new T.BufferAttribute(ax, 4, true)); g.setAttribute("color", new T.BufferAttribute(col, 4, true)); g.applyMatrix4(M4(x, y, z, o)); this.list.push(g); return this;
  }
  put(k: Kit, x = 0, y = 0, z = 0, o: O = {}) { const m = M4(x, y, z, o); for (const g of k.list) this.list.push(g.clone().applyMatrix4(m)); return this; }
  geo() { return mergeGeometries(this.list)!; }
  mesh(shadow = true) { const m = new T.Mesh(this.geo(), vert); m.castShadow = shadow; m.receiveShadow = true; return m; }
}
/* ---------- 零件：边角全是圆的 ---------- */
export const rbox = (w: number, h: number, d: number, r = 0.06) => new RoundedBoxGeometry(w, h, d, Math.min(w, h, d) > 0.5 ? 2 : 1, Math.min(r, w / 2.1, h / 2.1, d / 2.1));
export const bx = (w: number, h: number, d: number) => (Math.min(w, h, d) < 0.07 ? new T.BoxGeometry(w, h, d) : rbox(w, h, d, 0.045));
/** 车床车出来的件：给一串 [半径, 高]，拐角自动倒圆。 */
export function lathe(pts: [number, number, number?][], seg = 24, r = 0.04, st = 3) { const v = pts.map((p) => new T.Vector2(p[0], p[1])), o: T.Vector2[] = []; v.forEach((p, i) => { const a = v[i - 1], b = v[i + 1]; if (!a || !b || p.x < 1e-4) { o.push(p); return; } const rr = pts[i][2] ?? r, A = p.clone().sub(a), B = b.clone().sub(p), s = p.clone().sub(A.clone().setLength(Math.min(rr, A.length() / 2.05))), e = p.clone().add(B.clone().setLength(Math.min(rr, B.length() / 2.05))); for (let k = 0; k <= st; k++) { const t = k / st; o.push(new T.Vector2((1 - t) ** 2 * s.x + 2 * t * (1 - t) * p.x + t * t * e.x, (1 - t) ** 2 * s.y + 2 * t * (1 - t) * p.y + t * t * e.y)); } }); return new T.LatheGeometry(o, seg); }
export const cy = (a: number, b: number, h: number, n = 20, r = 0.045) => (n <= 5 ? new T.CylinderGeometry(a, b, h, n) : lathe([[0, -h / 2], [b, -h / 2], [a, h / 2], [0, h / 2]], Math.max(8, n), Math.min(r, h / 3, a / 2 || 1, b / 2 || 1), Math.max(a, b) > 0.15 ? 2 : 1));
export const sp = (r: number, a = 18, b = 12) => new T.SphereGeometry(r, Math.max(10, a), Math.max(7, b));
export const co = (r: number, h: number, n = 20) => { if (n <= 5) return new T.ConeGeometry(r, h, n); const g = lathe([[0, 0], [r, 0, 0.06], [0.02, h, 0.08], [0, h]], Math.max(12, n), 0.05); g.translate(0, -h / 2, 0); return g; };
export const to = (r: number, t: number, a = 8, b = 28, arc = Math.PI * 2) => new T.TorusGeometry(r, t, a, b, arc);
export const dome = (r: number, a = 24, b = 8, t = Math.PI / 2) => new T.SphereGeometry(r, a, b, 0, Math.PI * 2, 0, t);
/** 平面图形切成的木板，立着放，厚度居中。 */
export const plate = (s: T.Shape, h: number, bev = 0.03, cs = 10) => { const g = new T.ExtrudeGeometry(s, { depth: h - bev * 2, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: 2, curveSegments: cs, bevelOffset: -bev }); g.translate(0, 0, bev - h / 2); return g; };
/** 三角屋顶。 */
export const prism = (w: number, h: number, d: number) => { const s = new T.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath(); return plate(s, d, 0.05, 2); };
export const canvas = (w: number, h: number, f: (x: CanvasRenderingContext2D) => void) => { const c = document.createElement("canvas"); c.width = w; c.height = h; f(c.getContext("2d")!); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };
/** 物件脚下的一团软影子。 */
export const blobMat = (() => { let m: T.MeshBasicMaterial | null = null; return () => (m ??= new T.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0.5, map: canvas(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 8, 32, 32, 32); g.addColorStop(0, "rgba(44,38,16,.9)"); g.addColorStop(0.55, "rgba(44,38,16,.45)"); g.addColorStop(1, "rgba(44,38,16,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }) })); })();
/** 摄影棚的光：一盏大柔光箱加暖色地面反光。 */
export function studio(r: T.WebGLRenderer) {
  const e = new T.Scene(), ball = new T.Mesh(new T.SphereGeometry(20, 24, 16), new T.ShaderMaterial({ side: T.BackSide, vertexShader: "varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "varying vec3 p;void main(){vec3 a=vec3(1.,.93,.80),b=vec3(.70,.84,.92),c=vec3(.57,.33,.14);gl_FragColor=vec4(mix(mix(c*.6,b*.85,smoothstep(-.25,.2,p.y)),a*1.15,smoothstep(.2,.9,p.y)),1.);}" })); e.add(ball);
  for (const [x, y, z, w, h, i] of [[-8, 9, 6, 7, 5, 7], [9, 7, 3, 3, 7, 3.5], [0, 10, -8, 10, 2, 3]]) { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(i, i * 0.97, i * 0.9), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); e.add(m); }
  const p = new T.PMREMGenerator(r), t = p.fromScene(e, 0.02).texture; r.toneMapping = T.NeutralToneMapping; r.toneMappingExposure = 0.95; return t;
}
