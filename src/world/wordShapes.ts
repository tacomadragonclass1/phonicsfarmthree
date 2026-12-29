import * as THREE from 'three';
import type { AssetLibrary } from '../assets/AssetLibrary';

/** The ink of every tricky word, lying face up. */
export function wordShapes(library: AssetLibrary): Map<string, THREE.BufferGeometry> {
  const shapes = new Map<string, THREE.BufferGeometry>();
  library.get('trickyWords').scene.traverse((node) => {
    if (node instanceof THREE.Mesh) shapes.set(node.name.replace('word_', ''), node.geometry as THREE.BufferGeometry);
  });
  return shapes;
}
