import type * as THREE from 'three';

/**
 * Draws everything once, seen or not, while the loading screen is still up. Otherwise each place is
 * sent to the graphics chip the first time he turns towards it, which shows as a stutter.
 */
export function warmUp(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void {
  const hidden: THREE.Object3D[] = [];
  const culled: THREE.Object3D[] = [];
  scene.traverse((node) => {
    if (!node.visible) hidden.push(node);
    if (node.frustumCulled) culled.push(node);
  });
  for (const node of hidden) node.visible = true;
  for (const node of culled) node.frustumCulled = false;
  renderer.render(scene, camera);
  for (const node of hidden) node.visible = false;
  for (const node of culled) node.frustumCulled = true;
}
