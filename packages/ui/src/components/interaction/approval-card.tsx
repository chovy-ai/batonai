import { memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { MoreHorizontal, Shield, ShieldCheck } from '../../icons';
import { Badge } from '../badge/badge';
import { Button } from '../button/button';
import { Menu } from '../menu/menu';
import { MenuItem } from '../menu/menu-item';
import { MenuPopup } from '../menu/menu-popup';
import { MenuTrigger } from '../menu/menu-trigger';

export interface ApprovalCardLabels {
  readonly title: string;
  readonly allowOnce: string;
  readonly allowSession: string;
  readonly decline: string;
}

export interface ApprovalCardProps {
  readonly interactionId: string;
  readonly tool: string;
  readonly command?: string;
  readonly cwd?: string;
  readonly paths?: readonly string[];
  readonly reason?: string;
  readonly decisions?: readonly ('once' | 'session' | 'declined')[];
  readonly labels: ApprovalCardLabels;
  readonly onApprove: (interactionId: string, scope: 'once' | 'session') => void;
  readonly onDecline: (interactionId: string) => void;
}

const DEFAULT_DECISIONS: readonly ('once' | 'session' | 'declined')[] = [
  'once',
  'session',
  'declined',
];
const EMPTY_PATHS: readonly string[] = [];

export const ApprovalCard = memo(function ApprovalCard({
  interactionId,
  tool,
  command,
  cwd,
  paths = EMPTY_PATHS,
  reason,
  decisions = DEFAULT_DECISIONS,
  labels,
  onApprove,
  onDecline,
}: ApprovalCardProps) {
  const handleAllowOnce = usePersistCallback(() => onApprove(interactionId, 'once'));
  const handleAllowSession = usePersistCallback(() => onApprove(interactionId, 'session'));
  const handleDecline = usePersistCallback(() => onDecline(interactionId));

  return (
    <section
      data-slot="approval-card"
      className="flex flex-col gap-2.5 rounded-2xl border border-border/80 bg-card p-3.5 text-xs shadow-composer dark:bg-surface-raised dark:shadow-composer-dark"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Shield className="size-4 shrink-0 text-warning" aria-hidden />
          <span className="font-medium text-foreground">{labels.title}</span>
          <Badge variant="secondary" size="sm">
            {tool}
          </Badge>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {decisions.includes('declined') ? (
            <Button variant="outline" size="xs" onClick={handleDecline}>
              <span>{labels.decline}</span>
            </Button>
          ) : null}
          {decisions.includes('once') ? (
            <Button size="xs" onClick={handleAllowOnce}>
              <span>{labels.allowOnce}</span>
            </Button>
          ) : null}
          {decisions.includes('session') ? (
            <Menu>
              <MenuTrigger
                render={
                  <Button variant="outline" size="icon-xs" aria-label={labels.allowSession}>
                    <MoreHorizontal className="size-3.5" />
                  </Button>
                }
              />
              <MenuPopup align="end" side="top">
                <MenuItem onClick={handleAllowSession}>
                  <ShieldCheck className="size-3.5" />
                  <span>{labels.allowSession}</span>
                </MenuItem>
              </MenuPopup>
            </Menu>
          ) : null}
        </div>
      </div>

      {reason ? <p className="text-xs text-muted-foreground">{reason}</p> : null}

      {command ? (
        <pre className="overflow-x-auto rounded-lg bg-muted/60 px-2.5 py-2 font-mono text-2xs text-foreground">
          <code>{command}</code>
        </pre>
      ) : null}

      {cwd ? <div className="font-mono text-2xs text-muted-foreground">{cwd}</div> : null}

      {paths.length > 0 ? (
        <div className="flex flex-wrap gap-1">
          {paths.map((item) => (
            <Badge key={item} variant="secondary" size="sm">
              {item}
            </Badge>
          ))}
        </div>
      ) : null}
    </section>
  );
});
