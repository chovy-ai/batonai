import { memo, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { FileCode, FileText, Terminal } from '../../icons';
import { cn } from '../../lib/cn';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { toInnerHtml } from './html-prop';
import { MarkdownCodeBlockToolbar } from './markdown-code-block-toolbar';
import {
  isMarkdownLanguage,
  isSafeShellCommand,
  isShellLanguage,
  useHighlightedCode,
} from './syntax-highlight';

export interface MarkdownCodeBlockProps {
  readonly code: string;
  readonly language?: string;
  readonly fenceTitle?: string;
  readonly streaming?: boolean;
  readonly copyLabel?: string;
  readonly copiedLabel?: string;
  readonly wrapLabel?: string;
  readonly runLabel?: string;
  readonly previewLabel?: string;
  readonly sourceLabel?: string;
  readonly onRunShellCommand?: (command: string) => void;
  readonly renderMarkdownPreview?: (source: string) => ReactNode;
}

const COPY_FEEDBACK_MS = 1200;

function resolveLangIcon(displayLang: string) {
  if (isShellLanguage(displayLang)) {
    return Terminal;
  }
  if (isMarkdownLanguage(displayLang) || displayLang === 'text' || displayLang === 'plaintext') {
    return FileText;
  }
  return FileCode;
}

export const MarkdownCodeBlock = memo(function MarkdownCodeBlock({
  code,
  language,
  fenceTitle,
  streaming = false,
  copyLabel = 'Copy',
  copiedLabel = 'Copied',
  wrapLabel = 'Toggle wrap',
  runLabel = 'Run in terminal',
  previewLabel = 'Preview Markdown',
  sourceLabel = 'Show source',
  onRunShellCommand,
  renderMarkdownPreview,
}: MarkdownCodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const [wrapped, setWrapped] = useState(true);
  const [previewOpen, setPreviewOpen] = useState(false);
  const copyTimerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== undefined) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const displayLang = (language ?? '').trim() || 'text';
  const highlightedHtml = useHighlightedCode(previewOpen ? '' : code, displayLang);
  const highlightedProp = useMemo(
    () => (highlightedHtml ? toInnerHtml(highlightedHtml) : undefined),
    [highlightedHtml],
  );
  const showShellRun =
    Boolean(onRunShellCommand) &&
    !streaming &&
    isShellLanguage(displayLang) &&
    isSafeShellCommand(code);
  const showMarkdownToggle = Boolean(renderMarkdownPreview) && isMarkdownLanguage(displayLang);

  const handleCopy = usePersistCallback(() => {
    const clean = code.endsWith('\n') ? code.slice(0, -1) : code;
    void navigator.clipboard?.writeText(clean);
    setCopied(true);
    if (copyTimerRef.current !== undefined) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => setCopied(false), COPY_FEEDBACK_MS);
  });

  const handleToggleWrap = usePersistCallback(() => setWrapped((prev) => !prev));
  const handleTogglePreview = usePersistCallback(() => setPreviewOpen((prev) => !prev));
  const handleRun = usePersistCallback(() => onRunShellCommand?.(code.trim()));

  const LangIcon = resolveLangIcon(displayLang);

  return (
    <div
      dir="ltr"
      data-slot="markdown-code-block"
      data-language={displayLang}
      data-wrap={wrapped ? 'true' : 'false'}
      className="chat-markdown-codeblock my-[0.65rem] overflow-hidden rounded-lg border border-border/70 bg-secondary text-start leading-snug dark:border-transparent dark:bg-input/32"
    >
      <div
        data-thread-find-ignore="true"
        className="chat-markdown-codeblock-header flex items-center justify-between gap-2 pt-1.5 pr-1.5 pb-0 pl-3 select-none"
      >
        <SharedTooltipTrigger label={displayLang}>
          <span className="inline-flex min-w-0 items-center gap-1.5 font-mono text-2xs text-muted-foreground">
            <LangIcon className="size-3.5 shrink-0 opacity-80" aria-hidden />
            <span className="truncate">{fenceTitle || displayLang}</span>
          </span>
        </SharedTooltipTrigger>

        <MarkdownCodeBlockToolbar
          displayLang={displayLang}
          showMarkdownToggle={showMarkdownToggle}
          showShellRun={showShellRun}
          previewOpen={previewOpen}
          wrapped={wrapped}
          copied={copied}
          previewLabel={previewLabel}
          sourceLabel={sourceLabel}
          runLabel={runLabel}
          wrapLabel={wrapLabel}
          copyLabel={copyLabel}
          copiedLabel={copiedLabel}
          onTogglePreview={handleTogglePreview}
          onRun={handleRun}
          onToggleWrap={handleToggleWrap}
          onCopy={handleCopy}
        />
      </div>

      {previewOpen && renderMarkdownPreview ? (
        <div className="px-3.5 pt-2 pb-3 text-sm text-foreground">
          {renderMarkdownPreview(code)}
        </div>
      ) : highlightedProp ? (
        <div
          className="chat-markdown-shiki overflow-x-auto font-mono text-xs leading-relaxed"
          // Shiki generates static syntax-highlighted spans from fenced code text.
          dangerouslySetInnerHTML={highlightedProp}
        />
      ) : (
        <pre
          className={cn(
            'overflow-x-auto font-mono text-xs leading-relaxed text-foreground',
            wrapped && 'whitespace-pre-wrap break-words',
          )}
        >
          <code>{code}</code>
        </pre>
      )}
    </div>
  );
});
