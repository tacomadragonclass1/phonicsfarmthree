import * as THREE from 'three';
import type { AssetLibrary } from '../assets/AssetLibrary';
import { applyGouache, GouacheMaterial } from '../assets/look/GouacheMaterial';
import type { Vec3 } from '../core/contracts';
import { clamp, damp } from '../core/math';
import { swumBy } from '../game/finale';
import { Splash } from './Bursts';
import { LENGTH, wayAt } from './dragonPath';

/** Joints down his back: one for every metre and a bit. */
const JOINTS = 42;
const GAP = LENGTH / (JOINTS - 1);
/** Where his legs sit, joints from his neck. */
const LEGS = [8, 21] as const;
/** Going round at his ease he holds his head up out of the water, this high, over the first metres of him. */
const PROUD = 3.6;
const NECK = 8.5;
/** The dark shape of him under the water, in as many pieces. */
const SHADE = 90;
const FOAMS = 10;
const UP = new THREE.Vector3(0, 1, 0);

/**
 * The dragon set free: every joint follows the way his head went, so he bends through each leap like a snake over a wall.
 * What of him is under the water shows as a dark shape on it, the same that lay there asleep.
 */
export class WaterDragon {
  readonly root = new THREE.Group();
  private readonly bones: THREE.Bone[];
  private readonly body: THREE.SkinnedMesh;
  private readonly head: THREE.Object3D;
  private readonly jaw: THREE.Object3D;
  private readonly legs: { node: THREE.Object3D; joint: number; side: number }[];
  private readonly shade: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly foams: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>[];
  private readonly splashes = Array.from({ length: 4 }, () => new Splash());
  private splashed = 0;
  /** Seconds since he set off; null while he sleeps. */
  private time: number | null = null;
  private proud = 0;
  private wasOver = false;
  private clock = 0;
  private readonly places = Array.from({ length: JOINTS }, () => new THREE.Vector3());
  private readonly spare = [0, 1, 2, 3].map(() => new THREE.Vector3());
  private readonly basis = new THREE.Matrix4();
  private readonly turned = new THREE.Quaternion();

