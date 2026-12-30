import * as THREE from 'three';
import { BEND, PARS } from './glsl.ts';
export type Ambient = 'city' | 'siege' | 'hive' | 'moon' | 'silk' | 'lair' | 'harbor' | 'storm' | 'eye' | 'forge' | 'furnace' | 'comb' | 'depths' | 'throne';
/** [share of magenta spores, silk threads instead of embers, wind: pale streaks and wisps instead of embers, turquoise light instead of embers] */
const LOOK: Record<Ambient, [number, number, number, number?]> = { city: [0, 0, 0], siege: [0.5, 0, 0], hive: [1, 0, 0], moon: [0, 1, 0], silk: [0, 1, 0], lair: [0.08, 1, 0], harbor: [0, 0, 0.45], storm: [0, 0, 0.8], eye: [0, 0, 1], forge: [0, 0, 0], furnace: [0, 0, 0], comb: [0, 0, 0, 1], depths: [0, 0, 0, 1], throne: [0.12, 0, 0, 1] }, N = 80;

/** Tiny floating embers and spores, at night drifting silk and dust, over the clouds streaks of wind, beside and above the road, never over the lanes. Entirely on the GPU. */
export class Motes {
  private geo = new THREE.InstancedBufferGeometry(); private u; private goal = LOOK.city; private dist = 0;
  constructor(parent: THREE.Object3D) {
    const g = this.geo; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const h = new Float32Array(N * 4); for (let i = 0; i < h.length; i++) h[i] = Math.random(); g.setAttribute('h', new THREE.InstancedBufferAttribute(h, 4)); g.instanceCount = N;
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uT: { value: 0 }, uS: { value: 0 }, uMix: { value: 0 }, uSilk: { value: 0 }, uWind: { value: 0 }, uTeal: { value: 0 } },
      vertexShader: `${PARS} attribute vec4 h; uniform float uT,uS,uMix,uSilk,uWind,uTeal; varying vec2 vP; varying vec3 vC; varying float vK;
        void main(){ float spore=step(h.w,uMix*.98), z=-58.+mod(h.z*61.+uS,61.), side=h.x<.5?-1.:1., q=fract(h.x*2.);
          float y=spore>.5?mod(h.y*9.+uT*(.35+h.w*.7),9.)-1.:h.y*8.; // spores rise, city embers drift
          vec3 p=vec3(side*(4.9+q*q*15.)+sin(uT*(.5+h.w)+h.y*40.)*.5,y+sin(uT*.8+h.x*50.)*.25,z);
          vec4 mvPosition=viewMatrix*vec4(p,1.); ${BEND} float s=(.028+.04*h.w)*(1.+spore*.35)*clamp(-mvPosition.z*.09,.6,2.6);
          float silk=(1.-spore)*step(fract(h.w*7.),uSilk), thr=silk*step(.72,h.y);  vK=thr>.5?1.+h.x*6.:0.; // a few threads, the rest dust
          if(uWind>.01){ // a ribbon of air lying along the road, blowing past a little faster than you run
            float zz=-58.+mod(h.z*61.+uS*1.15+uT*(3.+7.*uWind),61.); p=vec3(side*(5.6+q*q*17.),-1.5+h.y*10.,zz+position.x*(1.1+2.6*h.w)*(.6+.8*uWind)); p.xy+=.30*vec2(sin(p.z*.35+h.y*20.),cos(p.z*.28+h.x*30.));
            mvPosition=viewMatrix*vec4(p.xy,p.z-.5,1.); ${BEND} vec2 e=mvPosition.xy/mvPosition.z; mvPosition=viewMatrix*vec4(p,1.); ${BEND} e=normalize(mvPosition.xy/mvPosition.z-e+1e-6);
            mvPosition.xy+=vec2(e.y,-e.x)*position.y*max(.04+.07*h.w,-mvPosition.z*.0022); vP=position.xy; vK=-1.; float on=min(1.,uWind*2.5)*step(fract(h.w*13.),.25+.75*uWind);
            vC=vec3(.86,.80,.76)*on*(.17+.11*h.y)*smoothstep(-56.,-36.,p.z)*(1.-smoothstep(-6.,2.,p.z)); gl_Position=projectionMatrix*mvPosition; return; }
          vec2 d=vec2(position.x+position.y*.6,position.y); if(thr>.5){ float a=h.z*3.+sin(uT*.35+h.x*30.)*.5; mvPosition.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*position.xy*vec2(7.,2.4)*s; } else mvPosition.xy+=mat2(.8,.6,-.6,.8)*d*s*(1.-.35*silk); vP=position.xy;
          float tw=.55+.45*sin(uT*(1.5+h.y*3.)+h.z*60.), far=smoothstep(-58.,-40.,z)*(1.-smoothstep(-2.,3.,z));
          vC=mix(mix(vec3(1.,.42,.1),vec3(.10,.95,.86),uTeal),vec3(1.,.07,.62),spore)*tw*far*1.1; vC=mix(vC,vec3(.62,.57,.70)*(thr>.5?.3:.6)*far*(.6+.4*tw),silk); gl_Position=projectionMatrix*mvPosition; }`,
      fragmentShader: `varying vec2 vP; varying vec3 vC; varying float vK; void main(){ float g=max(0.,1.-length(vP)); g*=g*1.6;
        if(vK<-.5){ float x=1.-vP.x*vP.x, y=1.-vP.y*vP.y, a=x*x*y*y; gl_FragColor=vec4(vC*a,vC.r*a); return; }
        if(vK>.5){ float y=vP.y-.5*sin(vP.x*2.4+vK), x=1.-vP.x*vP.x; g=(1.-smoothstep(.03,.14,abs(y)))*x; } gl_FragColor=vec4(vC*g,g*.35*max(vC.r,vC.b)); }`,
    });
    this.u = m.uniforms; const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.name = 'fx-motes'; parent.add(mesh);
  }
  set(mode: Ambient) { this.goal = LOOK[mode]; }
  update(dt: number, scroll: number, detail: number) {
    this.dist = (this.dist + scroll) % 61; this.u.uT.value += dt; this.u.uS.value = this.dist; const e = 1 - Math.exp(-dt * 0.8); this.u.uMix.value += (this.goal[0] - this.u.uMix.value) * e; this.u.uSilk.value += (this.goal[1] - this.u.uSilk.value) * e; this.u.uTeal.value += ((this.goal[3] ?? 0) - this.u.uTeal.value) * e;
    // any wind turns every mote into a streak, so it dies down quickly when a level without it begins
    this.u.uWind.value += (this.goal[2] - this.u.uWind.value) * (this.goal[2] ? e : 1 - Math.exp(-dt * 5)); if (!this.goal[2] && this.u.uWind.value < 0.02) this.u.uWind.value = 0;
    this.geo.instanceCount = Math.round(N * (0.3 + 0.7 * detail));
  }
}
