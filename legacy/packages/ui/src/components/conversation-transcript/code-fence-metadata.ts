/** Optional display metadata from a Markdown code fence. Unknown keys stay inert. */
export function codeFenceMetadata(meta: unknown) {
  const text = typeof meta === 'string' ? meta : '';
  const title = /(?:^|\s)title="([^"\n]+)"/.exec(text)?.[1];
  const positiveInteger = (key: string) => {
    const value = Number(new RegExp(`(?:^|\\s)${key}=(\\d+)(?=\\s|$)`).exec(text)?.[1]);
    return Number.isSafeInteger(value) && value > 0 ? value : undefined;
  };
  return {
    title,
    startLine: positiveInteger('start'),
    highlightLine: positiveInteger('highlight'),
  };
}