  constructor(library: AssetLibrary, private readonly water: number) {
    const paint = new GouacheMaterial({ keep: 0.6, rim: 0.35 });
    const model = library.instantiate('lakeDragon');
    applyGouache(model, {}, paint);
    const straight = model.getObjectByName('body');
    const [head, jaw, leg] = ['head', 'jaw', 'leg'].map((name) => model.getObjectByName(name));
    if (!(straight instanceof THREE.Mesh) || !head || !jaw || !leg) throw new Error('lake_dragon.glb lacks one of body, head, jaw and leg');
    this.bones = Array.from({ length: JOINTS }, (_, i) => {
      const bone = new THREE.Bone();
      bone.position.z = -i * GAP;
      return bone;
    });
    this.body = new THREE.SkinnedMesh(jointed(straight.geometry as THREE.BufferGeometry), paint);
    this.body.name = 'dragon body';
    this.body.frustumCulled = false;
    this.body.castShadow = true;
    this.body.receiveShadow = true;
    this.root.add(...this.bones);
    this.root.updateMatrixWorld(true);
    this.body.bind(new THREE.Skeleton(this.bones), new THREE.Matrix4());
    this.head = head;
    this.jaw = jaw;
    head.attach(jaw);
    this.legs = LEGS.flatMap((joint) => [1, -1].map((side) => {
      const node = leg.clone();
      node.scale.x = side;
      this.root.add(node);
      return { node, joint, side };
    }));
    this.shade = darkShape();
    this.foams = Array.from({ length: FOAMS }, () => {
      const foam = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.35, 26).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#e6faf6', transparent: true, opacity: 0.75, depthWrite: false, fog: false }));
      foam.name = 'foam';
      return foam;
    });
    this.root.add(this.body, head, this.shade, ...this.foams, ...this.splashes.map((splash) => splash.root));
    for (const splash of this.splashes) splash.root.scale.setScalar(2.4);
    this.root.name = 'water dragon';
    this.root.visible = false;
  }

  /** Off he goes, from where he lay. */
  start(): void {
    this.time = 0;
    this.root.visible = true;
  }

  /** Long since free, and going round. */
  settle(): void {
    this.time = 60;
    this.proud = 1;
    this.root.visible = true;
  }

  /** 1 as soon as he has taken over from the shape that slept. */
  get out(): number {
    return this.time === null ? 0 : clamp(this.time / 0.35, 0, 1);
  }

  /** `beat` counts the music's beats; null without any. */
  update(dt: number, beat: number | null): void {
    this.clock += dt;
    if (this.time === null) return;
    this.time += dt;
    const swum = swumBy(this.time);
    const easy = this.time > 14;
    this.proud = damp(this.proud, easy ? 1 : 0, 0.9, dt);
    const { places, spare: [ahead, side, up, back] } = this;
    places.forEach((place, i) => this.place(swum - i * GAP, i * GAP, beat, place));
    places.forEach((place, i) => {
      const bone = this.bones[i];
      ahead.subVectors(places[Math.max(0, i - 1)], places[Math.min(JOINTS - 1, i + 1)]).normalize();
      side.crossVectors(UP, ahead).normalize();
      up.crossVectors(ahead, side);
      bone.position.copy(place);
      bone.quaternion.setFromRotationMatrix(this.basis.makeBasis(side, up, ahead));
    });

    // His head leads, but carried level while he is showing it off.
    const { head, bones: [neck] } = this;
    head.position.copy(neck.position);
    ahead.subVectors(places[0], places[2]);
    ahead.y *= 1 - 0.85 * this.proud;
    if (this.proud > 0.5) ahead.z += 0.9 * this.proud * ahead.length();
    ahead.normalize();
    side.crossVectors(UP, ahead).normalize();
    up.crossVectors(ahead, side);
    this.turned.setFromRotationMatrix(this.basis.makeBasis(side, up, ahead));
    head.quaternion.slerp(this.turned, 1 - Math.exp(-(easy ? 5 : 18) * dt));
    if (beat !== null) head.rotateZ(0.22 * Math.sin(Math.PI * beat) * Math.min(1, dt * 60) * 0.2);
    const over = head.position.y > this.water + 0.3;
    this.jaw.rotation.x = damp(this.jaw.rotation.x, over ? (easy ? 0.12 + (beat === null ? 0 : 0.14 * (1 + Math.sin(2 * Math.PI * beat))) : 0.5) : 0, 8, dt);

    for (const { node, joint, side: s } of this.legs) {
      const bone = this.bones[joint];
      node.quaternion.copy(bone.quaternion);
      node.position.set(s * 0.75, -0.35, 0).applyQuaternion(bone.quaternion).add(bone.position);
      node.rotateX(0.55 * Math.sin(this.clock * 5 + joint + s));
    }
    this.breakWater(over && !easy, dt);
    back.set(0, 0, 0);
    this.layShade();
  }

  private place(metres: number, behind: number, beat: number | null, out: THREE.Vector3): void {
    wayAt(metres, out);
    // Swaying as he goes, more towards the tail.
    const sway = 0.12 + 0.35 * Math.min(1, behind / 20);
    out.z += sway * Math.sin(metres * 0.55) * (this.proud < 0.5 ? 1 : 0.4);
    const rise = 1 - clamp(behind / NECK, 0, 1);
    const low = clamp((this.water + 4.2 - out.y) / 4, 0, 1);
    out.y += this.proud * PROUD * rise * rise * (3 - 2 * rise) * low;
    if (beat !== null) {
      // Humps come and go along him with the music, where he is low in the water.
      const hump = Math.max(0, Math.sin(behind * 0.62 - Math.PI * 0.5 * beat));
      out.y += 1.5 * hump * low * clamp(behind / 6 - 1, 0, 1) * this.proud;
      out.y += 0.3 * rise * Math.abs(Math.sin(Math.PI * beat));
    }
  }

  private breakWater(over: boolean, dt: number): void {
    if (over !== this.wasOver) {
      const { x, z } = this.head.position;
      this.splashes[this.splashed++ % this.splashes.length].start({ x, y: this.water, z });
      this.wasOver = over;
    }
    for (const splash of this.splashes) splash.update(dt);
    let used = 0;
    for (let i = 1; i < JOINTS && used < FOAMS; i++) {
      const a = this.places[i - 1], b = this.places[i];
      if (a.y > this.water === b.y > this.water) continue;
      const t = (this.water - a.y) / (b.y - a.y);
      const foam = this.foams[used++];
      foam.visible = true;
      foam.position.set(a.x + (b.x - a.x) * t, this.water + 0.09, a.z + (b.z - a.z) * t);
      foam.scale.setScalar(thick(i * GAP) * (1.12 + 0.1 * Math.sin(this.clock * 7 + i)));
    }
    for (; used < FOAMS; used++) this.foams[used].visible = false;
  }

  /** The dark shape lies on the water wherever he is under it. */
  private layShade(): void {
    const { position, aFade } = this.shade.geometry.attributes as Record<string, THREE.BufferAttribute>;
    const [a, b, across] = this.spare;
    for (let i = 0; i <= SHADE; i++) {
      const along = (i / SHADE) * (JOINTS - 1), k = Math.min(JOINTS - 2, Math.floor(along)), t = along - k;
      a.copy(this.places[k]);
      b.copy(this.places[k + 1]);
      across.set(b.z - a.z, 0, a.x - b.x).normalize().multiplyScalar(thick(along * GAP) * 1.5);
      a.lerp(b, t);
      const under = clamp((this.water + 0.7 - a.y) / 0.8, 0, 1) * this.out;
      for (const [j, s] of [[0, 1], [1, -1]] as const) {
        position.setXYZ(i * 2 + j, a.x + across.x * s, this.water + 0.055, a.z + across.z * s);
        aFade.setX(i * 2 + j, under);
      }
    }
    position.needsUpdate = true;
    aFade.needsUpdate = true;
  }

  get at(): Vec3 {
    return this.head.position;
  }
}

