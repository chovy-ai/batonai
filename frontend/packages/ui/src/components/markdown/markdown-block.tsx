import { type MouseEvent, memo, useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { createMarkdownComponents } from './markdown-block-components';
import {
  handleFragmentClick,
  REHYPE_PLUGINS_RAW,
  REHYPE_PLUGINS_SAFE,
  REMARK_PLUGINS,
} from './markdown-block-helpers';
import { replaceGithubEmojiShortcodes } from './markdown-pr-extensions';

export interface MarkdownBlockProps {
  readonly text: string;
  readonly streaming?: boolean;
  readonly allowRawHtml?: boolean;
  readonly headingLevelOffset?: number;
  readonly cwd?: string;
  readonly duplicateBasenames?: ReadonlySet<string>;
  readonly copyLabel?: string;
  readonly copiedLabel?: string;
  readonly wrapLabel?: string;
  readonly onOpenLink?: (href: string, isFile: boolean) => void;
  readonly onPreviewImage?: (src: string, alt?: string) => void;
  readonly onRunShellCommand?: (command: string) => void;
  readonly onToggleTask?: (taskIndex: number, checked: boolean) => void;
  readonly enableGithubEmoji?: boolean;
  readonly resolveWorkspaceImage?: (src: string) => Promise<string | undefined>;
}

export const MarkdownBlock = memo(function MarkdownBlockView(props: MarkdownBlockProps) {
  const {
    text,
    streaming = false,
    allowRawHtml = true,
    headingLevelOffset = 0,
    cwd,
    duplicateBasenames,
    copyLabel,
    copiedLabel,
    wrapLabel,
    onOpenLink,
    onPreviewImage,
    onRunShellCommand,
    onToggleTask,
    enableGithubEmoji = false,
    resolveWorkspaceImage,
  } = props;

  const renderMarkdownPreview = useMemo(
    () => (source: string) => (
      <MarkdownBlock
        text={source}
        allowRawHtml={false}
        cwd={cwd}
        copyLabel={copyLabel}
        copiedLabel={copiedLabel}
        wrapLabel={wrapLabel}
        onOpenLink={onOpenLink}
        onPreviewImage={onPreviewImage}
      />
    ),
    [copiedLabel, copyLabel, cwd, onOpenLink, onPreviewImage, wrapLabel],
  );

  const handleHashLink = usePersistCallback((event: MouseEvent<HTMLAnchorElement>) => {
    const href = event.currentTarget.getAttribute('href') ?? '';
    if (href.startsWith('#')) {
      handleFragmentClick(event, href);
    }
  });

  const renderedText = useMemo(
    () => (enableGithubEmoji ? replaceGithubEmojiShortcodes(text) : text),
    [enableGithubEmoji, text],
  );

  const components = useMemo(
    () =>
      createMarkdownComponents({
        streaming,
        headingLevelOffset,
        cwd,
        duplicateBasenames,
        copyLabel,
        copiedLabel,
        wrapLabel,
        onOpenLink,
        onPreviewImage,
        onRunShellCommand,
        onToggleTask,
        resolveWorkspaceImage,
        renderMarkdownPreview,
        handleHashLink,
      }),
    [
      copiedLabel,
      copyLabel,
      cwd,
      duplicateBasenames,
      headingLevelOffset,
      onOpenLink,
      onPreviewImage,
      onRunShellCommand,
      onToggleTask,
      renderMarkdownPreview,
      resolveWorkspaceImage,
      streaming,
      wrapLabel,
    ],
  );

  return (
    <ReactMarkdown
      remarkPlugins={REMARK_PLUGINS}
      rehypePlugins={allowRawHtml ? REHYPE_PLUGINS_RAW : REHYPE_PLUGINS_SAFE}
      components={components}
    >
      {renderedText}
    </ReactMarkdown>
  );
});
