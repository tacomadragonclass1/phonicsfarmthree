import * as THREE from 'three';
import { DRAW, nearestFirst } from './drawOrder';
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
  /** Recolours the sky, and brings out the stars. */
  setSky(haze: THREE.Color, top: THREE.Color, night: number, time: number): void;
}

/** The light at one time of day. */
export interface Hour { night: number; lamps: number; tint: string; haze: string; skyTop: string }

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
  /** By day: the sun's colour, how brightly lanterns burn, and how much of the night there is already. Left out: white, and neither. */
  tint?: string;
  lamps?: number;
  night?: number;
  /** Its own dusk and dawn, where the usual ones would be brighter than its day. */
  dusk?: Hour;
  dawn?: Hour;
  /** Brightens the people by day, so that a coloured light does not swallow them. */
  people?: number;
  /** Deepens the hills and the land by day. */
  hills?: string;
  land?: string;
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
    uniforms: { uTop: { value: new THREE.Color(air.skyTop) }, uHaze: { value: new THREE.Color(air.haze) }, uRise: { value: air.skyRise }, uNight: { value: 0 }, uTime: { value: 0 } },
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uRise; uniform vec3 uTop; uniform vec3 uHaze; uniform float uNight; uniform float uTime; varying vec3 vDir;
      float hash(vec3 p) { return fract(sin(dot(p, vec3(41.3, 289.1, 77.7))) * 43758.5); }
      void main() {
        float up = normalize(vDir).y;
        vec3 colour = mix(uHaze, uTop, smoothstep(-0.005, uRise, up));
        if (uNight > 0.0) {
          vec3 dir = normalize(vDir);
          vec3 cell = floor(dir * 70.0);
          float seed = hash(cell);
          float spark = smoothstep(0.30, 0.05, length(fract(dir * 70.0) - 0.5)) * step(0.965, seed);
          float twinkle = 0.65 + 0.35 * sin(uTime * (1.0 + 2.0 * fract(seed * 91.0)) + seed * 400.0);
          colour += vec3(0.9, 0.95, 1.0) * spark * twinkle * uNight * smoothstep(0.10, 0.28, up);
          // A big storybook moon, in the gap where the river comes from.
          float moon = acos(clamp(dot(dir, normalize(vec3(0.025, 0.27, -1.0))), -1.0, 1.0));
          float face = smoothstep(0.062, 0.058, moon);
          colour = mix(colour, vec3(1.0, 0.93, 0.72), face * uNight);
          colour += vec3(0.45, 0.50, 0.50) * uNight * (1.0 - face) * exp(-moon * 9.0) * 0.55;
        }
        gl_FragColor = vec4(colour, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(190, 24, 16), material);
  sky.name = 'sky';
  // Last, so that only the pixels nothing else covers are painted.
  sky.renderOrder = DRAW.sky;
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
  const setSky = (haze: THREE.Color, top: THREE.Color, night: number, time: number): void => {
    const { uniforms } = sky.material as THREE.ShaderMaterial;
    uniforms.uHaze.value.copy(haze);
    uniforms.uTop.value.copy(top);
    uniforms.uNight.value = night;
    uniforms.uTime.value = time;
  };
  return { group, sun, follow, setSky };
}

/** Colours are chosen as they should appear, so nothing may re-grade them. */
export function configureRenderer(renderer: THREE.WebGLRenderer): void {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setOpaqueSort(nearestFirst);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
}
