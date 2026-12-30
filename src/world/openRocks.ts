import * as THREE from 'three';
import { GouacheMaterial, openTo, type GouacheOptions } from '../assets/look/GouacheMaterial';

/** Metres from the line between camera and Chuck within which rock may have to open: the widest its opening gets. */
const REACH = 5.5;
/** Metres past the arch that he still counts as under it. */
const BEYOND = 5;
/** Seconds the arch takes to melt away over him, and to come back. */
const MELT = 0.45;

/** Seconds for other rock to open: he is hidden until it has. */
const OPEN = 0.25;

const line = new THREE.Ray();
const met = new THREE.Vector3();

/** Whether the straight way from one spot to another goes through a box, or begins or ends in it. */
export function crosses(box: THREE.Box3, from: THREE.Vector3, to: THREE.Vector3): boolean {
  if (box.containsPoint(from) || box.containsPoint(to)) return true;
  line.origin.copy(from);
  line.direction.copy(to).sub(from);
  const length = line.direction.length();
  line.direction.divideScalar(length || 1);
  return line.intersectBox(box, met) !== null && met.distanceTo(from) <= length;
}

/**
 * Rocks that make way for the camera instead of stopping it: whatever `hides` him opens round him, and the arch
 * he walks under (`roof`, part of its name) melts away above him altogether, so that he sees where it leads.
 */
export function openRocks(model: THREE.Object3D, roof: string, rock: GouacheOptions, leaf: GouacheOptions, hides: (eye: THREE.Vector3, subject: THREE.Vector3) => boolean): (eye: THREE.Vector3, subject: THREE.Vector3, dt: number) => void {
  const plain = { solid: new GouacheMaterial(rock), leaves: new GouacheMaterial(leaf) };
  const opening = { solid: new GouacheMaterial({ ...rock, opens: 'solid' }), leaves: new GouacheMaterial({ ...leaf, opens: 'leaves' }) };
  const melting = { solid: new GouacheMaterial({ ...rock, opens: 'solid' }), leaves: new GouacheMaterial({ ...leaf, opens: 'leaves' }) };
  const parts: { mesh: THREE.Mesh; box: THREE.Box3; near: THREE.Box3; kind: 'solid' | 'leaves'; roof: boolean }[] = [];
  model.updateMatrixWorld(true);
  model.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const kind = node instanceof THREE.InstancedMesh ? 'leaves' : 'solid';
    // Rims of pools and loose stones are thin or open shells, and never tall enough to hide him.
    if (kind === 'solid' && (!node.name.startsWith('rock') || node.name.endsWith('lip'))) return;
    const box = new THREE.Box3().setFromObject(node);
    const near = box.clone().expandByScalar(REACH);
    // Gone until he is well out of it to the north-west, down the stairs, or it would close behind him across the picture.
    if (node.name.endsWith(roof)) box.expandByPoint(met.set(box.min.x - BEYOND, box.min.y, box.min.z - BEYOND));
    parts.push({ mesh: node, box, near, kind, roof: node.name.endsWith(roof) });
    // Drawn so at first, for the graphics chip to have met this paint before it is needed.
    node.material = (node.name.endsWith(roof) ? melting : opening)[kind];
  });
  let melted = 0, open = 0;
  return (eye, subject, dt) => {
    open = THREE.MathUtils.clamp(open + (hides(eye, subject) ? dt : -dt) / OPEN, 0, 1);
    openTo(eye, subject, open);
    const under = parts.some((part) => part.roof && crosses(part.box, eye, subject));
    melted = THREE.MathUtils.clamp(melted + (under ? dt : -dt) / MELT, 0, 1);
    melting.solid.melted = melting.leaves.melted = melted;
    for (const part of parts) {
      const paint = part.roof ? melting : crosses(part.near, eye, subject) ? opening : plain;
      part.mesh.material = paint[part.kind];
    }
  };
}
