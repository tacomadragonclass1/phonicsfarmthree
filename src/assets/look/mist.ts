import * as THREE from 'three';

/**
 * Mist that lies on the water and thins with height, so the feet of far things
 * dissolve and their tops stand clear. x: strength 0..1, y: height it starts to
 * thin from, z: metres over which it thins. One value shared by every material.
 */
export const LOW_MIST = { value: new THREE.Vector3(0, 0, 1) };

/** Declares what HAZE_FRAGMENT needs; the shader must also have `varying vec3 vWorld`. */
export const HAZE_PARS = 'uniform vec3 uLowMist;';

/** three's distance fog, plus the low mist. Use in place of `#include <fog_fragment>`. */
export const HAZE_FRAGMENT = /* glsl */ `
#ifdef USE_FOG
  float haze = smoothstep(fogNear, fogFar, vFogDepth);
  float low = uLowMist.x * (1.0 - exp(-max(0.0, vFogDepth - 13.0) / 26.0)) * exp(-max(0.0, vWorld.y - uLowMist.y) / uLowMist.z);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, 1.0 - (1.0 - haze) * (1.0 - low));
#endif
`;

export interface MistBank { x: number; y: number; z: number; width: number; height: number; strength: number }

/** Slow drifting veils of mist, always facing the camera. They fade out before anything near Chuck. */
export function createMistBanks(banks: readonly MistBank[], colour: THREE.Color): { mesh: THREE.InstancedMesh; update(time: number): void } {
  const material = new THREE.ShaderMaterial({
    name: 'mistBanks',
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uColour: { value: colour } },
    vertexShader: /* glsl */ `
      attribute vec2 aBank;
      uniform float uTime;
      varying vec2 vAt; varying float vStrength; varying float vSeed; varying float vDepth;
      void main() {
        vec3 size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), 1.0);
        vec3 centre = instanceMatrix[3].xyz;
        centre.x += 1.8 * sin(uTime * 0.07 + aBank.y * 9.0);
        vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
        vec4 view = viewMatrix * vec4(centre + right * position.x * size.x + vec3(0.0, position.y * size.y, 0.0), 1.0);
        vAt = position.xy * 2.0; vStrength = aBank.x; vSeed = aBank.y; vDepth = -view.z;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uColour;
      varying vec2 vAt; varying float vStrength; varying float vSeed; varying float vDepth;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float blotch(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        vec2 p = vAt * vec2(2.2, 1.3) + vSeed * 17.0 + vec2(uTime * 0.05, 0.0);
        float body = smoothstep(1.0, 0.1, length(vAt));
        if (body <= 0.0 || vDepth < 12.0) discard;
        float wisps = blotch(p * 1.35);
        float alpha = vStrength * body * smoothstep(0.12, 0.75, wisps * body + 0.25 * body) * smoothstep(12.0, 21.0, vDepth);
        gl_FragColor = vec4(uColour, alpha);
        #include <colorspace_fragment>
      }`,
  });
  const quad = new THREE.PlaneGeometry(1, 1);
  quad.setAttribute('aBank', new THREE.InstancedBufferAttribute(new Float32Array(banks.flatMap((b, i) => [b.strength, (i * 0.618) % 1])), 2));
  const mesh = new THREE.InstancedMesh(quad, material, banks.length);
  mesh.name = 'mist banks';
  mesh.frustumCulled = false;
  const matrix = new THREE.Matrix4();
  banks.forEach((b, i) => mesh.setMatrixAt(i, matrix.makeScale(b.width, b.height, 1).setPosition(b.x, b.y, b.z)));
  return { mesh, update: (time) => { material.uniforms.uTime.value = time; } };
}
