import { type ComponentProps, memo, useEffect, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check, Copy } from '../../icons';
import { Button } from '../button/button';
import { Menu } from '../menu/menu';
import { MenuItem } from '../menu/menu-item';
import { MenuPopup } from '../menu/menu-popup';
import { MenuTrigger } from '../menu/menu-trigger';
import { ScrollArea } from '../scroll-area/scroll-area';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { copyTableFormat } from './table-export';

export type MarkdownTableProps = ComponentProps<'table'>;

const COPY_FEEDBACK_MS = 1200;

export const MarkdownTable = memo(function MarkdownTable({
  children,
  ...props
}: MarkdownTableProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<number | undefined>(undefined);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    return () => {
      if (timerRef.current !== undefined) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const canCopyPng =
    typeof ClipboardItem !== 'undefined' && typeof navigator?.clipboard?.write === 'function';

  const runCopy = usePersistCallback((format: 'markdown' | 'csv' | 'html' | 'chat' | 'png') => {
    const table = containerRef.current?.querySelector('table');
    if (!table) {
      return;
    }
    void copyTableFormat(table, format)
      .then((ok) => {
        if (!ok) {
          return;
        }
        setCopied(true);
        if (timerRef.current !== undefined) {
          window.clearTimeout(timerRef.current);
        }
        timerRef.current = window.setTimeout(() => setCopied(false), COPY_FEEDBACK_MS);
      })
      .catch(() => undefined);
  });

  const handleCopyMarkdown = usePersistCallback(() => runCopy('markdown'));
  const handleCopyCsv = usePersistCallback(() => runCopy('csv'));
  const handleCopyHtml = usePersistCallback(() => runCopy('html'));
  const handleCopyChat = usePersistCallback(() => runCopy('chat'));
  const handleCopyPng = usePersistCallback(() => runCopy('png'));

  const copyLabel = copied ? 'Copied' : 'Copy table';

  return (
    <div ref={containerRef} data-slot="markdown-table" className="chat-markdown-table-container">
      <ScrollArea radius="none" chainVerticalScroll scrollFade className="w-full max-w-full">
        <table {...props}>{children}</table>
      </ScrollArea>
      <div className="mt-0.5 -mx-1 flex items-center justify-end select-none">
        <Menu>
          <SharedTooltipTrigger label={copyLabel}>
            <MenuTrigger
              render={
                <Button type="button" variant="ghost-muted" size="icon-xs" aria-label={copyLabel} />
              }
            >
              {copied ? <Check className="size-3 text-primary" /> : <Copy className="size-3" />}
            </MenuTrigger>
          </SharedTooltipTrigger>
          <MenuPopup align="end">
            <MenuItem onClick={handleCopyMarkdown}>Copy as Markdown</MenuItem>
            <MenuItem onClick={handleCopyCsv}>Copy as CSV</MenuItem>
            <MenuItem onClick={handleCopyHtml}>Copy as HTML</MenuItem>
            <MenuItem onClick={handleCopyChat}>Copy for chat apps</MenuItem>
            {canCopyPng ? <MenuItem onClick={handleCopyPng}>Copy as PNG</MenuItem> : null}
          </MenuPopup>
        </Menu>
      </div>
    </div>
  );
});
