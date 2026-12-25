import * as THREE from 'three';
import { BEND, PARS } from './glsl.ts';
export type Ambient = 'city' | 'siege' | 'hive';
const LOOK: Record<Ambient, number> = { city: 0, siege: 0.5, hive: 1 }, N = 80;

/** Tiny floating embers and spores beside and above the road, never over the lanes. Entirely on the GPU. */
export class Motes {
  private geo = new THREE.InstancedBufferGeometry(); private u; private goal = 0; private dist = 0;
  constructor(parent: THREE.Object3D) {
    const g = this.geo; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const h = new Float32Array(N * 4); for (let i = 0; i < h.length; i++) h[i] = Math.random(); g.setAttribute('h', new THREE.InstancedBufferAttribute(h, 4)); g.instanceCount = N;
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uT: { value: 0 }, uS: { value: 0 }, uMix: { value: 0 } },
      vertexShader: `${PARS} attribute vec4 h; uniform float uT,uS,uMix; varying vec2 vP; varying vec3 vC;
        void main(){ float spore=step(h.w,uMix*.98), z=-58.+mod(h.z*61.+uS,61.), side=h.x<.5?-1.:1., q=fract(h.x*2.);
          float y=spore>.5?mod(h.y*9.+uT*(.35+h.w*.7),9.)-1.:h.y*8.; // spores rise, city embers drift
          vec3 p=vec3(side*(4.9+q*q*15.)+sin(uT*(.5+h.w)+h.y*40.)*.5,y+sin(uT*.8+h.x*50.)*.25,z);
          vec4 mvPosition=viewMatrix*vec4(p,1.); ${BEND} float s=(.028+.04*h.w)*(1.+spore*.35)*clamp(-mvPosition.z*.09,.6,2.6);
          vec2 d=vec2(position.x+position.y*.6,position.y); mvPosition.xy+=mat2(.8,.6,-.6,.8)*d*s; vP=position.xy;
          float tw=.55+.45*sin(uT*(1.5+h.y*3.)+h.z*60.), far=smoothstep(-58.,-40.,z)*(1.-smoothstep(-2.,3.,z));
          vC=mix(vec3(1.,.42,.1),vec3(1.,.07,.62),spore)*tw*far*1.1; gl_Position=projectionMatrix*mvPosition; }`,
      fragmentShader: `varying vec2 vP; varying vec3 vC; void main(){ float g=max(0.,1.-length(vP)); g*=g*1.6; gl_FragColor=vec4(vC*g,g*.35*max(vC.r,vC.b)); }`,
    });
    this.u = m.uniforms; const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.name = 'fx-motes'; parent.add(mesh);
  }
  set(mode: Ambient) { this.goal = LOOK[mode]; }
  update(dt: number, scroll: number, detail: number) {
    this.dist = (this.dist + scroll) % 61; this.u.uT.value += dt; this.u.uS.value = this.dist; this.u.uMix.value += (this.goal - this.u.uMix.value) * (1 - Math.exp(-dt * 0.8));
    this.geo.instanceCount = Math.round(N * (0.3 + 0.7 * detail));
  }
}
