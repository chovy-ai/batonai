import { memo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { cn } from '../../lib/cn';
import { Banner } from '../banner/banner';
import { ConversationFileChangeRow } from './conversation-file-change-row';
import type { DiffLineStats } from './conversation-turn-format';

export interface ConversationFileChangeItem {
  readonly path: string;
  readonly stats?: DiffLineStats;
  readonly kind?: 'add' | 'delete' | 'update' | 'move';
  readonly movePath?: string;
  readonly evidence?: string;
  readonly diff?: string;
}

export interface ConversationFileChangeEntryProps {
  readonly files: readonly ConversationFileChangeItem[];
  readonly onOpenFile?: (path: string) => void;
  readonly incomplete?: boolean;
  readonly className?: string;
}

export const ConversationFileChangeEntry = memo(function ConversationFileChangeEntry({
  files,
  onOpenFile,
  incomplete,
  className,
}: ConversationFileChangeEntryProps) {
  const t = useTranslator(uiMessages);
  if (files.length === 0) {
    return null;
  }
  return (
    <div
      data-slot="conversation-file-change-entry"
      className={cn('baton-conversation grid min-w-0 gap-0.5', className)}
    >
      {incomplete && (
        <div className="ps-2.75 [&_[data-slot=banner]]:min-h-7 [&_[data-slot=banner]]:py-1 [&_p]:text-micro [&_p]:font-semibold">
          <Banner
            appearance="conversation"
            variant="warning"
            title={t('conversationChangesIncomplete')}
          />
        </div>
      )}
      {files.map((file) => (
        <ConversationFileChangeRow key={file.path} file={file} onOpenFile={onOpenFile} />
      ))}
    </div>
  );
});
