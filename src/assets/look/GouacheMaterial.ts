import * as THREE from 'three';
import { GLOW_MARK, LAMP_VERTEX, NIGHT, NIGHT_FRAGMENT } from './night';
import { HAZE_FRAGMENT, HAZE_PARS, LOW_MIST } from './mist';

/** The GLB attribute holding each vertex's colour out of the sun. COLOR_0 is its colour in the sun. */
export const SHADE_ATTRIBUTE = '_shade';

export interface GouacheOptions {
  /** Where the turn from shade to sun starts and ends, as the cosine to the sun. Wide = soft and round. */
  ramp?: readonly [number, number];
  /** Strength of the thin pale rim, 0 for none. Only characters and props that must stand out have it. */
  rim?: number;
  /** Strength of the faint brush streaks. */
  brush?: number;
  /** Soft green the paint is lifted towards: dark things far off would otherwise haze to grey. */
  wash?: number;
  /** How much of its daylight colour it keeps at night, 0..1: letters and people must stay readable. */
  keep?: number;
  /** The paint is multiplied by this by day: hills behind something pale must be deeper than it, people in a coloured light brighter. */
  deepen?: THREE.ColorRepresentation;
  /** The model also has the colours it wore when new (`_fresh`, and `_rise`, each point's height): `renewed` brings them back from below. */
  weathered?: boolean;
  /** Opens up round whoever `openTo` says it hides from the camera. For closed rock (`solid`), whose inside is never drawn, or for what grows on it. */
  opens?: 'solid' | 'leaves';
}

/** Shared by everything that opens: the camera, and the one it must see. */
const OPENING = { uEye: { value: new THREE.Vector3() }, uSubject: { value: new THREE.Vector3() }, uOpen: { value: 0 } };

/** Where the camera is and whom it must see, for paint made with `opens`; `amount` is 0..1 of the way open. */
export function openTo(eye: THREE.Vector3, subject: THREE.Vector3, amount: number): void {
  OPENING.uOpen.value = amount;
  OPENING.uEye.value.copy(eye);
  OPENING.uSubject.value.copy(subject);
}

const VERTEX = /* glsl */ `
#define HAS_NORMAL
attribute vec3 ${SHADE_ATTRIBUTE};
#ifdef WEATHERED
attribute vec3 _fresh; attribute float _rise; uniform float uRenewed;
#endif
varying vec3 vShade;
varying vec3 vNormalV;
varying vec3 vViewV;
varying vec3 vWorld;
varying vec3 vLamp;
varying float vGlow;
${LAMP_VERTEX}
#include <common>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <shadowmap_pars_vertex>
#include <skinning_pars_vertex>
void main() {
  #include <color_vertex>
  vGlow = step(${GLOW_MARK / 2}.0, ${SHADE_ATTRIBUTE}.r);
  vShade = ${SHADE_ATTRIBUTE} - vec3(${GLOW_MARK}.0 * vGlow, 0.0, 0.0);
  #ifdef WEATHERED
    // An uneven edge, so that it creeps up him like water in cloth.
    float edge = uRenewed + 0.5 * sin(position.x * 2.1 + position.z * 1.3) * step(0.5, uRenewed);
    float renewed = smoothstep(edge + 0.8, edge - 0.8, _rise);
    vColor.rgb = mix(vColor.rgb, _fresh, renewed);
    vShade = mix(vShade, _fresh * vec3(0.50, 0.50, 0.66), renewed);
  #endif
  #ifdef USE_INSTANCING_COLOR
    vShade *= instanceColor.rgb;
  #endif
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  vNormalV = transformedNormal;
  #include <begin_vertex>
  #include <skinning_vertex>
  #include <project_vertex>
  vec4 worldPosition = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    worldPosition = instanceMatrix * worldPosition;
  #endif
  worldPosition = modelMatrix * worldPosition;
  vWorld = worldPosition.xyz;
  vViewV = -mvPosition.xyz;
  vLamp = lampLight(vWorld, inverseTransformDirection(normalize(transformedNormal), viewMatrix));
  #include <shadowmap_vertex>
  #include <fog_vertex>
}
`;

