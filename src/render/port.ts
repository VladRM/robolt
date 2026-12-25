import * as THREE from 'three';
import { LANE_W } from '../contracts.ts';
import { patch } from './materials.ts';
import { BEND, NOISE, PARS } from './vfx/glsl.ts';

/** What the sky harbour adds to the road: the fan's column of air, marks for sliding cargo, the Hornet's lane in the sky. */
const time = { value: 0 };
export const airTime = (t: number) => { time.value = t; };
/** The Swarm of the air: pale stripes keep a little light of their own, or they go grey against the sky; wings stay see-through and light. */
export function airborne(m: THREE.MeshStandardMaterial) {
  if (m.name === 'hide') patch(m, 'pale', s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight += vColor.rgb * smoothstep(.22, .8, vColor.r) * .24;\n#include <opaque_fragment>'); });
  if (m.name === 'wing') { m.depthWrite = false; m.opacity = 0.42; m.emissive.set('#d9c4e2'); m.emissiveIntensity = 0.42; }
}
const VERT = /* glsl */`${PARS} varying vec2 vP; varying vec2 vU; varying float vD; varying float vF;
  void main(){ vP=position.xz; vU=uv; vec4 mvPosition=modelViewMatrix*vec4(position,1.); vD=-mvPosition.z; vF=abs(dot(normalize(normalMatrix*normal),normalize(-mvPosition.xyz))); ${BEND} gl_Position=projectionMatrix*mvPosition; }`;
/** Premultiplied, so one material both glows a little and covers a little: it reads on a bright sky and on a dark road. */
const soft = (fragmentShader: string, uniforms: Record<string, THREE.IUniform> = {}) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uT: time, ...uniforms }, vertexShader: VERT, fragmentShader });

const AIR_H = 5;
export function makeLift(fan: THREE.Object3D | undefined): THREE.Group {
  const g = new THREE.Group(), air = new THREE.Group(); air.name = 'air'; air.position.y = 0.3;
  if (fan) g.add(fan.clone(true));
  else {
    const m = new THREE.MeshStandardMaterial({ color: '#D9962E', metalness: 0.6, roughness: 0.35 }), b = new THREE.Group(); b.name = 'fan_blades'; b.position.y = 0.22; g.add(new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.12, 10, 36).rotateX(Math.PI / 2).translate(0, 0.16, 0), m));
    for (let i = 0; i < 6; i++) b.add(new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.03, 0.26).rotateX(0.4).translate(0.42, 0, 0).rotateY(i * Math.PI / 3), new THREE.MeshStandardMaterial({ color: '#7fd8d2', roughness: 0.5 }))); g.add(b);
  }
  const shell = new THREE.CylinderGeometry(1.08, 0.78, AIR_H, 36, 10, true).translate(0, AIR_H / 2, 0), core = new THREE.CylinderGeometry(0.5, 0.42, AIR_H * 0.86, 20, 1, true).translate(0, AIR_H * 0.43, 0);
  // three ribbons wind upwards round the column; the wall between them is only a breath of colour
  const swirl = soft(/* glsl */`${NOISE} varying vec2 vU; varying float vD, vF; uniform float uT;
    void main(){ float v=clamp(vU.y,0.,1.), a=fract(vU.x*2.+v*1.15-uT*.62), b=fract(vU.x+v*2.1-uT*.95+.3);
      float w=.10+.10*v, r=smoothstep(w,0.,abs(a-.5))*(.55+.45*vn(vec2(vU.x*9.,v*4.-uT*3.)))+smoothstep(.055,0.,abs(b-.5))*.6;
      float fade=smoothstep(0.,.05,v)*pow(1.-v,.85)*smoothstep(100.,72.,vD)*smoothstep(1.5,6.,vD), e=1.-clamp(vF,0.,1.);
      float k=(r*.5+.07+e*e*.16)*fade; gl_FragColor=vec4(mix(vec3(.42,.86,.82),vec3(.86,1.,.96),r*.7)*k*1.05,k*.62); }`);
  const glow = soft(/* glsl */`varying vec2 vU; varying float vD, vF; uniform float uT;
    void main(){ float v=clamp(vU.y,0.,1.), p=.75+.25*sin(v*16.-uT*9.); float k=pow(clamp(vF,0.,1.),1.6)*.30*pow(1.-v,1.3)*smoothstep(0.,.04,v)*p*smoothstep(100.,72.,vD)*smoothstep(1.5,6.,vD); gl_FragColor=vec4(vec3(.60,.96,.91)*k,k*.45); }`);
  const s = new THREE.Mesh(shell, swirl), c = new THREE.Mesh(core, glow); s.renderOrder = 4; c.renderOrder = 3; air.add(c, s); g.add(air); return g;
}

/** Origin on the road under the container; the cable runs up out of the picture. */
export function makeCargo(box: THREE.Object3D): THREE.Group {
  const g = new THREE.Group(), o = box.clone(true); g.add(o); const top = new THREE.Box3().setFromObject(o).max.y;
  const c = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 34, 6, 12, true).translate(0, 17 + top - 0.1, 0), new THREE.MeshStandardMaterial({ color: '#7a7280', roughness: 0.7, metalness: 0.2 })); c.name = 'cable'; g.add(c); return g;
}