/** Half his width this far behind his neck: dragon_radius in lake_models.py. */
function thick(behind: number): number {
  const smooth = (from: number, to: number): number => { const t = clamp((behind - from) / (to - from), 0, 1); return t * t * (3 - 2 * t); };
  return (0.8 + 0.42 * smooth(0, 13)) * (1 - 0.84 * smooth(20, LENGTH));
}

/** Every point of the straight body hangs on the two joints it lies between. */
function jointed(straight: THREE.BufferGeometry): THREE.BufferGeometry {
  const geometry = straight.clone();
  const position = geometry.getAttribute('position');
  const index = new Uint16Array(position.count * 4), weight = new Float32Array(position.count * 4);
  for (let i = 0; i < position.count; i++) {
    const along = clamp(-position.getZ(i) / GAP, 0, JOINTS - 1.001), k = Math.floor(along);
    index.set([k, k + 1, 0, 0], i * 4);
    weight.set([1 - (along - k), along - k, 0, 0], i * 4);
  }
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
  return geometry;
}

function darkShape(): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const geometry = new THREE.BufferGeometry();
  const count = (SHADE + 1) * 2;
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('aFade', new THREE.BufferAttribute(new Float32Array(count), 1).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('aAlong', new THREE.BufferAttribute(new Float32Array(Array.from({ length: count }, (_, i) => [((i >> 1) / SHADE) * LENGTH, i % 2 ? -1 : 1]).flat()), 2));
  geometry.setIndex(Array.from({ length: SHADE }, (_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]).flat());
  const material = new THREE.ShaderMaterial({
    name: 'dragon under water', transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute float aFade; attribute vec2 aAlong; varying float vFade; varying vec2 vAlong;
      void main() { vFade = aFade; vAlong = aAlong; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying float vFade; varying vec2 vAlong;
      void main() {
        // Fins make his edge ragged; pale marks go down his back.
        float edge = 0.74 + 0.16 * abs(sin(vAlong.x * 2.1));
        float body = smoothstep(edge + 0.12, edge - 0.06, abs(vAlong.y));
        vec2 mark = vec2((fract(vAlong.x / 1.25) - 0.5) * 2.6, vAlong.y * 2.4);
        vec3 colour = mix(vec3(0.010, 0.030, 0.075), vec3(0.05, 0.42, 0.40), smoothstep(1.0, 0.7, length(mark)) * 0.8);
        gl_FragColor = vec4(colour, body * vFade * 0.8);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'dragon under water';
  mesh.frustumCulled = false;
  return mesh;
}
