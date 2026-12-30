import * as THREE from 'three';
import { NIGHT } from '../assets/look/night';

const COUNT = 420;
/** Metres they spread from the trunk, and from what height to what height they fall. */
const SPREAD = 15;
const HIGH = 18.5;
const FALL = 14;

/** Petals let go by the great tree, for ever falling. One draw call. */
export function createPetals({ x, z }: { x: number; z: number }): { points: THREE.Points; update(time: number): void } {
  const seeds = new Float32Array(COUNT * 3), spots = new Float32Array(COUNT * 3);
  for (let i = 0; i < COUNT; i++) {
    const a = i * 2.39996, r = SPREAD * Math.sqrt((i + 0.5) / COUNT);
    spots.set([x + r * Math.cos(a), 0, z + r * Math.sin(a)], i * 3);
    seeds.set([(i * 0.618) % 1, (i * 0.377) % 1, (i * 0.841) % 1], i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(spots, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, HIGH / 2, z), SPREAD + 10);
  const material = new THREE.ShaderMaterial({
    name: 'petals', transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uNight: NIGHT.uNight },
    vertexShader: /* glsl */ `
      attribute vec3 aSeed; uniform float uTime; varying float vTone; varying float vTurn;
      void main() {
        float fall = fract(aSeed.x + uTime * (0.035 + 0.02 * aSeed.y));
        vec3 p = position + vec3(-6.0 * fall + 1.4 * sin(uTime * 0.7 + aSeed.y * 40.0), ${HIGH.toFixed(1)} - ${FALL.toFixed(1)} * fall, 1.2 * cos(uTime * 0.6 + aSeed.z * 40.0) + 4.0 * fall);
        vTone = aSeed.z; vTurn = uTime * (1.0 + aSeed.z * 2.0) + aSeed.x * 40.0;
        vec4 view = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * view;
        // One right before the camera must not cover the picture.
        gl_PointSize = min(26.0, (170.0 + 110.0 * aSeed.y) / -view.z);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uNight; varying float vTone; varying float vTurn;
      void main() {
        vec2 p = gl_PointCoord - 0.5; float c = cos(vTurn), s = sin(vTurn);
        p = mat2(c, -s, s, c) * p; p.y *= 1.6 + abs(sin(vTurn * 0.7));
        if (length(p) > 0.45) discard;
        gl_FragColor = vec4(mix(vec3(1.0, 0.55, 0.66), vec3(1.0, 0.84, 0.86), vTone) * mix(vec3(1.0), vec3(0.50, 0.48, 0.72), uNight), 0.95);
        #include <colorspace_fragment>
      }`,
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'petals';
  points.renderOrder = 9;
  return { points, update: (time) => { material.uniforms.uTime.value = time; } };
}
