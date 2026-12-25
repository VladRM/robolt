import { BEND_APPLY, BEND_PARS } from '../bend.ts';
/** Shared shader snippets. Every effect uses premultiplied alpha, so one material can both glow (alpha 0) and cover (alpha 1). */
export const NOISE = /* glsl */`
  float vh(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(vh(i),vh(i+vec2(1,0)),f.x),mix(vh(i+vec2(0,1)),vh(i+vec2(1,1)),f.x),f.y); }`;
export const PARS = BEND_PARS;
/** Expects `vec4 mvPosition` in view space; follows the curved world like every other object. */
export const BEND = BEND_APPLY;
