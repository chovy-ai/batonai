import { memo } from 'react';
import { ArrowUp, SendMessage, Square } from '../../icons';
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

export const ComposerActionButton = memo(function ComposerActionButton({
  action,
  descriptionId,
  primary = false,
  iconOnly = false,
  shortcut = false,
}: {
  action: ComposerAction;
  descriptionId: string;
  primary?: boolean;
  iconOnly?: boolean;
  shortcut?: boolean;
}) {
  const ready = action.status === 'ready';
  const pending = action.status === 'pending';
  const stopping = action.intent === 'stop';
  const sendIcon = iconOnly ? (
    <SendMessage aria-hidden="true" className="[&>circle]:fill-transparent" />
  ) : (
    <ArrowUp aria-hidden="true" />
  );

  const button = (
    <Button
      size={iconOnly ? 'icon-sm' : 'sm'}
      variant={primary ? 'default' : 'outline'}
      disabled={!ready}
      aria-label={iconOnly ? action.label : undefined}
      aria-busy={pending || undefined}
      aria-describedby={!ready && action.disabledReason ? descriptionId : undefined}
      aria-keyshortcuts={shortcut && ready ? 'Meta+Enter Control+Enter' : undefined}
      onClick={action.onActivate}
    >
      {pending ? (
        <Spinner size="sm" />
      ) : stopping ? (
        <span className="inline-flex">
          <Square aria-hidden="true" fill="currentColor" />
        </span>
      ) : (
        primary && sendIcon
      )}
      {!iconOnly && action.label}
    </Button>
  );
  return iconOnly ? (
    <TooltipProvider>
      <Tooltip
        content={
          <span className="inline-flex items-center gap-2">
            {action.label}
            {shortcut && <Kbd keys={composerSubmitKeys} />}
          </span>
        }
      >
        <span className="inline-flex [&>button]:rounded-full [&>button:disabled]:bg-primary [&>button:disabled]:text-primary-foreground [&>button>svg]:size-full [&>button>svg[data-slot=spinner]]:size-4">
          {button}
        </span>
      </Tooltip>
    </TooltipProvider>
  ) : (
    button
  );
});
