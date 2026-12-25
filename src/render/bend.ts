import * as THREE from 'three';
/**
 * World bending: everything curves down over the horizon and sways left/right.
 * Must be imported before any material compiles. Skipped for the (orthographic) shadow camera.
 */
export const bend = { value: new THREE.Vector2(0, 0.00055) };
export const BEND_PARS = /* glsl */`uniform vec2 uBend;`;
export const BEND_APPLY = /* glsl */`
  if (projectionMatrix[2][3] < -0.5) {
    float bz = min(0.0, mvPosition.z + 6.0);
    mvPosition.xyz += (viewMatrix * vec4(uBend.x * bz * bz, -uBend.y * bz * bz, 0.0, 0.0)).xyz;
  }`;
const C = THREE.ShaderChunk as Record<string, string>;
C.common += '\n' + BEND_PARS + '\n';
C.project_vertex = C.project_vertex.replace('gl_Position =', BEND_APPLY + '\ngl_Position =');
THREE.Material.prototype.onBeforeCompile = function (s) { s.uniforms.uBend = bend; };