/** Paint on the road: a bay where the container will stand, and arrows running to it from where it hangs. */
const BOX = new THREE.BoxGeometry(2.1, 2.3, 1.55).translate(0, 1.2, 0);
export class CargoMarks {
  private all: { o: THREE.Mesh; g: THREE.Mesh; u: Record<string, THREE.IUniform> }[] = []; private n = 0;
  constructor(track: THREE.Object3D) {
    const geo = new THREE.PlaneGeometry(LANE_W * 2 + 0.6, 10, 1, 8).rotateX(-Math.PI / 2).translate(0, 0, 2.7);
    for (let i = 0; i < 5; i++) {
      const u = { uDir: { value: 1 }, uK: { value: 0 }, uA: { value: 0 } }, o = new THREE.Mesh(geo, soft(/* glsl */`varying vec2 vP; uniform float uT, uDir, uK, uA;
        float box(vec2 p, vec2 b, float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
        void main(){ vec2 p=vec2(vP.x*uDir,vP.y), q=p-vec2(1.2,0.); float d=box(q,vec2(1.08,1.45),.25);
          float line=smoothstep(.13,.09,abs(d+.10)), fill=smoothstep(0.,-.1,d)*.24;
          // the lane in front of the bay is hatched off, fading toward him; big arrows run over from where it hangs
          float run=step(1.45,q.y)*smoothstep(1.04,.98,abs(q.x))*smoothstep(7.2,1.6,q.y), hatch=smoothstep(.13,.17,abs(fract((q.x*uDir+q.y)*.42)-.5))*run*.42;
          float f=fract(p.x*.95-uT*1.5+abs(p.y)*.62), arrow=smoothstep(.10,.17,f)*smoothstep(.62,.55,f)*smoothstep(1.35,1.22,abs(p.y))*smoothstep(-2.2,-1.3,p.x)*smoothstep(.75,.1,p.x);
          float a=max(line*.95,max(fill,max(hatch,arrow*.85*(1.-uK*.5))))*uA*(.88+.12*sin(uT*6.)); gl_FragColor=vec4(mix(vec3(1.,.42,.10),vec3(1.,.66,.34),line*.5)*a,a*.85); }`, u));
      o.position.y = 0.075; o.renderOrder = 2; o.visible = false; track.add(o); 
      // a see-through box standing where the container will come to rest: from 40 m the paint alone is only a line
      const g = new THREE.Mesh(BOX, soft(/* glsl */`varying vec2 vU; varying float vD; uniform float uT, uK, uA; void main(){ vec2 e=min(vU,1.-vU)*vec2(2.1,2.3); float m=min(e.x,e.y), a=(smoothstep(.10,.05,m)*.85+.13+.10*smoothstep(.5,.0,abs(fract(vU.y*1.5-uT*.7)-.5)))*uA*(1.-uK)*(.8+.2*sin(uT*6.)); gl_FragColor=vec4(vec3(1.,.40,.10)*a,min(1.,a*.95)); }`, u)); g.renderOrder = 3; g.visible = false; track.add(g); this.all.push({ o, g, u });
    }
  }
  begin() { this.n = 0; }
  show(from: number, to: number, z: number, k: number, a: number) {
    const m = this.all[this.n]; if (!m || a <= 0.01) return; this.n++; m.o.visible = true; m.o.position.set((from + to) / 2 * LANE_W, 0.075, z); m.g.visible = k < 0.98; m.g.position.set(to * LANE_W, 0, z); m.u.uDir.value = Math.sign(to - from) || 1; m.u.uK.value = k; m.u.uA.value = a;
  }
  end() { for (let i = this.n; i < this.all.length; i++) this.all[i].o.visible = this.all[i].g.visible = false; }
}

/** The way the Hornet will come: a band of arrows in the air, just under the feet of whoever flies there. */
export class AirLane {
  private o: THREE.Mesh; private u = { uA: { value: 0 }, uL: { value: 20 } };
  constructor(scene: THREE.Scene) {
    this.o = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1, 1, 24).rotateX(-Math.PI / 2).translate(0, 0, -0.5), soft(/* glsl */`varying vec2 vP; varying vec2 vU; uniform float uT, uA, uL;
      void main(){ float z=vU.y*uL, x=abs(vP.x)/1.05, f=fract(z*.30+uT*2.6-x*.62), c=smoothstep(.10,.18,f)*smoothstep(.52,.44,f)*smoothstep(1.,.86,x);
        float e=smoothstep(.10,.03,abs(x-.93)), ends=smoothstep(0.,2.5,z)*smoothstep(uL,uL-3.,z), a=(c*.5+e*.65+.10*step(x,.95))*ends*uA; gl_FragColor=vec4(vec3(.86,.22,.62)*a,a*.6); }`, this.u));
    this.o.frustumCulled = false; this.o.visible = false; this.o.renderOrder = 3; scene.add(this.o);
  }
  set(x: number, rel: number, on: number, dt: number) {
    const a = this.u.uA; a.value += (on - a.value) * (1 - Math.exp(-dt * (on ? 10 : 16))); if (!on && !dt) a.value = 0; this.o.visible = a.value > 0.02; if (!on) return;
    const L = Math.max(4, rel + 2); this.o.position.set(x, 3.95, 2); this.o.scale.z = L; this.u.uL.value = L;
  }
}
