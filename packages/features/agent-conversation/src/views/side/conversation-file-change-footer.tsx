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
          : 'flex flex-wrap items-center justify-between gap-1.5 ring-shadow-divider-top pt-2'
      }
    >
      {hasEditorAction && (
        <span className="inline-flex [&>button]:px-0 [&>button]:text-stream-action [&>button]:font-medium [&>button]:text-accent-subtle">
          <Button size="inline" variant="ghost" onClick={onOpenInEditor}>
            <span className={`stream-action-baseline ${embedded ? 'relative -top-px' : ''}`}>
              {t('openInEditor')}
            </span>
          </Button>
        </span>
      )}
      {hasPatch && (
        <span className="ms-auto inline-flex [&>button]:px-0 [&>button]:text-stream-action [&>button]:font-normal [&>button]:text-muted-foreground">
          <Button size="inline" variant="ghost" onClick={onCopyPatch}>
            <span className={`stream-action-baseline ${embedded ? 'relative -top-px' : ''}`}>
              {copied ? t('copied') : t('copyPatch')}
            </span>
          </Button>
        </span>
      )}
    </div>
  );
}
