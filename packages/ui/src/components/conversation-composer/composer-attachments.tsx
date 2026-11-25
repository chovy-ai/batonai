import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { ComposerAttachmentCard } from './composer-attachment-card';
import { ComposerAttachmentMediaCard } from './composer-attachment-media-card';
import { resolveAttachmentKind } from './composer-attachment-utils';
import type { ComposerAttachment } from './conversation-composer-types';

export const ComposerAttachments = memo(function ComposerAttachments({
  items,
  onRemove,
  onRestorePaste,
  readOnly,
}: {
  items: readonly ComposerAttachment[];
  onRemove?: (id: string) => void;
  onRestorePaste?: (id: string) => void;
  readOnly: boolean;
}) {
  const t = useTranslator(uiMessages);
  const remove = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    onRemove?.(event.currentTarget.value);
  });
  const restore = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    onRestorePaste?.(event.currentTarget.value);
  });
  const removeHandler = onRemove ? remove : undefined;
  const restoreHandler = onRestorePaste ? restore : undefined;

  return (
    <ul
      aria-label={t('composerAttachmentsLabel')}
      className="flex min-w-0 flex-wrap gap-2 px-0.5 pt-0.5"
    >
      {items.map((item) => {
        const kind = resolveAttachmentKind(item);
        return (
          <li key={item.id} className="min-w-0 max-w-full shrink-0">
            {kind === 'image' || kind === 'video' ? (
              <ComposerAttachmentMediaCard
                item={item}
                kind={kind}
                readOnly={readOnly}
                onRemove={removeHandler}
              />
            ) : (
              <ComposerAttachmentCard
                item={item}
                kind={kind}
                readOnly={readOnly}
                onRemove={removeHandler}
                onRestore={restoreHandler}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
});
