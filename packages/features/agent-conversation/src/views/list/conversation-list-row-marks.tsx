import { ProjectIcon, Spinner } from '@batonai/ui/components';
import { AntigravityLogo, CircleCheck, ClaudeLogo, OpenAIBlossom } from '@batonai/ui/icons';
import type { ReactNode } from 'react';
import { conversationMessages } from '../i18n';

export function renderProjectBadge(params: {
  readonly monogram: string;
  readonly isDefault: boolean;
  readonly iconDataUrl?: string;
  readonly colorKey?: string;
}) {
  return (
    <ProjectIcon
      monogram={params.monogram}
      isDefault={params.isDefault}
      iconDataUrl={params.iconDataUrl}
      colorKey={params.colorKey}
      size="md"
    />
  );
}

export function renderProviderMark(provider: string, isRunning: boolean, hasPending: boolean) {
  const iconTone = isRunning
    ? 'flex items-center motion-safe:animate-pulse'
    : hasPending
      ? 'flex items-center'
      : 'flex items-center opacity-75';

  return (
    <span className="flex items-center gap-1.5">
      {hasPending && (
        <span
          role="img"
          aria-label={conversationMessages.t('waitingForConfirmation')}
          className="size-1.5 rounded-full bg-warning-foreground"
        />
      )}
      <span aria-hidden="true" className={iconTone}>
        {provider === 'codex' ? (
          <OpenAIBlossom size={16} />
        ) : provider === 'antigravity' ? (
          <AntigravityLogo size={16} />
        ) : (
          <ClaudeLogo size={16} />
        )}
      </span>
    </span>
  );
}

export function renderRowStatusBadge(params: {
  readonly isRunning: boolean;
  readonly hasPending: boolean;
  readonly unread: boolean;
  readonly elapsed?: string;
}): ReactNode {
  if (params.hasPending) {
    return (
      <span className="inline-flex items-center gap-1 font-sans text-micro font-medium text-warning-foreground">
        <span className="size-1.5 rounded-full bg-warning-foreground" aria-hidden="true" />
        <span>{conversationMessages.t('statusPending')}</span>
      </span>
    );
  }
  if (params.isRunning) {
    return (
      <span className="inline-flex items-center gap-1 font-sans text-micro font-medium text-accent">
        <Spinner size="sm" />
        <span>{conversationMessages.t('statusRunning')}</span>
        {params.elapsed && params.elapsed !== 'now' && (
          <span className="font-mono tabular-nums">{params.elapsed}</span>
        )}
      </span>
    );
  }
  if (params.unread) {
    return (
      <span className="inline-flex items-center gap-1 font-sans text-micro font-medium text-success-foreground">
        <CircleCheck className="size-3 shrink-0" aria-hidden="true" />
        <span>{conversationMessages.t('statusCompleted')}</span>
      </span>
    );
  }
  return undefined;
}
