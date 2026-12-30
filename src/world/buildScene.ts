import * as THREE from 'three';
import { DRAW, drawAt } from '../assets/look/drawOrder';
import { openRocks } from './openRocks';
import type { BlockState, Vec3 } from '../core/contracts';
import { Layer } from '../core/contracts';
import type { AssetLibrary } from '../assets/AssetLibrary';
import { BLOCK_MODELS, KIDS, MODELS } from '../assets/manifest';
import { CLEAR_MORNING, createDaylight, createHaze, type Daylight } from '../assets/look/Daylight';
import { applyGouache, GouacheMaterial, type GouacheOptions } from '../assets/look/GouacheMaterial';
import { createMistBanks } from '../assets/look/mist';
import { findLamps, lightNearest, NIGHT } from '../assets/look/night';
import { WaterMaterial } from '../assets/look/WaterMaterial';
import type { CharacterBody } from '../physics/CharacterBody';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import { BlockView } from './BlockView';
import { CharacterView } from './CharacterView';
import { staticFromSpec, worldTriangles } from './colliders';
import type { DayCycle } from './DayCycle';
import { GateDoors } from './GateDoors';
import { createFireflies } from './Fireflies';
import { createPetals } from './petals';
import { buildRug, EVEN_RUG, RUG_RINGS, scatterTufts } from './GrassRug';
import { ScrollKeepers } from './ScrollKeepers';
import { enliven, type Living } from './spots';
import type { HidingPlace, LetterSpot, OpenHouse, ScenePlan } from './scenePlan';

const DEG = Math.PI / 180;
const BLOCK_HALF = 0.4;
/** What he bumps into where a stone keeper sits. */
const KEEPER = { radius: 0.6, height: 1.6 };
/** Bare ground round a letter, reaching further towards the camera: grass over its foot turned a t into a plus sign. */
const LETTER_CLEARING = 1.15;
const LETTER_CLEARING_AHEAD = 0.45;
/** Top of the stone a letter may stand on. */
const PLINTH_HEIGHT = 0.36;
/** Seconds the waterfall takes to draw aside. */
const PARTING = 2.6;
/** In mist, grass further from Chuck than this is only its painted ground. */
const RUG_REACH = 21;
/** Above any ground there is, so a ray down from here always finds it. */
const SKY_HIGH = 26;

/** Height of the ground itself at a spot, however high the place; 0 off the edge of the world. */
export function groundFromSky(physics: PhysicsWorld, x: number, z: number): number {
  return physics.groundHeight(x, z, SKY_HIGH, (id) => id.startsWith('terrain'), 2 * SKY_HIGH) ?? 0;
}
export const BLOCK_SIZE = BLOCK_HALF * 2;
/** How the names of the arch over the way to the falls, and of what grows on it, end in the rock model. */
const ARCH = 'keyhole';
/** Metres from him at which rock begins to be in the camera's way, and how far leaves stand out from it. */
const OFF_HIM = 1.3;
const LEAFY = 0.8;

export interface BuiltScene {
  daylight: Daylight;
  /** `view` is whichever of the `kids` the player has chosen. */
  player: { body: CharacterBody; view: CharacterView };
  kids: readonly CharacterView[];
  /** What the children stand on while one is chosen; hidden after. */
  turntable: THREE.Object3D | null;
  blocks: { state: BlockState; view: BlockView }[];
  annette: { view: CharacterView; bubble: THREE.Object3D } | null;
  gate: GateDoors | null;
  /** The gate to the second half of the place. */
  redGate: GateDoors | null;
  /** Draws the waterfall aside from the doors behind it. `at once`: it has been so since he came. */
  partFalls(atOnce?: boolean): void;
  /** Takes a found letter out of the world. */
  takeAway(id: string): void;
  /** Sets out these letters, each at the place given for it, and puts all others away. */
  setOut(letters: readonly string[], places: readonly HidingPlace[]): void;
  /** Takes a tree out of the picture while the camera is in its leaves, and opens the rocks that hide Chuck. */
  clearView(eye: THREE.Vector3, chuck: THREE.Vector3, dt: number): void;
  /** The stone keepers of the scrolls, and where each one's foot is. */
  keepers: { view: ScrollKeepers; feet: readonly Vec3[] } | null;
  /** Things that answer the button: the bell on the hill. */
  bells: readonly { position: Vec3; ring: () => void }[];
  /** The foot of each community board. */
  boards: readonly Vec3[];
  tuftCount: number;
  /** Lights the place as the cycle says. */
  setSky(cycle: DayCycle, time: number, chuck: Vec3): void;
  /** Moves water, mist and sails, and opens the house while Chuck is in it. `seen` is the middle of the picture. */
  update(time: number, chuck: Vec3, seen: Vec3): void;
}

