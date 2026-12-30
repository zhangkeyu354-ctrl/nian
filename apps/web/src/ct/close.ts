/** 近景：升城市的时候镜头落到岛上，绕着工地转。地块和棋子是真的立体模型，开头和结尾的机位跟平时的斜俯视完全对齐，所以看不出换了画法。只在要用时才下载。 */
import * as THREE from "three";
import { SEA } from "./water.ts";
export interface Scene3 {
  tiles: { name: string; x: number; y: number; tall: number }[]; coasts: { name: string; x: number; y: number }[]; tokens: { n: number; x: number; y: number }[]; piers: { x: number; y: number; d: number; t: number }[];
  roads: { x: number; y: number; a: number; c: string }[]; builds: { v: number; x: number; y: number; c: string; city: boolean }[]; robber: { x: number; y: number }; hx: Float32Array; count: number;
}
export interface View { k: number; x: number; y: number }
export interface Pad { t: number; r: number; b: number; l: number }
/** 模型里颜色的排法，和出图脚本一致 */
const SETS = ["red", "blue", "white", "orange", "green", "purple"], TOP = .13, EL0 = 52 * Math.PI / 180, S52 = Math.sin(EL0), C52 = Math.cos(EL0), BASE = "/assets/ct/3d/", VER = "?v=1", BIG = { settlement: 1.2, city: 1.14, road: 1.1, token: 1.24 };
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a: number, b: number, t: number) => a + (b - a) * t, soft = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
/** 一串关键点之间平滑地走，不会冲过头，也不会在每个点上停一下 */
function track(ks: [number, number][], u: number) {
  if (u <= ks[0][0]) return ks[0][1]; const n = ks.length - 1; if (u >= ks[n][0]) return ks[n][1]; let i = 0; while (u > ks[i + 1][0]) i++;
  const s = (j: number) => (ks[j + 1][1] - ks[j][1]) / (ks[j + 1][0] - ks[j][0]), m = (j: number) => { if (j === 0 || j === n) return 0; const a = s(j - 1), b = s(j); return a * b <= 0 ? 0 : 2 * a * b / (a + b); }, w = ks[i + 1][0] - ks[i][0], t = (u - ks[i][0]) / w, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * ks[i][1] + (t3 - 2 * t2 + t) * w * m(i) + (3 * t2 - 2 * t3) * ks[i + 1][1] + (t3 - t2) * w * m(i + 1);
}
// ---------- 模型 ----------
interface Model { geos: THREE.BufferGeometry[] }
const files = new Map<string, Promise<Model>>();
async function read(name: string): Promise<Model> {
  const r = await fetch(BASE + name + ".bin" + VER); if (!r.ok || !r.body) throw new Error("没取到 " + name); const raw = await r.arrayBuffer(), z = new Uint8Array(raw, 0, 2), buf = z[0] === 0x1f && z[1] === 0x8b ? await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer() : raw;
  const [n, m, sets] = new Uint32Array(buf, 0, 3); let o = 16; const p = new THREE.InterleavedBuffer(new Int16Array(buf, o, n * 4), 4); o += n * 8; const q = new THREE.InterleavedBuffer(new Int8Array(buf, o, n * 4), 4); o += n * 4; const col = Array.from({ length: sets }, (_, i) => new THREE.BufferAttribute(new Uint8Array(buf, o + i * n * 4, n * 4), 4, true)); o += n * 4 * sets; const all = new Uint32Array(buf, o, m), ix = new THREE.BufferAttribute(n < 65536 ? new Uint16Array(all) : all, 1), pos = new THREE.InterleavedBufferAttribute(p, 3, 0), grow = new THREE.InterleavedBufferAttribute(p, 1, 3), nor = new THREE.InterleavedBufferAttribute(q, 3, 0, true), glow = new THREE.InterleavedBufferAttribute(q, 1, 3, true);
  return { geos: col.map(c => { const g = new THREE.BufferGeometry(); g.setIndex(ix); g.setAttribute("position", pos); g.setAttribute("grow", grow); g.setAttribute("normal", nor); g.setAttribute("glow", glow); g.setAttribute("tint", c); g.computeBoundingSphere(); return g; }) };
}
const model = (name: string) => { let p = files.get(name); if (!p) { p = read(name); p.catch(() => files.delete(name)); files.set(name, p); } return p; };
// ---------- 上色 ----------
/** 和出图时同一套显影：AgX 加高反差 */
const LOOK = `vec3 look(vec3 c){c=max(c*EXPO,vec3(0.));
c=mat3(.6274,.0691,.0164,.3293,.9195,.0880,.0433,.0113,.8956)*c;
c=mat3(.856627153,.137318973,.111898213,.0951212405,.761241991,.0767994186,.0482516061,.101439036,.811302368)*c;
c=clamp((log2(max(c,1e-10))+12.47393)/16.500009,0.,1.);
vec3 x=c,x2=x*x,x4=x2*x2;c=15.5*x4*x2-40.14*x4*x+31.96*x4-6.868*x2*x+.4298*x2+.1191*x-.00232;
c=clamp(c,0.,1.);float l=dot(c,vec3(.2126,.7152,.0722));c=pow(c,vec3(1.32))*1.13;c=l+(c-l)*1.0;
c=mat3(1.12710058,-.14132976,-.14132976,-.11060664,1.15782370,-.11060664,-.01649394,-.01649394,1.25193641)*c;c=pow(max(c,vec3(0.)),vec3(2.2));
c=mat3(1.6605,-.1246,-.0182,-.5876,1.1329,-.1006,-.0728,-.0083,1.1187)*c;return pow(clamp(c,0.,1.),vec3(1./2.2));}`.replace("EXPO", "1.21");
const AIR = `const vec3 SUN=vec3(-.528,.591,.610);
vec3 air(vec3 d){float y=max(d.y,0.);vec3 c=mix(vec3(.86,.95,.95),vec3(.45,.73,.86),smoothstep(0.,.28,y));c=mix(c,vec3(.20,.48,.72),smoothstep(.2,.95,y));float s=max(dot(d,normalize(vec3(-.62,.34,-.7))),0.);return c+vec3(1.,.86,.62)*(pow(s,6.)*.16+pow(s,90.)*.4);}`;
type U = { uU: { value: number }; uMode: { value: number } };
/** 挡在镜头和工地中间的树、山头往下缩，让出视线 */
const DUCK = `if(uMode>1.5&&uMode<2.5&&uEye.w>.01){vec3 wp=(modelMatrix*vec4(transformed,1.)).xyz;vec2 q=wp.xz-uEye.xz,e=normalize(uCam.xz-uEye.xz);float t=dot(q,e),sd=abs(q.x*e.y-q.y*e.x),f=smoothstep(.15,.38,t)*(1.-smoothstep(1.5,2.3,t))*(1.-smoothstep(.42,.98,sd-t*.10))*uEye.w,up=max(0.,wp.y-.16);transformed.y-=up*f*.84/length(modelMatrix[1].xyz);}`, EYES = "uniform vec4 uEye;uniform vec3 uCam;";
const GROW = `float gu=clamp((uU*1.24-grow/32767.)/.24,0.,1.);if(uMode<.5){float e=1.-(1.-gu)*(1.-gu)*(1.-gu*1.55*(1.-gu));transformed.y+=(1.-min(1.,gu*gu*1.32))*8192.*.62*step(gu,.87)+step(.87,gu)*sin((gu-.87)/.13*3.1416)*8192.*.018;transformed*=mix(.72,1.,min(1.,gu*2.2));}else if(uMode<1.5){float v=clamp((uU*1.3-(1.-grow/32767.))/.3,0.,1.);transformed.y+=v*v*8192.*.5;transformed.xz*=1.+v*.35;gu=1.-step(.98,v);}else{gu=step(grow/32767.,uU+.0001);transformed.y+=(1.-gu)*8192.;}if(gu<=.0)transformed=vec3(0.,-90000.,0.);${DUCK}`;
function paint(extra: THREE.MeshLambertMaterialParameters = {}, own?: U) {
  const m = new THREE.MeshLambertMaterial(extra), u: U = own ?? { uU: { value: 9 }, uMode: { value: 2 } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, { uEye: EYE, uCam: CAM }); s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 tint;attribute float grow;attribute float glow;uniform float uU;uniform float uMode;" + EYES + "varying vec3 vC;varying vec4 vK;varying vec3 vW;").replace("#include <begin_vertex>", "#include <begin_vertex>\n" + GROW + "float aa=floor(tint.a*255.+.5);vC=pow(tint.rgb,vec3(2.2));vK=vec4(floor(aa/16.)/15.,mod(aa,16.)/15.,max(glow,0.),0.);").replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
varying vec3 vC;varying vec4 vK;varying vec3 vW;uniform float uFlash;${LOOK}${AIR}
float hh(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float nn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}`)
      .replace("#include <color_fragment>", "float gr=nn(vW*46.)*.6+nn(vW*17.)*.4;diffuseColor.rgb=vC*(.80+.40*gr);diffuseColor.a*=smoothstep(.02,.9,vK.y);")
      .replace("#include <aomap_fragment>", "float ao=vK.x;reflectedLight.indirectDiffuse*=ao*ao*.75+.25*ao;reflectedLight.directDiffuse*=mix(.55,1.,ao);reflectedLight.indirectDiffuse+=vC*vK.z*2.6;")
      .replace("#include <opaque_fragment>", "float fz=smoothstep(7.,26.,length(vW-cameraPosition)*uFlash);gl_FragColor=vec4(mix(look(outgoingLight),air(vec3(0.,.02,-1.)),fz*.6),diffuseColor.a);").replace("#include <tonemapping_fragment>", "").replace("#include <colorspace_fragment>", ""); s.uniforms.uFlash = HAZE;
  }; m.customProgramCacheKey = () => "ct-paint"; return { m, u };
}
const HAZE = { value: 0 }, EYE = { value: new THREE.Vector4() }, CAM = { value: new THREE.Vector3() };
function shade(u: U) { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); m.onBeforeCompile = s => { Object.assign(s.uniforms, u, { uEye: EYE, uCam: CAM }); s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float grow;uniform float uU;uniform float uMode;" + EYES).replace("#include <begin_vertex>", "#include <begin_vertex>\n" + GROW); }; m.customProgramCacheKey = () => "ct-shade"; return m; }
// ---------- 烟、木屑、星星 ----------
const MAX = 520;
class Puffs {
  private a = new THREE.BufferAttribute(new Float32Array(MAX * 4), 4); private b = new THREE.BufferAttribute(new Float32Array(MAX * 4), 4); private c = new THREE.BufferAttribute(new Float32Array(MAX * 4), 4); private i = 0; readonly mesh: THREE.Points; readonly u = { uT: { value: 0 }, uPx: { value: 500 } };
  constructor() {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(MAX * 3), 3)); g.setAttribute("a", this.a); g.setAttribute("b", this.b); g.setAttribute("c", this.c); this.a.array.fill(-99);
    // a：起点和出生时刻；b：速度和寿命；c：颜色、大小（负的是星星）
    const m = new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, vertexShader: `attribute vec4 a,b,c;uniform float uT,uPx;varying vec4 vC;varying float vS;varying float vR;void main(){float s=uT-a.w,u=s/b.w;if(u<0.||u>1.){gl_Position=vec4(9.);gl_PointSize=0.;return;}float r=abs(c.w),big=step(.05,r);vec3 p=a.xyz;if(c.w<0.){p+=b.xyz*s*(1.-u*.35);p.y-=.35*s*s;}else if(big>.5){float d=(1.-exp(-s*3.4))/3.4;p+=b.xyz*d;p.y+=s*.05;r*=.45+1.1*(1.-pow(1.-u,3.));}else{p+=b.xyz*s;p.y-=1.6*s*s;p.y=max(p.y,${(TOP + .01).toFixed(2)});}
vec4 e=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*e;gl_PointSize=max(1.,r*uPx*projectionMatrix[1][1]/-e.z);vS=c.w<0.?1.:big>.5?0.:2.;vR=fract(a.x*37.+a.z*91.+b.x*13.);float k=c.w<0.?sin(u*3.1416)*(.6+.4*sin(s*30.+vR*9.)):big>.5?smoothstep(0.,.12,u)*(1.-u)*(1.-u)*.62:1.-smoothstep(.7,1.,u);vC=vec4(c.rgb,k);}`,
      fragmentShader: `varying vec4 vC;varying float vS;varying float vR;void main(){vec2 p=gl_PointCoord*2.-1.;float d=length(p);if(vS<.5){float an=atan(p.y,p.x)+vR*6.3;float e=d*(1.+.13*sin(an*3.)+.08*sin(an*7.+vR*20.));float k=1.-smoothstep(.25,1.,e);if(k<.01)discard;gl_FragColor=vec4(vC.rgb*(.80+.26*smoothstep(.7,-.8,p.x+p.y)),k*vC.a);}else if(vS<1.5){float k=max(0.,1.-abs(p.x)*abs(p.y)*26.-d)*1.5+max(0.,1.-d*2.6);if(k<.01)discard;gl_FragColor=vec4(mix(vC.rgb,vec3(1.),clamp(1.-d*2.4,0.,1.)),min(1.,k)*vC.a);}else{if(max(abs(p.x),abs(p.y)*1.8)>.9)discard;gl_FragColor=vC;}}` });
    this.mesh = new THREE.Points(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 9;
  }
  add(t: number, p: number[], v: number[], life: number, c: THREE.Color, r: number) { const i = this.i++ % MAX; this.a.setXYZW(i, p[0], p[1], p[2], t); this.b.setXYZW(i, v[0], v[1], v[2], life); this.c.setXYZW(i, c.r, c.g, c.b, r); this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true; }
}
const tone = (h: string) => { const n = parseInt(h.slice(1), 16), c = new THREE.Color(); c.r = (n >> 16 & 255) / 255; c.g = (n >> 8 & 255) / 255; c.b = (n & 255) / 255; return c; };
/** 显卡能不能干这个活：软件模拟的不用 */
export function able() { const g = document.createElement("canvas").getContext("webgl2"); if (!g) return false; const x = g.getExtension("WEBGL_debug_renderer_info"), n = String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER)); g.getExtension("WEBGL_lose_context")?.loseContext(); return !/swiftshader|llvmpipe|software|basic render/i.test(n) || !!(window as unknown as { ctForce3d?: boolean }).ctForce3d; }
/** 一场近景 */
interface Shot { from: View; to: () => View; pad: Pad; p: { x: number; y: number }; at: number; dur: number; side: number; tall: (a: number) => number; done: number[] }
export class Close {
  readonly canvas = document.createElement("canvas"); private r: THREE.WebGLRenderer; private scene = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(40, 1, .05, 200); private sun = new THREE.DirectionalLight("#ffffff", 5); private land = new THREE.Group(); private men = new THREE.Group(); private puffs = new Puffs(); private shot: Shot | null = null; private w = 0; private h = 0; private ratio = 0; private times: number[] = []; private last = 0; private sails: THREE.Object3D[] = []; dead = false; busy = false;
  private solid = paint(); private solidShade = shade(this.solid.u); private firm = paint({}, { uU: { value: 9 }, uMode: { value: 3 } }); private shoreMat = paint({ transparent: true }); private seaU = { t: { value: 0 }, hx: { value: [] as THREE.Vector3[] }, cnt: { value: 0 }, night: { value: 0 }, haze: HAZE }; private old: { o: THREE.Mesh; u: U }; private neu: { o: THREE.Mesh; u: U }; private scaf = new THREE.Group(); private scafU: U = { uU: { value: 0 }, uMode: { value: 0 } }; private ring: THREE.Mesh; private blank = new THREE.BufferGeometry(); private signs = new Map<number, THREE.CanvasTexture>();
  constructor(private host: HTMLElement) {
    const c = this.canvas; c.className = "ct-c ct-close"; c.style.opacity = "0"; c.style.pointerEvents = "none"; const r = this.r = new THREE.WebGLRenderer({ canvas: c, antialias: true, powerPreference: "high-performance" }); r.outputColorSpace = THREE.LinearSRGBColorSpace; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = false; c.addEventListener("webglcontextlost", () => { this.dead = true; this.end(); });
    const s = this.sun; s.color.setRGB(1, .87, .66); s.castShadow = true; s.shadow.mapSize.set(2048, 2048); s.shadow.bias = -.0006; s.shadow.normalBias = .012; const q = s.shadow.camera; q.left = q.bottom = -2.7; q.right = q.top = 2.7; q.near = .5; q.far = 14; const sky = new THREE.AmbientLight(); sky.color.setRGB(.60, .74, 1); sky.intensity = 1.9; const rim = new THREE.DirectionalLight(); rim.color.setRGB(.62, .76, 1); rim.intensity = .7; rim.position.set(.38, .55, -.75);
    this.scene.add(s, s.target, sky, rim, this.land, this.men, this.puffs.mesh, this.scaf);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(90, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { t: this.seaU.t }, vertexShader: "varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: `varying vec3 d;uniform float t;${AIR}
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
void main(){vec3 v=normalize(d);vec3 c=air(v);if(v.y>.0){vec2 g=v.xz/(v.y+.16)*1.15+t*.006;float k=smoothstep(.50,.72,fb(g))*smoothstep(.0,.14,v.y),e=fb(g+vec2(-.10,.10));c=mix(c,mix(vec3(.80,.88,.93),vec3(1.,.99,.95),smoothstep(.75,.45,e)),k*.9);}gl_FragColor=vec4(c,1.);}` })); dome.renderOrder = -2; this.scene.add(dome);
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(170, 170), new THREE.ShaderMaterial({ uniforms: this.seaU, vertexShader: "varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}", fragmentShader: `varying vec3 w;uniform float haze;${SEA}${AIR}
void main(){vec2 g=vec2(w.x,-w.z);float d;vec3 c=sea(g,d);vec3 e=cameraPosition-w;float far=length(e);e/=far;float f=pow(1.-max(e.y,0.),4.)*haze;
vec2 k=vec2(fb(g*2.6+t*.2),fb(g*2.6+9.-t*.17))-.47;vec3 nm=normalize(vec3(k.x*.55,1.,k.y*.55));vec3 rf=reflect(-e,nm);rf.y=abs(rf.y);c=mix(c,air(rf),clamp(f*1.15,0.,.78));
vec3 hv=normalize(e+normalize(vec3(-.62,.42,-.7)));c+=vec3(1.,.93,.75)*pow(max(dot(hv,nm),0.),210.)*.8*haze;c=mix(c,vec3(.86,.95,.95),smoothstep(12.,60.,far)*haze);gl_FragColor=vec4(c,1.);}` })); sea.rotation.x = -Math.PI / 2; sea.position.y = -.004; sea.renderOrder = -1; this.scene.add(sea);
    const make = () => { const u: U = { uU: { value: 0 }, uMode: { value: 0 } }, o = new THREE.Mesh(this.blank, paint({}, u).m); o.customDepthMaterial = shade(u); o.castShadow = o.receiveShadow = true; this.scene.add(o); return { o, u }; }; this.old = make(); this.neu = make();
    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { u: { value: 0 }, c: { value: new THREE.Color() } }, vertexShader: "varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "varying vec2 p;uniform float u;uniform vec3 c;void main(){float d=length(p),r=u*.95,a=(smoothstep(r-.16,r,d)*(1.-smoothstep(r,r+.03,d))+smoothstep(r*.72-.05,r*.72,d)*(1.-smoothstep(r*.72,r*.72+.02,d))*.6)*(1.-u);if(a<.01)discard;gl_FragColor=vec4(mix(c,vec3(1.,.95,.75),.45),a);}" })); this.ring.rotation.x = -Math.PI / 2; this.ring.visible = false; this.ring.renderOrder = 5; this.scene.add(this.ring); host.append(c);
  }
  private mesh(m: Model, x: number, y: number, z: number, s = 1, turn = 0, set = 0, mat = this.firm.m) { const o = new THREE.Mesh(m.geos[set] ?? m.geos[0], mat); o.scale.setScalar(s / 8192); o.position.set(x, z, -y); o.rotation.y = turn; o.castShadow = o.receiveShadow = true; if (mat === this.solid.m) o.customDepthMaterial = this.solidShade; o.matrixAutoUpdate = false; o.updateMatrix(); return o; }
  /** 把整座岛摆出来；第一次会下载模型，要几秒 */
  async setLand(s: Scene3, art: (k: string) => CanvasImageSource | null) {
    const all = await Promise.all([...new Set([...s.tiles.map(t => t.name), ...s.coasts.map(c => c.name), ...s.tokens.map(t => "token-" + t.n), "pier", "sails", "scaf", "robber", "city", "settlement", "road"])].map(async k => [k, await model(k)] as const)), M = new Map(all); if (this.dead) return; this.land.clear(); this.sails = [];
    for (const t of s.tiles) { this.land.add(this.mesh(M.get(t.name)!, t.x, t.y, 0, 1, 0, 0, this.solid.m)); if (t.name === "tile-fields-0") { const o = this.mesh(M.get("sails")!, t.x + .45, t.y + .40 - .16, .60, 1.45, 0, 0, this.solid.m); o.matrixAutoUpdate = true; this.sails.push(o); this.land.add(o); } }
    for (const c of s.coasts) { const o = this.mesh(M.get(c.name)!, c.x, c.y, 0, 1, 0, 0, this.shoreMat.m); o.castShadow = false; this.land.add(o); } for (const t of s.tokens) this.land.add(this.mesh(M.get("token-" + t.n)!, t.x, t.y, TOP, BIG.token));
    for (const q of s.piers) { const a = q.d * Math.PI / 3, x = q.x + Math.cos(a) * .55, y = q.y + Math.sin(a) * .55; this.land.add(this.mesh(M.get("pier")!, q.x, q.y, 0, 1, a)); const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.sign(q.t, art) })); o.scale.set(.76 * 1.12, .8 * 1.12, 1); o.position.set(x, .10 + .34 * 1.12 * C52, -y); this.land.add(o); }
    this.scaf.clear(); const g = M.get("scaf")!.geos[0], sm = paint({}, this.scafU).m, sd = shade(this.scafU); for (let i = 0; i < 4; i++) { const o = new THREE.Mesh(g, sm); o.customDepthMaterial = sd; o.scale.setScalar(1 / 8192); const a = i * Math.PI / 2; o.rotation.y = a; o.position.set(Math.sin(a) * .40, 0, Math.cos(a) * .40); o.castShadow = o.receiveShadow = true; this.scaf.add(o); } this.scaf.visible = false;
    this.seaU.hx.value = Array.from({ length: 40 }, (_, i) => new THREE.Vector3(s.hx[i * 3], s.hx[i * 3 + 1], i < s.count ? 1 : 0)); this.seaU.cnt.value = s.count; this.M = M; this.tall = s.tiles;
  }
  private M: Map<string, Model> | null = null; private tall: Scene3["tiles"] = []; get ready() { return !!this.M && !this.dead; }
  private sign(t: number, art: (k: string) => CanvasImageSource | null) {
    const hit = this.signs.get(t); if (hit) return hit; const c = document.createElement("canvas"), g = c.getContext("2d")!, W = c.width = 256, H = c.height = Math.round(256 * .8 / .76), m = art("sign-" + (t < 0 ? 5 : t)), r = W * .265 / .76; if (m) g.drawImage(m, 0, 0, W, H); g.translate(W / 2, H / 2 + (.34 - .36) * C52 * W / .76); g.fillStyle = "#2f1a0b"; g.textAlign = "center"; g.textBaseline = "middle";
    if (t < 0) { g.font = `800 ${r}px "CT Title", Georgia, serif`; g.fillText("3:1", 0, r * .06); } else { const i = art(["wood", "brick", "wool", "wheat", "ore"][t]); if (i) g.drawImage(i, -r * .74, -r * 1.06, r * 1.48, r * 1.48); g.font = `800 ${r * .74}px "CT Title", Georgia, serif`; g.lineWidth = r * .2; g.lineJoin = "round"; g.strokeStyle = "#fff6dc"; g.strokeText("2:1", 0, r * .56); g.fillText("2:1", 0, r * .56); } const x = new THREE.CanvasTexture(c); this.signs.set(t, x); return x;
  }
  private setMen(s: Pick<Scene3, "roads" | "builds" | "robber">, hide: number) { const M = this.M!; this.men.clear(); for (const r of s.roads) this.men.add(this.mesh(M.get("road")!, r.x, r.y, TOP, BIG.road, r.a, SETS.indexOf(r.c))); for (const b of s.builds) if (b.v !== hide) { const k = b.city ? "city" : "settlement"; this.men.add(this.mesh(M.get(k)!, b.x, b.y, TOP, BIG[k], 0, SETS.indexOf(b.c))); } this.men.add(this.mesh(M.get("robber")!, s.robber.x, s.robber.y, TOP)); }
  private fit() { const w = this.host.clientWidth, h = this.host.clientHeight, q = Math.min(this.ratio || (Math.max(w, h) > 1100 ? 1.5 : 1.75), devicePixelRatio || 1); if (w !== this.w || h !== this.h || q !== this.r.getPixelRatio()) { this.w = w; this.h = h; this.r.setPixelRatio(q); this.r.setSize(w, h, false); this.cam.aspect = w / h; } this.puffs.u.uPx.value = h * q / 2; }
  /** 先把着色器编好、显存传好，免得开拍那一下卡住 */
  async warm(s: Scene3) { if (!this.ready) return; this.fit(); this.setMen(s, -1); const c = s.builds[0]?.c ?? "red"; this.dress(0, 0, c); this.pose({ k: this.h / 10, x: this.w / 2, y: this.h / 2 }, .5, 1, { x: 0, y: 0 }, { t: 0, r: 0, b: 0, l: 0 }, () => 0); this.scaf.visible = true; try { await this.r.compileAsync(this.scene, this.cam); } catch { /* 开拍时再编 */ } if (this.dead || this.busy) return; this.r.shadowMap.needsUpdate = true; this.r.render(this.scene, this.cam); this.scaf.visible = false; }
  private dress(x: number, y: number, c: string) { const i = SETS.indexOf(c), M = this.M!; this.old.o.geometry = M.get("settlement")!.geos[i]; this.neu.o.geometry = M.get("city")!.geos[i]; this.old.o.scale.setScalar(BIG.settlement / 8192); this.neu.o.scale.setScalar(BIG.city / 8192); for (const q of [this.old.o, this.neu.o, this.scaf]) q.position.set(x, TOP, -y); this.ring.position.set(x, TOP + .035, -y); this.ring.scale.setScalar(1.15); }
  /** 把镜头放好。u 0 和 1 时和平面画法的机位一模一样 */
  private pose(v: View, wide: number, side: number, p: { x: number; y: number }, pad: Pad, tall: (a: number) => number, u = wide, now = 0) {
    const w = this.w, h = this.h, px = pad.l + (w - pad.l - pad.r) / 2, py = pad.t + (h - pad.t - pad.b) / 2, aw = w - pad.l - pad.r, ah = h - pad.t - pad.b, k0 = v.k; // k：看的那一点上，一格地是多少画面点
    const near = Math.min(aw / 1.38, ah / 1.42), az = track([[0, 0], [.20, side - 58], [.50, side - 4], [.82, side + 48], [1, 0]], u) * Math.PI / 180, low = track([[0, 52], [.20, 25], [.46, 19], [.72, 22], [.84, 27], [1, 52]], u) * Math.PI / 180, el = Math.max(low, wide * Math.atan2(tall(az) * .75 - .08, .86)), f = track([[0, 0], [.18, 1], [.84, 1], [1, 0]], u), k = Math.exp(lerp(Math.log(k0), Math.log(near * track([[0, .9], [.24, .86], [.72, 1.14], [.84, 1.04], [1, .9]], u)), f)), fov = lerp(5, 38, f * f) * Math.PI / 180, d = h / 2 / Math.tan(fov / 2) / k;
    // 起点看的是屏幕正中那块地，近景看的是房子，连同让出界面的偏移一起过渡
    const gx = (w / 2 - v.x) / v.k, gy = (v.y - h / 2 - TOP * v.k * C52) / (v.k * S52), g = track([[0, 0], [.17, 1], [.85, 1], [1, 0]], u), tx = lerp(gx, p.x, g), ty = lerp(gy, p.y, g), tz = TOP + track([[0, 0], [.2, .20], [.5, .24], [.68, .40], [.82, .34], [1, 0]], u), c = this.cam;
    void now; c.fov = fov * 180 / Math.PI; c.near = Math.max(.05, d - 14); c.far = d + 100; c.position.set(tx + Math.sin(az) * Math.cos(el) * d, tz + Math.sin(el) * d, -ty + Math.cos(az) * Math.cos(el) * d); c.lookAt(tx, tz, -ty); const ox = (px - w / 2) * g, oy = (py - h / 2) * g; if (Math.abs(ox) + Math.abs(oy) > .5) c.setViewOffset(w, h, -ox, -oy, w, h); else c.clearViewOffset(); c.updateProjectionMatrix(); HAZE.value = clamp((52 - el * 180 / Math.PI) / 18) * f; EYE.value.set(p.x, 0, -p.y, f); CAM.value.copy(c.position);
    this.sun.target.position.set(p.x, 0, -p.y); this.sun.position.set(p.x - .528 * 7, .591 * 7, -p.y + .61 * 7);
  }
  /** 开拍：把 v 处的村庄拆了盖成城市。to 问收尾时镜头该停在哪 */
  start(s: Pick<Scene3, "roads" | "builds" | "robber">, q: { v: number; x: number; y: number; c: string }, from: View, to: () => View, pad: Pad, now: number, dur: number) {
    this.fit(); this.setMen(s, q.v); this.dress(q.x, q.y, q.c); (this.ring.material as THREE.ShaderMaterial).uniforms.c.value = tone({ red: "#c22a1e", blue: "#2468c4", orange: "#e87a12", white: "#efe6d2", green: "#2f8f3f", purple: "#7f45b8" }[q.c] ?? "#ffffff");
    // 镜头朝哪边转：挑两边地势低的那边进
    const high = (a: number) => { const x = q.x + Math.sin(a) * .8, y = q.y - Math.cos(a) * .8; let z = 0; for (const t of this.tall) { const d = Math.hypot(t.x - x, t.y - y); z = Math.max(z, t.tall * clamp(1.5 - d * 1.05)); } return z; }, deg = Math.PI / 180, cost = (c: number) => [-58, -35, -10, 15, 35, 52].reduce((n, a) => n + high((c + a) * deg) ** 2, 0) + Math.abs(c) * .003, side = [-75, -50, -25, 0, 25, 50, 75].reduce((a, b) => cost(b) < cost(a) ? b : a);
    this.shot = { from: { ...from }, to, pad, p: { x: q.x, y: q.y }, at: now, dur, side, tall: high, done: [] }; this.busy = true; this.times = []; this.last = 0; this.canvas.style.opacity = "0";
  }
  end() { this.shot = null; this.busy = false; this.canvas.style.opacity = "0"; this.scaf.visible = false; }
  /** 这台机器带不动 */
  get slow() { return this.times.length > 20 && this.times.slice(5).reduce((a, b) => a + b, 0) / (this.times.length - 5) > 55; }
  /** 画一帧；返回现在是不是把下面的平面画面全盖住了 */
  draw(now: number): boolean {
    const s = this.shot; if (!s || this.dead) return false; const u = (now - s.at) / s.dur; if (u >= 1) { this.end(); return false; } this.fit(); if (this.last) this.times.push(now - this.last); this.last = now;
    // 画面跟不上就先降清晰度
    if (this.times.length === 14 && !this.ratio && this.times.slice(4).reduce((a, b) => a + b, 0) / 10 > 30) this.ratio = 1;
    const S = (a: number, b: number) => clamp((u - a) / (b - a)), T = now / 1000, once = (at: number, i: number, f: () => void) => { if (u >= at && !s.done.includes(i)) { s.done.push(i); f(); } }, P = s.p, X = P.x, Z = -P.y;
    this.pose(u < .5 ? s.from : s.to(), clamp(Math.min(u / .1, (1 - u) / .1)), s.side, P, s.pad, s.tall, clamp((u - .035) / .925), now);
    this.old.u.uMode.value = 1; this.old.u.uU.value = S(.14, .27); this.old.o.visible = u < .27; this.neu.u.uU.value = soft(S(.27, .30)) * .02 + S(.27, .665); this.neu.o.visible = u > .27; const up = S(.17, .29), down = S(.655, .735); this.scaf.visible = up > 0 && down < 1; this.scafU.uMode.value = down > 0 ? 1 : 0; this.scafU.uU.value = down > 0 ? down : up;
    const puff = (n: number, r: number, v: number, z = .04, c = ["#efe2c6", "#d9c7a2", "#fff6e2"]) => { for (let i = 0; i < n; i++) { const a = i / n * 6.283 + Math.random() * .6, q = .22 + Math.random() * .18; this.puffs.add(T + Math.random() * .05, [X + Math.cos(a) * q, TOP + z + Math.random() * .05, Z + Math.sin(a) * q], [Math.cos(a) * v * (.5 + Math.random()), .12 + Math.random() * .35 * v, Math.sin(a) * v * (.5 + Math.random())], .8 + Math.random() * .8, tone(c[i % c.length]), r * (.6 + Math.random() * .8)); } }, chips = (n: number, z: number, c: string[]) => { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = .3 + Math.random() * .8; this.puffs.add(T, [X + Math.cos(a) * .22, TOP + z, Z + Math.sin(a) * .2], [Math.cos(a) * v, .5 + Math.random() * .9, Math.sin(a) * v], .7 + Math.random() * .5, tone(c[i % c.length]), .014 + Math.random() * .016); } }, wood = ["#f0d6a0", "#d3a25f", "#a8733f"];
    once(.145, 1, () => chips(18, .2, wood)); once(.19, 2, () => puff(16, .24, .7)); once(.245, 3, () => puff(18, .30, 1)); [.30, .36, .42, .48, .54, .60].forEach((t, i) => once(t, 10 + i, () => { chips(12, .08 + i * .1, i > 3 ? wood : ["#efe3c6", "#cfc3aa", "#a89a80"]); if (i < 3) puff(6, .16, .5); }));
    once(.672, 20, () => { puff(26, .30, 1.7, .02); chips(20, .1, wood); }); once(.69, 21, () => { for (let i = 0; i < 46; i++) { const a = Math.random() * 6.283, q = .1 + Math.random() * .3, v = .25 + Math.random() * .6; this.puffs.add(T + Math.random() * .45, [X + Math.cos(a) * q, TOP + .15 + Math.random() * .7, Z + Math.sin(a) * q], [Math.cos(a) * v * .5, .35 + Math.random() * .6, Math.sin(a) * v * .5], .8 + Math.random() * .8, tone(i % 3 ? "#ffd978" : "#fff6da"), -(.035 + Math.random() * .055)); } });
    const rg = S(.672, .80); this.ring.visible = rg > 0 && rg < 1; (this.ring.material as THREE.ShaderMaterial).uniforms.u.value = 1 - (1 - rg) ** 2.4; this.sun.intensity = 5 * (1 + .45 * Math.sin(Math.min(1, S(.668, .78)) * Math.PI)); const hit = Math.max(0, 1 - Math.abs(u - .245) / .02) * .006 + (u > .67 ? Math.exp(-(u - .67) * 60) * .016 : 0); if (hit > .0005) { this.cam.position.x += (Math.random() - .5) * hit * 2; this.cam.position.y += (Math.random() - .5) * hit * 2; }
    for (const o of this.sails) o.rotation.z = -T * 1.4; this.seaU.t.value = T % 4000; this.puffs.u.uT.value = T; this.r.shadowMap.needsUpdate = u < .76; this.r.render(this.scene, this.cam); const a = Math.min(clamp(u / .035), clamp((1 - u) / .035)); this.canvas.style.opacity = String(a); return a >= 1;
  }
  free() { this.dead = true; this.end(); this.signs.forEach(t => t.dispose()); for (const p of files.values()) void p.then(m => m.geos.forEach(g => g.dispose()), () => {}); this.r.dispose(); this.r.forceContextLoss(); this.canvas.remove(); }
}
