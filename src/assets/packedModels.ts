import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { GltfLoaderLike } from './AssetLibrary';

/** The build puts a gzipped twin, `.glbz`, beside each model: under half the download on slow wifi. */
export function packedModelLoader(): GltfLoaderLike {
  const loader = new GLTFLoader();
  if (typeof DecompressionStream === 'undefined') return loader;
  return {
    async loadAsync(url) {
      const response = await fetch(`${url}z`);
      if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
      const bytes = await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      return loader.parseAsync(bytes, '');
    },
  };
}
