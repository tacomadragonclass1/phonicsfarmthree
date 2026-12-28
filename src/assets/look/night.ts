import * as THREE from 'three';

/** How many lanterns light the ground at once: the ones nearest Chuck. */
export const LAMP_SLOTS = 10;

/** Shared by every painted material, so nightfall is a few numbers and not a visit to each of them. */
export const NIGHT = {
  uNight: { value: 0 },
  uLampsOn: { value: 0 },
  uSunTint: { value: new THREE.Color(1, 1, 1) },
  /** xyz where, w how bright. */
  uLamps: { value: Array.from({ length: LAMP_SLOTS }, () => new THREE.Vector4()) },
  uLampColours: { value: Array.from({ length: LAMP_SLOTS }, () => new THREE.Color()) },
};

/** Warm pools of lantern light, worked out per vertex because school laptops have few pixels to spare. */
export const LAMP_VERTEX = /* glsl */ `
uniform float uLampsOn;
uniform vec4 uLamps[${LAMP_SLOTS}];
uniform vec3 uLampColours[${LAMP_SLOTS}];
vec3 lampLight(vec3 world, vec3 normal) {
  vec3 sum = vec3(0.0);
  if (uLampsOn <= 0.0) return sum;
  for (int i = 0; i < ${LAMP_SLOTS}; i++) {
    vec3 to = uLamps[i].xyz - world;
    float far = dot(to, to);
    if (uLamps[i].w <= 0.0 || far > 42.0) continue;
    float facing = 0.4 + 0.6 * max(0.0, dot(normal, to) / sqrt(far + 0.01));
    sum += uLampColours[i] * (uLamps[i].w * facing * smoothstep(42.0, 2.0, far) / (1.0 + 0.45 * far));
  }
  return sum * uLampsOn;
}
`;

export const NIGHT_FRAGMENT = /* glsl */ `
uniform float uNight;
uniform vec3 uSunTint;
/** Moonlight: most of the hue goes, the blue stays, and it is never black. */
vec3 moonlit(vec3 colour) {
  float grey = dot(colour, vec3(0.25, 0.65, 0.10));
  return mix(vec3(grey), colour, 0.62) * vec3(0.13, 0.24, 0.46) + vec3(0.003, 0.008, 0.022);
}
`;

const CANDLE = new THREE.Color('#ffb861');

export interface Lamp { position: THREE.Vector3; colour: THREE.Color; size: number }

/** Paint that glows after dark has this added to the red of its shade colour (Paint.lamp in gouache.py). */
export const GLOW_MARK = 4;

/** Finds the glowing parts of placed models and gathers each cluster into one light. */
export function findLamps(roots: readonly THREE.Object3D[], reach = 1.3): Lamp[] {
  const lamps: (Lamp & { count: number; sum: THREE.Vector3 })[] = [];
  const at = new THREE.Vector3();
  for (const root of roots) {
    root.updateWorldMatrix(true, true);
    root.traverse((node) => {
      if (!(node instanceof THREE.Mesh) || node instanceof THREE.InstancedMesh) return;
      const { position, color, _shade: shade } = node.geometry.attributes;
      if (!shade || !color) return;
      for (let i = 0; i < position.count; i++) {
        if (shade.getX(i) < GLOW_MARK / 2) continue;
        at.fromBufferAttribute(position, i).applyMatrix4(node.matrixWorld);
        let lamp = lamps.find((l) => l.position.distanceTo(at) < reach);
        if (!lamp) {
          lamp = { position: at.clone(), colour: new THREE.Color(color.getX(i), color.getY(i), color.getZ(i)), size: 1, count: 0, sum: new THREE.Vector3() };
          lamps.push(lamp);
        }
        lamp.count += 1;
        lamp.sum.add(at);
      }
    });
  }
  return lamps.map(({ colour, count, sum }) => ({ position: sum.divideScalar(count), colour, size: 1 }));
}

/** Gives the slots to the lamps nearest `to`; the last ones are dim, so none pops as he walks. */
export function lightNearest(lamps: readonly Lamp[], to: { x: number; y: number; z: number }): void {
  const near = lamps.map((lamp) => ({ lamp, d: Math.hypot(lamp.position.x - to.x, lamp.position.y - to.y, lamp.position.z - to.z) }))
    .sort((a, b) => a.d - b.d);
  const edge = near[LAMP_SLOTS]?.d ?? Infinity;
  for (let i = 0; i < LAMP_SLOTS; i++) {
    const slot = NIGHT.uLamps.value[i];
    const entry = near[i];
    if (!entry) { slot.w = 0; continue; }
    const fade = edge === Infinity ? 1 : Math.min(1, (edge - entry.d) / 2.5);
    slot.set(entry.lamp.position.x, entry.lamp.position.y, entry.lamp.position.z, 1.5 * entry.lamp.size * fade);
    // Red paper still throws candlelight: the full paint colour turned the bridge pink.
    NIGHT.uLampColours.value[i].copy(entry.lamp.colour).lerp(CANDLE, 0.72);
  }
}
