import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VERT = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
const LEVELS = 5;
/**
 * Scene -> glow pyramid at quarter size -> one full-size pass that adds glow, grades and writes the screen.
 * Full-size passes are what costs on high-density screens, so there is exactly one after the scene.
 */
export class Post {
  readonly scene: THREE.WebGLRenderTarget; private mips: THREE.WebGLRenderTarget[] = []; private quad: FullScreenQuad;
  private pre: THREE.ShaderMaterial; private down: THREE.ShaderMaterial; private up: THREE.ShaderMaterial; bloom = true; strength = 0.34;
  constructor(private r: THREE.WebGLRenderer, private final: THREE.ShaderMaterial) {
    const small = { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat } as const; // 4 bytes a pixel instead of 8
    this.scene = new THREE.WebGLRenderTarget(4, 4, { ...small, samples: 4 });
    for (let i = 0; i < LEVELS; i++) this.mips.push(new THREE.WebGLRenderTarget(4, 4, { ...small, depthBuffer: false }));
    const mat = (frag: string, extra: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: null }, px: { value: new THREE.Vector2() } }, vertexShader: VERT, fragmentShader: `varying vec2 vUv; uniform sampler2D t; uniform vec2 px; ${frag}`, ...extra });
    const box = `vec3 box(){ return (texture2D(t,vUv+px*vec2(-1.,-1.)).rgb+texture2D(t,vUv+px*vec2(1.,-1.)).rgb+texture2D(t,vUv+px*vec2(-1.,1.)).rgb+texture2D(t,vUv+px*vec2(1.,1.)).rgb)*.25; }`;
    // Saturated light (turquoise, magenta, gold) glows sooner than plain brightness, so sunlit ivory stays crisp.
    this.pre = mat(`${box} void main(){ vec3 c=min(box(),vec3(12.)); float m=max(c.r,max(c.g,c.b)), n=min(c.r,min(c.g,c.b)); float key=m*(.42+.68*(m-n)/max(m,1e-4)); gl_FragColor=vec4(c*smoothstep(1.,1.7,key),1.); }`);
    this.down = mat(`${box} void main(){ gl_FragColor=vec4(box(),1.); }`);
    this.up = mat(`void main(){ vec3 c=texture2D(t,vUv).rgb*4.; c+=(texture2D(t,vUv+px*vec2(1.,0.)).rgb+texture2D(t,vUv-px*vec2(1.,0.)).rgb+texture2D(t,vUv+px*vec2(0.,1.)).rgb+texture2D(t,vUv-px*vec2(0.,1.)).rgb)*2.;
      c+=texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+px*vec2(1.,-1.)).rgb+texture2D(t,vUv+px*vec2(-1.,1.)).rgb; gl_FragColor=vec4(c/16.*.85,1.); }`, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
    this.quad = new FullScreenQuad(this.pre); final.uniforms.tDiffuse.value = this.scene.texture; final.uniforms.tGlow = { value: this.mips[0].texture }; final.uniforms.glow = { value: 0 };
  }
  set samples(n: number) { if (this.scene.samples !== n) { this.scene.samples = n; this.scene.dispose(); } }
  setSize(w: number, h: number) { this.scene.setSize(w, h); this.mips.forEach((m, i) => m.setSize(Math.max(1, w >> (i + 2)), Math.max(1, h >> (i + 2)))); }
  private pass(m: THREE.ShaderMaterial, from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget | null, reach = 1) {
    if (m !== this.final) { m.uniforms.t.value = from.texture; m.uniforms.px.value.set(reach / from.width, reach / from.height); }
    this.quad.material = m; this.r.setRenderTarget(to); this.quad.render(this.r);
  }
  render(scene: THREE.Scene, camera: THREE.Camera) {
    const r = this.r, auto = r.autoClear; r.setRenderTarget(this.scene); r.autoClear = true; r.render(scene, camera); r.autoClear = false; const m = this.mips;
    if (this.bloom) { this.pass(this.pre, this.scene, m[0]); for (let i = 1; i < LEVELS; i++) this.pass(this.down, m[i - 1], m[i]); for (let i = LEVELS - 1; i > 0; i--) this.pass(this.up, m[i], m[i - 1]); }
    this.final.uniforms.glow.value = this.bloom ? this.strength : 0; this.pass(this.final, this.scene, null); r.autoClear = auto;
  }
}
export const POST_VERT = VERT;
