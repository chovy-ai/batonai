export async function renderSanitizedMermaidSvg(
  renderId: string,
  code: string,
  scheme: 'light' | 'dark',
): Promise<string> {
  const [mermaidMod, purifyMod] = await Promise.all([import('mermaid'), import('dompurify')]);
  const mermaid = mermaidMod.default;
  const DOMPurify = purifyMod.default;

  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    suppressErrorRendering: true,
    htmlLabels: false,
    flowchart: { htmlLabels: false },
    theme: scheme === 'dark' ? 'dark' : 'neutral',
  });

  try {
    const result = await mermaid.render(renderId, code);
    return DOMPurify.sanitize(result.svg, {
      USE_PROFILES: { svg: true, svgFilters: true, html: true },
      ADD_TAGS: ['foreignObject'],
    });
  } finally {
    if (typeof document !== 'undefined') {
      document.getElementById(`d${renderId}`)?.remove();
    }
  }
}
