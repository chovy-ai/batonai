import { memo, useMemo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ExternalLink, Link2 } from '../../icons';
import { Menu } from '../menu/menu';
import { MenuItem } from '../menu/menu-item';
import { MenuPopup } from '../menu/menu-popup';

export interface PullRequestListRowContextMenuProps {
  readonly point: { readonly x: number; readonly y: number } | null;
  readonly htmlUrl: string;
  readonly copyLinkLabel: string;
  readonly openExternalLabel: string;
  readonly onClose: () => void;
  readonly onCopyLink?: (url: string) => void;
  readonly onOpenExternal?: (url: string) => void;
}

export const PullRequestListRowContextMenu = memo(function PullRequestListRowContextMenu({
  point,
  htmlUrl,
  copyLinkLabel,
  openExternalLabel,
  onClose,
  onCopyLink,
  onOpenExternal,
}: PullRequestListRowContextMenuProps) {
  const handleOpenChange = usePersistCallback((open: boolean) => {
    if (!open) {
      onClose();
    }
  });
  const handleCopyLink = usePersistCallback(() => {
    onClose();
    onCopyLink?.(htmlUrl);
  });
  const handleOpenExternal = usePersistCallback(() => {
    onClose();
    onOpenExternal?.(htmlUrl);
  });

  const anchor = useMemo(
    () => (point ? { getBoundingClientRect: () => new DOMRect(point.x, point.y, 0, 0) } : null),
    [point],
  );

  if (!anchor) {
    return null;
  }

  return (
    <Menu open onOpenChange={handleOpenChange}>
      <MenuPopup anchor={anchor} side="bottom" align="start">
        {onCopyLink ? (
          <MenuItem onClick={handleCopyLink}>
            <Link2 aria-hidden className="size-3.5" />
            <span>{copyLinkLabel}</span>
          </MenuItem>
        ) : null}
        {onOpenExternal ? (
          <MenuItem onClick={handleOpenExternal}>
            <ExternalLink aria-hidden className="size-3.5" />
            <span>{openExternalLabel}</span>
          </MenuItem>
        ) : null}
      </MenuPopup>
    </Menu>
  );
});
