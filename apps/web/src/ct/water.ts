/** 海面：一张着色器画的水。离岸近的地方浅，浪沿着海岸一圈圈推开，地块的影子落在水上。 */
const VS = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
/** 海的颜色：近景 3D 也用这一份，两边对得上。g 是地面坐标，返回颜色，d 是离岸多远 */
export const SEA = `uniform float t;uniform vec3 hx[40];uniform int cnt;uniform float night;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
float hex(vec2 p){p=abs(p);return max(p.x,p.x*.5+p.y*.8660254)-.8660254;}
float land(vec2 p){float d=9.;for(int i=0;i<40;i++){if(i>=cnt)break;d=min(d,hex(p-hx[i].xy)+(1.-hx[i].z)*2.6);}return d;}
vec3 sea(vec2 g,out float d){
  vec2 w=vec2(fb(g*1.5+t*.09),fb(g*1.5+7.3-t*.07))-.5;d=land(g+w*.16);
  float s=land(g+vec2(-.16,-.20));d-=.20;
  vec3 deep=vec3(.028,.285,.415),mid=vec3(.040,.430,.535),sh=vec3(.190,.660,.650),sand=vec3(.56,.80,.66);
  vec3 c=mix(mid,deep,smoothstep(.6,3.4,d+w.x*1.2));c=mix(sh,c,smoothstep(.02,.95,d+w.y*.35));c=mix(sand,c,smoothstep(-.02,.20,d));
  // 水纹：两层慢慢错开的亮线
  float a=fb(g*3.1+w*1.7+vec2(t*.12,-t*.05)),b=fb(g*3.1-w*1.5-vec2(t*.09,t*.11)+4.);float ca=1.-smoothstep(.0,.05,abs(a-b));
  c+=ca*mix(.13,.035,smoothstep(0.,2.4,d))*vec3(.75,1.,.95);
  c+=smoothstep(.62,.80,fb(g*vec2(2.2,4.4)+vec2(t*.16,t*.05)))*.055;
  // 浪：从外往岸边推的三道白边，断断续续
  float br=smoothstep(.50,.72,n(g*3.1+vec2(t*.05,t*.12)))*(.4+.6*n(g*9.));
  for(int i=0;i<3;i++){float ph=fract(t*.085+float(i)/3.);float r=(1.-ph)*.62;float wv=1.-smoothstep(.0,.030+.02*ph,abs(d-r));c=mix(c,vec3(.93,1.,.98),wv*br*smoothstep(0.,.25,ph)*(.10+.42*ph));}
  c=mix(c,vec3(.95,1.,.97),(1.-smoothstep(.015,.075+.03*w.x,d))*.8);
  c=mix(c,vec3(.55,.50,.34),1.-smoothstep(-.34,-.16,d));
  c*=1.-.34*(1.-smoothstep(-.12,.12,s))*smoothstep(-.22,-.15,d);
  // 远处压暗一点，眼睛留在岛上
  float gl=n(g*vec2(9.,16.)+vec2(t*.5,-t*.3))*n(g*vec2(13.,21.)-vec2(t*.4,t*.55));c+=smoothstep(.74,.92,gl)*vec3(.8,1.,.95)*.22*smoothstep(.3,1.2,d);
  return c;}`;
const FS = `precision highp float;uniform vec2 res;uniform vec3 cam;
${SEA}
void main(){
  vec2 q=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y);float d;vec3 c=sea(vec2((q.x-cam.x)/cam.z,-(q.y-cam.y)/(cam.z*.788)),d);
  vec2 u=q/res-.5;c*=1.-dot(u,u)*.38;c=mix(c,c*vec3(.45,.5,.8),night);
  gl_FragColor=vec4(c,1.);}`;
export class Water {
  private gl: WebGLRenderingContext | null; private at: Record<string, WebGLUniformLocation | null> = {};
  readonly hx = new Float32Array(120); count = 0;
  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = this.gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, powerPreference: "low-power" }); if (!gl) return;
    const make = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; }, p = gl.createProgram()!;
    gl.attachShader(p, make(gl.VERTEX_SHADER, VS)); gl.attachShader(p, make(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn("海面没画出来", gl.getProgramInfoLog(p)); this.gl = null; return; }
    gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const a = gl.getAttribLocation(p, "p"); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    for (const k of ["res", "cam", "t", "hx", "cnt", "night"]) this.at[k] = gl.getUniformLocation(p, k);
  }
  /** w,h 是画面大小，q 是水面画布一个点顶多少画面点 */
  draw(w: number, h: number, q: number, ox: number, oy: number, k: number, t: number) {
    const gl = this.gl; if (!gl) return; const cw = Math.max(1, Math.round(w * q)), ch = Math.max(1, Math.round(h * q)); if (this.canvas.width !== cw || this.canvas.height !== ch) { this.canvas.width = cw; this.canvas.height = ch; }
    gl.viewport(0, 0, cw, ch); gl.uniform2f(this.at.res, cw, ch); gl.uniform3f(this.at.cam, ox * q, oy * q, k * q); gl.uniform1f(this.at.t, t % 4000); gl.uniform3fv(this.at.hx, this.hx); gl.uniform1i(this.at.cnt, this.count); gl.uniform1f(this.at.night, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  free() { this.gl?.getExtension("WEBGL_lose_context")?.loseContext(); this.gl = null; }
}
