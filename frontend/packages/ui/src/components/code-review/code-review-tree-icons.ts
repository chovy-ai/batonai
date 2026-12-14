import {
  createFileTreeIconResolver,
  type FileTreeIcons,
  getBuiltInSpriteSheet,
} from '@pierre/trees';

export interface CodeReviewIconResolution {
  readonly name: string;
  readonly token?: string;
}

const CODE_REVIEW_ICON_SPRITE_ID = 'baton-pierre-file-icon-sprite';

const VIDEO_EXTENSIONS = ['mp4', 'm4v', 'mov', 'webm', 'ogv', 'mkv', 'avi'];

// ui-ignore UI-COLOR-01: SVG icon sprite sheet for @pierre/trees file-type emblems
const CODE_REVIEW_FILE_ICON_SPRITE = `
<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" aria-hidden="true">
  <symbol id="baton-file-icon-video" viewBox="0 0 24 24">
    <g fill="none" style="stroke: light-dark(#a631be, #d568ea)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <rect width="18" height="18" x="3" y="3" rx="2" />
      <path d="M7 3v18M3 7.5h4M3 12h18M3 16.5h4M17 3v18M17 7.5h4M17 16.5h4" />
    </g>
  </symbol>
  <symbol id="baton-file-icon-diff" viewBox="0 0 24 24">
    <path fill="none" style="stroke: light-dark(#199f43, #5ecc71)" stroke-width="2" stroke-linecap="round" d="M12 3v14M5 10h14M5 21h14" />
  </symbol>
  <symbol id="baton-file-icon-xml" viewBox="0 0 24 24">
    <path fill="none" style="stroke: light-dark(#d47628, #ffa359)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="m18 16 4-4-4-4M6 8l-4 4 4 4M14.5 4l-5 16" />
  </symbol>
  <symbol id="baton-file-icon-pdf" viewBox="0 0 24 24">
    <g fill="none" style="stroke: light-dark(#d52c36, #ff6762)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z" />
      <path d="M14 2v5a1 1 0 0 0 1 1h5" />
      <path d="M11 18h2M12 12v6M9 13v-.5a.5.5 0 0 1 .5-.5h5a.5.5 0 0 1 .5.5v.5" />
    </g>
  </symbol>
  <symbol id="baton-file-icon-toml" viewBox="0 0 24 24">
    <path style="fill: light-dark(#84848a, #adadb1)" d="M.014 0h5.34v2.652H2.888v18.681h2.468V24H.015V0Zm17.622 5.049v2.78h-4.274v12.935h-3.008V7.83H6.059V5.05h11.577ZM23.986 24h-5.34v-2.652h2.467V2.667h-2.468V0h5.34v24Z" />
  </symbol>
  <symbol id="baton-file-icon-typescript-test" viewBox="0 0 16 16" style="color: light-dark(#d52c36, #ff6762)">
    <path fill="currentColor" d="M8 1C2.24 1 1 2.24 1 8s1.24 7 7 7 7-1.24 7-7-1.24-7-7-7" opacity=".2"/><path fill="currentColor" d="M8.1 9.64h.95c.04.62.28.76 1.28.76s1.2-.14 1.2-.85c0-.66-.2-.85-1.2-1.07-1.79-.38-2.18-.7-2.18-1.86C8.15 5.3 8.54 5 10.31 5c1.67 0 2.04.26 2.07 1.42h-.95c-.02-.43-.23-.53-1.1-.53-1 0-1.22.14-1.22.74 0 .52.22.7 1.24.92 1.76.38 2.15.73 2.15 2 0 1.44-.4 1.75-2.24 1.75-1.8 0-2.18-.3-2.15-1.66m-3 1.57V5.99H3.5v-.9h4.21v.9H6.1v5.22z"/>
  </symbol>
  <symbol id="baton-file-icon-javascript-test" viewBox="0 0 16 16" style="color: light-dark(#d52c36, #ff6762)">
    <path fill="currentColor" d="M8 1C2.24 1 1 2.24 1 8s1.24 7 7 7 7-1.24 7-7-1.24-7-7-7" opacity=".2"/><path fill="currentColor" d="M8.1 9.64h.95c.04.62.28.76 1.28.76s1.2-.14 1.2-.85c0-.66-.2-.85-1.2-1.07-1.79-.38-2.18-.7-2.18-1.86C8.15 5.3 8.54 5 10.31 5c1.67 0 2.04.26 2.07 1.42h-.95c-.02-.43-.23-.53-1.1-.53-1 0-1.22.14-1.22.74 0 .52.22.7 1.24.92 1.76.38 2.15.73 2.15 2 0 1.44-.4 1.75-2.24 1.75-1.8 0-2.18-.3-2.15-1.66M3.5 9.5h.98c0 .76.15.92.85.92.77 0 .94-.18.94-1.02V5.1h1v4.34c0 1.54-.35 1.87-1.92 1.87-1.55 0-1.89-.32-1.86-1.8"/>
  </symbol>
  <symbol id="baton-file-icon-csharp" viewBox="0 0 16 16" style="color: light-dark(#a631be, #d568ea)">
    <path fill="currentColor" fill-rule="evenodd" d="M8 1q.084 0 .166.021.098.023.186.075c1.055.624 4.22 2.486 5.277 3.11.085.05.15.112.209.192h-.002q.015.018.028.037a.5.5 0 0 1 .103.21q.031.102.033.21v6.29a.71.71 0 0 1-.347.616l-5.307 3.144a.68.68 0 0 1-.693 0l-5.307-3.144A.72.72 0 0 1 2 11.145V4.832a.71.71 0 0 1 .346-.612l5.288-3.126A.7.7 0 0 1 7.992 1zm2.901 4.349a3.75 3.75 0 1 0 0 5.302l-1.06-1.06a2.25 2.25 0 1 1 0-3.182z" clip-rule="evenodd"/>
  </symbol>
  <symbol id="baton-file-icon-kotlin" viewBox="0 0 16 16" style="color: light-dark(#d32a61, #ff678d)">
    <path fill="currentColor" d="M13.14 13.145a.5.5 0 0 1-.352.855H3a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1h9.762a.5.5 0 0 1 .348.86l-4.5 4.344a1 1 0 0 0-.01 1.429z"/>
  </symbol>
  <symbol id="baton-file-icon-pnpm" viewBox="0 0 16 16" style="color: light-dark(#d47628, #ffa359)">
    <path fill="currentColor" d="M4.5 11a.5.5 0 0 1 .5.5v3a.5.5 0 0 1-.5.5h-3a.5.5 0 0 1-.5-.5v-3a.5.5 0 0 1 .5-.5zm5 0a.5.5 0 0 1 .5.5v3a.5.5 0 0 1-.5.5h-3a.5.5 0 0 1-.5-.5v-3a.5.5 0 0 1 .5-.5zm5 0a.5.5 0 0 1 .5.5v3a.5.5 0 0 1-.5.5h-3a.5.5 0 0 1-.5-.5v-3a.5.5 0 0 1 .5-.5zm-5-5a.5.5 0 0 1 .5.5v3a.5.5 0 0 1-.5.5h-3a.5.5 0 0 1-.5-.5v-3a.5.5 0 0 1 .5-.5z" opacity=".4"/><path fill="currentColor" d="M14.5 6a.5.5 0 0 1 .5.5v3a.5.5 0 0 1-.5.5h-3a.5.5 0 0 1-.5-.5v-3a.5.5 0 0 1 .5-.5zm-10-5a.5.5 0 0 1 .5.5v3a.5.5 0 0 1-.5.5h-3a.5.5 0 0 1-.5-.5v-3a.5.5 0 0 1 .5-.5zm5 0a.5.5 0 0 1 .5.5v3a.5.5 0 0 1-.5.5h-3a.5.5 0 0 1-.5-.5v-3a.5.5 0 0 1 .5-.5zm5 0a.5.5 0 0 1 .5.5v3a.5.5 0 0 1-.5.5h-3a.5.5 0 0 1-.5-.5v-3a.5.5 0 0 1 .5-.5z"/>
  </symbol>
  <symbol id="baton-file-icon-vitest" viewBox="0 0 16 16" style="color: light-dark(#199f43, #5ecc71)">
    <path fill="currentColor" d="M7.734 14.318a.36.36 0 0 1-.522.114l-6.065-4.395A.36.36 0 0 1 1 9.748V4.452a.36.36 0 0 1 .569-.29L5.277 6.85a.72.72 0 0 0 1.047-.227l3.072-5.44A.36.36 0 0 1 9.708 1h4.932c.275 0 .448.294.313.532z"/>
  </symbol>
  <symbol id="baton-file-icon-java" viewBox="0 0 24 24">
    <path style="fill: light-dark(#d47628, #ffa359)" d="M11.915 0 11.7.215C9.515 2.4 7.47 6.39 6.046 10.483c-1.064 1.024-3.633 2.81-3.711 3.551-.093.87 1.746 2.611 1.55 3.235-.198.625-1.304 1.408-1.014 1.939.1.188.823.011 1.277-.491a13.389 13.389 0 0 0-.017 2.14c.076.906.27 1.668.643 2.232.372.563.956.911 1.667.911.397 0 .727-.114 1.024-.264.298-.149.571-.33.91-.5.68-.34 1.634-.666 3.53-.604 1.903.062 2.872.39 3.559.704.687.314 1.15.664 1.925.664.767 0 1.395-.336 1.807-.9.412-.563.631-1.33.72-2.24.06-.623.055-1.32 0-2.066.454.45 1.117.604 1.213.424.29-.53-.816-1.314-1.013-1.937-.198-.624 1.642-2.366 1.549-3.236-.08-.748-2.707-2.568-3.748-3.586C16.428 6.374 14.308 2.394 12.13.215z"/>
  </symbol>
</svg>`;

