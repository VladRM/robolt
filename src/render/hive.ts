import * as THREE from 'three';
import { BEND_APPLY, BEND_PARS } from './bend.ts';
import { patch } from './materials.ts';

/** What only the Hive has around its road: the comb in the abyss with its rivers of stolen light, the captured Great Turbine, halos and shafts, and the morning that ends the story. */
type Uniforms = Record<string, THREE.IUniform>;
type Kind = 'halo' | 'shaft' | 'motes';
export interface Glow { x: number; y: number; /** Distance along the road. */ d: number; kind: Kind; size: number }
/** Points on the modules, in their own space: [kind, x, y, z, size]. */
export const LIGHTS: Record<string, [Kind, number, number, number, number][]> = {
  comb_wall: [['halo', -3.5, 3.2, 3.6, 8], ['motes', -3.5, 2.5, 3.8, 1.2], ['motes', 3.4, 6.4, 3.6, 1]], comb_cap: [['halo', 0, 3.4, -0.9, 9]],
  light_well: [['shaft', 0, 3, 0, 5], ['halo', 0, 6.4, 1.5, 12], ['motes', 0, 4, 0, 2.6]], comb_tower: [['halo', 0.4, 3, 3.6, 7], ['motes', 0, 9, 2, 1.8]], comb_tiers: [['halo', 0, 2.1, 1.6, 7], ['halo', 0, 6.4, 1.4, 5.5], ['motes', 0, 2, 1, 2]],
  sac_tree: [['halo', 0, 8, 5.8, 6.5]], hive_turbine: [['halo', -2.2, 4.8, 3.4, 6]], hive_house: [['halo', 0.9, 7, 0.6, 6]], resin_column: [['halo', 1.4, 0.8, 3, 4.5]], rib_gate: [['halo', 0, 13.4, 1.6, 6]],
  great_rib_lo: [['halo', 0, 18, 4, 11]], cell_lamp: [['halo', 0, 0.94, 0, 1.7]], rib_roof: [['halo', 0, 9.8, 0, 4]],
};

// ---- the liquid light on the models
const clock = { value: 0 }, /** 0..1: the light has been set free. */ freed = { value: 0 }, /** 0..1: how much of it there is here; most in the fourth level. */ rich = { value: 0 };
const NOISE3 = /* glsl */`float nh(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
  float nn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec2 e=vec2(0,1);
    return mix(mix(mix(nh(i),nh(i+e.yxx),f.x),mix(nh(i+e.xyx),nh(i+e.yyx),f.x),f.y),mix(mix(nh(i+e.xxy),nh(i+e.yxy),f.x),mix(nh(i+e.xyy),nh(i+e.yyy),f.x),f.y),f.z); }`;
/** Where the point stands on the road, in metres: the files store positions as shorts, so only the placed point has a size. */
const PLACED = `{ vec4 np = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        np = instanceMatrix * np;
      #endif
      vNec = np.xyz; }
      #include <project_vertex>`;
