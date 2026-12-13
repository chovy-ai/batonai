import { cn } from '@batonai/ui';
import { Button, Image, MarkdownCodeBlock, MarkdownContent, Spinner } from '@batonai/ui/components';
import { memo, type ReactNode } from 'react';
import type { LoadedFilePreview } from './use-workspace-file-preview';
import type { WorkspaceFileWebContent } from './workspace-file-preview-pane';

const EXTENSION_LANGUAGES: Readonly<Record<string, string>> = {
  ts: 'typescript',
  mts: 'typescript',
  cts: 'typescript',
  tsx: 'tsx',
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  jsx: 'jsx',
  json: 'json',
  jsonc: 'json',
  css: 'css',
  scss: 'scss',
  less: 'less',
  html: 'html',
  htm: 'html',
  md: 'markdown',
  mdx: 'markdown',
  markdown: 'markdown',
  py: 'python',
  rs: 'rust',
  go: 'go',
  sh: 'bash',
  bash: 'bash',
  zsh: 'bash',
  yml: 'yaml',
  yaml: 'yaml',
  toml: 'toml',
  sql: 'sql',
  xml: 'xml',
  svg: 'xml',
  java: 'java',
  kt: 'kotlin',
  swift: 'swift',
  c: 'c',
  h: 'c',
  cpp: 'cpp',
  cc: 'cpp',
  cxx: 'cpp',
  hpp: 'cpp',
  rb: 'ruby',
  php: 'php',
  graphql: 'graphql',
  gql: 'graphql',
  proto: 'proto',
  diff: 'diff',
  patch: 'diff',
};

function resolveLanguageFromPath(filePath: string): string {
  const base = (filePath.split('/').pop() ?? filePath).toLowerCase();
  if (base === 'dockerfile') {
    return 'dockerfile';
  }
  if (base === 'makefile') {
    return 'makefile';
  }
  const dot = base.lastIndexOf('.');
  if (dot < 0) {
    return 'text';
  }
  return EXTENSION_LANGUAGES[base.slice(dot + 1)] ?? 'text';
}

export interface WorkspaceFilePreviewBodyProps {
  readonly filePath: string;
  readonly content?: LoadedFilePreview;
  readonly lines?: readonly string[];
  readonly loading: boolean;
  readonly error?: string;
  readonly isMarkdown: boolean;
  readonly markdownSource: boolean;
  readonly wordWrap: boolean;
  readonly loadingLabel: string;
  readonly lightboxLabel: string;
  readonly onOpenLightbox: () => void;
  readonly renderWebPreview?: (content: WorkspaceFileWebContent) => ReactNode;
}

export const WorkspaceFilePreviewBody = memo(function WorkspaceFilePreviewBody({
  filePath,
  content,
  loading,
  error,
  isMarkdown,
  markdownSource,
  wordWrap,
  loadingLabel,
  lightboxLabel,
  onOpenLightbox,
  renderWebPreview,
}: WorkspaceFilePreviewBodyProps) {
  if (loading) {
    return (
      <div
        role="status"
        aria-label={loadingLabel}
        className="flex flex-1 items-center justify-center gap-2 text-xs text-muted-foreground"
      >
        <Spinner className="size-4" />
        <span>{loadingLabel}</span>
      </div>
    );
  }
  if (error) {
    return (
      <div
        role="alert"
        className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 px-6 text-center text-xs leading-relaxed"
      >
        <p className="text-destructive">{error}</p>
        <p className="font-mono text-2xs text-muted-foreground break-all">{filePath}</p>
      </div>
    );
  }
  if (content?.kind === 'text') {
    if (isMarkdown && !markdownSource) {
      return (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-4xl px-6 py-5">
            <MarkdownContent text={content.text} />
          </div>
        </div>
      );
    }
    return (
      <div
        className={cn(
          'chat-markdown min-h-0 flex-1 overflow-auto bg-code p-2',
          wordWrap && 'whitespace-pre-wrap break-words',
        )}
      >
        <MarkdownCodeBlock
          code={content.text}
          language={resolveLanguageFromPath(filePath)}
          fenceTitle={filePath.split('/').pop() || filePath}
        />
      </div>
    );
  }
  if (content?.kind === 'image') {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-background p-6">
        <Button
          variant="ghost"
          aria-label={lightboxLabel}
          onClick={onOpenLightbox}
          className="h-auto shrink-0 cursor-zoom-in p-0 [:hover,[data-pressed]]:bg-transparent"
        >
          <Image
            src={content.url}
            alt={filePath}
            className="max-h-96 max-w-full rounded-sm object-contain"
          />
        </Button>
      </div>
    );
  }
  if (content && (content.kind === 'html' || content.kind === 'pdf') && renderWebPreview) {
    return <div className="flex min-h-0 flex-1 flex-col">{renderWebPreview(content)}</div>;
  }
  return null;
});