export const CODE_REVIEW_PIERRE_ICONS = {
  set: 'complete',
  colored: true,
  spriteSheet: CODE_REVIEW_FILE_ICON_SPRITE,
  byFileName: {
    'package.json': 'file-tree-builtin-npm',
    'tsconfig.json': 'file-tree-builtin-typescript',
    'pnpm-lock.yaml': 'baton-file-icon-pnpm',
    'pnpm-lock.yml': 'baton-file-icon-pnpm',
    'pnpm-workspace.yaml': 'baton-file-icon-pnpm',
    'pnpm-workspace.yml': 'baton-file-icon-pnpm',
    'vitest.config.js': 'baton-file-icon-vitest',
    'vitest.config.ts': 'baton-file-icon-vitest',
    'vitest.config.mjs': 'baton-file-icon-vitest',
    'vitest.config.mts': 'baton-file-icon-vitest',
    'vitest.workspace.ts': 'baton-file-icon-vitest',
  },
  byFileExtension: {
    ...Object.fromEntries(VIDEO_EXTENSIONS.map((ext) => [ext, 'baton-file-icon-video'])),
    'test.js': 'baton-file-icon-javascript-test',
    'spec.js': 'baton-file-icon-javascript-test',
    'test.jsx': 'baton-file-icon-javascript-test',
    'spec.jsx': 'baton-file-icon-javascript-test',
    'test.ts': 'baton-file-icon-typescript-test',
    'spec.ts': 'baton-file-icon-typescript-test',
    'test.tsx': 'baton-file-icon-typescript-test',
    'spec.tsx': 'baton-file-icon-typescript-test',
    pdf: 'baton-file-icon-pdf',
    cs: 'baton-file-icon-csharp',
    csx: 'baton-file-icon-csharp',
    diff: 'baton-file-icon-diff',
    patch: 'baton-file-icon-diff',
    heic: 'file-tree-builtin-image',
    heif: 'file-tree-builtin-image',
    java: 'baton-file-icon-java',
    kt: 'baton-file-icon-kotlin',
    kts: 'baton-file-icon-kotlin',
    toml: 'baton-file-icon-toml',
    xml: 'baton-file-icon-xml',
    xsd: 'baton-file-icon-xml',
    xsl: 'baton-file-icon-xml',
  },
} satisfies FileTreeIcons;