/** A resting block's collider is not at its bottom centre, so callers need this. */
export function blockColliderCentre(position: Vec3): Vec3 {
  return { x: position.x, y: position.y + BLOCK_HALF, z: position.z };
}

/** Distance from a spot to the line between two others, in plan view. */
function toStrip(x: number, z: number, [ax, az]: readonly number[], [bx, bz]: readonly number[]): number {
  const dx = bx - ax, dz = bz - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}

/** Shrubs growing where the rock model says: each small triangle of a `seeds` mesh is a place, a size and a colour. */
function growShrubs(root: THREE.Object3D, shrub: THREE.BufferGeometry, material: GouacheMaterial): void {
  const seeds: THREE.Mesh[] = [];
  root.traverse((node) => { if (node instanceof THREE.Mesh && node.name.startsWith('seeds')) seeds.push(node); });
  const node = new THREE.Object3D();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), colour = new THREE.Color();
  for (const mesh of seeds) {
    const { position, color } = mesh.geometry.attributes;
    const order = mesh.geometry.index;
    const count = (order ? order.count : position.count) / 3;
    const plants = new THREE.InstancedMesh(shrub, material, count);
    plants.name = mesh.name.replace('seeds', 'shrubs');
    for (let i = 0; i < count; i++) {
      const at = [0, 1, 2].map((k) => (order ? order.getX(3 * i + k) : 3 * i + k));
      // The long side starts at the place itself; exporters may turn a triangle's corners round.
      const lengths = at.map((p, k) => a.fromBufferAttribute(position, p).distanceTo(b.fromBufferAttribute(position, at[(k + 1) % 3])));
      const size = Math.max(...lengths);
      let place = at[0];
      for (const p of at) if (position.getX(p) < position.getX(place) || (position.getX(p) === position.getX(place) && position.getZ(p) > position.getZ(place))) place = p;
      node.position.fromBufferAttribute(position, place);
      node.rotation.y = i * 2.4;
      node.scale.set(size, size * (0.8 + 0.3 * ((i * 0.618) % 1)), size);
      node.updateMatrix();
      plants.setMatrixAt(i, node.matrix);
      plants.setColorAt(i, colour.setRGB(color.getX(place), color.getY(place), color.getZ(place)));
    }
    plants.receiveShadow = true;
    plants.computeBoundingSphere();
    mesh.parent?.add(plants);
    mesh.removeFromParent();
  }
}

/** The doorway is this much wider than it looks, each side: he need not aim. */
const DOOR_EASE = 0.14;

