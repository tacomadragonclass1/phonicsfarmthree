import * as THREE from 'three';

/** A few drifting sparks over the grass after dark. One draw call. */
export function createFireflies(spots: readonly { x: number; y: number; z: number }[]): { points: THREE.Points; update(time: number, night: number): void } {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(spots.flatMap((s) => [s.x, s.y, s.z]), 3));
  geometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(spots.map((_, i) => (i * 0.618) % 1), 1));
  const material = new THREE.ShaderMaterial({
    name: 'fireflies',
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uNight: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute float aSeed; uniform float uTime; varying float vBright;
      void main() {
        float a = aSeed * 40.0;
        vec3 p = position + vec3(sin(uTime * 0.31 + a), 0.35 * sin(uTime * 0.7 + a * 2.0), cos(uTime * 0.27 + a * 1.3)) * 0.9;
        vec4 view = viewMatrix * vec4(p, 1.0);
        vBright = pow(max(0.0, sin(uTime * (0.8 + aSeed) + a)), 2.0);
        gl_Position = projectionMatrix * view;
        gl_PointSize = 130.0 / -view.z;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uNight; varying float vBright;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(vec3(1.0, 0.92, 0.45), uNight * vBright * (smoothstep(0.35, 0.1, d) + 0.35 * smoothstep(1.0, 0.0, d)));
      }`,
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'fireflies';
  points.frustumCulled = false;
  return {
    points,
    update(time, night) {
      points.visible = night > 0.3;
      material.uniforms.uTime.value = time;
      material.uniforms.uNight.value = (night - 0.3) / 0.7;
    },
  };
}
