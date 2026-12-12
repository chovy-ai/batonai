const graphemeSegmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

export function snapToGraphemeStart(text: string, index: number): number {
  if (index <= 0 || index >= text.length) {
    return index;
  }
  const segments = graphemeSegmenter.segment(text);
  let boundary = segments.containing(index)?.index ?? index;
  while (boundary > 0 && /^\p{M}/u.test(text.slice(boundary, boundary + 2))) {
    boundary = segments.containing(boundary - 1)?.index ?? 0;
  }
  return boundary;
}
