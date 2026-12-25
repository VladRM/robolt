import * as THREE from 'three';
import { BEND, NOISE, PARS } from './glsl.ts';

/** What a sprite looks like (must match the branches in the fragment shader). */
export const SHAPE = { puff: 0, flash: 1, streak: 2, ring: 3, glint: 4, line: 5, home: 6 } as const;
const STRIDE = 24, N = 512;

/**
 * All soft particles in one draw call. The CPU writes a particle once, when it is born; its whole flight is a
 * closed formula in the vertex shader, so hundreds of live particles cost nothing per frame.
 */
export class Sprites {
  readonly target = new THREE.Vector3(0, 1, 0);
  private geo = new THREE.InstancedBufferGeometry(); private buf = new THREE.InstancedInterleavedBuffer(new Float32Array(N * STRIDE), STRIDE);
  private i = 0; private last = 0; private time = 0; private dist = 0; private warm = 4; private u;
  constructor(parent: THREE.Object3D) {
    const g = this.geo; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.buf.setUsage(THREE.DynamicDrawUsage); for (let k = 0; k < 6; k++) g.setAttribute('a' + k, new THREE.InterleavedBufferAttribute(this.buf, 4, k * 4));
    for (let k = 0; k < N; k++) this.buf.array[k * STRIDE + 3] = -1e4;
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uT: { value: 0 }, uS: { value: 0 }, uTo: { value: this.target } },
      vertexShader: `${PARS}
        attribute vec4 a0,a1,a2,a3,a4,a5; uniform float uT,uS; uniform vec3 uTo; varying vec2 vP; varying vec4 vC; varying vec3 vI;
        // a0 pos,birth  a1 vel,life  a2 rgb,cover  a3 size,gravity,drag,stretch  a4 shape,seed,scroll0,scrollFactor  a5 grow,rotation,spin,flat
        void main(){
          float t=uT-a0.w, f=t/a1.w; if(t<0.||f>=1.){ gl_Position=vec4(2.,2.,2.,1.); return; }
          float sh=a4.x, dk=max(a3.z,.001), e=exp(-dk*t); vec3 p=a0.xyz+a1.xyz*(1.-e)/dk; p.y-=.5*a3.y*t*t; p.z+=(uS-a4.z)*a4.w;
          vec3 v=a1.xyz*e; v.y-=a3.y*t; if(sh>5.5){ float h=f*f*(3.-2.*f); p=mix(p,uTo,h*h*h); }
          if(a3.y>0.) p.y=max(p.y,.06);
          float s=a3.x*mix(1.,a5.x,1.-(1.-f)*(1.-f)*(1.-f)); vec2 c=position.xy; vP=c; vC=a2; vI=vec3(f,sh,a4.y);
          if(a5.w>.5){ p.xz+=c*s; vec4 mvPosition=viewMatrix*vec4(p,1.); ${BEND} gl_Position=projectionMatrix*mvPosition; return; }
          vec4 mvPosition=viewMatrix*vec4(p,1.); ${BEND}
          if(a3.w>0.){ vec3 d=(viewMatrix*vec4(v,0.)).xyz; float l=length(d)+1e-4; d/=l; vec3 sd=normalize(cross(d,-mvPosition.xyz)+1e-5);
            if(sh<4.5) s*=sqrt(1.-f); mvPosition.xyz+=sd*c.x*s+d*c.y*(s+l*a3.w); }
          else { float r=a5.y+a5.z*t, cs=cos(r), sn=sin(r); mvPosition.xy+=mat2(cs,sn,-sn,cs)*c*s; vP=c; }
          gl_Position=projectionMatrix*mvPosition;
          if(sh>4.5&&sh<5.5){ vec2 n=gl_Position.xy/max(gl_Position.w,.01); vC*=smoothstep(.62,1.05,max(abs(n.x),length(n*vec2(.75,.8)))); } // speed lines live at the edges only
        }`,
      fragmentShader: `${NOISE} varying vec2 vP; varying vec4 vC; varying vec3 vI;
        void main(){ float r=length(vP), f=vI.x; int s=int(vI.y+.5); vec3 c=vC.rgb; float a=0.; vec3 o=vec3(0.);
          if(s==0){ // painted puff: a lit top, a cooler belly, edges that fray as it dies
            vec2 q=vP*1.7+vI.z*37.; float n=vn(q)*.65+vn(q*2.3+5.)*.35; float d=1.-r+(n-.5)*.75; a=smoothstep(.12+f*.55,.42+f*.55,d)*vC.a*(1.-f*f);
            float l=smoothstep(-.55,.6,vP.y*.8-vP.x*.35+(n-.5)*.9); o=c*mix(.5,1.3,l)*a; }
          else if(s==1){ float th=atan(vP.y,vP.x), k=.72+.28*pow(abs(cos(th*4.+vI.z*6.)),4.); float g=max(0.,1.-r/k); a=smoothstep(0.,.5,g); o=mix(c*1.3,vec3(2.),smoothstep(.3,.75,g))*a; a*=vC.a; }
          else if(s==2){ float w=max(0.,1.-abs(vP.x)), l=1.-abs(vP.y); float g=w*w*smoothstep(0.,.5,l); g*=mix(1.,smoothstep(-1.,1.,vP.y),.6); o=mix(c,vec3(1.6)*max(max(c.r,c.g),c.b)*.6+c*.4,smoothstep(.45,.95,g))*g*1.9; a=g*vC.a; }
          else if(s==3){ float n=vn(vec2(atan(vP.y,vP.x)*3.+vI.z*9.,f*3.)); float w=mix(.13,.035,f); float g=1.-smoothstep(0.,w,abs(r-.84-(n-.5)*.05)); float i=smoothstep(.2,.84,r)*step(r,.84)*.12; a=(g*.85+i)*pow(1.-f,1.4); o=c*(1.+g*.4)*a; a*=vC.a; }
          else if(s==4||s==6){ vec2 p=abs(vP); float g=max(0.,1.-r)*.5+.09/(.09+p.x*p.y*9.)*max(0.,1.-r); g*=g; float k=s==6?1.-smoothstep(.8,1.,f):1.-f; o=mix(c,vec3(1.7),smoothstep(.7,1.3,g))*g*k*1.3; a=min(1.,g*k)*vC.a; }
          else { float g=max(0.,1.-abs(vP.x)); g*=g*(1.-vP.y*vP.y)*sin(f*3.14); o=c*g; a=g*vC.a; }
          if(max(a,max(o.r,max(o.g,o.b)))<.004) discard; gl_FragColor=vec4(o,min(a,1.)); }`,
    });
    this.u = m.uniforms; const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 12; mesh.name = 'fx-sprites'; parent.add(mesh);
  }
  /** cover: 0 = pure light, 1 = paint. scrollK: how much the running world carries it along. */
  spawn(shape: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, c: THREE.Color, glow: number, cover: number, size: number, grav = 0, drag = 0, stretch = 0, scrollK = 1, grow = 1, spin = 0, flat = 0, delay = 0) {
    const o = this.i * STRIDE, a = this.buf.array; this.i = (this.i + 1) % N;
    a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = this.time + delay; a[o + 4] = vx; a[o + 5] = vy; a[o + 6] = vz; a[o + 7] = life;
    a[o + 8] = c.r * glow; a[o + 9] = c.g * glow; a[o + 10] = c.b * glow; a[o + 11] = cover; a[o + 12] = size; a[o + 13] = grav; a[o + 14] = drag; a[o + 15] = stretch;
    a[o + 16] = shape; a[o + 17] = Math.random(); a[o + 18] = this.dist; a[o + 19] = scrollK; a[o + 20] = grow; a[o + 21] = shape === SHAPE.glint || shape === SHAPE.home ? 0 : Math.random() * 6.28; a[o + 22] = spin; a[o + 23] = flat;
    this.last = Math.max(this.last, this.time + delay + life);
    if (this.buf.updateRanges.length > 48) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, N * STRIDE); } else this.buf.addUpdateRange(o, STRIDE);
    this.buf.needsUpdate = true;
  }
  update(dt: number, scroll: number) {
    this.time += dt; this.dist += scroll; this.u.uT.value = this.time; this.u.uS.value = this.dist;
    this.geo.instanceCount = this.warm-- > 0 || this.time < this.last ? N : 0; // no live particles: no draw call (the first frames draw anyway, to warm the shader)
    if (this.warm < 0) this.warm = 0;
  }
}
