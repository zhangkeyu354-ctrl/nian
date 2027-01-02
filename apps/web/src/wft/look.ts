import * as THREE from "three";

/** 一套画面基调：天空、光、雾、描边。模型是同一批。 */
export interface Look {
  sky: [string, string, string]; fog: string; /** 从圈子再往下多远全糊进雾里 */ far: number;
  sun: string; sunPower: number; sunFrom: [number, number, number]; fill: string; ground: string; fillPower: number;
  tint: string; glow: number; cloud: string; cloudLow: string; stars: boolean; moon: boolean; ink: string | null; exposure: number; mist: number;
}
export const LOOKS: Record<"dusk" | "night" | "ink", Look> = {
  dusk: { sky: ["#6fb3d9", "#f6d3b0", "#f4a77c"], fog: "#f3c9a6", far: 26, sun: "#ffdcae", sunPower: 2.5, sunFrom: [-7, 12, 7], fill: "#dfeaff", ground: "#e9a98a", fillPower: 1.5, tint: "#ffffff", glow: .25, cloud: "#fff3e6", cloudLow: "#f0b594", stars: false, moon: false, ink: null, exposure: 1.02, mist: 1 },
  night: { sky: ["#0b1036", "#2a2f78", "#7a5aa8"], fog: "#3a3a80", far: 24, sun: "#ffe2c4", sunPower: 2.6, sunFrom: [6, 12, 4], fill: "#a9b4ff", ground: "#7a4fb0", fillPower: 1.9, tint: "#f6f2ff", glow: 1, cloud: "#8f8fdc", cloudLow: "#4a3f94", stars: true, moon: true, ink: null, exposure: 1.15, mist: .8 },
  ink: { sky: ["#efe3c8", "#f5ecd6", "#ead6b0"], fog: "#f1e5c9", far: 40, sun: "#fff6e2", sunPower: 1.5, sunFrom: [-6, 12, 7], fill: "#ffffff", ground: "#e8d6b2", fillPower: 1.9, tint: "#ffffff", glow: 0, cloud: "#fffaf0", cloudLow: "#e2cfa8", stars: false, moon: false, ink: "#3b2a26", exposure: 1.0, mist: .6 },
};

/** 天空：三段渐变的大球，不受光照 */
export function skyDome(l: Look) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { a: { value: new THREE.Color(l.sky[0]) }, b: { value: new THREE.Color(l.sky[1]) }, c: { value: new THREE.Color(l.sky[2]) } },
    vertexShader: "varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: "varying vec3 p;uniform vec3 a,b,c;void main(){float h=normalize(p).y;vec3 k=h>-.62?mix(b,a,smoothstep(-.62,-.2,h)):mix(c,b,smoothstep(-1.,-.62,h));gl_FragColor=vec4(k,1.);\n#include <colorspace_fragment>\n}",
  });
  return new THREE.Mesh(new THREE.SphereGeometry(120, 32, 24), m);
}
function canvas(n: number, draw: (c: CanvasRenderingContext2D) => void) { const el = document.createElement("canvas"); el.width = el.height = n; draw(el.getContext("2d")!); const t = new THREE.CanvasTexture(el); t.colorSpace = THREE.SRGBColorSpace; return t; }
/** 一朵软云：许多圆叠出来 */
export function cloudTexture(seed = 1) {
  let s = seed * 9301 + 7; const r = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  return canvas(256, c => { for (let i = 0; i < 46; i++) { const a = r() * 6.28, d = r() ** .7, x = 128 + Math.cos(a) * d * 88, y = 150 + Math.sin(a) * d * 34 - (1 - d) * 26, q = 16 + 34 * (1 - d * .7) * r(), g = c.createRadialGradient(x, y - q * .2, 0, x, y, q); g.addColorStop(0, "rgba(255,255,255,.5)"); g.addColorStop(.6, "rgba(255,255,255,.22)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.beginPath(); c.arc(x, y, q, 0, 7); c.fill(); } });
}
export const glowTexture = () => canvas(128, c => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(.22, "rgba(255,255,255,.55)"); g.addColorStop(.55, "rgba(255,255,255,.14)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
export const starTexture = () => canvas(64, c => { c.translate(32, 32); const g = c.createRadialGradient(0, 0, 0, 0, 0, 16); g.addColorStop(0, "#fff"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(-32, -32, 64, 64); c.fillStyle = "#fff"; c.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = i % 2 ? 4 : 30; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.fill(); });
export const ringTexture = () => canvas(128, c => { const g = c.createRadialGradient(64, 64, 34, 64, 64, 63); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(.55, "rgba(255,255,255,.55)"); g.addColorStop(.72, "rgba(255,255,255,1)"); g.addColorStop(.82, "rgba(255,255,255,.35)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