/** The Swarm's flesh here: aubergine in the hollows, plum where the light falls, threads of stolen light under the skin, and the glow of the abyss from below. */
export function plum(m: THREE.MeshStandardMaterial) {
  if (m.userData.plum) return; m.color.setRGB(0.30, 0.056, 0.212); m.roughness = 0.46; m.metalness = 0;
  patch(m, 'plum', s => {
    s.uniforms.uNec = clock; s.uniforms.uRich = rich; s.uniforms.uFree = freed; s.vertexShader = 'varying vec3 vNec;\n' + s.vertexShader.replace('#include <project_vertex>', PLACED);
    s.fragmentShader = `varying vec3 vNec; uniform float uNec, uRich, uFree;\n${NOISE3}\n` + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 sp = mod(vNec, 97.); float fl = nn(sp * vec3(.42, .30, .42)); diffuseColor.rgb *= mix(vec3(.40, .52, .66), vec3(1.34, 1.16, 1.02), smoothstep(.28, .74, fl)) * (.86 + .28 * nn(sp * 2.6)); diffuseColor.rgb = clamp(diffuseColor.rgb, 0., 1.); // on thin edges multisampling reads colours far outside the triangle
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.6, .3, .4))) * vec3(1.55, 1.28, 1.30) + .02, .62 * uFree); // without her it dries out: ash and clay`)
      .replace('#include <opaque_fragment>', `{ vec3 up = (viewMatrix * vec4(0., 1., 0., 0.)).xyz; float edge = pow(max(0., 1. - abs(dot(normal, normalize(vViewPosition)))), 3.), rise = dot(normal, up);
        float ve = abs(nn(sp * vec3(.95, .55, .95) + 11.) - .5), on = smoothstep(.50, .66, nn(sp * .31 + 5.)), beat = pow(.5 + .5 * sin(vNec.z * .085 + uNec * 1.9), 4.);
        outgoingLight += vec3(.36, .20, .40) * edge * smoothstep(-.3, .8, rise) * .55 + vec3(.01, .20, .21) * max(0., -rise) * (.16 + .22 * uRich);
        outgoingLight += vec3(.03, .52, .50) * smoothstep(.030, .008, ve) * on * (.45 + .7 * beat + .5 * uRich) * (1. - .7 * uFree); }
        #include <opaque_fragment>`);
  });
  m.userData.plum = true;
}
/** Stolen light behind a membrane. The vertex colour says how bright it is; red over blue makes it amber. A pulse runs along the road, toward the Queen. */
export function nectar(m: THREE.Material) {
  if (m.userData.nectar) return; m.userData.nectar = true;
  patch(m, 'nectar', s => {
    s.uniforms.uNec = clock; s.uniforms.uFree = freed;
    s.uniforms.uRich = rich; s.vertexShader = 'varying vec3 vNec;\n' + s.vertexShader.replace('#include <project_vertex>', PLACED);
    s.fragmentShader = `varying vec3 vNec; uniform float uNec, uFree, uRich;
      ${NOISE3}
      ` + s.fragmentShader.replace('#include <opaque_fragment>', `{ float k = clamp(max(vColor.r, vColor.b), 0., 1.15), warm = clamp((vColor.r - vColor.b) / max(k, .01), 0., 1.);
        vec3 p = mod(vNec, 97.) * 1.15; float a = nn(p * .7 + vec3(0., uNec * .16, 3.)), n = nn(p + vec3(a * 1.9, a * 1.3 - uNec * .30, a)), f = abs(dot(normal, normalize(vViewPosition)));
        vec3 c = mix(vec3(.004, .085, .125), vec3(.015, .43, .47), smoothstep(.18, .60, n)); c = mix(c, vec3(.24, 1.02, .93), smoothstep(.58, .86, n) * .85); c += vec3(.02, .16, .16) * k * k;
        c = mix(c, vec3(1.25, .56, .13) * (.55 + .6 * n), warm);
        float beat = pow(.5 + .5 * sin(vNec.z * .085 + uNec * 1.9), 4.);
        outgoingLight = c * k * (.72 + .28 * smoothstep(.1, .7, f)) * (1. + .55 * beat * (1. - warm)) * mix(1., .72, uFree) * (1.24 + .30 * uRich); }
        #include <opaque_fragment>`);
  });
}

const HAZE = 'uniform vec3 uHaze; uniform vec4 uGlow; vec3 hazeAt(vec2 h){ return mix(uHaze,uGlow.rgb,pow(max(dot(normalize(h+vec2(0.,1e-4)),vec2(.1676,-.9859)),0.),9.)*uGlow.w); }';
const HEX = `vec4 hex(vec2 p){ const vec2 s=vec2(1.,1.7320508); vec4 c=floor(vec4(p,p-vec2(.5,.8660254))/s.xyxy)+.5; vec4 h=vec4(p-c.xy*s,p-(c.zw+.5)*s); return dot(h.xy,h.xy)<dot(h.zw,h.zw)?vec4(h.xy,c.xy):vec4(h.zw,c.zw+.5); }
  float hexd(vec2 p){ p=abs(p); return max(dot(p,vec2(.5,.8660254)),p.x); }`;

