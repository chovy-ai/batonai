import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Alert, Button, PathText } from '@batonai/ui/components';
import { memo, useMemo, useState } from 'react';
import { conversationMessages } from '../i18n';
import { useNativeWebPreview } from './use-native-web-preview';

export const SideWebPreview = memo(function SideWebPreview({ url }: { readonly url: string }) {
  const t = useTranslator(conversationMessages);
  const [attempt, setAttempt] = useState(0);
  const content = useMemo(() => ({ kind: 'web' as const, value: url }), [url]);
  const { container, error } = useNativeWebPreview(content, attempt);
  const retry = usePersistCallback(() => setAttempt((current) => current + 1));
  return (
    <section aria-label={t('webPreviewRegion')} className="grid min-w-0 gap-2">
      <PathText value={url} />
      {error && (
        <Alert
          variant="destructive"
          title={t('openWebFailed')}
          action={
            <Button size="xs" variant="outline" onClick={retry}>
              {t('retry')}
            </Button>
          }
        >
          {error}
        </Alert>
      )}
      <div
        ref={container}
        aria-hidden="true"
        className="h-144 min-w-0 rounded-md bg-background ring-shadow forced-colors:border forced-colors:border-border"
      />
    </section>
  );
});
