import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Alert, Button, Spinner } from '@batonai/ui/components';
import { memo, useEffect, useMemo, useState } from 'react';
import { conversationMessages } from '../i18n';
import { useNativeWebPreview } from './use-native-web-preview';

interface Props {
  readonly blob: Blob;
  readonly name: string;
  readonly active: boolean;
}

export const SidePdfPreview = memo(function SidePdfPreview({ blob, name, active }: Props) {
  const t = useTranslator(conversationMessages);
  const [loaded, setLoaded] = useState<{ blob: Blob; attempt: number; value?: ArrayBuffer }>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!active) {
      return;
    }
    let disposed = false;
    void blob.arrayBuffer().then(
      (value) => {
        if (!disposed) {
          setLoaded({ blob, attempt, value });
        }
      },
      () => {
        if (!disposed) {
          setLoaded({ blob, attempt });
        }
      },
    );
    return () => {
      disposed = true;
    };
  }, [blob, attempt, active]);
  const ready = loaded?.blob === blob && loaded.attempt === attempt ? loaded : undefined;
  const bytes = ready?.value;
  const content = useMemo(
    () => (bytes ? { kind: 'pdf' as const, name, value: bytes } : undefined),
    [name, bytes],
  );
  const { container, error } = useNativeWebPreview(content, attempt, active);
  const retry = usePersistCallback(() => setAttempt((value) => value + 1));
  return (
    <section className="grid min-w-0 gap-2" aria-label={t('pdfPreviewRegion')}>
      {!ready && <Spinner size="sm" aria-label={t('loadingPdf')} />}
      {(error || (ready && !ready.value)) && (
        <Alert
          title={t('previewPdfFailed')}
          variant="destructive"
          action={
            <Button size="xs" variant="outline" onClick={retry}>
              {t('retry')}
            </Button>
          }
        />
      )}
      <div
        ref={container}
        aria-hidden="true"
        className="h-144 min-w-0 rounded-md bg-background ring-shadow forced-colors:border forced-colors:border-border"
      />
    </section>
  );
});
