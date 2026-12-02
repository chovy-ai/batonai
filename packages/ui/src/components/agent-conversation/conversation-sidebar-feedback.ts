import { toast } from 'sonner';
import { uiMessages } from '../../i18n/ui-messages';

export function formatConversationDraftPreview(
  preview:
    | { readonly text: string; readonly attachments: number; readonly references: number }
    | undefined,
): string | undefined {
  if (!preview) {
    return undefined;
  }
  return (
    preview.text ||
    [
      preview.attachments &&
        uiMessages.t('conversationDraftAttachments', { count: preview.attachments }),
      preview.references &&
        uiMessages.t('conversationDraftReferences', { count: preview.references }),
    ]
      .filter(Boolean)
      .join(' · ')
  );
}

export async function setListArchiveWithFeedback(
  scope: string,
  ids: readonly string[],
  archived: boolean,
  update: (id: string, archived: boolean) => Promise<string | undefined>,
): Promise<void> {
  const apply = async (keys: readonly string[], next: boolean) => {
    const results = await Promise.allSettled(keys.map((id) => update(id, next)));
    const failures: string[] = [];
    const changed = keys.filter((_, index) => {
      const result = results[index];
      if (result?.status === 'fulfilled' && result.value === undefined) {
        return true;
      }
      failures.push(result?.status === 'rejected' ? String(result.reason) : (result?.value ?? ''));
      return false;
    });
    if (failures.length) {
      toast.error(
        uiMessages.t(next ? 'conversationArchiveFailed' : 'conversationRestoreFailed', {
          count: failures.length,
        }),
        { description: failures[0] },
      );
    }
    return changed;
  };
  const changed = await apply(ids, archived);
  if (changed.length) {
    toast.success(
      uiMessages.t(archived ? 'conversationArchiveSuccess' : 'conversationRestoreSuccess', {
        count: changed.length,
      }),
      {
        id: scope,
        action: {
          label: uiMessages.t('conversationArchiveUndo'),
          onClick: () => void apply(changed, !archived),
        },
      },
    );
  }
}
