import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ICON_SETS_DIR = path.resolve(SCRIPT_DIR, '../../packages/ui/src/icons/sets');

const SET_FILES = [
  { category: 'actions', file: 'actions.ts' },
  { category: 'appearance', file: 'appearance.ts' },
  { category: 'arrows', file: 'arrows.ts' },
  { category: 'files-git', file: 'files-git.ts' },
  { category: 'layout', file: 'layout.ts' },
  { category: 'status', file: 'status.ts' },
];

// Legacy Phosphor name → BatonAI self-owned icon mapping (for backwards compatibility)
const PHOSPHOR_TO_BATON = {
  ChatCircle: 'MessageSquare',
  MagnifyingGlass: 'Search',
  Tray: 'Inbox',
  CheckSquare: 'SquareCheck',
  Robot: 'Bot',
  BookOpen: 'BookOpen',
  BookOpenText: 'BookOpenText',
  Folder: 'Folder',
  FolderOpen: 'FolderOpen',
  FolderPlus: 'FolderPlus',
  GearSix: 'Settings',
  CaretLeft: 'ChevronLeft',
  CaretRight: 'ChevronRight',
  CaretDown: 'ChevronDown',
  CaretUp: 'ChevronUp',
  Plus: 'Plus',
  X: 'X',
  PencilSimple: 'Pencil',
  DotsThree: 'Ellipsis',
  PushPin: 'Pin',
  CheckCircle: 'CircleCheck',
  CircleNotch: 'LoaderCircle',
  Terminal: 'Terminal',
  Monitor: 'Monitor',
  Check: 'Check',
  Star: 'Star',
  Lightning: 'Lightning',
  GitBranch: 'GitBranch',
  GitDiff: 'GitDiff',
  GitFork: 'GitFork',
  GitPullRequest: 'GitPullRequest',
  FileCode: 'FileCode',
  FileText: 'FileText',
  ArrowUp: 'ArrowUp',
  ArrowUpRight: 'ArrowUpRight',
  At: 'AtSign',
  ShieldCheck: 'ShieldCheck',
  ShieldWarning: 'ShieldWarning',
  ArrowClockwise: 'RefreshCw',
  Copy: 'Copy',
  Quotes: 'Quote',
  ImageSquare: 'ImagePlus',
  Wrench: 'Wrench',
  Sparkle: 'Sparkle',
  Question: 'Question',
  DotsSixVertical: 'GripVertical',
  WarningCircle: 'CircleAlert',
  Stack: 'Layers',
  List: 'List',
  Stop: 'Square',
  Play: 'Play',
  Archive: 'Archive',
  DownloadSimple: 'Download',
  ArrowsOutSimple: 'Maximize2',
  Eye: 'Eye',
  ChatCenteredText: 'ChatCenteredText',
};

let registryCache = null;

export function getBatonIconRegistry() {
  if (registryCache) {
    return registryCache;
  }
  const registry = new Map();

  for (const { category, file } of SET_FILES) {
    const filePath = path.join(ICON_SETS_DIR, file);
    const raw = fs.readFileSync(filePath, 'utf8');
    // Transform ES module declarations in packages/ui/src/icons/sets/*.ts to plain CommonJS-like assignments
    const transformed = raw
      .replace(/^import\s+[\s\S]*?;\s*$/gm, '')
      .replace(/\bexport\s+const\s+([A-Za-z0-9_]+)\s*=/g, 'moduleExports.$1 =');

    const exportsObj = {};
    const sandbox = {
      moduleExports: exportsObj,
      createStrokeIcon(kebabName, primitives, options = {}) {
        return {
          kind: 'stroke',
          category,
          kebabName,
          primitives,
          options,
        };
      },
      createFillIcon(kebabName, paths, options = {}) {
        return {
          kind: 'fill',
          category,
          kebabName,
          paths,
          options,
        };
      },
    };
    vm.runInNewContext(transformed, sandbox, { filename: filePath });

    for (const [exportName, def] of Object.entries(exportsObj)) {
      registry.set(exportName, { exportName, ...def });
    }
  }

  registryCache = registry;
  return registry;
}

export function batonIcon(name, options = {}) {
  return {
    baton: name,
    weight: options.weight ?? 'regular',
    mirrored: options.mirrored ?? false,
    strokeWidth: options.strokeWidth,
  };
}