// The normal is used exactly as modelled, never flipped for back faces: a leaf
// card carries the normal of the ball it belongs to, whichever side is showing.
const FRAGMENT = /* glsl */ `
uniform vec2 uRamp;
uniform float uRim;
uniform float uBrush;
uniform float uWash;
uniform vec3 uTint;
uniform float uTintAmount;
uniform float uKeep;
uniform vec3 uDeepen;
uniform float uDark;
uniform float uFaded;
varying vec3 vLamp;
varying float vGlow;
uniform float uLampsOn;
${NIGHT_FRAGMENT}
varying vec3 vShade;
varying vec3 vNormalV;
varying vec3 vViewV;
varying vec3 vWorld;
#include <common>
#include <packing>
#include <color_pars_fragment>
#include <fog_pars_fragment>
${HAZE_PARS}
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
// three's own soft shadow turns its samples by per-pixel noise, which shows as dots
// on flat paint. This is a fixed 5x5 tent (nine filtered taps): the edge is a clean blend.
float sunVisible() {
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    if (!receiveShadow) return 1.0;
    DirectionalLightShadow s = directionalLightShadows[0];
    vec3 c = vDirectionalShadowCoord[0].xyz / vDirectionalShadowCoord[0].w;
    c.z += s.shadowBias;
    if (c.x < 0.0 || c.x > 1.0 || c.y < 0.0 || c.y > 1.0 || c.z > 1.0) return 1.0;
    vec2 at = c.xy * s.shadowMapSize;
    vec2 base = floor(at + 0.5);
    vec2 f = at + 0.5 - base;
    base -= 0.5;
    vec3 wx = vec3(4.0 - 3.0 * f.x, 7.0, 1.0 + 3.0 * f.x);
    vec3 wy = vec3(4.0 - 3.0 * f.y, 7.0, 1.0 + 3.0 * f.y);
    vec3 ox = vec3((3.0 - 2.0 * f.x) / wx.x - 2.0, (3.0 + f.x) / wx.y, f.x / wx.z + 2.0);
    vec3 oy = vec3((3.0 - 2.0 * f.y) / wy.x - 2.0, (3.0 + f.y) / wy.y, f.y / wy.z + 2.0);
    float sum = 0.0;
    for (int j = 0; j < 3; j++) {
      for (int i = 0; i < 3; i++) {
        sum += wx[i] * wy[j] * texture(directionalShadowMap[0], vec3((base + vec2(ox[i], oy[j])) / s.shadowMapSize, c.z));
      }
    }
    // The shadowed square ends in a fade, not a line, when the camera sees past it.
    vec2 rim = min(c.xy, 1.0 - c.xy);
    return mix(1.0, sum / 144.0, smoothstep(0.0, 0.08, min(rim.x, rim.y)));
  #else
    return 1.0;
  #endif
}
#ifdef OPENS
uniform vec3 uEye; uniform vec3 uSubject; uniform float uMelted; uniform float uOpen;
/** 1 where the rock may be drawn, 0 in a widening tunnel from the camera to just short of him; within: inside that tunnel's sides or not; along: 0 at the camera, 1 at him. */
float standing(out bool within, out float along) {
  vec3 way = uSubject - uEye, here = vWorld - uEye;
  along = dot(here, way) / dot(way, way);
  float off = length(here - way * along);
  float wide = mix(2.5, 5.5, clamp(along, 0.0, 1.0));
  within = off < wide;
  float open = (1.0 - smoothstep(wide - 1.2, wide, off)) * (1.0 - smoothstep(0.93, 0.98, along));
  // Nothing below his feet can hide him, and a hole there would show that the rock is hollow.
  open *= uOpen * step(uSubject.y - 0.9, vWorld.y);
  return 1.0 - max(open, uMelted * step(uSubject.y + 0.1, vWorld.y));
}
#endif
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float blotch(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  vec3 n = normalize(vNormalV);
  #ifdef OPENS
    bool within;
    float along;
    float left = standing(within, along);
    #if OPENS == 1
      // From inside, the rock is not there at all; through an opening, its far side is.
      // Only between the camera and him, and well turned away: in the folds of a cliff the smoothed paint may point a little inwards.
      if ((uOpen > 0.0 ? !within : uMelted > 0.0) && along < 1.0 && dot(n, vViewV) < -0.12) discard;
    #endif
    // Melts in a fine even pattern, not in random dots.
    float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    if (left <= grain) discard;
  #endif
  float facing = 0.0;
  #if NUM_DIR_LIGHTS > 0
    facing = dot(n, directionalLights[0].direction);
  #endif
  // Paint turned from the sun is in shade already: no need to ask nine times whether anything blocks it.
  float lit = smoothstep(uRamp.x, uRamp.y, facing);
  if (lit > 0.0) lit *= sunVisible();
  vec3 colour = mix(vShade, vColor.rgb, lit);
  // Dark paint (letters, hair, pupils) stays dark under glow and rim light, or it reads as grey.
  float pale = smoothstep(0.03, 0.22, max(vColor.r, max(vColor.g, vColor.b)));
  if (uBrush > 0.0) {
    float stroke = blotch(vWorld.xz * vec2(1.3, 7.0)) * 0.6 + blotch(vWorld.xz * vec2(3.1, 15.0) + 7.0) * 0.4;
    colour *= 1.0 + uBrush * (stroke - 0.5);
  }
  if (uRim > 0.0) {
    float edge = 1.0 - max(dot(n, normalize(vViewV)), 0.0);
    // Warm white, strongest on the sunny side, like light catching a painted toy.
    float rim = smoothstep(0.66, 0.80, edge) * smoothstep(-0.35, 0.35, facing);
    colour = mix(colour, vec3(1.0, 0.93, 0.76), rim * uRim * pale);
  }
  colour = mix(colour, uTint, uTintAmount * pale);
  colour = mix(colour, vec3(0.20, 0.52, 0.30), uWash);
  colour *= uSunTint * mix(uDeepen, vec3(1.0), uNight);
  colour *= mix(vec3(1.0), vec3(0.30, 0.34, 0.46), uDark);
  colour = mix(colour, vec3(0.16, 0.14, 0.22), uFaded);
  if (uLampsOn > 0.0) {
    vec3 dark = mix(moonlit(colour), colour * vec3(0.62, 0.70, 0.86), uKeep);
    colour = mix(colour, dark, uNight) + vColor.rgb * vLamp * (1.0 - 0.55 * uKeep) * (0.25 + 0.75 * uNight);
    colour = mix(colour, vColor.rgb * 1.08 + vec3(0.10, 0.05, 0.0), vGlow * uLampsOn);
  }
  gl_FragColor = vec4(colour, 1.0);
  #include <colorspace_fragment>
  ${HAZE_FRAGMENT}
}
`;

