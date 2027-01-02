import * as THREE from "three";

/** 天色：0 是黄昏，1 是深夜，中间一路渐变。越接近有人赢，天越黑。 */
const DAY = { top: "#5d9fce", mid: "#f6d0ab", low: "#ee9a76", fog: "#eebf9c", sun: "#ffd7a3", sunPower: 2.7, fill: "#dfeaff", under: "#e9a98a", fillPower: 1.55, cloud: "#fff1e2", cloudLow: "#eeb090", land: "#ffffff", body: "#ffffff", glow: .12, rim: .0, exposure: 1.02 };
const DARK: typeof DAY = { top: "#050824", mid: "#1c1f5a", low: "#4a3486", fog: "#20215a", sun: "#8fa8ff", sunPower: 1.15, fill: "#7f8fe6", under: "#3a2c78", fillPower: 1.0, cloud: "#4a50a0", cloudLow: "#262763", land: "#a3a3d6", body: "#dcd6f2", glow: 1, rim: .8, exposure: 1.3 };
/** 中间那段蓝调时刻：天边还剩一线橘粉 */
const BLUE: typeof DAY = { top: "#16306e", mid: "#454a9c", low: "#b06a92", fog: "#454888", sun: "#ffb795", sunPower: 1.45, fill: "#98a5f0", under: "#7a4f8e", fillPower: 1.1, cloud: "#8f83cc", cloudLow: "#64528f", land: "#adaede", body: "#e0d9f4", glow: .8, rim: .5, exposure: 1.14 };
const col = (k: "top" | "mid" | "low" | "fog" | "sun" | "fill" | "under" | "cloud" | "cloudLow" | "land" | "body") => { const a = new THREE.Color(DAY[k]), m = new THREE.Color(BLUE[k]), b = new THREE.Color(DARK[k]); return (t: number, to: THREE.Color) => t < .5 ? to.copy(a).lerp(m, t * 2) : to.copy(m).lerp(b, t * 2 - 1); };
export const tone = { top: col("top"), mid: col("mid"), low: col("low"), fog: col("fog"), sun: col("sun"), fill: col("fill"), under: col("under"), cloud: col("cloud"), cloudLow: col("cloudLow"), land: col("land"), body: col("body") };
export const num = (k: "sunPower" | "fillPower" | "glow" | "rim" | "exposure", t: number) => t < .5 ? DAY[k] + (BLUE[k] - DAY[k]) * t * 2 : BLUE[k] + (DARK[k] - BLUE[k]) * (t * 2 - 1);

/** 天空：三段渐变的大球，不受光照 */
export function skyDome() {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, c: { value: new THREE.Color() } },
    vertexShader: "varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: "varying vec3 p;uniform vec3 a,b,c;void main(){float h=normalize(p).y;vec3 k=h>-.72?mix(b,a,smoothstep(-.72,-.3,h)):mix(c,b,smoothstep(-1.,-.72,h));gl_FragColor=vec4(k,1.);\n#include <colorspace_fragment>\n}",
  });
  const o = new THREE.Mesh(new THREE.SphereGeometry(120, 24, 18), m); o.renderOrder = -9; o.frustumCulled = false; return o;
}
/** 模型的材质：贴图里灯窗的颜色自己会亮，入夜时边上有一圈月光 */
export interface Uni { glow: { value: number }; rim: { value: number }; rimC: { value: THREE.Color } }
export function paint(map: THREE.Texture, u: Uni, rim: number) {
  const m = new THREE.MeshLambertMaterial({ map }), k = { value: rim };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uGlow: u.glow, uRim: u.rim, uRimC: u.rimC, uK: k });
    s.fragmentShader = "uniform float uGlow,uRim,uK;uniform vec3 uRimC;\n" + s.fragmentShader.replace("#include <emissivemap_fragment>", `
      vec3 wb=texture2D(map,vMapUv).rgb;float wl=smoothstep(.5,.62,wb.g)*smoothstep(.72,.9,wb.r)*(1.-smoothstep(.36,.5,wb.b));
      totalEmissiveRadiance+=wb*vec3(1.,.78,.5)*wl*uGlow*1.9;
      float re=1.-abs(dot(normalize(normal),normalize(vViewPosition)));totalEmissiveRadiance+=(uRimC*.9+wb*.5)*pow(re,2.2)*uRim*uK+wb*uRim*uK*uK*.34;`);
  };
  m.customProgramCacheKey = () => "wft"; return m;
}

