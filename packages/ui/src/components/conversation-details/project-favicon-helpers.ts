const MONOGRAM_TONE_CLASSES = [
  'bg-primary/15 text-primary',
  'bg-info/15 text-info-foreground',
  'bg-success/15 text-success-foreground',
  'bg-warning/15 text-warning-foreground',
  'bg-error/15 text-error-foreground',
  'bg-accent text-accent-foreground',
] as const;

const GRAPHEME_SEGMENTER =
  typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    : undefined;

function splitGraphemes(text: string): string[] {
  if (GRAPHEME_SEGMENTER) {
    return Array.from(GRAPHEME_SEGMENTER.segment(text), (part) => part.segment);
  }
  return Array.from(text);
}

export function deriveProjectMonogram(projectName: string): string {
  const normalized = projectName.normalize('NFKC').trim();
  if (!normalized) {
    return '';
  }
  const words = normalized
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[\s._\-/\\]+/)
    .filter(Boolean);
  if (words.length >= 2) {
    const first = splitGraphemes(words[0] ?? '')[0] ?? '';
    const second = splitGraphemes(words[1] ?? '')[0] ?? '';
    return `${first}${second}`.toUpperCase();
  }
  const glyphs = splitGraphemes(words[0] ?? normalized);
  return glyphs.slice(0, 2).join('').toUpperCase();
}

export function deriveProjectMonogramToneClass(projectName: string): string {
  const seed = projectName.normalize('NFKC').trim().toLocaleLowerCase('en-US') || 'project';
  let hash = 0;
  for (const glyph of seed) {
    hash = (hash * 31 + (glyph.codePointAt(0) ?? 0)) % MONOGRAM_TONE_CLASSES.length;
  }
  return MONOGRAM_TONE_CLASSES[hash] ?? MONOGRAM_TONE_CLASSES[0];
}
