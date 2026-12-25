import * as THREE from 'three';
import type { Sim } from '../game/sim.ts';
import { T } from '../game/tuning.ts';

/** The Raza: charge orb between the palms, then a layered beam that follows the bent road. */
export class Beam {
  private root = new THREE.Group(); private layers: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = [];
  private orb: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private halo: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private rings: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = []; private floor: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private light = new THREE.PointLight('#7df3ff', 0, 16, 1.6);
  constructor(scene: THREE.Scene) {
    const mat = (frag: string, side: THREE.Side = THREE.FrontSide) => new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.NormalBlending, side, uniforms: { t: { value: 0 }, a: { value: 0 }, len: { value: 1 } },
      vertexShader: `#include <common>\nvarying vec2 vU; varying float vZ; varying vec3 vN,vV,vAx; uniform float len; void main(){ vU=uv; vec3 transformed=position; transformed.z*=len; vZ=-transformed.z; vN=normalMatrix*normal; vAx=(viewMatrix*vec4(0.,0.,1.,0.)).xyz;\n#include <project_vertex>\nvV=-mvPosition.xyz; }`,
      fragmentShader: `varying vec2 vU; varying float vZ; varying vec3 vN,vV,vAx; uniform float t,a,len; void main(){ vec3 ax=normalize(vAx), sv=normalize(vV-ax*dot(vV,ax)); float f=abs(dot(normalize(vN),sv)); // angle inside the cross-section: we look almost straight down the beam\n float tip=1.-smoothstep(max(0.,len-6.),len,vZ); ${frag} }`,
    });
    const tube = (r: number, frag: string) => { const g = new THREE.CylinderGeometry(r, r, 1, 28, 48, true).rotateX(-Math.PI / 2).translate(0, 0, -0.5); const m = new THREE.Mesh(g, mat(frag)); m.frustumCulled = false; m.renderOrder = 6 + this.layers.length; this.root.add(m); this.layers.push(m); };
    // solid colour rather than additive light: it has to read against a bright sky and pale stone
    tube(1.05, `float s=pow(.5+.5*sin(vU.x*12.56-vZ*.9+t*44.),5.); gl_FragColor=vec4(mix(vec3(.02,.32,.95),vec3(1.,.72,.12),s),tip*a*pow(f,1.6)*(.3+s*.55));`);
    tube(0.62, `float s=.5+.5*sin(vU.x*25.13+vZ*1.6-t*62.); gl_FragColor=vec4(mix(vec3(.02,.5,1.),vec3(.25,.95,1.),s)*1.1,tip*a*smoothstep(0.,.55,f)*.92);`);
    tube(0.27, `gl_FragColor=vec4(vec3(1.05,1.12,1.08),tip*a*smoothstep(0.,.6,f));`);
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1, 1, 48).rotateX(-Math.PI / 2).translate(0, 0, -0.5), mat(`float x=1.-abs(vU.x*2.-1.); gl_FragColor=vec4(vec3(.05,.5,1.),x*x*tip*a*.5);`));
    this.floor.frustumCulled = false; this.root.add(this.floor);
    const add = (c: string, k: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.4, 3), add('#d8ffff', 1.5)); this.halo = new THREE.Mesh(new THREE.IcosahedronGeometry(0.75, 3), add('#2fb4ff', 0.55)); this.root.add(this.orb, this.halo);
    for (let i = 0; i < 4; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(1, 0.045, 8, 40), add(i % 2 ? '#ffd23f' : '#7df3ff', 1.2)); this.root.add(r); this.rings.push(r); }
    scene.add(this.root, this.light); // outside root: a light that toggles visibility recompiles every material
  }
  update(sim: Sim, time: number, on: boolean) {
    const u = sim.ultraT, end = T.ultraCharge + T.ultraBeam; this.root.visible = on && u < end + 0.12; if (!this.root.visible) { this.light.intensity = 0; return; }
    const y = sim.y + 0.98, ch = Math.min(1, u / T.ultraCharge), k = u - T.ultraCharge, fade = Math.min(1, Math.max(0, end + 0.12 - u) / 0.16);
    this.root.position.set(sim.x, y, -1.25);
    const pulse = 1 + Math.sin(time * 90) * 0.09, beam = k > 0; let len = beam ? Math.min(T.ultraRange, k * T.ultraSpeed) : 0.01;
    if (sim.boss?.state === 'fight') len = Math.min(len, sim.boss.rel);
    this.layers.forEach((m, i) => { const mu = m.material.uniforms; mu.t.value = time; mu.a.value = beam ? fade : 0; mu.len.value = len; const w = (beam ? 1 + 1.1 * Math.exp(-k * 14) : 0) * (0.35 + 0.65 * fade) * (i ? pulse : 1); m.scale.set(w, w, 1); });
    const fu = this.floor.material.uniforms; fu.t.value = time; fu.a.value = beam ? fade : 0; fu.len.value = len; this.floor.position.y = 0.06 - y;
    this.orb.scale.setScalar((beam ? 0.95 * pulse : ch * 0.8) * fade); this.halo.scale.setScalar((beam ? 1.0 * pulse : 2.4 - ch * 1.5) * fade); this.halo.material.opacity = beam ? 0.45 : ch * 0.8;
    this.rings.forEach((r, i) => { const f = beam ? (k * 2.6 + i / 4) % 1 : 0; r.visible = beam; r.position.z = -f * 13; r.scale.setScalar((0.7 + f * 0.9) * fade); r.material.opacity = (1 - f) * fade; r.rotation.z = time * 4; });
    this.light.intensity = (beam ? 11 : ch * 9) * fade; this.light.position.set(sim.x, y + 0.6, -2.75);
  }
}
