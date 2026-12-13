import { memo, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check, Code, Copy, RotateCw, Workflow } from '../../icons';
import { Button } from '../button/button';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { toInnerHtml } from './html-prop';
import { findRevealRef, MarkdownFindContext } from './markdown-find-context';
import { renderSanitizedMermaidSvg } from './mermaid-render';
import { useResolvedColorScheme } from './syntax-highlight';

export interface MarkdownMermaidBlockProps {
  readonly code: string;
  readonly streaming?: boolean;
  readonly onPreviewImage?: (src: string, alt?: string) => void;
}

const COPY_FEEDBACK_MS = 1200;

export const MarkdownMermaidBlock = memo(function MarkdownMermaidBlock({
  code,
  streaming = false,
  onPreviewImage,
}: MarkdownMermaidBlockProps) {
  const scheme = useResolvedColorScheme();
  const searching = useContext(MarkdownFindContext);
  const rawId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [showSource, setShowSource] = useState(false);
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);
  const [copied, setCopied] = useState(false);
  const blobUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (streaming || !code.trim()) {
      return;
    }
    let cancelled = false;
    setError(null);
    const renderId = `baton-mermaid-${rawId}-${retryToken}`;

    void renderSanitizedMermaidSvg(renderId, code, scheme)
      .then((clean) => {
        if (!cancelled) {
          setSvg(clean);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Diagram render failed');
          setSvg(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [code, rawId, retryToken, scheme, streaming]);

  const handleToggleView = usePersistCallback(() => setShowSource((prev) => !prev));
  const handleRetry = usePersistCallback(() => setRetryToken((prev) => prev + 1));
  const handleCopy = usePersistCallback(() => {
    void navigator.clipboard?.writeText(code);
    setCopied(true);
    window.setTimeout(() => setCopied(false), COPY_FEEDBACK_MS);
  });
  const handleOpenLightbox = usePersistCallback(() => {
    if (!svg || !onPreviewImage) {
      return;
    }
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
    }
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    blobUrlRef.current = url;
    onPreviewImage(url, 'Mermaid diagram');
  });

  const handleRevealSource = usePersistCallback(() => setShowSource(true));
  const revealRef = useMemo(() => findRevealRef(handleRevealSource), []);
  const svgHtmlProp = useMemo(() => (svg ? toInnerHtml(svg) : undefined), [svg]);
  const showingDiagram = !showSource && !error && Boolean(svgHtmlProp);

  const toolbarActions = (
    <div role="toolbar" aria-label="Mermaid diagram actions" className="flex items-center gap-0.5">
      <SharedTooltipTrigger label={showSource ? 'Show diagram' : 'Show source'}>
        <Button
          variant={showSource ? 'secondary' : 'ghost-muted'}
          size="icon-xs"
          aria-label={showSource ? 'Show diagram' : 'Show source'}
          onClick={handleToggleView}
        >
          {showSource ? <Workflow className="size-3" /> : <Code className="size-3" />}
        </Button>
      </SharedTooltipTrigger>
      <SharedTooltipTrigger label={copied ? 'Copied' : 'Copy'}>
        <Button
          variant="ghost-muted"
          size="icon-xs"
          aria-label={copied ? 'Copied' : 'Copy'}
          onClick={handleCopy}
        >
          {copied ? <Check className="size-3 text-primary" /> : <Copy className="size-3" />}
        </Button>
      </SharedTooltipTrigger>
    </div>
  );

  if (showingDiagram && svgHtmlProp) {
    return (
      <div
        data-slot="markdown-mermaid-block"
        data-language="mermaid"
        className="chat-markdown-mermaid my-[0.65rem] border border-transparent text-start"
      >
        <div
          data-thread-find-ignore="true"
          className="flex items-center justify-end gap-0.5 pt-1.5 pr-1.5 select-none"
        >
          {toolbarActions}
        </div>
        <button
          type="button"
          onClick={handleOpenLightbox}
          aria-label="Expand Mermaid diagram"
          className="flex w-full cursor-zoom-in justify-center overflow-x-auto px-2 py-2 text-center [&_svg]:max-h-96 [&_svg]:max-w-full"
          // SVG is sanitized via DOMPurify above before injection.
          dangerouslySetInnerHTML={svgHtmlProp}
        />
        {searching ? (
          <pre
            ref={revealRef}
            hidden={'until-found' as unknown as boolean}
            data-thread-find-fold="true"
            className="sr-only"
          >
            <code>{code}</code>
          </pre>
        ) : null}
      </div>
    );
  }

  return (
    <div
      data-slot="markdown-mermaid-block"
      data-language="mermaid"
      className="chat-markdown-mermaid chat-markdown-codeblock my-[0.65rem] overflow-hidden rounded-lg border border-border/70 bg-secondary text-start leading-snug dark:border-transparent dark:bg-input/32"
    >
      <div
        data-thread-find-ignore="true"
        className="chat-markdown-codeblock-header flex items-center justify-between gap-2 pt-1.5 pr-1.5 pb-0 pl-3 select-none"
      >
        <span className="inline-flex items-center gap-1.5 font-mono text-2xs text-muted-foreground">
          <Workflow className="size-3.5 shrink-0 opacity-80" aria-hidden />
          <span>mermaid</span>
        </span>
        {toolbarActions}
      </div>
      <div className="px-3 pt-1.5 pb-3">
        {error ? (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-md border border-destructive/30 bg-error-surface px-2.5 py-1.5 text-xs text-error-foreground">
            <span className="truncate">{error}</span>
            <Button variant="ghost-muted" size="xs" onClick={handleRetry}>
              <RotateCw className="size-3" aria-hidden />
              <span>Retry</span>
            </Button>
          </div>
        ) : null}
        <pre className="overflow-x-auto font-mono text-xs leading-relaxed text-foreground">
          <code>{code}</code>
        </pre>
      </div>
    </div>
  );
});