/** The floor of the abyss: open comb, black and deep, with slow rivers of light finding their way through it from cell to cell. */
function makeFloor(sky: Uniforms): THREE.Mesh {
  const p: number[] = [], ix: number[] = [], rings = 44, segs = 96;
  for (let i = 0; i <= rings; i++) { const r = 3 * (330 / 3) ** (i / rings); for (let j = 0; j < segs; j++) { const a = (j + (i % 2) / 2) / segs * Math.PI * 2; p.push(Math.sin(a) * r, 0, Math.cos(a) * r); } }
  for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) { const k = (j + 1) % segs, o = i * segs, q = o + segs; if (i % 2) ix.push(o + j, q + j, q + k, o + j, q + k, o + k); else ix.push(o + j, q + j, o + k, o + k, q + j, q + k); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: sky, fog: false,
    vertexShader: `${BEND_PARS} varying vec3 vW; uniform vec2 nest; void main(){ vec3 w=position+vec3(cameraPosition.x,mix(-17.,-9.4,smoothstep(0.,1.,nest.x)),cameraPosition.z); vW=w; vec4 mvPosition=viewMatrix*vec4(w,1.); ${BEND_APPLY} gl_Position=projectionMatrix*mvPosition; }`,
    fragmentShader: /* glsl */`varying vec3 vW; uniform sampler2D noise; uniform float time,scroll,fogFar,rich; uniform vec3 mistLit,mistDark; uniform vec2 nest; ${HAZE} ${HEX}
      vec2 bow(vec2 p){ return (vec2(texture2D(noise,p*.0060).r,texture2D(noise,p.yx*.0060+.3).r)-.5)*46.; }
      float river(vec2 p){ float n=texture2D(noise,(p+bow(p))*vec2(.0078,.0046)+vec2(0.,time*.0006)).r; return 1.-smoothstep(.030+.022*rich,.075+.040*rich,abs(n-.5)); } // broad, winding
      void main(){ vec3 V=normalize(vW-cameraPosition); vec2 v=vW.xz-cameraPosition.xz; float d=length(v), S=5.6; vec2 p=vec2(vW.x,vW.z-scroll);
        vec2 g=p+(vec2(texture2D(noise,p*.021).r,texture2D(noise,p.yx*.021+.6).r)-.5)*13.+(vec2(texture2D(noise,p*.07+.2).r,texture2D(noise,p.yx*.07).r)-.5)*2.2; // grown, not laid: no two cells alike
        vec4 h=hex(g/S); vec2 c=h.zw*vec2(1.,1.7320508)*S; float id=fract(sin(dot(h.zw,vec2(127.1,311.7)))*43758.5453), id2=fract(id*57.31), lit=river(c), soft=river(p);
        float shut=step(.60,id)*(1.-lit), tall=(id2-.5)*(1.-lit), wide=.075*(texture2D(noise,p*.045).g-.55), e=hexd(h.xy), rim=smoothstep(.385+wide,.435+wide,e), top=smoothstep(.43,.5,e); // some cells are sealed, some stand higher than others, the wax is thick here and thin there
        float deep=mix(3.2+7.*id2,.9,lit); vec2 off=V.xz/max(-V.y,.08)*deep/S, q=h.xy+off; float w=hexd(q), wall=smoothstep(.38,.43,w), up=clamp((w-.41)/max(length(off),.02),0.,1.); // what you look at inside the cell: its wall, or the light at the bottom
        vec2 fl=(p+off*S)*.055; float a=texture2D(noise,fl*.7+vec2(time*.006,-time*.013)).g, n=texture2D(noise,fl+a*.35+vec2(0.,-time*.018)).g;
        vec3 light=mix(vec3(.006,.13,.17),vec3(.02,.50,.52),smoothstep(.38,.76,n)); light=mix(light,vec3(.34,1.12,1.0),smoothstep(.74,.94,n)); light*=(.8+.2*sin(time*1.1+id*20.))*(1.+.45*rich);
        float near=smoothstep(165.,35.,d), glow=max(lit,soft*.85), ember=step(.90,id)*(1.-lit); // here and there one cell holds light on its own
        vec3 wax=mix(vec3(.030,.013,.036),vec3(.060,.026,.062),rim)*(1.+1.3*tall)+vec3(.050,.026,.054)*top*(.25+.9*id2);
        vec3 well=mix(vec3(.003,.008,.018),vec3(.022,.012,.034)+vec3(.0,.05,.055)*glow,up), lid=vec3(.040,.018,.046)*(.65+.9*id2)*(1.2-1.1*e)+vec3(.03,.018,.034)*smoothstep(.5,.8,texture2D(noise,p*.11).g);
        vec3 col=mix(well,vec3(.006,.014,.026)+light*(.05+.75*ember),1.-wall); col=mix(col,lid,shut*(1.-ember)); col=mix(col,mix(light,vec3(.010,.21,.23)*(1.1-up*.8),wall),lit); col=mix(col,wax+vec3(.008,.17,.18)*glow*(.35+.65*rim),rim);
        vec3 far=mix(vec3(.022,.016,.040),vec3(.03,.42,.44)*(.6+.6*n),soft); col=mix(far,col,near);
        float fog=texture2D(noise,p*.0085+vec2(time*.0016,0.)).g*.62+texture2D(noise,p.yx*.021-time*.002).g*.38; col=mix(col,mix(mistDark,mistLit,.35+.5*fog)*.72,smoothstep(.50,.80,fog)*.62*smoothstep(16.,70.,d)*(1.-.45*soft)); // breath lying over the cells
        col*=1.+.25*nest.y; col=mix(col,mistLit*.60,.62*nest.y*(1.-glow)); gl_FragColor=vec4(mix(col,hazeAt(v),smoothstep(38.,fogFar*.90,d)*.93),1.); }` }));
  m.frustumCulled = false; m.renderOrder = 48; return m;
}

