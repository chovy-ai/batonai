import { memo } from 'react';
import { MoreHorizontal, ShieldCheck, TriangleAlert } from '../../icons';
import { Button } from '../button/button';
import { Menu } from '../menu/menu';
import { MenuItem } from '../menu/menu-item';
import { MenuPopup } from '../menu/menu-popup';
import { MenuTrigger } from '../menu/menu-trigger';
import { Spinner } from '../spinner/spinner';
import type { ApprovalCardLabels } from './approval-card';

export interface ApprovalCardActionsProps {
  readonly decisions: readonly ('once' | 'session' | 'declined')[];
  readonly isResponding: boolean;
  readonly detached: boolean;
  readonly labels: ApprovalCardLabels;
  readonly onDecline: () => void;
  readonly onAllowOnce: () => void;
  readonly onAllowSession: () => void;
}

export const ApprovalCardActions = memo(function ApprovalCardActions({
  decisions,
  isResponding,
  detached,
  labels,
  onDecline,
  onAllowOnce,
  onAllowSession,
}: ApprovalCardActionsProps) {
  if (detached) {
    return (
      <div role="alert" className="flex items-center gap-1.5 text-xs text-warning-foreground">
        <TriangleAlert className="size-3.5 shrink-0" aria-hidden />
        <span>
          {labels.detachedWarning ??
            'Session disconnected — this approval request can no longer be answered.'}
        </span>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
      {decisions.includes('declined') ? (
        <Button variant="outline" size="sm-multiline" disabled={isResponding} onClick={onDecline}>
          <span>{labels.decline}</span>
        </Button>
      ) : null}
      {decisions.includes('once') ? (
        <Button size="sm-multiline" disabled={isResponding} onClick={onAllowOnce}>
          {isResponding ? <Spinner className="size-3.5" /> : null}
          <span>{labels.allowOnce}</span>
        </Button>
      ) : null}
      {decisions.includes('session') ? (
        <Menu>
          <MenuTrigger
            render={
              <Button
                variant="outline"
                size="icon-sm"
                disabled={isResponding}
                aria-label={labels.allowSession}
              >
                <MoreHorizontal className="size-4" />
              </Button>
            }
          />
          <MenuPopup align="end" side="top">
            <MenuItem disabled={isResponding} onClick={onAllowSession}>
              <ShieldCheck className="size-3.5" />
              <span>{labels.allowSession}</span>
            </MenuItem>
          </MenuPopup>
        </Menu>
      ) : null}
    </div>
  );
});
