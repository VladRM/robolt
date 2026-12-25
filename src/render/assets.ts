import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export interface Assets { props: Map<string, THREE.Mesh | THREE.Group>; hero: THREE.Object3D; beetle: THREE.Object3D; spitter: THREE.Object3D; queen: THREE.Object3D; brute: THREE.Object3D }
export async function loadAssets(onProgress: (f: number) => void): Promise<Assets> {
  const loader = new GLTFLoader(); let done = 0; const names = ['props', 'hero', 'beetle', 'spitter', 'queen', 'brute'];
  const get = async (n: string) => { const g = await loader.loadAsync(`${import.meta.env.BASE_URL}models/${n}.glb`); onProgress(++done / names.length); return g.scene; };
  const [p, hero, beetle, spitter, queen, brute] = await Promise.all(names.map(get));
  const props = new Map<string, any>();
  for (const c of [...p.children]) { c.removeFromParent(); props.set(c.name, c); }
  // Shorter silhouettes: from the chase camera a tall gate would hide the hero while passing.
  const squash = (n: string, from: number, k: number) => props.get(n)?.traverse((o: any) => { if (!o.isMesh || o.userData.sq) return; o.userData.sq = 1; const g = o.geometry.attributes.position; for (let i = 0; i < g.count; i++) { const y = g.getY(i); if (y > from) g.setY(i, from + (y - from) * k); } g.needsUpdate = true; o.geometry.computeBoundingSphere(); });
  squash('gate', 1.3, 0.5); squash('pillar', 0.5, 0.78);
  for (const r of [hero, beetle, spitter, queen, brute, ...props.values()]) r.traverse((o: any) => {
    if (!o.isMesh) return; o.castShadow = o.receiveShadow = true;
    if (o.material.name === 'lava') { o.material.color.set('#2a0600'); o.material.emissive.set('#ff5a08'); o.material.emissiveIntensity = 1.25; }
  });
  return { props, hero, beetle, spitter, queen, brute };
}
/** Meshes making up a prop, for instancing. */
export function meshesOf(o: THREE.Object3D): THREE.Mesh[] { const r: THREE.Mesh[] = []; o.traverse((m: any) => { if (m.isMesh) r.push(m); }); return r; }
