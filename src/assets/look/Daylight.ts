import * as THREE from 'three';

/** The bright haze everything far away dissolves into. Never grey. */
export const HAZE = new THREE.Color('#f7fdf4');
const SKY_TOP = new THREE.Color('#a6eef6');

const DEG = Math.PI / 180;
/** Late morning: high enough for bright ground, low enough for shadows a child can see. */
const ELEVATION = 47 * DEG;
/** World yaw the light comes from, measured from +Z towards +X: in front and to the right. */
const AZIMUTH = 38 * DEG;
const SUN_DISTANCE = 40;
/** Half the side of the shadowed square round the player. */
const SHADOW_REACH = 17;

export interface Daylight {
  group: THREE.Group;
  sun: THREE.DirectionalLight;
  /** Re-centres the shadows and the sky on the player. */
  follow(target: THREE.Vector3): void;
}

/** The fog that makes distance fade to bright haze. */
export function createHaze(): THREE.Fog {
  return new THREE.Fog(HAZE, 20, 64);
}

function createSky(): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    name: 'sky',
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { uTop: { value: SKY_TOP }, uHaze: { value: HAZE } },
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uTop; uniform vec3 uHaze; varying vec3 vDir;
      void main() {
        float up = normalize(vDir).y;
        gl_FragColor = vec4(mix(uHaze, uTop, smoothstep(-0.005, 0.10, up)), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(190, 24, 16), material);
  sky.name = 'sky';
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  return sky;
}

export function createDaylight(): Daylight {
  const group = new THREE.Group();
  group.name = 'daylight';

  const sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.name = 'sun';
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.04;
  sun.shadow.radius = 4;
  const box = sun.shadow.camera;
  box.left = box.bottom = -SHADOW_REACH;
  box.right = box.top = SHADOW_REACH;
  box.near = 1;
  box.far = 80;
  box.updateProjectionMatrix();

  const direction = new THREE.Vector3(
    Math.cos(ELEVATION) * Math.sin(AZIMUTH),
    Math.sin(ELEVATION),
    Math.cos(ELEVATION) * Math.cos(AZIMUTH),
  );
  const sky = createSky();
  group.add(sun, sun.target, sky);

  // Moving in whole shadow texels stops shadow edges crawling as the player walks.
  const texel = (2 * SHADOW_REACH) / sun.shadow.mapSize.x;
  const snap = (v: number): number => Math.round(v / texel) * texel;
  const follow = (target: THREE.Vector3): void => {
    sun.target.position.set(snap(target.x), snap(target.y), snap(target.z));
    sun.position.copy(sun.target.position).addScaledVector(direction, SUN_DISTANCE);
    sky.position.set(target.x, 0, target.z);
  };
  follow(new THREE.Vector3());
  return { group, sun, follow };
}

/** Colours are chosen as they should appear, so nothing may re-grade them. */
export function configureRenderer(renderer: THREE.WebGLRenderer): void {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
}