export function ph(defName, options = {}) {
  // Handle panel sidebar icons directly without double-mirroring
  if (defName === 'SidebarSimple') {
    return batonIcon(options.mirrored ? 'PanelRightClose' : 'PanelLeftClose', {
      weight: options.weight,
    });
  }
  if (defName === 'Sidebar') {
    return batonIcon(options.mirrored ? 'PanelRightOpen' : 'PanelLeftOpen', {
      weight: options.weight,
    });
  }
  const mapped = PHOSPHOR_TO_BATON[defName] ?? defName;
  return batonIcon(mapped, options);
}

function isClosedPath(d) {
  return /[zZ]\s*$/.test(d);
}

function isClosedPrimitive(primitive, forDuotone) {
  const [tag, attrs] = primitive;
  if (tag === 'circle' || tag === 'rect' || tag === 'polygon' || tag === 'ellipse') {
    return true;
  }
  if (tag === 'path') {
    return forDuotone ? (attrs.fillOnDuotone ?? isClosedPath(attrs.d)) : isClosedPath(attrs.d);
  }
  return false;
}

function resolvePrimitiveFill(primitive, weight, hasExplicitDuotoneFill, color) {
  if (weight === 'fill' && isClosedPrimitive(primitive, false)) {
    return { fill: color, fillOpacity: undefined };
  }
  if (weight === 'duotone' && !hasExplicitDuotoneFill && isClosedPrimitive(primitive, true)) {
    return { fill: color, fillOpacity: 0.14 };
  }
  return { fill: undefined, fillOpacity: undefined };
}

function formatAttrs(pairs) {
  return pairs
    .filter(([, value]) => value !== undefined && value !== null)
    .map(([k, v]) => ` ${k}="${v}"`)
    .join('');
}

function renderStrokePrimitive(primitive, weight, hasExplicitDuotoneFill, color) {
  const [tag, attrs] = primitive;
  const resolved = resolvePrimitiveFill(primitive, weight, hasExplicitDuotoneFill, color);

  if (tag === 'path') {
    return `<path${formatAttrs([
      ['d', attrs.d],
      ['fill', resolved.fill],
      ['fill-opacity', resolved.fillOpacity],
    ])}/>`;
  }
  if (tag === 'circle') {
    const explicitFill = attrs.fill === 'currentColor' ? color : attrs.fill;
    return `<circle${formatAttrs([
      ['cx', attrs.cx],
      ['cy', attrs.cy],
      ['r', attrs.r],
      ['fill', explicitFill ?? resolved.fill],
      ['fill-opacity', explicitFill ? undefined : resolved.fillOpacity],
    ])}/>`;
  }
  if (tag === 'rect') {
    return `<rect${formatAttrs([
      ['x', attrs.x],
      ['y', attrs.y],
      ['width', attrs.width],
      ['height', attrs.height],
      ['rx', attrs.rx],
      ['ry', attrs.ry],
      ['fill', resolved.fill],
      ['fill-opacity', resolved.fillOpacity],
    ])}/>`;
  }
  if (tag === 'line') {
    return `<line${formatAttrs([
      ['x1', attrs.x1],
      ['y1', attrs.y1],
      ['x2', attrs.x2],
      ['y2', attrs.y2],
    ])}/>`;
  }
  if (tag === 'polyline') {
    return `<polyline${formatAttrs([['points', attrs.points]])}/>`;
  }
  if (tag === 'polygon') {
    return `<polygon${formatAttrs([
      ['points', attrs.points],
      ['fill', resolved.fill],
      ['fill-opacity', resolved.fillOpacity],
    ])}/>`;
  }
  if (tag === 'ellipse') {
    return `<ellipse${formatAttrs([
      ['cx', attrs.cx],
      ['cy', attrs.cy],
      ['rx', attrs.rx],
      ['ry', attrs.ry],
      ['fill', resolved.fill],
      ['fill-opacity', resolved.fillOpacity],
    ])}/>`;
  }
  return '';
}

