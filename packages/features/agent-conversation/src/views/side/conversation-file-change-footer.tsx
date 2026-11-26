import { useTranslator } from '@batonai/ui';
import { Button } from '@batonai/ui/components';
import { conversationMessages } from '../i18n';

interface FileChangeFooterProps {
  readonly hasEditorAction: boolean;
  readonly hasPatch: boolean;
  readonly copied: boolean;
  readonly embedded?: boolean;
  readonly onOpenInEditor: () => void;
  readonly onCopyPatch: () => void;
}

export function FileChangeFooter({
  hasEditorAction,
  hasPatch,
  copied,
  embedded = false,
  onOpenInEditor,
  onCopyPatch,
}: FileChangeFooterProps) {
  const t = useTranslator(conversationMessages);
  if (!hasEditorAction && !hasPatch) {
    return null;
  }
  return (
    <div
      className={
        embedded
          ? 'flex flex-wrap items-center justify-between gap-1.5'
          : 'flex flex-wrap items-center justify-between gap-1.5 border-t border-divider pt-2'
      }
    >
      {hasEditorAction && (
        <span className="inline-flex [&>button]:px-0 [&>button]:text-micro [&>button]:font-medium [&>button]:text-accent-subtle">
          <Button size="inline" variant="ghost" onClick={onOpenInEditor}>
            <span>{t('openInEditor')}</span>
          </Button>
        </span>
      )}
      {hasPatch && (
        <span className="ms-auto inline-flex [&>button]:px-0 [&>button]:text-micro [&>button]:font-normal [&>button]:text-muted-foreground">
          <Button size="inline" variant="ghost" onClick={onCopyPatch}>
            <span>{copied ? t('copied') : t('copyPatch')}</span>
          </Button>
        </span>
      )}
    </div>
  );
}
