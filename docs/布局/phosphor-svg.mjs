import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PHOSPHOR_DEFS_DIR = path.resolve(
  SCRIPT_DIR,
  '../../packages/ui/node_modules/@phosphor-icons/react/dist/defs',
);

const cache = new Map();

function loadPhosphorWeights(defName) {
  let weights = cache.get(defName);
  if (weights) {
    return weights;
  }
  const filePath = path.join(PHOSPHOR_DEFS_DIR, `${defName}.es.js`);
  const source = fs.readFileSync(filePath, 'utf8');
  weights = new Map();

  const weightRegex = /\[\s*"(bold|duotone|fill|light|regular|thin)",([\s\S]*?)\n {2}\](?:,|\n\])/g;
  for (const match of source.matchAll(weightRegex)) {
    const [, weightName, body] = match;
    const paths = [];
    const pathRegex = /createElement\(\s*"path",\s*\{([\s\S]*?)\}\s*\)/g;
    for (const pMatch of body.matchAll(pathRegex)) {
      const attrs = pMatch[1];
      const dMatch = attrs.match(/\bd:\s*"([^"]+)"/);
      if (!dMatch) {
        continue;
      }
      const opMatch = attrs.match(/\bopacity:\s*"([^"]+)"/);
      const opAttr = opMatch ? ` fill-opacity="${opMatch[1]}"` : '';
      paths.push(`<path d="${dMatch[1]}"${opAttr}/>`);
    }
    weights.set(weightName, paths.join(''));
  }

  cache.set(defName, weights);
  return weights;
}

export function ph(defName, options = {}) {
  return {
    phosphor: defName,
    weight: options.weight ?? 'regular',
    mirrored: options.mirrored ?? false,
  };
}

export function renderPhosphorIcon(x, y, size, color, descriptor, opacity) {
  const weights = loadPhosphorWeights(descriptor.phosphor);
  const paths = weights.get(descriptor.weight ?? 'regular');
  if (!paths) {
    throw new Error(
      `Missing Phosphor weight "${descriptor.weight ?? 'regular'}" for ${descriptor.phosphor}`,
    );
  }
  const scale = size / 256;
  const op = opacity !== undefined ? ` opacity="${opacity}"` : '';
  const mirror = descriptor.mirrored ? ' translate(256 0) scale(-1 1)' : '';
  return `<g transform="translate(${x} ${y}) scale(${scale.toFixed(5)})${mirror}" fill="${color}"${op}>${paths}</g>`;
}

export function renderBatonMark(x, y, size, color, opacity) {
  const scale = size / 24;
  const op = opacity !== undefined ? ` opacity="${opacity}"` : '';
  return `<g id="BatonMark_Icon" transform="translate(${x} ${y}) scale(${scale.toFixed(5)})"${op} fill="none"><path d="M5 19L17.4 6.6" stroke="${color}" stroke-width="2.1" stroke-linecap="round"/><path d="M4.2 13.4C7 8.2 11.6 6.2 17 6.5" stroke="${color}" stroke-width="1.5" stroke-linecap="round" opacity="0.58"/><path d="M17.5 3.6L18.2 5.9L20.5 6.6L18.2 7.3L17.5 9.6L16.8 7.3L14.5 6.6L16.8 5.9Z" fill="${color}"/></g>`;
}
