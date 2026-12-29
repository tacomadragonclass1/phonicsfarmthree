import * as THREE from 'three';
import { STIR } from '../assets/look/stir';
import { BACK } from './dragonPath';

/** The stretch of lake he lies in, metres, and how finely he is painted. */
const AREA = { west: -21, east: 19.5, north: -7, south: 13 } as const;
const PIXELS = 46;
const LAST = BACK.length - 1;
/**
 * The dragon locked under the lake, seen from above: a dark shape in the water with pale marks down his back and eyes that
 * open when he stirs. Painted once on a canvas; the shader makes him sway and wriggle.
 */
export class SleepingDragon {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

  constructor(water: number) {
    const { west, east, north, south } = AREA;
    const canvas = document.createElement('canvas');
    canvas.width = (east - west) * PIXELS;
    canvas.height = (south - north) * PIXELS;
    const pen = canvas.getContext('2d');
    if (!pen) throw new Error('No canvas to paint the dragon on');
    pen.scale(PIXELS, PIXELS);
    pen.translate(-west, -north);
    paint(pen);
    const picture = new THREE.CanvasTexture(canvas);
    picture.flipY = false;
    picture.anisotropy = 4;
    const material = new THREE.ShaderMaterial({
      name: 'sleeping dragon',
      transparent: true,
      depthWrite: false,
      uniforms: { uShow: { value: 1 }, uPicture: { value: picture }, uArea: { value: new THREE.Vector4(west, north, east - west, south - north) } },
      vertexShader: /* glsl */ `
        varying vec2 vAt;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          vAt = world.xz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uPicture; uniform vec4 uArea; uniform float uStir; uniform float uChurn; uniform float uShow;
        varying vec2 vAt;
        void main() {
          float sway = 0.14 + 0.42 * uStir;
          vec2 p = vAt + sway * vec2(sin(vAt.y * 0.75 - uChurn), sin(vAt.x * 0.55 - uChurn * 0.93));
          vec2 uv = (p - uArea.xy) / uArea.zw;
          if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) discard;
          vec3 mask = texture2D(uPicture, uv).rgb;
          // Red is his body, green the marks on it, blue his eyes.
          vec3 colour = mix(vec3(0.010, 0.030, 0.075), vec3(0.05, 0.42, 0.40), mask.g * (0.35 + 0.65 * uStir));
          float eyes = mask.b * smoothstep(0.15, 0.6, uStir);
          colour = mix(colour, vec3(1.0, 0.72, 0.16), eyes);
          gl_FragColor = vec4(colour, uShow * max(mask.r * (0.66 + 0.16 * uStir), eyes));
          #include <colorspace_fragment>
        }`,
    });
    Object.assign(material.uniforms, STIR);
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(east - west, south - north).rotateX(-Math.PI / 2), material);
    this.mesh.position.set((east + west) / 2, water + 0.05, (north + south) / 2);
    this.mesh.name = 'sleeping dragon';
  }

  /** 1 as he sleeps, 0 once he is up and gone. */
  set shown(share: number) {
    this.mesh.material.uniforms.uShow.value = share;
    this.mesh.visible = share > 0.01;
  }

  /** The painting is his own, not the scene's to throw away. */
  dispose(): void {
    (this.mesh.material.uniforms.uPicture.value as THREE.Texture).dispose();
  }
}

