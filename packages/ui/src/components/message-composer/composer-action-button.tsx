import { memo } from 'react';
import { ArrowUp, Square } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { Kbd } from '../kbd/kbd';
import { Spinner } from '../spinner/spinner';
import { Tooltip } from '../tooltip/tooltip';
import { TooltipProvider } from '../tooltip/tooltip-provider';

export interface ComposerAction {
  label: string;
  onActivate: () => void;
  status: 'ready' | 'pending' | 'disabled';
  disabledReason?: string;
  intent?: 'send' | 'stop';
}

export const composerSubmitKeys = ['Mod', 'Enter'] as const;

function renderActionIcon(pending: boolean, stopping: boolean, primary: boolean, comment: boolean) {
  if (pending) {
    return <Spinner size="sm" />;
  }
  if (stopping) {
    return (
      <span className="inline-flex">
        <Square size={12} aria-hidden="true" fill="currentColor" className="size-3" />
      </span>
    );
  }
  return primary ? (
    <ArrowUp size={16} aria-hidden="true" className={comment ? 'size-3.5' : 'size-4'} />
  ) : null;
}

function actionButtonSize(iconOnly: boolean, pill: boolean) {
  return iconOnly ? 'icon-sm' : pill ? 'xs' : 'sm';
}

export const ComposerActionButton = memo(function ComposerActionButton({
  action,
  descriptionId,
  primary = false,
  comment = false,
  iconOnly = false,
  pill = false,
  shortcut = false,
}: {
  action: ComposerAction;
  descriptionId: string;
  primary?: boolean;
  comment?: boolean;
  iconOnly?: boolean;
  pill?: boolean;
  shortcut?: boolean;
}) {
  const ready = action.status === 'ready';
  const pending = action.status === 'pending';
  const size = actionButtonSize(iconOnly, pill);
  const variant = primary ? 'default' : pill ? 'pill' : 'outline';

  const button = (
    <Button
      size={size}
      shape={iconOnly || pill ? 'pill' : 'default'}
      variant={variant}
      disabled={!ready}
      aria-label={iconOnly ? action.label : undefined}
      aria-busy={pending || undefined}
      aria-describedby={!ready && action.disabledReason ? descriptionId : undefined}
      aria-keyshortcuts={shortcut && ready ? 'Meta+Enter Control+Enter' : undefined}
      onClick={action.onActivate}
    >
      {renderActionIcon(pending, action.intent === 'stop', primary, comment)}
      {!iconOnly && action.label}
    </Button>
  );
  if (!iconOnly) {
    if (!primary && pill) {
      return (
        <span className="inline-flex [&>button]:h-6.5 [&>button]:bg-selection [&>button]:px-3.5 [&>button]:ring-shadow forced-colors:[&>button]:border forced-colors:[&>button]:border-border">
          {button}
        </span>
      );
    }
    return button;
  }
  return (
    <TooltipProvider>
      <Tooltip
        content={
          <span className="inline-flex items-center gap-2">
            {action.label}
            {shortcut && <Kbd keys={composerSubmitKeys} />}
          </span>
        }
      >
        <span
          className={cn(
            'inline-flex',
            comment &&
              'inline-flex [&>button]:size-7 [&>button]:bg-primary [&>button:disabled]:bg-primary [&>button]:text-primary-foreground [&>button:disabled]:text-primary-foreground [&_svg]:size-3.5',
          )}
        >
          {button}
        </span>
      </Tooltip>
    </TooltipProvider>
  );
});
