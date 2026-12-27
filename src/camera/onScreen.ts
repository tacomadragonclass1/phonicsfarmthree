import * as THREE from 'three';

export interface ScreenRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const corner = new THREE.Vector3();

/** Pixels a box covers, given its size and world matrix; null when any of it is behind the camera. */
export function boxOnScreen(
  matrix: THREE.Matrix4, size: number, camera: THREE.PerspectiveCamera, width: number, height: number,
): ScreenRect | null {
  const rect: ScreenRect = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  for (let i = 0; i < 8; i += 1) {
    // The box stands on its origin, as every block does.
    corner.set((i & 1 ? 0.5 : -0.5) * size, i & 2 ? size : 0, (i & 4 ? 0.5 : -0.5) * size);
    corner.applyMatrix4(matrix).applyMatrix4(camera.matrixWorldInverse);
    if (corner.z > -camera.near) return null;
    corner.applyMatrix4(camera.projectionMatrix);
    const x = (corner.x * 0.5 + 0.5) * width;
    const y = (0.5 - corner.y * 0.5) * height;
    rect.left = Math.min(rect.left, x);
    rect.right = Math.max(rect.right, x);
    rect.top = Math.min(rect.top, y);
    rect.bottom = Math.max(rect.bottom, y);
  }
  return rect;
}

export function overlaps(a: ScreenRect, b: ScreenRect): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}
