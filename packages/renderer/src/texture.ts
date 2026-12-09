import { CanvasTexture, LinearFilter, SRGBColorSpace, Texture } from 'three';
import { textureDimensions, type QualityBudget, type ResourceScope } from '@portalfx/core';

export type TextureSource = HTMLCanvasElement | { pixels: string } | undefined;
export async function loadSource(
  input: TextureSource,
  budget: QualityBudget,
  maxSide: number,
  resources: ResourceScope,
  signal: AbortSignal,
): Promise<Texture> {
  if (signal.aborted) throw new Error('cancelled');
  if (!input) {
    const texture = resources.own(new Texture());
    return texture;
  }
  if (input instanceof HTMLCanvasElement) {
    const size = textureDimensions(input.width, input.height, budget, maxSide);
    let canvas = input;
    if (size.width !== input.width || size.height !== input.height) {
      canvas = document.createElement('canvas');
      canvas.width = size.width;
      canvas.height = size.height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Texture resize unavailable');
      context.drawImage(input, 0, 0, size.width, size.height);
      const owned = canvas;
      resources.own({
        dispose() {
          owned.width = 0;
          owned.height = 0;
        },
      });
    }
    const texture = resources.own(new CanvasTexture(canvas), size.width * size.height * 4);
    texture.colorSpace = SRGBColorSpace;
    texture.generateMipmaps = false;
    texture.minFilter = LinearFilter;
    texture.magFilter = LinearFilter;
    return texture;
  }
  if (!input.pixels.startsWith('data:image/png;base64,') || input.pixels.length > 32 * 1024 * 1024)
    throw new Error('Invalid pixel input');
  const response = await fetch(input.pixels);
  input.pixels = ''; // No screenshot string survives decode in this adapter.
  const bitmap = await createImageBitmap(await response.blob(), {
    imageOrientation: 'flipY',
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none',
  });
  const owner = { dispose: () => bitmap.close() };
  resources.own(owner);
  if (signal.aborted || resources.disposed) {
    resources.release(owner);
    throw new Error('cancelled');
  }
  if (bitmap.width > 8192 || bitmap.height > 8192 || bitmap.width * bitmap.height > 16_777_216)
    throw new Error('Source texture exceeds decode budget');
  const size = textureDimensions(bitmap.width, bitmap.height, budget, maxSide);
  let image = bitmap;
  if (bitmap.width !== size.width || bitmap.height !== size.height) {
    image = await createImageBitmap(bitmap, {
      resizeWidth: size.width,
      resizeHeight: size.height,
      imageOrientation: 'none',
      premultiplyAlpha: 'none',
      colorSpaceConversion: 'none',
    });
    const resized = image;
    resources.own({ dispose: () => resized.close() });
    resources.release(owner);
    if (signal.aborted || resources.disposed) throw new Error('cancelled');
  }
  const texture = resources.own(new Texture(image), size.width * size.height * 4);
  texture.flipY = false;
  texture.colorSpace = SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
