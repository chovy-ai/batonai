// SPDX-License-Identifier: Apache-2.0
// Copyright 2025-2026 The Tutti Authors
// From chovy-ai/multica 6503e9f55, vendor/tutti (Tutti 207beeea554435618dffd3b579d0ffe112b065c4).
// Adapted to BatonAI's asset loader and theme. See LICENSE and NOTICE in this directory.

import * as Three from 'three';

const TEXTURE_SIZE = 256;
const RECORD_RADIUS_RATIO = 0.47;
const RECORD_LABEL_RADIUS_RATIO = 0.41;
const UNSELECTED_COVER_SCALE = 0.86;

// Composites each host-provided agent icon into the paper label of a shared
// vinyl-record treatment. The monochrome groove/rim palette is intentionally
// material-specific; the label keeps the host artwork and brand color intact.
export function vinylRecordTexture(
  image: HTMLImageElement,
  recordMaterial: HTMLImageElement | null,
  onReadyRender: () => void,
): Three.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = TEXTURE_SIZE;
  canvas.height = TEXTURE_SIZE;
  const context = canvas.getContext('2d');
  if (context) {
    const center = TEXTURE_SIZE / 2;
    const recordRadius = TEXTURE_SIZE * RECORD_RADIUS_RATIO;
    const recordMaskRadius = recordRadius - 2;
    const labelRadius = recordRadius * RECORD_LABEL_RADIUS_RATIO;

    // The original neutral record material is baked at the scene's native texture size.
    if (recordMaterial) {
      context.drawImage(recordMaterial, 0, 0);
    }

    context.beginPath();
    context.arc(center, center, recordMaskRadius - 0.5, 0, Math.PI * 2);
    context.strokeStyle =
      getComputedStyle(document.documentElement)
        .getPropertyValue('--baton-surface-canvas')
        .trim() || 'transparent';
    context.lineWidth = 2;
    context.stroke();

    context.save();
    context.beginPath();
    context.arc(center, center, labelRadius, 0, Math.PI * 2);
    context.clip();
    const scale = Math.max((labelRadius * 2) / image.width, (labelRadius * 2) / image.height);
    const width = image.width * scale;
    const height = image.height * scale;
    context.drawImage(image, center - width / 2, center - height / 2, width, height);
    context.restore();

    context.beginPath();
    context.arc(center, center, labelRadius, 0, Math.PI * 2);
    context.strokeStyle = 'white';
    context.globalAlpha = 0.2;
    context.lineWidth = 1;
    context.stroke();
  }
  const texture = new Three.CanvasTexture(canvas);
  texture.colorSpace = Three.SRGBColorSpace;
  texture.anisotropy = 4;
  onReadyRender();
  return texture;
}

export function coverImageTexture(
  image: HTMLImageElement,
  onReadyRender: () => void,
): Three.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = TEXTURE_SIZE;
  canvas.height = TEXTURE_SIZE;
  const context = canvas.getContext('2d');
  if (context) {
    const radius = 12;
    const scale = Math.max(TEXTURE_SIZE / image.width, TEXTURE_SIZE / image.height);
    const width = image.width * scale * UNSELECTED_COVER_SCALE;
    const height = image.height * scale * UNSELECTED_COVER_SCALE;
    const x = (TEXTURE_SIZE - width) / 2;
    const y = (TEXTURE_SIZE - height) / 2;
    context.clearRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE);
    context.save();
    context.beginPath();
    context.roundRect(x, y, width, height, radius);
    context.clip();
    context.drawImage(image, x, y, width, height);
    context.restore();
  }
  const texture = new Three.CanvasTexture(canvas);
  texture.colorSpace = Three.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  onReadyRender();
  return texture;
}

export function roundedIconTexture(
  image: HTMLImageElement,
  onReadyRender: () => void,
  cornerRadius: number,
): Three.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = TEXTURE_SIZE;
  canvas.height = TEXTURE_SIZE;
  const context = canvas.getContext('2d');
  if (context) {
    const radius = TEXTURE_SIZE * cornerRadius;
    context.beginPath();
    context.roundRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE, radius);
    context.clip();
    const scale = Math.max(TEXTURE_SIZE / image.width, TEXTURE_SIZE / image.height);
    const width = image.width * scale;
    const height = image.height * scale;
    context.drawImage(
      image,
      (TEXTURE_SIZE - width) / 2,
      (TEXTURE_SIZE - height) / 2,
      width,
      height,
    );
  }
  const texture = new Three.CanvasTexture(canvas);
  texture.colorSpace = Three.SRGBColorSpace;
  texture.anisotropy = 4;
  onReadyRender();
  return texture;
}
