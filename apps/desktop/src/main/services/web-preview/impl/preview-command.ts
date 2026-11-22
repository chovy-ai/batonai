import {
  type PreviewArea,
  type PreviewContent,
  type WebPreviewCommand,
  webPreviewAddress,
} from '@batonai/infra/host-web-preview';

function isPreviewArea(value: unknown): value is PreviewArea {
  return (
    typeof value === 'object' &&
    value !== null &&
    'x' in value &&
    Number.isSafeInteger(value.x) &&
    'y' in value &&
    Number.isSafeInteger(value.y) &&
    'width' in value &&
    typeof value.width === 'number' &&
    Number.isSafeInteger(value.width) &&
    value.width > 0 &&
    'height' in value &&
    typeof value.height === 'number' &&
    Number.isSafeInteger(value.height) &&
    value.height > 0
  );
}

export function parsePreviewCommand(value: unknown): WebPreviewCommand {
  if (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    typeof value.id === 'string' &&
    /^[\w-]{1,100}$/.test(value.id) &&
    'action' in value
  ) {
    const { id, action } = value;
    if (action === 'hide' || action === 'close') {
      return { id, action };
    }
    if ('area' in value && isPreviewArea(value.area)) {
      if (action === 'layout') {
        return { id, action, area: value.area };
      }
      if (action === 'show' && 'content' in value) {
        const content = parseContent(value.content);
        if (content) {
          return { id, action, content, area: value.area };
        }
      }
    }
  }
  throw new Error('Invalid web preview command');
}

function parseContent(input: unknown): PreviewContent | undefined {
  if (typeof input !== 'object' || !input || !('kind' in input) || !('value' in input)) {
    return undefined;
  }
  if (input.kind === 'pdf') {
    return parsePDF(input);
  }
  if (typeof input.value !== 'string') {
    return undefined;
  }
  if (input.kind === 'web' && input.value.length <= 4096) {
    const url = webPreviewAddress(input.value);
    return url ? { kind: 'web', value: url.href } : undefined;
  }
  if (input.kind === 'html' && Buffer.byteLength(input.value) <= 1024 * 1024) {
    return { kind: 'html', value: input.value };
  }
  return undefined;
}

function parsePDF(input: object & { value: unknown }): PreviewContent | undefined {
  const { value } = input;
  if (
    value instanceof ArrayBuffer &&
    value.byteLength >= 5 &&
    value.byteLength <= 25 * 1024 * 1024 &&
    Buffer.from(value, 0, 5).toString('ascii') === '%PDF-' &&
    'name' in input &&
    typeof input.name === 'string'
  ) {
    const name = input.name.replace(/[^\p{L}\p{N}._ ()-]/gu, '_').slice(-100);
    return { kind: 'pdf', value, name: name.toLowerCase().endsWith('.pdf') ? name : `${name}.pdf` };
  }
  return undefined;
}