/** Halos round the light, shafts over the wells, sparks of light that rise from the cells. Only the nearest are drawn. */
class Air {
  root = new THREE.Group(); private sources: Record<Kind, Glow[]> = { halo: [], shaft: [], motes: [] }; private at = NaN;
  private sets: { kind: Kind; max: number; per: number; a: THREE.InstancedBufferAttribute; mesh: THREE.Mesh<THREE.InstancedBufferGeometry> }[] = [];
  constructor(private sky: Uniforms) {
    const head = `attribute vec4 a; attribute float n; uniform float time,scroll; uniform vec2 uBend,nest; varying vec2 vU; varying vec4 vI; varying float vD; float h(float x){ return fract(sin(x*91.345)*47453.545); }`;
    const place = 'vec4 mv=viewMatrix*vec4(w,1.); float bz=min(0.,mv.z+6.); mv.y-=uBend.y*bz*bz; vD=-mv.z;', frag = 'varying vec2 vU; varying vec4 vI; varying float vD; uniform float time,rich; uniform vec2 nest;';
    this.add('shaft', 8, 1, `${head} void main(){ vec3 w=vec3(a.x,a.y+(position.y+.5)*a.w*5.,a.z+scroll); ${place} mv.x+=position.x*a.w*(1.+uv.y*.7); mv.z+=.5; vU=uv; vI=vec4(h(a.z)); gl_Position=projectionMatrix*mv; }`,
      `${frag} uniform sampler2D noise; void main(){ float x=vU.x*2.-1., b=texture2D(noise,vec2(vU.x*.5+vI.x,time*.012+vI.x)).g, g=pow(max(0.,1.-x*x),2.)*(.55+.9*smoothstep(.45,.9,b))*pow(max(0.,1.-vU.y),1.5)*smoothstep(0.,.06,vU.y); gl_FragColor=vec4(vec3(.10,.70,.66)*g*.42*nest.x*smoothstep(170.,60.,vD)*smoothstep(4.,16.,vD),1.); }`);
    this.add('halo', 34, 1, `${head} void main(){ vec3 w=vec3(a.x,a.y,a.z+scroll); ${place} mv.xy+=position.xy*a.w; mv.z+=1.2; vU=uv; vI=vec4(h(a.z),a.z,0.,0.); gl_Position=projectionMatrix*mv; }`,
      `${frag} void main(){ float r=length(vU*2.-1.), g=pow(max(0.,1.-r),2.1), beat=pow(.5+.5*sin(vI.y*.085+time*1.9),4.); gl_FragColor=vec4(vec3(.06,.62,.60)*g*(.27+.15*beat)*(1.+.5*rich)*nest.x*smoothstep(150.,40.,vD)*smoothstep(3.,10.,vD),1.); }`);
    this.add('motes', 14, 14, `${head} void main(){ float s1=h(n*1.3+a.x), s2=h(n*2.7+a.z), t=fract(time*(.07+.07*s1)*(1.+2.5*nest.y)+s2), an=s2*6.283+t*2.4;
        vec3 w=vec3(a.x+cos(an)*(.4+t*1.4)*a.w,a.y+t*(7.+5.*s1)*(1.+nest.y),a.z+scroll+sin(an)*(.4+t*1.4)*a.w); ${place} mv.xy+=position.xy*(.13+.16*s1)*clamp(vD*.06,.8,2.2); vU=uv; vI=vec4(t,s1,0.,0.); gl_Position=projectionMatrix*mv; }`,
      `${frag} void main(){ float r=length(vU*2.-1.), g=smoothstep(1.,.0,r); gl_FragColor=vec4(mix(vec3(.18,1.25,1.12),vec3(1.4,1.05,.45),step(.86,vI.y))*(g*g+.6*smoothstep(.4,.1,r))*smoothstep(0.,.1,vI.x)*pow(max(0.,1.-vI.x),.8)*(.7+.3*sin(time*5.+vI.y*50.))*smoothstep(110.,50.,vD)*nest.x,1.); }`);
  }
  private add(kind: Kind, max: number, per: number, vertexShader: string, fragmentShader: string) {
    const g = new THREE.InstancedBufferGeometry(), b = new THREE.PlaneGeometry(1, 1); g.index = b.index; g.attributes.position = b.attributes.position; g.attributes.uv = b.attributes.uv;
    const a = new THREE.InstancedBufferAttribute(new Float32Array(max * per * 4), 4); g.setAttribute('a', a); g.setAttribute('n', new THREE.InstancedBufferAttribute(Float32Array.from({ length: max * per }, (_, i) => i % per), 1)); g.instanceCount = 0;
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.sky, vertexShader, fragmentShader, fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    mesh.frustumCulled = false; mesh.renderOrder = -6; mesh.name = 'hive-' + kind; this.root.add(mesh); this.sets.push({ kind, max, per, a, mesh });
  }
  /** Low quality goes without the shafts, the widest of the soft sheets. */
  setSimple(simple: boolean) { for (const s of this.sets) s.mesh.visible = !(simple && s.kind === 'shaft'); }
  set(list: Glow[]) { for (const k of ['halo', 'shaft', 'motes'] as const) this.sources[k] = list.filter(s => s.kind === k).sort((p, q) => q.d - p.d); this.at = NaN; }
  update(dist: number) {
    if (Math.abs(dist - this.at) < 3) return; this.at = dist;
    for (const { kind, max, per, a, mesh } of this.sets) {
      const near = this.sources[kind].filter(s => s.d > dist - 9 && s.d < dist + 170).slice(-max); let i = 0;
      for (const s of near) for (let k = 0; k < per; k++) a.setXYZW(i++, s.x, s.y, -s.d, s.size);
      mesh.geometry.instanceCount = i; a.needsUpdate = true;
    }
  }
}