/** Four walls with a gap for the door. */
function wallHouse(physics: PhysicsWorld, house: OpenHouse): void {
  const { x, y, z, halfWidth: w, halfDepth: d, door } = house;
  const wall = (id: string, west: number, east: number, north: number, south: number): void => physics.addStatic({
    id: `house-${id}`, layer: Layer.World, shape: { kind: 'box', halfExtents: [(east - west) / 2, 1.2, (south - north) / 2] },
    position: { x: x + (west + east) / 2, y: y + 1.2, z: z + (north + south) / 2 },
  });
  // Named as ground, so a letter put down inside rests on the boards.
  physics.addStatic({
    id: 'terrain-house', layer: Layer.World, shape: { kind: 'box', halfExtents: [w + 0.2, 0.05, d + 0.2] }, position: { x, y: y + 0.05, z },
  });
  wall('back', -w, w, -d - 0.1, -d + 0.1);
  wall('left', -w - 0.1, -w + 0.1, -d, d);
  wall('right', w - 0.1, w + 0.1, -d, d);
  wall('front-left', -w, door[0] - DOOR_EASE, d - 0.1, d + 0.1);
  wall('front-right', door[1] + DOOR_EASE, w, d - 0.1, d + 0.1);
  wall('bed', 1.24, w, -d, -0.05);
  wall('table', -w, -1.3, -d, -0.75);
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
  const air = plan.air ?? CLEAR_MORNING;
  const daylight = createDaylight(air);
  scene.add(daylight.group);
  const haze = createHaze(air);
  scene.fog = haze;
  /** The mist banks take this very colour object. */
  const hazeColour = new THREE.Color(air.haze);
  const moving: ((time: number, chuck: Vec3, seen: Vec3) => void)[] = [];
  const bells: { position: Vec3; ring: () => void }[] = [];
  /** Trees so big that the camera can end up in their leaves. */
  let makeWay: ReturnType<typeof openRocks> | null = null;
  const tall: { box: THREE.Box3; model: THREE.Object3D; material: THREE.Material }[] = [];
  /** Sets something going that moves by itself. */
  const letLive = (living: Living | null, model: THREE.Object3D): void => {
    if (!living) return;
    let last = 0;
    moving.push((time, chuck) => {
      living.update(time, Math.min(0.1, Math.max(0, time - last)), chuck);
      last = time;
    });
    if (living.ring) bells.push({ position: { x: model.position.x, y: model.position.y, z: model.position.z }, ring: living.ring });
  };

  const ground = library.instantiate(plan.ground);
  const person = { ramp: [-0.25, 0.3], rim: 0.75, keep: 0.55, deepen: new THREE.Color().setScalar(air.people ?? 1) } as const;
  const land = air.land ? { deepen: air.land } : {};
  applyGouache(ground, { brush: 0.05, ...land });
  drawAt(ground, DRAW.land);
  scene.add(ground);
  const path = meshNamed(ground, 'path');
  const grass = meshNamed(ground, 'grass_base');
  const grasses = [grass];
  if (plan.beyond) {
    const more = library.instantiate(plan.beyond.ground);
    applyGouache(more, { brush: 0.05, ...land });
    drawAt(more, DRAW.land);
    scene.add(more);
    grasses.push(meshNamed(more, 'grass_base'));
    for (const [id, name] of [['terrain-floor-beyond', 'floor'], ['walls-beyond', 'walls']] as const) {
      const mesh = meshNamed(more, name);
      physics.addStatic({ id, shape: { kind: 'trimesh', ...worldTriangles(mesh) }, position: { x: 0, y: 0, z: 0 }, layer: Layer.World });
      mesh.removeFromParent();
    }
  }
  // Only the lip of the rug drops a shadow, on the path beside it.
  meshNamed(ground, 'grass_rim').castShadow = !plan.ownFloor;
  const solid: [string, THREE.Mesh][] = plan.ownFloor ? [['terrain-floor', meshNamed(ground, 'floor')], ['walls', meshNamed(ground, 'walls')]]
    : [['terrain-path', path], ['terrain-grass', grass]];
  for (const [id, mesh] of solid) {
    physics.addStatic({ id, shape: { kind: 'trimesh', ...worldTriangles(mesh) }, position: { x: 0, y: 0, z: 0 }, layer: Layer.World });
    if (plan.ownFloor) mesh.removeFromParent();
  }

  const tuftModel = library.instantiate('grass');
  const tuftMaterial = applyGouache(tuftModel, land);
  const house = plan.house;
  const waterLine = plan.water ? meshNamed(library.get(plan.water).scene, 'water').geometry.getAttribute('position').getY(0) : -Infinity;
  const cottages = insideCottages(plan);
  const inCottage = (x: number, z: number): boolean => cottages(x, z) || plan.placements.some((p) => {
    if (!p.floor) return false;
    const c = Math.cos(p.yaw * DEG), s = Math.sin(p.yaw * DEG), dx = x - p.x, dz = z - p.z;
    return Math.abs(dx * c - dz * s) < p.floor[0] && Math.abs(dx * s + dz * c) < p.floor[1];
  });
  const covered = (x: number, z: number, y: number): boolean => y < waterLine + 0.12 || inCottage(x, z)
    || [...plan.letters, ...(plan.laterPlaces ?? []).flat(), ...(plan.tricky?.keepers ?? [])].some((at) => Math.hypot(x - at.x, z - at.z - LETTER_CLEARING_AHEAD) < LETTER_CLEARING)
    || (plan.beyond?.pools.some(([px, pz, r]) => Math.hypot(x - px, z - pz) < r * 1.1 + 0.5) ?? false)
    || (plan.bare?.some((strip) => toStrip(x, z, strip.from, strip.to) < strip.width / 2 + 0.3) ?? false)
    || (house !== undefined && Math.abs(x - house.x) < house.halfWidth + 0.35 && Math.abs(z - house.z) < house.halfDepth + 0.35);
  const tufts = grasses.flatMap((each) => scatterTufts(each.geometry, covered, plan.evenGrass ? EVEN_RUG : RUG_RINGS));
  const rug = buildRug(meshNamed(tuftModel, 'grass').geometry, meshNamed(tuftModel, 'grass_far').geometry, tuftMaterial, tufts);
  drawAt(rug, DRAW.grass);
  scene.add(rug);
  if (plan.mist) {
    // Tufts the mist has already swallowed need no drawing.
    const tiles = rug.children.filter((node): node is THREE.InstancedMesh => node instanceof THREE.InstancedMesh);
    moving.push((_, __, seen) => {
      for (const tile of tiles) {
        const c = tile.boundingSphere?.center;
        if (c) tile.visible = Math.hypot(c.x - seen.x, c.z - seen.z) < RUG_REACH;
      }
    });
  }

  const groundY = (x: number, z: number): number => groundFromSky(physics, x, z);

  // One paint for all of a kind: the graphics chip is not told the same settings for every house.
  const leafPaint = new GouacheMaterial({ ramp: [-0.25, 0.6] });
  const plainPaint = new GouacheMaterial();
  for (const place of plan.placements) {
    const model = library.instantiate(place.model);
    // Leaves turn slowly from light to dark so a clump reads as one soft ball; built things turn quickly.
    const leafy = ['tree', 'bush', 'bushYellow', 'lightBush', 'lightGold', 'roundTree', 'blossomTree', 'bamboo'].includes(place.model);
    if (place.model === 'wishingTree') tall.push({ box: new THREE.Box3(), model, material: applyGouache(model) });
    else applyGouache(model, {}, leafy ? leafPaint : plainPaint);
    model.position.set(place.x, place.y ?? groundY(place.x, place.z), place.z);
    model.rotation.y = place.yaw * DEG;
    model.scale.setScalar(place.scale ?? 1);
    if (place.id === plan.crossing?.giantTree) model.name = place.id;
    scene.add(model);
    const entry = MODELS[place.model];
    const sails = model.getObjectByName('sails');
    if (place.model === 'lotus') moving.push((time) => {
      model.position.y = (place.y ?? 0) + 0.03 * Math.sin(time * 1.3 + place.x * 3);
      model.position.x = place.x + 0.25 * Math.sin(time * 0.23 + place.z);
      model.rotation.y = 0.4 * Math.sin(time * 0.17 + place.x);
    });
    if (sails) moving.push((time) => { sails.rotation.z = -time * 0.45; });
    const solid = staticFromSpec(place.id, entry.collider, model, Layer.World, entry.blocksCamera);
    if (solid) physics.addStatic(solid);
    // Some models bring the shape he bumps into and stands on. Named as ground, so that feet are placed on it.
    const shapes: THREE.Object3D[] = [];
    model.traverse((node) => { if (node.name.startsWith('solid')) shapes.push(node); });
    for (const shape of shapes) {
      physics.addStatic({ id: `terrain-${place.id}`, layer: Layer.World, shape: { kind: 'trimesh', ...worldTriangles(shape) }, position: { x: 0, y: 0, z: 0 } });
      shape.removeFromParent();
    }
    letLive(enliven(place.model, model), model);
  }

  for (const id of plan.scenery ?? []) {
    const model = library.instantiate(id);
    const paint: GouacheOptions = {
      ...(id === 'gorgeFar' ? { ramp: [-0.2, 0.5], wash: 0.12 } : { ramp: [-0.1, 0.45] }),
      ...(air.hills && (id === 'gorgeFar' || id === 'lakeRocks') ? { deepen: air.hills } : {}),
    };
    const material = applyGouache(model, paint);
    if (id === 'gorgeRocks' || id === 'lakeRocks' || id === 'northRocks') {
      const leaf: GouacheOptions = { ramp: [-0.25, 0.6], ...(air.hills ? { deepen: air.hills } : {}) };
      const shrub = meshNamed(library.instantiate('shrub'), 'shrub').geometry;
      growShrubs(model, shrub, applyGouache(library.instantiate('shrub'), leaf));
      // The rocks stop the camera; the unseen walls stop Chuck well before he touches them. At the falls he walks
      // under and between them, where a camera pushed in would show nothing but rock: there they open instead.
      const opens = id === 'northRocks';
      if (opens) {
        const from = new THREE.Vector3();
        // Measured from a little way off him: he may well lean on a rock that hides nothing.
        makeWay = openRocks(model, ARCH, paint, leaf, (eye, chuck) => physics.blocksWay(id, from.copy(eye).sub(chuck).setLength(OFF_HIM).add(chuck), eye, LEAFY));
      }
      physics.addStatic({ id, shape: { kind: 'trimesh', ...worldTriangles(library.get(id).scene) }, position: { x: 0, y: 0, z: 0 }, layer: Layer.World, blocksCamera: !opens });
    }
    material.name = id;
    letLive(enliven(id, model), model);
    if (id !== 'gorgeWood' && id !== 'northWood') drawAt(model, id === 'gorgeFar' ? DRAW.far : DRAW.rocks);
    scene.add(model);
  }

  let parted = 0, parting = false, waterTime = 0;
  if (plan.water) {
    const material = new WaterMaterial();
    for (const id of [plan.water, ...(plan.beyond ? [plan.beyond.water] : [])]) {
      const water = library.instantiate(id);
      water.traverse((node) => { if (node instanceof THREE.Mesh) node.material = material; });
      drawAt(water, DRAW.water);
      scene.add(water);
    }
    moving.push((time) => {
      material.time = time;
      if (parting && plan.gate) {
        parted = Math.min(1, parted + (time - waterTime) / PARTING);
        material.part(parted * parted * (3 - 2 * parted), plan.gate.x, plan.gate.z + 4);
      }
      waterTime = time;
    });
  }
  if (plan.beyond) {
    const petals = createPetals(plan.beyond.solids[0]);
    scene.add(petals.points);
    moving.push(petals.update);
  }

  if (plan.mist) {
    const banks = createMistBanks(plan.mist, hazeColour);
    scene.add(banks.mesh);
    moving.push(banks.update);
  }

  if (house) {
    const model = library.instantiate(house.model);
    applyGouache(model);
    model.position.set(house.x, house.y, house.z);
    scene.add(model);
    wallHouse(physics, house);
    const lid = [model.getObjectByName('front'), model.getObjectByName('roof')];
    moving.push((_, chuck) => {
      const inside = Math.abs(chuck.x - house.x) < house.halfWidth && Math.abs(chuck.z - house.z) < house.halfDepth + 0.25 && Math.abs(chuck.y - house.y) < 1.5;
      for (const part of lid) if (part) part.visible = !inside;
    });
  }

  if (plan.dressing) {
    const dressing = library.instantiate(plan.dressing);
    applyGouache(dressing);
    scene.add(dressing);
  }

  if (plan.distantTrees.length) {
    const farPine = library.instantiate('tree');
    applyGouache(farPine, { ramp: [-0.25, 0.6], wash: 0.28 });
    for (const place of plan.distantTrees) {
      const pine = farPine.clone();
      pine.position.set(place.x, groundY(place.x, place.z), place.z);
      pine.rotation.y = place.yaw * DEG;
      pine.scale.setScalar(place.scale);
      scene.add(pine);
    }
  }

  const { west, east, north, south } = plan.bounds;
  const midX = (west + east) / 2, midZ = (north + south) / 2;
  if (!plan.ownFloor) for (const [id, x, z] of [['e', east + 0.5, midZ], ['w', west - 0.5, midZ], ['s', midX, south + 0.5], ['n', midX, north - 0.5]] as const) {
    const side = id === 'e' || id === 'w';
    physics.addStatic({
      id: `edge-${id}`,
      shape: { kind: 'box', halfExtents: [side ? 0.5 : (east - west) / 2 + 1, SKY_HIGH, side ? (south - north) / 2 + 1 : 0.5] },
      position: { x, y: 0, z },
      layer: Layer.World,
    });
  }

  const start = { x: plan.start.x, y: groundY(plan.start.x, plan.start.z) + 0.02, z: plan.start.z };
  const kids = KIDS.map(({ model: id, carry }) => {
    const model = library.instantiate(id);
    applyGouache(model, person);
    const kid = new CharacterView({ model, clips: library.get(id).clips, carryOffset: [...carry] });
    kid.root.visible = false;
    scene.add(kid.root);
    return kid;
  });

  const later = [...new Set((plan.rounds ?? []).flatMap((r) => r.letters))].filter((letter) => !plan.letters.some((at) => at.letter === letter))
    .map((letter) => ({ letter, model: BLOCK_MODELS[letter], x: plan.letters[0].x, z: plan.letters[0].z }));
  /** Where a letter's own foot is at a hiding place. */
  const standAt = ({ x, z, raised }: HidingPlace): Vec3 => ({ x, y: groundY(x, z) + (raised ? PLINTH_HEIGHT : 0.03), z });
  // One stone for each letter of a round. They move with the letters: an empty one would give a place away.
  const stones = (plan.letters.some((at) => at.raised) ? plan.letters : []).map((_, i) => {
    const model = library.instantiate('plinth');
    applyGouache(model);
    scene.add(model);
    const id = `plinth ${i}`;
    const solid = staticFromSpec(id, MODELS.plinth.collider, model, Layer.World, false);
    if (solid) physics.addStatic(solid);
    return { id, model };
  });
  const setStones = (places: readonly HidingPlace[]): void => stones.forEach(({ id, model }, i) => {
    const place = places[i];
    model.visible = place?.raised ?? false;
    physics.setEnabled(id, model.visible);
    if (!model.visible) return;
    const y = groundY(place.x, place.z);
    model.position.set(place.x, y, place.z);
    physics.setPosition(id, { x: place.x, y: y + MODELS.plinth.collider.offset[1], z: place.z });
  });
  const blocks = [...plan.letters, ...later].map((at: LetterSpot) => {
    const state: BlockState = {
      id: `block-${at.letter}`, letter: at.letter, position: standAt(at),
      carried: false, pedestalId: null, silentDrops: false,
    };
    // No rim light on a block: on a face seen at an angle it would fade the letter.
    const model = library.instantiate(at.model);
    const blockView = new BlockView({ state, model, material: applyGouache(model, { keep: 0.85 }) });
    scene.add(blockView.root);
    physics.addStatic({
      id: state.id, shape: { kind: 'box', halfExtents: [BLOCK_HALF, BLOCK_HALF, BLOCK_HALF] },
      position: blockColliderCentre(state.position), layer: Layer.Block,
    });
    return { state, view: blockView };
  });

  let keepers: BuiltScene['keepers'] = null;
  if (plan.tricky) {
    const spots = plan.tricky.keepers;
    const feet = spots.map(({ x, z }) => ({ x, y: groundY(x, z), z }));
    keepers = { view: new ScrollKeepers({ spots, heights: feet.map((foot) => foot.y), scene, library }), feet };
    const { radius, height } = KEEPER;
    feet.forEach((foot, i) => physics.addStatic({ id: `keeper ${i}`, layer: Layer.World, shape: { kind: 'cylinder', radius, height }, position: { ...foot, y: foot.y + height / 2 } }));
  }

  let annette: BuiltScene['annette'] = null;
  let turntable: THREE.Object3D | null = null;
  if (plan.annette) {
    turntable = library.instantiate('turntable');
    applyGouache(turntable, { keep: 0.4 });
    turntable.visible = false;
    scene.add(turntable);
    const [home] = plan.annette;
    const model = library.instantiate('annette');
    applyGouache(model, person);
    const her = new CharacterView({ model, clips: library.get('annette').clips });
    scene.add(her.root);
    const bubble = library.instantiate('bubble');
    applyGouache(bubble, { keep: 0.9 });
    scene.add(bubble);
    physics.addStatic({
      id: 'annette', shape: { kind: 'cylinder', radius: 0.32, height: 1.6 },
      position: { x: home.x, y: groundY(home.x, home.z) + 0.8, z: home.z }, layer: Layer.World,
    });
    annette = { view: her, bubble };
  }

  const boards = [plan.board, plan.beyond?.board].flatMap((at) => (at ? [at] : [])).map(({ x, z, yaw }, i): Vec3 => {
    const model = library.instantiate('communityBoard');
    applyGouache(model);
    const board = { x, y: groundY(x, z), z };
    model.position.set(x, board.y, z);
    model.rotation.y = yaw * DEG;
    scene.add(model);
    const solid = staticFromSpec(`board ${i}`, MODELS.communityBoard.collider, model, Layer.World, false);
    if (solid) physics.addStatic(solid);
    return board;
  });

  plan.beyond?.solids.forEach(({ x, z, radius }, i) => physics.addStatic({
    id: `beyond ${i}`, layer: Layer.World, shape: { kind: 'cylinder', radius, height: 5 }, position: { x, y: groundY(x, z) + 2, z },
  }));

  let gate: GateDoors | null = null;
  if (plan.gate) {
    const model = library.instantiate('gateDoors');
    applyGouache(model);
    model.position.set(plan.gate.x, plan.gate.y, plan.gate.z);
    scene.add(model);
    gate = new GateDoors(model);
    physics.addStatic({
      id: 'gate-doors', shape: { kind: 'box', halfExtents: [1.5, 1.5, 0.12] }, position: { x: plan.gate.x, y: plan.gate.y + 1.5, z: plan.gate.z }, layer: Layer.World,
    });
    // Nobody stands behind the water, where he could not be seen, before it parts.
    if (plan.beyond) physics.addStatic({
      id: 'falls', shape: { kind: 'box', halfExtents: [1.6, 1.5, 0.15] }, position: { x: plan.gate.x, y: plan.gate.y + 1.5, z: plan.gate.z + 2.9 }, layer: Layer.World,
    });
  }
  let redGate: GateDoors | null = null;
  if (plan.beyond) {
    const { x, y, z } = plan.beyond.gate;
    const model = library.instantiate('redGate');
    applyGouache(model, { ramp: [-0.1, 0.45] });
    model.position.set(x, y - 0.1, z);
    scene.add(model);
    redGate = new GateDoors(model);
    physics.addStatic({ id: 'red-gate', shape: { kind: 'box', halfExtents: [1.6, 1.5, 0.15] }, position: { x, y: y + 1.5, z }, layer: Layer.World });
  }

  const takeAway = (id: string): void => {
    const block = blocks.find((b) => b.state.id === id);
    if (!block) return;
    block.view.setFocused(false);
    block.view.attachTo(null);
    block.view.root.visible = false;
    physics.setEnabled(id, false);
  };
  const setOut = (letters: readonly string[], places: readonly HidingPlace[]): void => {
    setStones(places);
    blocks.forEach(({ state, view: blockView }) => {
      const i = letters.indexOf(state.letter);
      if (i < 0) {
        takeAway(state.id);
        return;
      }
      state.position = standAt(places[i]);
      state.carried = false;
      blockView.attachTo(null);
      blockView.root.visible = true;
      physics.setPosition(state.id, blockColliderCentre(state.position));
      physics.setEnabled(state.id, true);
    });
  };
  setStones(plan.letters);

  for (const { letter } of later) takeAway(`block-${letter}`);
  if (plan.home) for (const side of [-1, 1]) physics.addStatic({
    id: `home ${side}`, layer: Layer.World, shape: { kind: 'box', halfExtents: [0.4, 1.4, 0.4] }, position: { x: plan.home.x + side * 1.55, y: groundY(plan.home.x, plan.home.z) + 1.4, z: plan.home.z },
  });

  // Only things that stay put: a lamp's place is worked out once.
  const lamps = findLamps(scene.children.filter((node) => !kids.some((kid) => kid.root === node) && !node.name.startsWith('mist')));
  const flies = plan.fireflies ? createFireflies(plan.fireflies.map(([x, z]) => ({ x, y: groundY(x, z) + 1, z }))) : null;
  if (flies) scene.add(flies.points);

  return {
    annette, boards, gate, redGate, keepers,
    partFalls: (atOnce = false) => {
      parting = true;
      if (atOnce) parted = 1;
    },
    bells, takeAway, setOut,
    setSky: (cycle, time, chuckAt) => {
      const { look } = cycle;
      NIGHT.uNight.value = look.night;
      NIGHT.uLampsOn.value = look.lamps;
      NIGHT.uSunTint.value.copy(look.tint);
      hazeColour.copy(look.haze);
      haze.color.copy(look.haze);
      daylight.setSky(look.haze, look.skyTop, look.night, time);
      if (look.lamps > 0) lightNearest(lamps, chuckAt);
      flies?.update(time, look.night);
    },
    daylight, player: { body: physics.createCharacter(start), view: kids[0] }, kids, turntable, blocks, tuftCount: tufts.length,
    clearView: (eye, chuck, dt) => {
      makeWay?.(eye, chuck, dt);
      for (const { box, model, material } of tall) {
        if (box.isEmpty()) box.setFromObject(model).expandByScalar(0.8);
        // Only out of the picture: its shadow stays where it is.
        material.colorWrite = material.depthWrite = !box.containsPoint(eye);
      }
    },
    update: (time, chuckAt, seen) => { for (const move of moving) move(time, chuckAt, seen); },
  };
}
