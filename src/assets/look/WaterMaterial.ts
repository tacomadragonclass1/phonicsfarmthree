import * as THREE from 'three';
import { LAMP_VERTEX, NIGHT, NIGHT_FRAGMENT } from './night';
import { STIR, STIR_SPOTS } from './stir';
import { HAZE_FRAGMENT, HAZE_PARS, LOW_MIST } from './mist';

/** Half the width, the foot and the height of the doorway the great falls leave when they part. */
const DOORWAY = 'vec3(2.9, 3.6, 7.6)';

/**
 * Still jade water, or a waterfall. The vertex colour is the water's own paint;
 * `_shade` holds (nearness to the bank, how much a rock is mirrored there, 1 for falling water).
 */
export class WaterMaterial extends THREE.ShaderMaterial {
  constructor() {
    super({
      name: 'water',
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uPart: { value: 0 }, uPartAt: { value: new THREE.Vector2(0, -1e6) } }]),
      fog: true,
      vertexColors: true,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec3 _shade;
        varying vec3 vMarks; varying vec3 vWorld; varying vec3 vLamp;
        ${LAMP_VERTEX}
        #include <color_pars_vertex>
        #include <fog_pars_vertex>
        void main() {
          #include <color_vertex>
          vMarks = _shade;
          vec4 world = modelMatrix * vec4(position, 1.0);
          vWorld = world.xyz;
          vLamp = lampLight(vWorld, vec3(0.0, 1.0, 0.0));
          vec4 mvPosition = viewMatrix * world;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform float uPart; uniform vec2 uPartAt; uniform float uStir; uniform float uChurn; uniform vec2 uSpots[${STIR_SPOTS}];
        varying vec3 vMarks; varying vec3 vWorld; varying vec3 vLamp;
        ${NIGHT_FRAGMENT}
        #include <color_pars_fragment>
        #include <fog_pars_fragment>
        ${HAZE_PARS}
        float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
        float blotch(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
        }
        void main() {
          vec3 colour = vColor.rgb;
          float glint = 0.0;
          if (vMarks.z > 0.5) {
            float strand = blotch(vec2(vWorld.x * 5.0, vWorld.y * 0.7 + uTime * 3.2));
            colour = mix(colour, vec3(1.0), 0.65 * smoothstep(0.45, 0.8, strand));
            if (uPart > 0.0 && vWorld.z < uPartAt.y && abs(vWorld.x - uPartAt.x) < 7.5) {
              // Drawn aside like a curtain, foaming along its edge.
              vec3 door = ${DOORWAY};
              float up = (vWorld.y - door.y) / (door.z * uPart);
              float gap = door.x * uPart * sqrt(max(0.0, 1.0 - up * up)) + 0.22 * (strand - 0.5);
              float off = abs(vWorld.x - uPartAt.x) - gap;
              if (up < 1.0 && off < 0.0) discard;
              colour = mix(colour, vec3(1.0), 0.8 * smoothstep(0.7, 0.0, off) * step(up, 1.06));
            }
          } else {
            // Long flat brush strokes of sky, sliding slowly downstream.
            float broad = blotch(vWorld.xz * vec2(0.30, 0.75) + vec2(0.0, -uTime * 0.10));
            float fine = blotch(vWorld.xz * vec2(0.75, 4.2) + vec2(uTime * 0.05, -uTime * 0.30));
            glint = smoothstep(0.45, 0.85, fine);
            colour = mix(colour, vec3(0.42, 0.72, 0.70), 0.35 * smoothstep(0.35, 0.9, broad) * (1.0 - 0.6 * vMarks.y));
            colour = mix(colour, vec3(0.78, 0.94, 0.90), 0.55 * smoothstep(0.80, 0.86, fine) * (1.0 - 0.5 * vMarks.y));
            if (uStir > 0.0) {
              // Something moves below: rings run out from it, and the water shivers.
              float rings = 0.0;
              for (int i = 0; i < ${STIR_SPOTS}; i++) {
                float d = distance(vWorld.xz, uSpots[i]);
                rings += smoothstep(0.55, 0.95, sin(d * 3.4 - uChurn * 1.5)) * exp(-d * 0.42) * smoothstep(0.3, 1.0, d);
              }
              float shiver = smoothstep(0.62, 0.80, blotch(vWorld.xz * vec2(1.6, 3.4) + vec2(uChurn * 0.7, -uChurn)));
              colour = mix(colour, vec3(0.90, 0.98, 0.95), uStir * min(1.0, 0.9 * rings + 0.38 * shiver));
            }
            // A pale line that breathes along the bank.
            float lap = vMarks.x + 0.10 * sin(uTime * 0.9 + vWorld.x * 1.7 + vWorld.z * 1.3) + 0.25 * (fine - 0.5);
            colour = mix(colour, vec3(0.86, 0.97, 0.92), 0.7 * smoothstep(0.55, 0.68, lap));
          }
          colour *= uSunTint;
          // By night the strokes catch the moon, and lanterns lie on the water in broken streaks.
          vec3 dark = moonlit(colour) + vec3(0.10, 0.16, 0.24) * glint * 0.5;
          colour = mix(colour, dark, uNight) + vLamp * (0.10 + 0.9 * glint) * (0.3 + 0.7 * uNight);
          gl_FragColor = vec4(colour, 1.0);
          #include <colorspace_fragment>
          ${HAZE_FRAGMENT}
        }`,
    });
    this.uniforms.uLowMist = LOW_MIST;
    Object.assign(this.uniforms, NIGHT, STIR);
  }

  /** The falls north of `z` leave a doorway round `x`: 0 closed, 1 wide open. */
  part(share: number, x: number, z: number): void {
    this.uniforms.uPart.value = share;
    (this.uniforms.uPartAt.value as THREE.Vector2).set(x, z);
  }

  set time(seconds: number) {
    this.uniforms.uTime.value = seconds;
  }
}
