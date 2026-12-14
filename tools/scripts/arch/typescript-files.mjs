import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';

function typescriptFiles(dir) {
  if (!existsSync(dir)) {
    return [];
  }
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      return ['node_modules', 'out', 'release', '.turbo'].includes(entry.name)
        ? []
        : typescriptFiles(path);
    }
    return /\.tsx?$/.test(path) ? [path] : [];
  });
}

export function domainFiles() {
  return [
    ...typescriptFiles('frontend/apps'),
    ...typescriptFiles('frontend/packages').filter(
      (file) => !/^frontend\/packages\/(?:bedrock|proto)\//.test(file),
    ),
  ];
}

export function serviceInventory(files) {
  const contracts = [];
  const implementations = [];
  for (const file of files) {
    const source = readFileSync(file, 'utf8');
    if (file.endsWith('.interface.ts')) {
      for (const match of source.matchAll(
        /^(?:\/\*\*((?:[^*]|\*(?!\/))*)\*\/\s*)?export interface (\w+) extends BrandedService\b/gm,
      )) {
        const description = match[1]
          ?.replace(/^\s*\*\s?/gm, '')
          .replace(/\s+/g, ' ')
          .trim();
        contracts.push({ file, name: match[2], description, source, offset: match.index });
      }
    }
    if (/\/internal\/[^/]+-service\.ts$/.test(file)) {
      for (const match of source.matchAll(
        /^export class \w+[^{}]*?\bimplements\s+(I\w+Service)\b/gm,
      )) {
        implementations.push({ file, name: match[1] });
      }
    }
  }
  return { contracts, implementations };
}

export function sourceLine(source, offset) {
  return source.slice(0, offset).split('\n').length;
}

export function kebabCase(name) {
  return name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
}

export const isTest = (file) => /\.test\.tsx?$/.test(file);
export const featureName = (file) => /^frontend\/packages\/features\/([^/]+)\//.exec(file)?.[1];

export const isLayerRegistration = (file) =>
  /^frontend\/packages\/(?:infra|data-service|session-base|delegation-base|features\/[^/]+)\/src\/register\.ts$/.test(
    file,
  );

export const isComposition = (file) =>
  isLayerRegistration(file) ||
  /^frontend\/apps\/[^/]+\/src\/(?:main|renderer)\/services\.ts$/.test(file);

export const isImplementationEntry = (file) =>
  isComposition(file) || file === 'frontend/apps/desktop/src/renderer/startup/index.ts';

export const contractModuleRoot = (file) =>
  basename(dirname(file)) === 'contract' ? dirname(dirname(file)) : dirname(file);

export function matchingService(service, candidate) {
  return (
    service.name === candidate.name &&
    service.file.includes('/src/main/') === candidate.file.includes('/src/main/')
  );
}