function paint(pen: CanvasRenderingContext2D): void {
  pen.fillStyle = '#000';
  pen.fillRect(AREA.west, AREA.north, AREA.east - AREA.west, AREA.south - AREA.north);
  // Colours add up, so parts that lie over each other make one shape.
  pen.globalCompositeOperation = 'lighter';
  pen.lineCap = 'round';
  const disc = (x: number, z: number, rx: number, rz = rx, turn = 0): void => { pen.beginPath(); pen.ellipse(x, z, rx, rz, turn, 0, 2 * Math.PI); pen.fill(); };
  /** Metres ahead and to his left of a place on him, by the way he faces there. */
  const frame = (i: number) => {
    const a = BACK[Math.max(0, i - 3)], b = BACK[Math.min(LAST, i + 3)], at = BACK[i];
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const [dx, dz] = [(b.x - a.x) / length, (b.z - a.z) / length];
    return { ...at, turn: Math.atan2(dz, dx), to: (ahead: number, left: number): [number, number] => [at.x + dx * ahead + dz * left, at.z + dz * ahead - dx * left] };
  };
  /** A pointed leaf: fins, claws, horns. */
  const leaf = (from: [number, number], tip: [number, number], wide: number, bend = 0): void => {
    const [mx, mz] = [(from[0] + tip[0]) / 2, (from[1] + tip[1]) / 2];
    const length = Math.hypot(tip[0] - from[0], tip[1] - from[1]) || 1;
    const [nx, nz] = [-(tip[1] - from[1]) / length, (tip[0] - from[0]) / length];
    pen.beginPath();
    pen.moveTo(from[0] - nx * wide * 0.4, from[1] - nz * wide * 0.4);
    pen.quadraticCurveTo(mx + nx * (bend - wide), mz + nz * (bend - wide), tip[0], tip[1]);
    pen.quadraticCurveTo(mx + nx * (bend + wide), mz + nz * (bend + wide), from[0] + nx * wide * 0.4, from[1] + nz * wide * 0.4);
    pen.fill();
  };
  const both = (draw: (side: 1 | -1) => void): void => { draw(1); draw(-1); };

  pen.fillStyle = pen.strokeStyle = '#f00';
  pen.filter = 'blur(4px)';
  BACK.forEach(({ x, z, r }) => disc(x, z, r));
  const tail = frame(3);
  leaf([tail.x, tail.z], tail.to(-2.6, 0), 0.5);
  both((s) => { leaf([tail.x, tail.z], tail.to(-1.9, s * 1.5), 0.45, s * 0.2); });
  // Four legs folded out, three claws on each.
  for (const [i, long] of [[46, 1.5], [102, 1.8]] as const) {
    const f = frame(i);
    both((s) => {
      const [kx, kz] = f.to(0.5, s * (f.r + long * 0.55));
      pen.lineWidth = 0.75;
      pen.beginPath();
      pen.moveTo(...f.to(-0.3, s * f.r * 0.6));
      pen.quadraticCurveTo(...f.to(-0.7, s * (f.r + long * 0.4)), kx, kz);
      pen.stroke();
      disc(kx, kz, 0.5);
      for (const spread of [-0.5, 0.05, 0.6]) leaf([kx, kz], f.to(0.5 + 1.15 * Math.cos(spread * 0.9), s * (f.r + long * 0.55 + 1.15 * Math.sin(spread) + 0.15)), 0.2);
    });
  }
  // Fins along his back, lying to either side by turns.
  for (let i = 24; i < LAST - 14; i += 6) {
    const f = frame(i), s = (i / 6) % 2 ? 1 : -1;
    leaf(f.to(0.3, s * f.r * 0.7), f.to(-0.9, s * (f.r + 0.62)), 0.32);
  }
  const head = frame(LAST);
  const [sx, sz] = head.to(1.5, 0);
  disc(head.x, head.z, 1.75, 1.6, head.turn);
  disc(sx, sz, 1.25, 1.02, head.turn);
  both((s) => {
    disc(...head.to(2.3, s * 0.48), 0.42);
    leaf(head.to(-0.7, s * 0.7), head.to(-3.7, s * 1.9), 0.34, s * 0.5);
    leaf(head.to(-1.9, s * 1.5), head.to(-2.5, s * 2.7), 0.2);
    leaf(head.to(0.1, s * 1.2), head.to(-1.0, s * 3.0), 0.5);
    leaf(head.to(-0.5, s * 1.2), head.to(-2.0, s * 2.5), 0.45);
    pen.lineWidth = 0.17;
    pen.beginPath();
    pen.moveTo(...head.to(2.0, s * 0.8));
    pen.bezierCurveTo(...head.to(2.9, s * 2.2), ...head.to(1.2, s * 2.9), ...head.to(1.5, s * 4.0));
    pen.stroke();
  });

  pen.fillStyle = pen.strokeStyle = '#0f0';
  pen.filter = 'blur(3px)';
  for (let i = 10; i < LAST - 8; i += 3) {
    const f = frame(i);
    disc(f.x, f.z, 0.24 + 0.08 * f.r, f.r * 0.4, f.turn);
  }
  both((s) => { leaf(head.to(0.5, s * 0.2), head.to(-1.2, s * 0.75), 0.2); disc(...head.to(2.35, s * 0.42), 0.13); });

  pen.fillStyle = '#00f';
  pen.filter = 'blur(2px)';
  both((s) => disc(...head.to(0.75, s * 0.86), 0.46, 0.3, head.turn - s * 0.35));
  // A slit in each.
  pen.globalCompositeOperation = 'source-over';
  pen.fillStyle = '#f00';
  pen.filter = 'none';
  both((s) => disc(...head.to(0.78, s * 0.86), 0.09, 0.27, head.turn - s * 0.35));
}