/**
 * Flat gouache: a sun colour and a shade colour, blended by the light. There is
 * no grey ambient and no outline; the hue of a shadow is a choice in the palette.
 */
export class GouacheMaterial extends THREE.ShaderMaterial {
  constructor(options: GouacheOptions = {}) {
    const ramp = options.ramp ?? [-0.05, 0.4];
    super({
      name: 'gouache',
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.lights,
        THREE.UniformsLib.fog,
        {
          uRamp: { value: new THREE.Vector2(ramp[0], ramp[1]) },
          uRim: { value: options.rim ?? 0 },
          uBrush: { value: options.brush ?? 0 },
          uWash: { value: options.wash ?? 0 },
          uKeep: { value: options.keep ?? 0 },
          uTint: { value: new THREE.Color(1, 0.82, 0.2) },
          uDeepen: { value: new THREE.Color(options.deepen ?? '#ffffff') },
          uTintAmount: { value: 0 },
          uDark: { value: 0 },
          uFaded: { value: 0 },
          uRenewed: { value: -10 },
          uMelted: { value: 0 },
        },
      ]),
      lights: true,
      fog: true,
      vertexColors: true,
      defines: { ...(options.weathered ? { WEATHERED: '' } : {}), ...(options.opens ? { OPENS: options.opens === 'solid' ? 1 : 2 } : {}) },
      side: THREE.DoubleSide,
    });
    this.uniforms.uLowMist = LOW_MIST;
    Object.assign(this.uniforms, NIGHT, OPENING);
    // Cards are single planes; both faces must block the sun.
    this.shadowSide = THREE.DoubleSide;
  }

  /** 0..1 towards wet dark slate: something done with. */
  set dark(amount: number) {
    this.uniforms.uDark.value = amount;
  }

  get dark(): number {
    return this.uniforms.uDark.value as number;
  }

  /** 0..1 of all of it above his feet gone, for a roof he is under. Only with `opens`. */
  set melted(amount: number) {
    this.uniforms.uMelted.value = amount;
  }

  get melted(): number {
    return this.uniforms.uMelted.value as number;
  }

  /** Up to this height, metres, a weathered thing has its first colours back. */
  set renewed(height: number) {
    this.uniforms.uRenewed.value = height;
  }

  /** 0..1 into the colour of dark slate: ink that has nearly worn off it. */
  set faded(amount: number) {
    this.uniforms.uFaded.value = amount;
  }

  /** 0..1 wash of warm gold, used to light up the thing the action would act on. */
  set glow(amount: number) {
    this.uniforms.uTintAmount.value = amount;
  }

  get glow(): number {
    return this.uniforms.uTintAmount.value as number;
  }
}

/** Swap every mesh under `root` onto one gouache material and return it. */
export function applyGouache(root: THREE.Object3D, options: GouacheOptions = {}, material = new GouacheMaterial(options)): GouacheMaterial {
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    if (!node.geometry.getAttribute(SHADE_ATTRIBUTE)) {
      throw new Error(`applyGouache: mesh "${node.name}" has no ${SHADE_ATTRIBUTE} colours; rebuild it with tools/blender/newlook`);
    }
    node.material = material;
  });
  return material;
}
