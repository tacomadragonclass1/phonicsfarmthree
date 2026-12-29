import * as THREE from 'three';
import { seededRandom } from './GrassRug';

const SHELLS = 7;
const SPARKS = 230;
/** Seconds going up, and seconds of the flower that opens. */
const CLIMB = 0.9;
const BLOOM = 2.3;
/** Seconds between one and the next. */
const EVERY = 0.42;
const COLOURS = ['#ff5a4a', '#ffc53d', '#5be0b0', '#ff8fc4', '#7fb8ff', '#fff0c0', '#c58bff'];

interface Shell { points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>; age: number }

/** Fireworks far behind the giant, over the hills. */
export class Fireworks {
  readonly root = new THREE.Group();
  /** Set while they are to go on. */
  lit = false;
  private readonly shells: Shell[];
  private next = 0;
  private wait = 0;
  private readonly random = seededRandom(77);

  /** `onBurst` is told how far to the side each one opens, -1 to 1. */
  constructor(private readonly onBurst: (side: number) => void) {
    this.root.name = 'fireworks';
    this.shells = Array.from({ length: SHELLS }, (_, i) => {
      const geometry = new THREE.BufferGeometry();
      const way = new Float32Array(SPARKS * 3), seed = new Float32Array(SPARKS);
      for (let k = 0; k < SPARKS; k++) {
        // Evenly over a ball, so that it opens round.
        const y = 1 - (2 * (k + 0.5)) / SPARKS, r = Math.sqrt(1 - y * y), a = k * 2.39996;
        way.set([r * Math.cos(a), y, r * Math.sin(a)], k * 3);
        seed[k] = this.random();
      }
      geometry.setAttribute('position', new THREE.BufferAttribute(way, 3));
      geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
      const material = new THREE.ShaderMaterial({
        name: 'firework', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { uAge: { value: 0 }, uSize: { value: 8 }, uColour: { value: new THREE.Color(COLOURS[i]) }, uTip: { value: new THREE.Color(COLOURS[(i + 3) % COLOURS.length]) } },
        vertexShader: /* glsl */ `
          attribute float aSeed; uniform float uAge; uniform float uSize; varying float vFade; varying float vMix;
          void main() {
            float t = uAge - ${CLIMB.toFixed(2)};
            vec3 p; float size;
            if (t < 0.0) {
              // One bright streak going up, its sparks strung out behind it.
              float k = clamp(uAge / ${CLIMB.toFixed(2)} - aSeed * 0.22, 0.0, 1.0);
              p = vec3(sin(aSeed * 90.0) * 0.15, -22.0 * (1.0 - k) * (1.0 - k), 0.0);
              vFade = (1.0 - aSeed) * 0.7; size = 0.35; vMix = 1.0;
            } else {
              float inner = step(0.72, aSeed);
              float spread = (1.0 - exp(-2.6 * t)) * uSize * mix(1.0, 0.5, inner) * (0.94 + 0.12 * aSeed);
              p = position * spread; p.y -= 1.5 * t * t;
              float left = 1.0 - t / ${BLOOM.toFixed(2)};
              float twinkle = 0.6 + 0.4 * sin(uAge * 24.0 + aSeed * 50.0) * smoothstep(0.6, 1.4, t);
              vFade = max(0.0, left) * twinkle; size = mix(1.25, 0.6, 1.0 - left); vMix = inner;
            }
            vec4 view = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * view;
            gl_PointSize = size * projectionMatrix[1][1] * 450.0 / -view.z;
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uColour; uniform vec3 uTip; varying float vFade; varying float vMix;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            float glow = smoothstep(0.45, 0.1, d) + 0.45 * smoothstep(1.0, 0.0, d);
            gl_FragColor = vec4(mix(mix(uColour, uTip, vMix), vec3(1.0), 0.45 * smoothstep(0.3, 0.0, d)) * glow * vFade, 1.0);
          }`,
      });
      const points = new THREE.Points(geometry, material);
      points.name = 'firework';
      points.frustumCulled = false;
      points.visible = false;
      this.root.add(points);
      return { points, age: Infinity };
    });
  }

  update(dt: number): void {
    this.wait -= dt;
    if (this.lit && this.wait <= 0) {
      this.wait = EVERY * (0.6 + 0.8 * this.random());
      this.fire();
    }
    for (const shell of this.shells) {
      const before = shell.age;
      shell.age += dt;
      shell.points.visible = shell.age < CLIMB + BLOOM;
      shell.points.material.uniforms.uAge.value = shell.age;
      if (before < CLIMB && shell.age >= CLIMB) this.onBurst(shell.points.position.x / 34);
    }
  }

  private fire(): void {
    const shell = this.shells[this.next++ % SHELLS];
    if (shell.age < CLIMB + BLOOM) return;
    const { random } = this;
    // To either side of the giant by turns, never behind his head.
    const side = this.next % 2 ? 1 : -1;
    shell.points.position.set(side * (11 + 23 * random()), 21 + 11 * random(), -30 - 16 * random());
    shell.points.material.uniforms.uSize.value = 6 + 5 * random();
    shell.age = 0;
  }
}