const FAR = 230, WHEEL = 30, smooth = THREE.MathUtils.smoothstep, mix = THREE.MathUtils.lerp;
/** Freed robots that rise in bubbles of light. */
export const BUBBLES = 10;
/** Size (radius, as seen: 1 = 45 degrees) and height of the Great Turbine at each level's start, and when the Queen is met. */
const SIZE = [0.085, 0.105, 0.13, 0.16, 0.2, 0.285], HIGH = [0.075, 0.09, 0.105, 0.12, 0.14, 0.185];

/** Lives in the sky and shares its uniforms; `nest` (0..1) fades all of it, and at 0 nothing here is drawn. `free` (0..1) is the end of the story. */
export class Nest {
  readonly root = new THREE.Group(); /** x, y, z, size of each bubble. */ readonly bubbles: THREE.InstancedBufferAttribute;
  private air: Air; private engine = new THREE.Group(); private wheel = new THREE.Group(); private claws = new THREE.Group(); private city = new THREE.Group(); private aura: THREE.Mesh; private streams: THREE.Mesh; private orbs: THREE.Mesh;
  private far: THREE.ShaderMaterial; private hot: THREE.ShaderMaterial; private skin: THREE.ShaderMaterial; private home: THREE.ShaderMaterial; private lamp: THREE.ShaderMaterial; private u = { power: { value: 0.3 } }; private last = 0; private road = { a: 0, b: 0, len: 1 }; private dist = 0;
  constructor(private sky: Uniforms) {
    sky.rich = rich; this.air = new Air(sky); this.far = this.paint(0); this.hot = this.paint(1); this.skin = this.paint(2); this.home = this.paint(3); this.lamp = this.paint(4);
    const quad = new THREE.PlaneGeometry(2, 2), U = { ...sky, ...this.u };
    // the glow behind the wheel; once it is free, rays that turn with it
    this.aura = new THREE.Mesh(quad, new THREE.ShaderMaterial({ uniforms: U, fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 vU; void main(){ vU=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 vU; uniform float time,power; uniform vec2 nest; void main(){ float r=length(vU), a=atan(vU.y,vU.x), g=pow(max(0.,1.-r),2.4), ray=pow(.5+.5*sin(a*9.+time*.35),3.)*.6+pow(.5+.5*sin(a*14.-time*.22+1.),4.)*.4;
        vec3 c=vec3(.03,.50,.50)*g*(.75+.10*sin(time*1.1)); c+=(vec3(.16,.95,.86)*g*.55+vec3(1.,.72,.36)*pow(max(0.,1.-r),1.5)*ray*.42)*nest.y; gl_FragColor=vec4(c*nest.x,1.); }` }));
    this.aura.renderOrder = -23; this.aura.position.z = -14; this.engine.add(this.aura, this.claws, this.wheel);
    // the light goes home: ribbons that rise out of the comb and bend away to the city
    const N = 14, K = 40, at: number[] = [], ix: number[] = []; for (let i = 0; i < N; i++) for (let k = 0; k <= K; k++) { for (const s of [-1, 1]) at.push(k / K, s, i); if (k < K) { const o = (i * (K + 1) + k) * 2; ix.push(o, o + 1, o + 3, o, o + 3, o + 2); } }
    const rib = new THREE.BufferGeometry(); rib.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); rib.setIndex(ix);
    this.streams = new THREE.Mesh(rib, new THREE.ShaderMaterial({ uniforms: U, fog: false, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec3 vS; uniform float time; float h(float x){ return fract(sin(x*91.345)*47453.545); }
        vec3 way(float t,float i){ float a=h(i+.3), b=h(i+7.1), c=h(i+3.7), s=mod(i,2.)<.5?-1.:1.; vec3 p0=vec3(s*(8.+20.*a),-10.,-10.-52.*b), p1=vec3(s*(13.+26.*a),20.+20.*c,-34.-50.*b), p2=vec3(s*(4.+34.*c),44.+26.*a,-140.), p3=vec3(s*(24.+110.*a),7.,-222.);
          float u=1.-t; vec3 p=u*u*u*p0+3.*u*u*t*p1+3.*u*t*t*p2+t*t*t*p3; p.x+=sin(t*9.+time*.7+i*2.)*(1.6*t*(1.-t)*4.); p.y+=sin(t*7.-time*.5+i)*1.4*t; return p; }
        void main(){ float t=position.x,i=position.z; vec3 p=way(t,i),q=way(t+.01,i); vec4 m=viewMatrix*vec4(p,1.),n=viewMatrix*vec4(q,1.); vec2 d=normalize(n.xy/max(-n.z,.1)-m.xy/max(-m.z,.1)+1e-5); m.xy+=vec2(-d.y,d.x)*position.y*(.32+.5*h(i))*(1.+max(0.,-m.z)*.016); vS=vec3(t,position.y,i); gl_Position=projectionMatrix*m; }`,
      fragmentShader: `varying vec3 vS; uniform float time; uniform vec2 nest; void main(){ float t=vS.x,e=max(0.,1.-vS.y*vS.y), head=nest.y*1.35-.12*fract(vS.z*.37), on=smoothstep(head,head-.12,t); if(on<=0.) discard;
        float run=pow(.5+.5*sin(t*26.-time*4.2+vS.z*1.7),3.), core=pow(e,5.); vec3 c=mix(vec3(.05,.62,.60),vec3(1.0,.80,.42),smoothstep(.55,1.,t)); gl_FragColor=vec4((c*pow(e,1.6)*.34+vec3(.55,1.15,1.05)*core*(.25+.9*run))*on*smoothstep(0.,.05,t)*nest.x*(.55+.45*smoothstep(1.,.8,t)),1.); }` }));
    this.streams.frustumCulled = false; this.streams.renderOrder = -5;
    const g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.attributes.position = quad.attributes.position; g.attributes.uv = quad.attributes.uv; this.bubbles = new THREE.InstancedBufferAttribute(new Float32Array(BUBBLES * 4), 4); g.setAttribute('a', this.bubbles); g.instanceCount = BUBBLES;
    this.orbs = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: sky, fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute vec4 a; varying vec2 vU; void main(){ vec4 m=viewMatrix*vec4(a.xyz,1.); m.xy+=position.xy*a.w; m.z+=.8; vU=uv*2.-1.; gl_Position=projectionMatrix*m; }',
      fragmentShader: `varying vec2 vU; uniform float time; uniform vec2 nest; void main(){ float r=length(vU); if(r>1.) discard; float e=smoothstep(.62,.97,r)*smoothstep(1.,.965,r), s=smoothstep(.22,.0,length((vU-vec2(-.42,.48))*vec2(1.,1.5))); gl_FragColor=vec4((vec3(.12,.85,.78)*(e*.9+.06)+vec3(1.,1.,.9)*s*.8+vec3(.8,.5,.2)*e*(.5+.5*sin(atan(vU.y,vU.x)*2.+time))*.35)*nest.y,1.); }` }));
    this.orbs.frustumCulled = false; this.orbs.renderOrder = -4;
    this.root.add(makeFloor(sky), this.engine, this.city, this.air.root, this.streams, this.orbs); this.root.visible = false;
  }
  /** Paint for things that never come near: 0 ivory and brass, 1 its light, 2 the claws, 3 the city at the horizon, 4 the city's lights. */
  private paint(part: number) {
    return new THREE.ShaderMaterial({ uniforms: { ...this.sky, ...this.u, part: { value: part } }, fog: false, transparent: true, side: part === 1 ? THREE.DoubleSide : THREE.FrontSide,
      vertexShader: `attribute vec3 color; varying vec3 vC,vN; varying float vY; uniform float part; void main(){ vC=color; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vY=(w.y-cameraPosition.y)/max(1.,cameraPosition.z-w.z); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `varying vec3 vC,vN; varying float vY; uniform float part,time,power; uniform vec4 k; uniform vec3 uHaze,horizon,mid,sunC; uniform vec2 nest; void main(){ vec3 n=normalize(vN); float f=nest.y, low=smoothstep(.055,-.03,vY), al=nest.x; vec3 c, hz=mix(uHaze,horizon,.45);
        if(part<.5){ c=clamp(vC,0.,1.)*(vec3(.20,.24,.34)+vec3(.05,.34,.36)*(smoothstep(.3,-1.,n.y)*.8+pow(max(0.,1.-abs(n.z)),2.)*.9)+vec3(.42,.34,.24)*max(0.,n.y*.7+n.x*.5)+(vec3(.62,.46,.30)+vec3(.05,.25,.25)*(1.-abs(n.z)))*f); c=mix(c,hz,.20+.6*low); }
        else if(part<1.5){ float b=clamp(vC.r,0.,1.15); c=mix(vec3(.012,.17,.21),vec3(.10,.95,.88),clamp(power*b,0.,1.))*(.25+b*power)+vec3(.9,1.,.85)*max(0.,power-1.)*b*b*.5; c=mix(c,hz,.5*low); }
        else if(part<2.5){ c=vC*(vec3(.16,.20,.32)+vec3(.25,.42,.46)*pow(max(0.,1.-abs(n.z)),2.5)+vec3(.30,.24,.22)*max(0.,n.y)+vec3(.35,.22,.18)*f); c=mix(c,hz,.12+.7*low); al*=1.-smoothstep(.75,1.,f); }
        else { float lift=smoothstep(.0,.06,vY); c=part<3.5?mix(hz,vC*(vec3(.50,.36,.40)+sunC*.45*max(0.,n.x*.7+n.y*.6)),.30+.34*lift):mix(hz,vec3(.30,1.15,1.05),.75); al*=smoothstep(.15,.7,f); }
        if(part<2.5) c=mix(c,vec3(.05,.70,.66),k.w*(part<1.5?.66:.50)); gl_FragColor=vec4(c,al); }` }); // behind the Queen it all melts into one glow
  }
  /** The wheel, its ring and its claws; and the city's own skyline, for the morning. */
  dress(props: Map<string, THREE.Object3D>) {
    const put = (name: string, to: THREE.Group, order: number, body: THREE.Material, light: THREE.Material) => {
      const o = props.get(name)?.clone(); if (!o) return null; to.add(o); o.traverse((m: any) => { if (!m.isMesh) return; m.frustumCulled = m.castShadow = m.receiveShadow = false; m.renderOrder = order; m.material = /nectar|glow|glass/.test(m.material.name) ? light : body; }); return o;
    };
    put('great_turbine', this.engine, -21, this.far, this.hot); put('great_rotor', this.wheel, -20, this.far, this.hot); put('great_claws', this.claws, -19, this.skin, this.hot);
    for (let i = 0; i < 7; i++) { const o = put(i % 2 ? 'skyline_a' : 'skyline_b', this.city, -22, this.home, this.lamp); if (o) { o.position.set((i - 3) * 62, -8, -FAR - 14); o.scale.set(1.62, 1.25 + 0.25 * (i % 3), 1); } }
  }
  /** `a`..`b`: the part of the chapter this level covers, `len`: its length in metres. */
  set(sources: Glow[], a = 0, b = 1, len = 1) { this.air.set(sources); this.road = { a, b, len }; }
  show(nest: number, simple: boolean) { this.root.visible = nest > 0.001; this.air.setSimple(simple); this.streams.visible = this.orbs.visible = this.city.visible = this.free > 0.001; }
  get free(): number { return this.sky.nest.value.y; }
  update(dist: number) { this.dist = dist; if (this.root.visible) this.air.update(dist); }
  /** Every frame: the wheel turns, slowly while they hold it. */
  tick(time: number) {
    const dt = Math.min(0.1, Math.max(0, time - this.last)); this.last = time; clock.value = time % 600; if (!this.root.visible) return; const f = this.free, e = smooth(f, 0.25, 1); freed.value = f;
    const at = mix(this.road.a, this.road.b, this.dist / this.road.len); rich.value = smooth(at, 0.57, 0.65) * (1 - 0.6 * smooth(at, 0.79, 0.86)) - 0.35 * smooth(at, 0.43, 0.47) * (1 - smooth(at, 0.53, 0.56));
    const k = Math.min(4.999, THREE.MathUtils.clamp(at, 0, 1) * 5), i = Math.floor(k), size = mix(mix(SIZE[i], SIZE[i + 1], k - i), 0.165, e), high = mix(mix(HIGH[i], HIGH[i + 1], k - i), 0.262, e);
    this.engine.position.set(0, 4 + high * FAR, -FAR); this.engine.scale.setScalar(size * FAR / WHEEL); this.engine.rotation.set(-0.10 * e, 0.16 * e * Math.sin(time * 0.4), 0); this.aura.scale.setScalar(WHEEL * mix(2.1, 3.4, e));
    this.claws.scale.setScalar(1 + 0.42 * f * f); this.claws.position.y = -34 * f * f; // they let go and sink
    this.wheel.rotation.z -= dt * (0.10 + 3.4 * f * f); this.u.power.value = 0.36 + 0.07 * Math.sin(time * 1.4) + 1.05 * smooth(f, 0.1, 0.6);
  }
}
