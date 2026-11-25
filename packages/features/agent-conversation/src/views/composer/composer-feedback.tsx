import { Button } from '@batonai/ui/components';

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
  if (!error && !modelError && !showSteer) {
    return null;
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      {error && (
        <p role="alert" className="text-caption text-destructive">
          {uncertain ? `创建状态待确认 · ${error.message}` : error.message}
        </p>
      )}
      {modelError && (
        <Button size="xs" variant="ghost" onClick={retryModels}>
          重试加载模型
        </Button>
      )}
      {showSteer && (
        <Button size="xs" variant="ghost" onClick={onSteer}>
          引导当前回合
        </Button>
      )}
    </div>
  );
}
