import { memo, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { ArrowUpRight, ChevronDown } from '../../icons';
import { Button } from '../button/button';
import { DiffViewer } from '../diff-viewer/diff-viewer';

export const ConversationFileDiff = memo(function ConversationFileDiff({
  patch,
  onOpen,
}: {
  readonly patch: string;
  readonly onOpen?: () => void;
}) {
  const t = useTranslator(uiMessages);
  const [expanded, setExpanded] = useState(false);
  const lines = useMemo(() => patch.trimEnd().split('\n'), [patch]);
  const hunkStart = lines.findIndex((line) => line.startsWith('@@'));
  const previewEnd = Math.max(0, hunkStart) + 8;
  const remaining = Math.max(0, lines.length - previewEnd);
  const expand = usePersistCallback(() => setExpanded(true));
  return (
    <DiffViewer
      patch={expanded ? patch : lines.slice(Math.max(0, hunkStart), previewEnd).join('\n')}
      density="inline"
      headerMeta={t('conversationDiffHunks', {
        count: lines.filter((line) => line.startsWith('@@')).length,
      })}
      footer={
        <div className="flex w-full items-center justify-between gap-2 [&_button]:text-micro [&>button]:text-muted-foreground">
          {!expanded && remaining > 0 && (
            <Button variant="link" size="inline" onClick={expand}>
              {t('conversationRemainingLines', { count: remaining })}
              <ChevronDown size={11} />
            </Button>
          )}
          {onOpen && (
            <span className="ms-auto">
              <Button variant="link" size="inline" onClick={onOpen}>
                {t('conversationOpenChanges')}
                <ArrowUpRight size={11} />
              </Button>
            </span>
          )}
        </div>
      }
    />
  );
});
