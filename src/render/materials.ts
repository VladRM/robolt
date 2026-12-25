import * as THREE from 'three';
import { bend } from './bend.ts';

/**
 * Shared material tweaks. bend.ts patches Material.prototype.onBeforeCompile, so anything that sets its
 * own hook MUST also hand over uBend, or the object stops following the curved world.
 */
type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];
export function patch(m: THREE.Material, key: string, fn: (s: Shader) => void) {
  const prev = m.userData.patches as { key: string; fn: (s: Shader) => void }[] | undefined, list = [...(prev ?? []).filter(p => p.key !== key), { key, fn }];
  m.userData = { ...m.userData, patches: list };
  m.onBeforeCompile = s => { s.uniforms.uBend = bend; for (const p of list) p.fn(s); };
  m.customProgramCacheKey = () => list.map(p => p.key).join('|'); m.needsUpdate = true;
}
/** Coloured edge light, strongest on edges facing up and away from the camera (where the low sun is). */
export function rim(m: THREE.Material, color: THREE.ColorRepresentation, strength = 1, power = 2.6) {
  const c = new THREE.Color(color).multiplyScalar(strength);
  patch(m, 'rim', s => {
    s.uniforms.uRim = { value: new THREE.Vector4(c.r, c.g, c.b, power) };
    s.fragmentShader = 'uniform vec4 uRim;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `{
      vec3 rv = normalize(vViewPosition); float rf = pow(1. - clamp(dot(normal, rv), 0., 1.), uRim.w);
      outgoingLight += uRim.rgb * rf * (.3 + .7 * smoothstep(-.3, .8, normal.y + normal.x * .35)); }
      #include <opaque_fragment>`);
  });
}
/** Gunmetal road plates: fine wear and patchy sheen from world position, so no texture and no UVs are needed. */
export function roadPlate(m: THREE.MeshStandardMaterial) {
  patch(m, 'road', s => {
    s.vertexShader = 'varying vec3 vTrack;\n' + s.vertexShader.replace('#include <project_vertex>', `vTrack = transformed;
      #ifdef USE_INSTANCING
        vTrack = (instanceMatrix * vec4(transformed, 1.)).xyz;
      #endif
      #include <project_vertex>`);
    s.fragmentShader = `varying vec3 vTrack;
      float rh(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      float rn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(rh(i),rh(i+vec2(1,0)),f.x),mix(rh(i+vec2(0,1)),rh(i+vec2(1,1)),f.x),f.y); }
      ` + s.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        vec2 rp = vec2(vTrack.x, mod(vTrack.z, 512.)); float fade = smoothstep(60., 12., length(vViewPosition));
        float big = rn(rp * .55) * .6 + rn(rp * 1.7) * .4, fine = rn(rp * 9.) * .6 + rn(rp * 23.) * .4;
        roughnessFactor = clamp(roughnessFactor + (big - .5) * .3 + (fine - .5) * .1 * fade, .2, 1.);
        diffuseColor.rgb *= vec3(.86, .97, 1.22) * (1. + (big - .5) * .18 + (fine - .5) * .07 * fade); // keep plates cool under a warm sun`);
  });
}
let blobTex: THREE.Texture | null = null;
/** Soft radial falloff in the red channel and alpha, for glows and contact patches. */
export function softBlob(): THREE.Texture {
  if (blobTex) return blobTex;
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 6, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.45, 'rgba(255,255,255,.62)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return blobTex = new THREE.CanvasTexture(c);
}
/** Soft dark contact patch that sits on the road under anything that should feel grounded. */
export function contactShadow(w: number, d: number, opacity = 0.55): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#0b0a1c', map: softBlob(), transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  m.position.y = 0.02; m.renderOrder = 1; m.name = 'contact'; return m;
}