export function renderBatonIcon(x, y, size, color, descriptor, opacity) {
  const registry = getBatonIconRegistry();
  const iconName = descriptor.baton ?? descriptor.phosphor;
  const def = registry.get(iconName);
  if (!def) {
    throw new Error(`Unknown BatonAI icon "${iconName}". Verify packages/ui/src/icons/sets/*.ts`);
  }

  const weight = descriptor.weight ?? 'regular';
  const mirrored = descriptor.mirrored ?? def.options?.mirrored ?? false;
  const op = opacity !== undefined && opacity < 1 ? ` opacity="${opacity}"` : '';

  if (def.kind === 'fill') {
    const scale = size / 256;
    const mirror = mirrored ? ' translate(256 0) scale(-1 1)' : '';
    const mainPath = weight === 'fill' && def.paths.fill ? def.paths.fill : def.paths.regular;
    const duotoneLayer =
      weight === 'duotone' && def.paths.duotoneFill
        ? `<path d="${def.paths.duotoneFill}" fill="${color}" fill-opacity="0.2" stroke="none"/>`
        : '';
    return `<g transform="translate(${x} ${y}) scale(${scale.toFixed(5)})${mirror}" fill="${color}" stroke="none"${op}>${duotoneLayer}<path d="${mainPath}"/></g>`;
  }

  // Stroke icon (viewBox 0 0 24 24, Lucide 2.0 geometry)
  const scale = size / 24;
  const mirror = mirrored ? ' translate(24 0) scale(-1 1)' : '';
  const strokeWidth = descriptor.strokeWidth ?? (weight === 'bold' ? 2.4 : 2);
  const duotoneFillPath = weight === 'duotone' ? def.options?.duotoneFillPath : undefined;
  const duotoneLayer = duotoneFillPath
    ? `<path d="${duotoneFillPath}" fill="${color}" fill-opacity="0.14" fill-rule="evenodd" stroke="none"/>`
    : '';
  const inner = def.primitives
    .map((p) => renderStrokePrimitive(p, weight, Boolean(duotoneFillPath), color))
    .join('');

  return `<g transform="translate(${x} ${y}) scale(${scale.toFixed(5)})${mirror}" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round"${op}>${duotoneLayer}${inner}</g>`;
}

export function renderPhosphorIcon(x, y, size, color, descriptor, opacity) {
  return renderBatonIcon(x, y, size, color, descriptor, opacity);
}

export function renderBatonMark(x, y, size, color, opacity) {
  const scale = size / 24;
  const op = opacity !== undefined && opacity < 1 ? ` opacity="${opacity}"` : '';
  return `<g id="BatonMark_Icon" transform="translate(${x} ${y}) scale(${scale.toFixed(5)})"${op} fill="none"><path d="M5 19L17.4 6.6" stroke="${color}" stroke-width="2.1" stroke-linecap="round"/><path d="M4.2 13.4C7 8.2 11.6 6.2 17 6.5" stroke="${color}" stroke-width="1.5" stroke-linecap="round" opacity="0.58"/><path d="M17.5 3.6L18.2 5.9L20.5 6.6L18.2 7.3L17.5 9.6L16.8 7.3L14.5 6.6L16.8 5.9Z" fill="${color}"/></g>`;
}

export function renderAntigravityLogo(x, y, size, color, opacity = 1) {
  const scale = size / 24;
  const op = opacity < 1 ? ` opacity="${opacity}"` : '';
  return `<g id="Antigravity_Icon" transform="translate(${x} ${y}) scale(${scale.toFixed(5)})"${op} fill="none"><path d="M5.2 19.2C7.4 12.6 9.5 6.4 12 4.6C14.5 6.4 16.6 12.6 18.8 19.2C17.2 18.2 15.6 16.2 14.3 14.3C13.5 13.1 12.8 12.2 12 12.2C11.2 12.2 10.5 13.1 9.7 14.3C8.4 16.2 6.8 18.2 5.2 19.2Z" stroke="${color}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="9.2" r="1.25" fill="${color}" stroke="none"/></g>`;
}

export function renderStopRun(x, y, size, color, opacity = 1) {
  const scale = size / 24;
  const op = opacity < 1 ? ` opacity="${opacity}"` : '';
  return `<g id="StopRun_Icon" transform="translate(${x} ${y}) scale(${scale.toFixed(5)})"${op} fill="none"><circle cx="12" cy="12" r="9.5" fill="${color}" fill-opacity="0.14" stroke="${color}" stroke-width="2"/><rect x="9" y="9" width="6" height="6" rx="1" fill="${color}" stroke="none"/><path d="M21 12a9 9 0 1 1-6.219-8.56" stroke="${color}" stroke-width="2" stroke-linecap="round" transform="translate(12 12) scale(1.1) translate(-12 -12)"/></g>`;
}

export function renderSendMessage(x, y, size, actionFill, actionText) {
  const scale = size / 24;
  return `<g id="SendMessage_Icon" transform="translate(${x} ${y}) scale(${scale.toFixed(5)})" fill="none"><circle cx="12" cy="12" r="12" fill="${actionFill}" stroke="none"/><path d="M8 12l4-4 4 4M12 8v8" stroke="${actionText}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></g>`;
}
