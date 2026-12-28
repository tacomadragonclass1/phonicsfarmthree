import * as THREE from 'three';
import { LOW_MIST } from './mist';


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

/** The air of a place: what far things fade into, and how thick it is. */
export interface Atmosphere {
  haze: string;
  skyTop: string;
  near: number;
  far: number;
  /** How far up the sky the haze reaches, 0..1. */
  skyRise: number;
  /** Mist lying in the low places: strength 0..1, the height it thins from, and over how many metres. */
  lowMist: readonly [number, number, number];
}

export const CLEAR_MORNING: Atmosphere = { haze: '#f7fdf4', skyTop: '#a6eef6', near: 20, far: 64, skyRise: 0.1, lowMist: [0, 0, 1] };

/** The fog that makes distance fade to bright haze. */
export function createHaze(air: Atmosphere): THREE.Fog {
  LOW_MIST.value.set(...air.lowMist);
  return new THREE.Fog(air.haze, air.near, air.far);
}

function createSky(air: Atmosphere): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    name: 'sky',
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { uTop: { value: new THREE.Color(air.skyTop) }, uHaze: { value: new THREE.Color(air.haze) }, uRise: { value: air.skyRise } },
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uRise; uniform vec3 uTop; uniform vec3 uHaze; varying vec3 vDir;
      void main() {
        float up = normalize(vDir).y;
        gl_FragColor = vec4(mix(uHaze, uTop, smoothstep(-0.005, uRise, up)), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(190, 24, 16), material);
  sky.name = 'sky';
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  return sky;
}

export function createDaylight(air: Atmosphere = CLEAR_MORNING): Daylight {
  const group = new THREE.Group();
  group.name = 'daylight';

  const sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.name = 'sun';
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.05;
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
  const sky = createSky(air);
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