const completeIconResolver = createFileTreeIconResolver(CODE_REVIEW_PIERRE_ICONS);

export function basenameOfPath(pathValue: string): string {
  const slashIndex = pathValue.lastIndexOf('/');
  return slashIndex === -1 ? pathValue : pathValue.slice(slashIndex + 1);
}

export function resolveCodeReviewIconForFile(pathValue: string): CodeReviewIconResolution | null {
  const icon = completeIconResolver.resolveIcon('file-tree-icon-file', pathValue);
  // @pierre/trees reads extensions from plain objects, so `.constructor` resolves to Object.prototype.
  const token: unknown = icon?.token;
  if (token !== undefined && typeof token !== 'string') {
    return completeIconResolver.resolveIcon('file-tree-icon-file', 'file');
  }
  if (icon?.name === 'file-tree-builtin-image' && icon.token === undefined) {
    return { ...icon, token: 'image' };
  }
  return icon;
}

export function ensureCodeReviewIconSprite(
  target = typeof document === 'undefined' ? undefined : document,
): void {
  if (!target?.body || target.getElementById(CODE_REVIEW_ICON_SPRITE_ID)) {
    return;
  }
  const container = target.createElement('div');
  container.id = CODE_REVIEW_ICON_SPRITE_ID;
  container.setAttribute('aria-hidden', 'true');
  container.style.position = 'absolute';
  container.style.width = '0';
  container.style.height = '0';
  container.style.overflow = 'hidden';
  container.style.pointerEvents = 'none';
  container.innerHTML = `${getBuiltInSpriteSheet('complete')}${CODE_REVIEW_FILE_ICON_SPRITE}`;
  target.body.append(container);
}
