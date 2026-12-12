import { memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check, Shield, ShieldCheck, X } from '../../icons';
import { Badge } from '../badge/badge';
import { Button } from '../button/button';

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

export const ApprovalCard = memo(function ApprovalCard({
  interactionId,
  tool,
  command,
  cwd,
  paths = [],
  reason,
  decisions = ['once', 'session', 'declined'],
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
      className="flex flex-col gap-2.5 rounded-xl border border-warning/40 bg-card p-3.5 text-xs shadow-xs"
    >
      <div className="flex items-center gap-2">
        <Shield className="size-4 shrink-0 text-warning" aria-hidden />
        <span className="font-medium text-foreground">{labels.title}</span>
        <Badge variant="outline" size="sm">
          {tool}
        </Badge>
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

      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
        {decisions.includes('once') ? (
          <Button size="xs" onClick={handleAllowOnce}>
            <Check className="size-3.5" aria-hidden />
            <span>{labels.allowOnce}</span>
          </Button>
        ) : null}
        {decisions.includes('session') ? (
          <Button variant="secondary" size="xs" onClick={handleAllowSession}>
            <ShieldCheck className="size-3.5" aria-hidden />
            <span>{labels.allowSession}</span>
          </Button>
        ) : null}
        {decisions.includes('declined') ? (
          <Button variant="outline" size="xs" onClick={handleDecline}>
            <X className="size-3.5" aria-hidden />
            <span>{labels.decline}</span>
          </Button>
        ) : null}
      </div>
    </section>
  );
});
