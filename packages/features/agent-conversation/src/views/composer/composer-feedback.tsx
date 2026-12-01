import { useTranslator } from '@batonai/ui';
import { Button } from '@batonai/ui/components';
import { conversationMessages } from '../i18n';

interface ComposerFeedbackProps {
  readonly error?: { readonly message: string };
  readonly uncertain?: boolean;
  readonly modelError: boolean;
  readonly retryModels: () => void;
}

export function ComposerFeedback({
  error,
  uncertain,
  modelError,
  retryModels,
}: ComposerFeedbackProps) {
  const t = useTranslator(conversationMessages);
  if (!error && !modelError) {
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
    </div>
  );
}
