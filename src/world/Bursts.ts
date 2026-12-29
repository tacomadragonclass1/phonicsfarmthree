import * as THREE from 'three';
import type { Vec3 } from '../core/contracts';
import { seededRandom } from './GrassRug';

const seeds = (count: number): THREE.BufferGeometry => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3));
  const random = seededRandom(count);
  geometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(Array.from({ length: count * 3 }, random), 3));
  return geometry;
};

function cloud(name: string, count: number, motion: string, colour: string, blending: THREE.Blending): THREE.Points {
  const material = new THREE.ShaderMaterial({
    name,
    transparent: true,
    depthWrite: false,
    blending,
    uniforms: { uAge: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec3 aSeed; uniform float uAge; varying float vFade; varying float vKind;
      void main() {
        vec3 p; float size; float a = aSeed.x * 6.2832; float t = uAge; vKind = aSeed.y;
        ${motion}
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * view;
        gl_PointSize = size * projectionMatrix[1][1] * 450.0 / -view.z;
      }`,
    fragmentShader: /* glsl */ `
      varying float vFade; varying float vKind;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        ${colour}
      }`,
  });
  const points = new THREE.Points(seeds(count), material);
  points.name = name;
  points.frustumCulled = false;
  points.visible = false;
  return points;
}

const RING_SECONDS = 1.3;

/** Drops thrown up out of the lake, and a ring running out over it. */
export class Splash {
  readonly root = new THREE.Group();
  private readonly drops = cloud('splash', 90, /* glsl */ `
        float out_ = 0.7 + 2.3 * aSeed.y;
        p = vec3(cos(a) * out_ * t, (3.0 + 3.6 * aSeed.z) * t - 7.5 * t * t, sin(a) * out_ * t);
        vFade = step(-0.05, p.y) * smoothstep(1.1, 0.7, t);
        size = 0.10 + 0.16 * aSeed.z;`,
  'gl_FragColor = vec4(mix(vec3(0.62, 0.86, 0.93), vec3(1.0), vKind), vFade * smoothstep(1.0, 0.75, d));', THREE.NormalBlending);
  private readonly rings: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>[];
  private age = Infinity;

  constructor() {
    const ring = new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2);
    this.rings = [0, 1].map(() => {
      const mesh = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color: '#e9fbff', transparent: true, depthWrite: false, fog: false }));
      mesh.name = 'splash ring';
      mesh.visible = false;
      return mesh;
    });
    this.root.add(this.drops, ...this.rings);
  }

  start(at: Vec3): void {
    this.root.position.set(at.x, at.y + 0.05, at.z);
    this.age = 0;
  }

  update(dt: number): void {
    this.age += dt;
    (this.drops.material as THREE.ShaderMaterial).uniforms.uAge.value = this.age;
    this.drops.visible = this.age < 1.1;
    this.rings.forEach((ring, i) => {
      const t = (this.age - i * 0.28) / RING_SECONDS;
      ring.visible = t > 0 && t < 1;
      ring.scale.setScalar(0.4 + 2.6 * Math.max(0, t) ** 0.7);
      ring.material.opacity = 0.8 * (1 - t);
    });
  }
}

/** A quick twist of golden light round somebody being carried off by magic, or set down. */
export class Whisk {
  readonly points = cloud('whisk', 110, /* glsl */ `
        float turn = a + t * 13.0 + aSeed.y * 3.0;
        float wide = 0.75 * (1.0 - 0.45 * t) + 0.2 * aSeed.z;
        p = vec3(cos(turn) * wide, aSeed.y * 1.5 + 1.6 * t * (0.4 + aSeed.z), sin(turn) * wide);
        vFade = smoothstep(0.0, 0.08, t) * smoothstep(0.75, 0.3, t);
        size = 0.12 + 0.2 * aSeed.z;`,
  'gl_FragColor = vec4(mix(vec3(1.0, 0.72, 0.25), vec3(1.0, 0.96, 0.8), vKind), vFade * (smoothstep(0.4, 0.1, d) + 0.4 * smoothstep(1.0, 0.0, d)));', THREE.AdditiveBlending);
  private age = Infinity;

  start(at: Vec3): void {
    this.points.position.set(at.x, at.y, at.z);
    this.age = 0;
  }

  update(dt: number): void {
    this.age += dt;
    (this.points.material as THREE.ShaderMaterial).uniforms.uAge.value = this.age;
    this.points.visible = this.age < 0.75;
  }
}
