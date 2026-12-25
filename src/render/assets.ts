import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { roadPlate } from './materials.ts';

export interface Assets { props: Map<string, THREE.Object3D>; hero: THREE.Object3D; beetle: THREE.Object3D; spitter: THREE.Object3D; queen: THREE.Object3D; brute: THREE.Object3D }
export async function loadAssets(onProgress: (f: number) => void): Promise<Assets> {
  const loader = new GLTFLoader(); let done = 0; const names = ['play', 'city', 'city_lo', 'hero', 'beetle', 'spitter', 'queen', 'brute'];
  const get = async (n: string) => { const g = await loader.loadAsync(`${import.meta.env.BASE_URL}models/${n}.glb`); onProgress(++done / names.length); return g.scene; };
  const [play, city, cityLo, hero, beetle, spitter, queen, brute] = await Promise.all(names.map(get));
  const props = new Map<string, THREE.Object3D>(), shared = new Map<string, THREE.Material>();
  for (const src of [play, city, cityLo]) for (const c of [...src.children]) { c.removeFromParent(); c.updateMatrixWorld(true); props.set(c.name, c); }
  for (const p of props.values()) p.traverse((o: any) => {
    if (!o.isMesh) return; o.castShadow = o.receiveShadow = true;
    // the two scenery files share one set of materials, so the same look is tuned once
    const m = o.material as THREE.MeshStandardMaterial, k = m.name + (m.vertexColors ? '' : '-'); if (!shared.has(k)) shared.set(k, m); o.material = shared.get(k)!;
  });
  for (const m of shared.values()) tune(m as THREE.MeshStandardMaterial);
  for (const r of [hero, beetle, spitter, queen, brute]) r.traverse((o: any) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  return { props, hero, beetle, spitter, queen, brute };
}
/** Pulls the Swarm from blue-violet to the plum of the concept art. */
const PLUM = new THREE.Color(1.9, 1, 0.62);
function tune(m: THREE.MeshStandardMaterial) {
  const glow: Record<string, number> = { glowT: 0.85, glowA: 1.5, bioGlow: 1.25, orb: 0.9, hazard: 1.2 };
  if (glow[m.name] && m.emissive.getHex() !== 0) m.emissiveIntensity = glow[m.name];
  if (m.name === 'bio' || m.name === 'bioDark') m.color.multiply(PLUM);
  if (m.name === 'road') roadPlate(m);
  if (m.name === 'glass') { m.transparent = false; m.roughness = 0.12; }
}
/** Meshes making up a prop, for instancing. */
export function meshesOf(o: THREE.Object3D): THREE.Mesh[] { const r: THREE.Mesh[] = []; o.traverse((m: any) => { if (m.isMesh) r.push(m); }); return r; }