function canvas(n: number, draw: (c: CanvasRenderingContext2D) => void) { const el = document.createElement("canvas"); el.width = el.height = n; draw(el.getContext("2d")!); const t = new THREE.CanvasTexture(el); t.colorSpace = THREE.SRGBColorSpace; return t; }
/** 一朵软云：许多圆叠出来 */
export function cloudTexture(seed = 1) {
  let s = seed * 9301 + 7; const r = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  return canvas(256, c => { for (let i = 0; i < 46; i++) { const a = r() * 6.28, d = r() ** .7, x = 128 + Math.cos(a) * d * 88, y = 150 + Math.sin(a) * d * 34 - (1 - d) * 26, q = 16 + 34 * (1 - d * .7) * r(), g = c.createRadialGradient(x, y - q * .2, 0, x, y, q); g.addColorStop(0, "rgba(255,255,255,.5)"); g.addColorStop(.6, "rgba(255,255,255,.22)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.beginPath(); c.arc(x, y, q, 0, 7); c.fill(); } });
}
const radial = (n: number, stops: [number, number][], r0 = 0) => canvas(n, c => { const h = n / 2, g = c.createRadialGradient(h, h, r0 * h, h, h, h); for (const [a, o] of stops) g.addColorStop(a, `rgba(255,255,255,${o})`); c.fillStyle = g; c.fillRect(0, 0, n, n); });
export const glowTexture = () => radial(128, [[0, 1], [.22, .55], [.55, .14], [1, 0]]);
export const puffTexture = () => radial(64, [[0, .9], [.5, .6], [.8, .18], [1, 0]]);
export const ringTexture = () => radial(128, [[0, 0], [.55, .55], [.72, 1], [.82, .35], [1, 0]], .53);
const star = (c: CanvasRenderingContext2D, x: number, y: number, r: number, k = .16, n = 4) => { c.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n - Math.PI / 2, q = i % 2 ? r * k : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.fill(); };
export const starTexture = () => canvas(64, c => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 16); g.addColorStop(0, "#fff"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(0, 0, 64, 64); c.fillStyle = "#fff"; star(c, 32, 32, 30); });
/** 点得到的东西头上跳的箭头 */
export const arrowTexture = () => canvas(96, c => { c.lineJoin = "round"; c.beginPath(); c.moveTo(18, 30); c.quadraticCurveTo(48, 46, 78, 30); c.lineTo(48, 80); c.closePath(); c.lineWidth = 14; c.strokeStyle = "#2a1650"; c.stroke(); const g = c.createLinearGradient(0, 24, 0, 80); g.addColorStop(0, "#fff3b8"); g.addColorStop(1, "#ffb52e"); c.fillStyle = g; c.fill(); });
/** 施法的魔法阵：双圈、符文、两个叠起来的三角和月相 */
export const circleTexture = () => canvas(512, c => {
  c.translate(256, 256); c.strokeStyle = c.fillStyle = "#fff"; c.lineCap = "round"; const ring = (r: number, w: number) => { c.lineWidth = w; c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); };
  c.shadowColor = "#fff"; c.shadowBlur = 12; ring(244, 5); ring(232, 1.5); ring(186, 3); ring(92, 3); ring(84, 1.5);
  for (let k = 0; k < 2; k++) { c.lineWidth = 3; c.beginPath(); for (let i = 0; i < 4; i++) { const a = i * 2.0944 + k * Math.PI - Math.PI / 2; c.lineTo(Math.cos(a) * 184, Math.sin(a) * 184); } c.stroke(); }
  for (let i = 0; i < 6; i++) { c.save(); c.rotate(i * 1.0472 + Math.PI / 2); c.translate(0, -138); c.beginPath(); c.arc(0, 0, 15, 0, 7); c.lineWidth = 2; c.stroke(); c.globalAlpha = .9; c.beginPath(); c.arc(0, 0, 11, -1.57, 1.57); c.quadraticCurveTo((i - 2.5) * 4, 0, 0, -11); c.fill(); c.restore(); }
  // 符文：几笔直线拼的，不是任何真文字
  for (let i = 0; i < 24; i++) { c.save(); c.rotate(i * 2 * Math.PI / 24); c.translate(0, -209); c.lineWidth = 3.4; c.beginPath(); const q = (i * 7 + 3) % 6; c.moveTo(0, -11); c.lineTo(0, 11); if (q & 1) { c.moveTo(0, -10); c.lineTo(8, -2); } if (q & 2) { c.moveTo(0, 0); c.lineTo(-8, 7); } if (q & 4) { c.moveTo(-7, -9); c.lineTo(7, -9); } if (!q) { c.moveTo(-7, 0); c.lineTo(7, 0); } c.stroke(); c.restore(); }
  star(c, 0, 0, 66, .32, 8); c.globalCompositeOperation = "destination-out"; c.shadowBlur = 0; c.beginPath(); c.arc(0, 0, 17, 0, 7); c.fill(); c.globalCompositeOperation = "source-over"; c.beginPath(); c.arc(0, 0, 8, 0, 7); c.fill();
});
/** 往上冒的光柱 */
export const beamTexture = () => canvas(128, c => { const im = c.createImageData(128, 128); for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const u = x / 127, v = y / 127, s = .62 + .38 * Math.sin(u * 50.3) * Math.sin(u * 18.9 + 1), a = v ** 1.5 * s * (v > .97 ? (1 - v) / .03 : 1); im.data.set([255, 255, 255, a * 255], (y * 128 + x) * 4); } c.putImageData(im, 0, 0); });
/** 蛛网：八根骨架、五圈下垂的丝、几滴露珠 */
export const webTexture = (dark: boolean) => canvas(256, c => { c.translate(128, 128); if (dark) { const g = c.createRadialGradient(0, 0, 10, 0, 0, 122); g.addColorStop(0, "#1a0f33"); g.addColorStop(.85, "#0b0618e8"); g.addColorStop(1, "#0b061800"); c.fillStyle = g; c.fillRect(-128, -128, 256, 256); } c.strokeStyle = dark ? "#c08bff" : "#f1f4ff"; c.lineWidth = 2.6; c.lineCap = "round"; const n = 9, a = (i: number) => i * 2 * Math.PI / n + .2; for (let i = 0; i < n; i++) { c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a(i)) * 120, Math.sin(a(i)) * 120); c.stroke(); } c.lineWidth = 2; for (const r of [20, 40, 62, 86, 110]) { c.beginPath(); for (let i = 0; i <= n; i++) { const p = [Math.cos(a(i)) * r, Math.sin(a(i)) * r], m = a(i) - Math.PI / n; if (!i) c.moveTo(p[0], p[1]); else c.quadraticCurveTo(Math.cos(m) * r * .78, Math.sin(m) * r * .78, p[0], p[1]); } c.stroke(); } c.fillStyle = "#fff"; for (let i = 0; i < 14; i++) { const r = 30 + i * 6.2, q = a(i * 4); c.beginPath(); c.arc(Math.cos(q) * r, Math.sin(q) * r, 2.6, 0, 7); c.fill(); } });
export const lockTexture = () => canvas(128, c => { c.lineCap = "round"; c.strokeStyle = "#2a1650"; c.lineWidth = 20; c.beginPath(); c.arc(64, 50, 22, Math.PI, 0); c.lineTo(86, 66); c.moveTo(42, 50); c.lineTo(42, 66); c.stroke(); c.strokeStyle = "#ffe5a0"; c.lineWidth = 10; c.stroke(); c.fillStyle = "#2a1650"; c.beginPath(); c.roundRect(26, 56, 76, 62, 14); c.fill(); const g = c.createLinearGradient(0, 60, 0, 114); g.addColorStop(0, "#ffd777"); g.addColorStop(1, "#d98a2b"); c.fillStyle = g; c.beginPath(); c.roundRect(32, 62, 64, 50, 10); c.fill(); c.fillStyle = "#4a2547"; c.beginPath(); c.arc(64, 82, 8, 0, 7); c.fill(); c.fillRect(60, 84, 8, 17); });
/** 骰子的一面 */
export const dieTexture = (n: number) => canvas(128, c => { c.fillStyle = "#fff6df"; c.fillRect(0, 0, 128, 128); c.strokeStyle = "#e0ad52"; c.lineWidth = 9; c.strokeRect(4, 4, 120, 120); c.fillStyle = "#7c2f6e"; const P = [[], [[0, 0]], [[-1, -1], [1, 1]], [[-1, -1], [0, 0], [1, 1]], [[-1, -1], [1, 1], [-1, 1], [1, -1]], [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], [[-1, -1], [1, 1], [-1, 1], [1, -1], [-1, 0], [1, 0]]][n]; for (const [x, y] of P) star(c, 64 + x * 30, 64 + y * 30, 17, .5, 5); });
