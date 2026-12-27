import * as THREE from 'three';
import type { BlockState, Vec3 } from '../core/contracts';
import { Layer } from '../core/contracts';
import type { AssetLibrary } from '../assets/AssetLibrary';
import { MODELS } from '../assets/manifest';
import { createDaylight, createHaze, type Daylight } from '../assets/look/Daylight';
import { applyGouache } from '../assets/look/GouacheMaterial';
import type { CharacterBody } from '../physics/CharacterBody';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import { BlockView } from './BlockView';
import { CharacterView } from './CharacterView';
import { staticFromSpec, worldTriangles } from './colliders';
import { buildRug, scatterTufts } from './GrassRug';
import { DISTANT_TREES, LETTER_BLOCK, PLACEMENTS, PLAYER_START, WALK_LIMIT } from './testScene';

const DEG = Math.PI / 180;
const BLOCK_HALF = 0.4;
export const BLOCK_SIZE = BLOCK_HALF * 2;

export interface TestScene {
  daylight: Daylight;
  player: { body: CharacterBody; view: CharacterView };
  block: { state: BlockState; view: BlockView };
  tuftCount: number;
}

/** A resting block's collider is not at its bottom centre, so callers need this. */
export function blockColliderCentre(position: Vec3): Vec3 {
  return { x: position.x, y: position.y + BLOCK_HALF, z: position.z };
}

/** Cottage floor plus its porch and step, in the cottage's own turned axes. */
function insideCottage(x: number, z: number): boolean {
  const place = PLACEMENTS.find((p) => p.model === 'cottage');
  if (!place) return false;
  const dx = x - place.x, dz = z - place.z;
  const c = Math.cos(place.yaw * DEG), s = Math.sin(place.yaw * DEG);
  const across = dx * c - dz * s;
  const forward = dx * s + dz * c;
  const house = Math.abs(across) < 2.0 && Math.abs(forward) < 1.6;
  const porch = Math.abs(across + 0.62) < 0.95 && forward > 0 && forward < 2.95;
  return house || porch;
}

function meshNamed(root: THREE.Object3D, name: string): THREE.Mesh {
  const node = root.getObjectByName(name);
  if (!(node instanceof THREE.Mesh)) throw new Error(`ground.glb has no mesh "${name}"`);
  return node;
}

export function buildTestScene(options: { scene: THREE.Scene; library: AssetLibrary; physics: PhysicsWorld }): TestScene {
  const { scene, library, physics } = options;
  const daylight = createDaylight();
  scene.add(daylight.group);
  scene.fog = createHaze();

  const ground = library.instantiate('ground');
  applyGouache(ground, { brush: 0.05 });
  scene.add(ground);
  const path = meshNamed(ground, 'path');
  const grass = meshNamed(ground, 'grass_base');
  // Only the lip of the rug drops a shadow, on the path beside it.
  meshNamed(ground, 'grass_rim').castShadow = true;
  for (const [id, mesh] of [['terrain-path', path], ['terrain-grass', grass]] as const) {
    physics.addStatic({ id, shape: { kind: 'trimesh', ...worldTriangles(mesh) }, position: { x: 0, y: 0, z: 0 }, layer: Layer.World });
  }

  const tuftModel = library.instantiate('grass');
  const tuftMaterial = applyGouache(tuftModel);
  const tufts = scatterTufts(grass.geometry, insideCottage);
  scene.add(buildRug(meshNamed(tuftModel, 'grass').geometry, meshNamed(tuftModel, 'grass_far').geometry, tuftMaterial, tufts));

  const groundY = (x: number, z: number): number => physics.groundHeight(x, z, 6) ?? 0;

  for (const place of PLACEMENTS) {
    const model = library.instantiate(place.model);
    // Leaves turn slowly from light to dark so a clump reads as one soft ball; built things turn quickly.
    const leafy = place.model === 'tree' || place.model === 'bush' || place.model === 'bushYellow';
    applyGouache(model, leafy ? { ramp: [-0.25, 0.6] } : {});
    model.position.set(place.x, groundY(place.x, place.z), place.z);
    model.rotation.y = place.yaw * DEG;
    model.scale.setScalar(place.scale ?? 1);
    scene.add(model);
    const entry = MODELS[place.model];
    const solid = staticFromSpec(place.id, entry.collider, model, Layer.World, entry.blocksCamera);
    if (solid) physics.addStatic(solid);
  }

  const dressing = library.instantiate('dressing');
  applyGouache(dressing);
  scene.add(dressing);

  const farPine = library.instantiate('tree');
  applyGouache(farPine, { ramp: [-0.25, 0.6], wash: 0.28 });
  for (const place of DISTANT_TREES) {
    const pine = farPine.clone();
    pine.position.set(place.x, groundY(place.x, place.z), place.z);
    pine.rotation.y = place.yaw * DEG;
    pine.scale.setScalar(place.scale);
    scene.add(pine);
  }

  for (const [id, x, z] of [['e', 1, 0], ['w', -1, 0], ['s', 0, 1], ['n', 0, -1]] as const) {
    physics.addStatic({
      id: `edge-${id}`,
      shape: { kind: 'box', halfExtents: [x === 0 ? WALK_LIMIT + 1 : 0.5, 4, z === 0 ? WALK_LIMIT + 1 : 0.5] },
      position: { x: x * (WALK_LIMIT + 0.5), y: 2, z: z * (WALK_LIMIT + 0.5) },
      layer: Layer.World,
    });
  }

  const start = { x: PLAYER_START.x, y: groundY(PLAYER_START.x, PLAYER_START.z) + 0.02, z: PLAYER_START.z };
  const chuck = library.instantiate('chuck');
  applyGouache(chuck, { ramp: [-0.25, 0.3], rim: 0.75 });
  const view = new CharacterView({ model: chuck, clips: library.get('chuck').clips, carryOffset: [0, 0.27, 0.50], holdUpOffset: [0, 1.5, 0.05] });
  scene.add(view.root);

  const at = LETTER_BLOCK;
  const state: BlockState = {
    id: 'block-m', letter: at.letter, position: { x: at.x, y: groundY(at.x, at.z) + 0.01, z: at.z },
    carried: false, pedestalId: null, silentDrops: false,
  };
  // No rim light on the block: on a face seen at an angle it would fade the letter.
  const blockModel = library.instantiate('block');
  const blockView = new BlockView({ state, model: blockModel, material: applyGouache(blockModel) });
  scene.add(blockView.root);
  physics.addStatic({
    id: state.id, shape: { kind: 'box', halfExtents: [BLOCK_HALF, BLOCK_HALF, BLOCK_HALF] },
    position: blockColliderCentre(state.position), layer: Layer.Block,
  });

  return { daylight, player: { body: physics.createCharacter(start), view }, block: { state, view: blockView }, tuftCount: tufts.length };
}
