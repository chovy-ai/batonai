import { type MouseEvent, memo, type ReactNode, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { File, FileCode, Image as ImageIcon } from '../../icons';
import { ContextChip } from '../context-chip/context-chip';
import { ContextChipLabel } from '../context-chip/context-chip-label';
import { Link } from '../link/link';
import { Menu } from '../menu/menu';
import { MenuItem } from '../menu/menu-item';
import { MenuPopup } from '../menu/menu-popup';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import {
  isCodeFilePath,
  isImageFilePath,
  parseFileLink,
  resolveFullPath,
} from './markdown-file-link-utils';

export interface MarkdownFileLinkProps {
  readonly href: string;
  readonly cwd?: string;
  readonly disambiguate?: boolean;
  readonly children?: ReactNode;
  readonly onOpenLink?: (href: string, isFile: boolean) => void;
}

export const MarkdownFileLink = memo(function MarkdownFileLink({
  href,
  cwd,
  disambiguate = false,
  children,
  onOpenLink,
}: MarkdownFileLinkProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuCoords, setMenuCoords] = useState<{ x: number; y: number } | null>(null);
  const parsed = parseFileLink(href);
  const fullPath = resolveFullPath(parsed.path, cwd);
  const lineSuffix =
    parsed.line !== undefined
      ? parsed.column !== undefined
        ? `:${parsed.line}:${parsed.column}`
        : `:${parsed.line}`
      : '';
  const tooltipText = `${fullPath}${lineSuffix}`;

  const defaultLabel =
    disambiguate && parsed.parentName
      ? `${parsed.displayName}${lineSuffix} (${parsed.parentName})`
      : `${parsed.displayName}${lineSuffix}`;

  const labelContent =
    typeof children === 'string' && children.trim() === href.trim()
      ? defaultLabel
      : (children ?? defaultLabel);

  const handleClick = usePersistCallback((event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    onOpenLink?.(href, true);
  });

  const virtualAnchor = useMemo(
    () =>
      menuCoords
        ? {
            getBoundingClientRect: () =>
              typeof DOMRect !== 'undefined' && typeof DOMRect.fromRect === 'function'
                ? DOMRect.fromRect({ x: menuCoords.x, y: menuCoords.y, width: 0, height: 0 })
                : ({
                    x: menuCoords.x,
                    y: menuCoords.y,
                    width: 0,
                    height: 0,
                    top: menuCoords.y,
                    left: menuCoords.x,
                    right: menuCoords.x,
                    bottom: menuCoords.y,
                    toJSON: () => ({}),
                  } as DOMRect),
          }
        : undefined,
    [menuCoords],
  );

  const handleContextMenu = usePersistCallback((event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    setMenuCoords({ x: event.clientX, y: event.clientY });
    setMenuOpen(true);
  });

  const handleOpenPreview = usePersistCallback(() => {
    setMenuOpen(false);
    onOpenLink?.(href, true);
  });

  const handleCopyRelative = usePersistCallback(() => {
    setMenuOpen(false);
    void navigator.clipboard?.writeText(`${parsed.path}${lineSuffix}`);
  });

  const handleCopyFull = usePersistCallback(() => {
    setMenuOpen(false);
    void navigator.clipboard?.writeText(tooltipText);
  });

  const Icon = isImageFilePath(parsed.path)
    ? ImageIcon
    : isCodeFilePath(parsed.path)
      ? FileCode
      : File;

  return (
    <Menu open={menuOpen} onOpenChange={setMenuOpen}>
      <SharedTooltipTrigger label={tooltipText}>
        <ContextChip
          kind={isImageFilePath(parsed.path) ? 'image' : 'file'}
          className="chat-markdown-file-link align-baseline"
          render={
            <Link
              href={href}
              className="text-inherit no-underline"
              onClick={handleClick}
              onContextMenu={handleContextMenu}
              data-markdown-copy={href}
            />
          }
        >
          <Icon aria-hidden />
          <ContextChipLabel>{labelContent}</ContextChipLabel>
        </ContextChip>
      </SharedTooltipTrigger>
      <MenuPopup anchor={virtualAnchor} align="start">
        <MenuItem onClick={handleOpenPreview}>Open in preview</MenuItem>
        <MenuItem onClick={handleCopyRelative}>Copy relative path</MenuItem>
        <MenuItem onClick={handleCopyFull}>Copy full path</MenuItem>
      </MenuPopup>
    </Menu>
  );
});
