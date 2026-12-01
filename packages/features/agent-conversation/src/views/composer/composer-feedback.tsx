import { useTranslator } from '@batonai/ui';
import { Button, Kbd } from '@batonai/ui/components';
import { conversationMessages } from '../i18n';

const steerKeys = ['Mod', 'Enter'] as const;

interface ComposerFeedbackProps {
  readonly error?: { readonly message: string };
  readonly uncertain?: boolean;
  readonly modelError: boolean;
  readonly retryModels: () => void;
  readonly showSteer: boolean;
  readonly onSteer: () => void;
}

export function ComposerFeedback({
  error,
  uncertain,
  modelError,
  retryModels,
  showSteer,
  onSteer,
}: ComposerFeedbackProps) {
  const t = useTranslator(conversationMessages);
  if (!error && !modelError && !showSteer) {
    return null;
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      {error && (
        <p role="alert" className="text-caption text-destructive">
          {uncertain ? t('uncertainCreatePrefix', { message: error.message }) : error.message}
        </p>
      )}
      {modelError && (
        <Button size="xs" variant="ghost" onClick={retryModels}>
          {t('retryLoadModels')}
        </Button>
      )}
      {showSteer && (
        <Button
          size="xs"
          variant="ghost"
          aria-keyshortcuts="Meta+Enter Control+Enter"
          onClick={onSteer}
        >
          {t('steerCurrentTurn')}
          <Kbd keys={steerKeys} size="hint" />
        </Button>
      )}
    </div>
  );
}
