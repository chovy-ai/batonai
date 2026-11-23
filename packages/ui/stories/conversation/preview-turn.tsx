import { usePersistCallback } from '@batonai/ui';
import {
  Alert,
  ConversationMessage,
  ConversationMessageActions,
  ConversationNotice,
  ConversationWorkToggle,
  RunStatus,
} from '@batonai/ui/components';
import { formatDuration } from '@batonai/ui/format';
import { FileText } from '@batonai/ui/icons';
import { memo, useId, useMemo } from 'react';
import type { ConversationPart, ConversationTurn } from './preview-conversation-types';
import {
  PreviewDisclosureContext,
  type PreviewDisclosures,
  usePreviewDisclosure,
} from './preview-disclosure';
import { PreviewPart } from './preview-part';
import { PreviewWorkSection } from './preview-work-section';

type PartSection =
  | { kind: 'content'; key: string; part: ConversationPart }
  | { kind: 'work'; key: string; parts: ConversationPart[] };

function splitTurnParts(parts: readonly ConversationPart[], canGroupReplies: boolean) {
  const finalReply = canGroupReplies
    ? parts.findLast((part) => part.kind === 'reply' && part.final === true && part.markdown.trim())
    : undefined;
  const sections: PartSection[] = [];
  for (const part of parts) {
    const work =
      part.kind === 'thinking' ||
      part.kind === 'tool' ||
      (part.kind === 'reply' && finalReply !== undefined && part !== finalReply);
    const previous = sections.at(-1);
    if (!work) {
      sections.push({ kind: 'content', key: part.id, part });
    } else if (previous?.kind === 'work') {
      previous.parts.push(part);
    } else {
      sections.push({ kind: 'work', key: part.id, parts: [part] });
    }
  }
  return { sections, hasFinalReply: finalReply !== undefined };
}

function noop() {}

export const PreviewTurn = memo(function PreviewTurn({
  turn,
  disclosures,
  onDisclosureChange,
  onForkTurn,
}: {
  turn: ConversationTurn;
  disclosures: PreviewDisclosures;
  onDisclosureChange: (open: boolean) => void;
  onForkTurn?: (turnId: string) => void;
}) {
  const scope = useMemo(() => ({ turnId: turn.id, disclosures }), [turn.id, disclosures]);
  const [expanded, setExpanded] = usePreviewDisclosure('work', onDisclosureChange, scope);
  const regionId = useId();
  const pending =
    turn.status === 'running' || turn.status === 'queued' || turn.status === 'pending';
  const elapsed = turn.elapsedMs;
  const duration =
    elapsed !== undefined && Number.isFinite(elapsed) && elapsed >= 0
      ? `${pending ? '已用时' : '总用时'} ${formatDuration(elapsed)}`
      : undefined;
  const canGroupReplies = turn.status === 'completed' && duration !== undefined;
  const { sections, hasFinalReply } = useMemo(
    () => splitTurnParts(turn.parts, canGroupReplies),
    [turn.parts, canGroupReplies],
  );
  const workIds = sections.flatMap((section, index) =>
    section.kind === 'work' ? [`${regionId}-${index}`] : [],
  );
  const canCollapse = hasFinalReply && workIds.length > 0;
  const forkTurn = usePersistCallback(() => onForkTurn?.(turn.id));

  return (
    <PreviewDisclosureContext.Provider value={scope}>
      <div className="grid min-w-0 gap-4">
        {turn.notice && (
          <ConversationNotice text={turn.notice} actionLabel="查看" onAction={noop} />
        )}
        {(Boolean(turn.prompt) || Boolean(turn.attachments?.length)) && (
          <ConversationMessage
            label="用户消息"
            variant="bubble"
            footer={
              <ConversationMessageActions
                copyText={turn.prompt}
                copyLabel="复制用户消息"
                timestamp={turn.submittedAt}
                align="end"
              />
            }
          >
            {turn.prompt && (
              <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{turn.prompt}</p>
            )}
            {turn.attachments?.map((name, index) => (
              <div
                key={`${name}-${index}`}
                className="flex min-w-0 items-center gap-1.5 text-caption"
              >
                <FileText size={14} className="shrink-0" aria-hidden="true" />
                <span className="[overflow-wrap:anywhere]">{name}</span>
              </div>
            ))}
          </ConversationMessage>
        )}
        {canCollapse && duration ? (
          <ConversationWorkToggle
            label={duration}
            open={expanded}
            controls={workIds.join(' ')}
            onOpenChange={setExpanded}
          />
        ) : (
          (duration || pending) && (
            <p className="flex items-baseline gap-2 text-caption text-muted-foreground">
              {pending && (
                <span aria-live="polite">
                  <RunStatus status={turn.status} />
                </span>
              )}
              {duration}
            </p>
          )
        )}
        {sections.map((section, index) =>
          section.kind === 'work' ? (
            <div id={`${regionId}-${index}`} key={section.key} hidden={canCollapse && !expanded}>
              <PreviewWorkSection
                parts={section.parts}
                pending={pending}
                onDisclosureChange={onDisclosureChange}
              />
            </div>
          ) : (
            <PreviewPart
              key={section.key}
              part={section.part}
              pending={pending}
              timestamp={turn.completedAt}
              onFork={
                onForkTurn &&
                section.part.kind === 'reply' &&
                section.part.final &&
                turn.status === 'completed'
                  ? forkTurn
                  : undefined
              }
              onDisclosureChange={onDisclosureChange}
            />
          ),
        )}
        {turn.status === 'failed' && (
          <Alert title="运行失败" variant="destructive">
            {turn.error}
          </Alert>
        )}
        {turn.status === 'interrupted' && (
          <p className="text-caption" aria-live="polite">
            <RunStatus status="interrupted" />
          </p>
        )}
      </div>
    </PreviewDisclosureContext.Provider>
  );
});
