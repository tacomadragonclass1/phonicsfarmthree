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
import { buildRug, EVEN_RUG, RUG_RINGS, scatterTufts } from './GrassRug';
import type { ScenePlan } from './scenePlan';

const DEG = Math.PI / 180;
const BLOCK_HALF = 0.4;
/** Above any ground there is, so a ray down from here always finds it. */
const SKY_HIGH = 26;

/** Height of the ground itself at a spot, however high the hill; 0 off the edge of the world. */
export function groundFromSky(physics: PhysicsWorld, x: number, z: number): number {
  return physics.groundHeight(x, z, SKY_HIGH, (id) => id.startsWith('terrain'), 2 * SKY_HIGH) ?? 0;
}
export const BLOCK_SIZE = BLOCK_HALF * 2;

export interface BuiltScene {
  daylight: Daylight;
  player: { body: CharacterBody; view: CharacterView };
  block: { state: BlockState; view: BlockView };
  tuftCount: number;
}

/** A resting block's collider is not at its bottom centre, so callers need this. */
export function blockColliderCentre(position: Vec3): Vec3 {
  return { x: position.x, y: position.y + BLOCK_HALF, z: position.z };
}

/** Cottage floors plus their porches and steps, each in its cottage's own turned axes. */
function insideCottages(plan: ScenePlan): (x: number, z: number) => boolean {
  const houses = plan.placements.filter((p) => p.model === 'cottage').map((p) => ({
    ...p, size: p.scale ?? 1, c: Math.cos(p.yaw * DEG), s: Math.sin(p.yaw * DEG),
  }));
  return (x, z) => houses.some((p) => {
    const dx = (x - p.x) / p.size, dz = (z - p.z) / p.size;
    const across = dx * p.c - dz * p.s;
    const forward = dx * p.s + dz * p.c;
    const house = Math.abs(across) < 2.0 && Math.abs(forward) < 1.6;
    const porch = Math.abs(across + 0.62) < 0.95 && forward > 0 && forward < 2.95;
    return house || porch;
  });
}

function meshNamed(root: THREE.Object3D, name: string): THREE.Mesh {
  const node = root.getObjectByName(name);
  if (!(node instanceof THREE.Mesh)) throw new Error(`ground.glb has no mesh "${name}"`);
  return node;
}

export function buildScene(options: { plan: ScenePlan; scene: THREE.Scene; library: AssetLibrary; physics: PhysicsWorld }): BuiltScene {
  const { plan, scene, library, physics } = options;
  const daylight = createDaylight();
  scene.add(daylight.group);
  scene.fog = createHaze();

  const ground = library.instantiate(plan.ground);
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
  const tufts = scatterTufts(grass.geometry, insideCottages(plan), plan.evenGrass ? EVEN_RUG : RUG_RINGS);
  scene.add(buildRug(meshNamed(tuftModel, 'grass').geometry, meshNamed(tuftModel, 'grass_far').geometry, tuftMaterial, tufts));

  const groundY = (x: number, z: number): number => groundFromSky(physics, x, z);

  for (const place of plan.placements) {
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

  if (plan.dressing) {
    const dressing = library.instantiate(plan.dressing);
    applyGouache(dressing);
    scene.add(dressing);
  }

  const farPine = library.instantiate('tree');
  applyGouache(farPine, { ramp: [-0.25, 0.6], wash: 0.28 });
  for (const place of plan.distantTrees) {
    const pine = farPine.clone();
    pine.position.set(place.x, groundY(place.x, place.z), place.z);
    pine.rotation.y = place.yaw * DEG;
    pine.scale.setScalar(place.scale);
    scene.add(pine);
  }

  const { west, east, north, south } = plan.bounds;
  const midX = (west + east) / 2, midZ = (north + south) / 2;
  for (const [id, x, z] of [['e', east + 0.5, midZ], ['w', west - 0.5, midZ], ['s', midX, south + 0.5], ['n', midX, north - 0.5]] as const) {
    const side = id === 'e' || id === 'w';
    physics.addStatic({
      id: `edge-${id}`,
      shape: { kind: 'box', halfExtents: [side ? 0.5 : (east - west) / 2 + 1, SKY_HIGH, side ? (south - north) / 2 + 1 : 0.5] },
      position: { x, y: 0, z },
      layer: Layer.World,
    });
  }

  const start = { x: plan.start.x, y: groundY(plan.start.x, plan.start.z) + 0.02, z: plan.start.z };
  const chuck = library.instantiate('chuck');
  applyGouache(chuck, { ramp: [-0.25, 0.3], rim: 0.75 });
  const view = new CharacterView({ model: chuck, clips: library.get('chuck').clips, carryOffset: [0, 0.27, 0.50] });
  scene.add(view.root);

  const at = plan.letter;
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
