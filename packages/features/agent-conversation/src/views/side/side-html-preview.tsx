import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Alert, Button, CodeBlock } from '@batonai/ui/components';
import { memo, useMemo, useState } from 'react';
import { conversationMessages } from '../i18n';
import { useNativeWebPreview } from './use-native-web-preview';

interface Props {
  readonly source: string;
  readonly active: boolean;
  readonly line?: number;
}

export const SideHtmlPreview = memo(function SideHtmlPreview({ source, active, line }: Props) {
  const t = useTranslator(conversationMessages);
  const [showSource, setShowSource] = useState(line !== undefined);
  const toggle = usePersistCallback(() => setShowSource((value) => !value));
  const exceedsLimit = new Blob([source]).size > 1024 * 1024;
  const visible = active && !showSource && !exceedsLimit;
  const content = useMemo(() => ({ kind: 'html' as const, value: source }), [source]);
  const { container, error } = useNativeWebPreview(content, 0, visible);
  return (
    <div className="grid min-w-0 gap-2">
      {!exceedsLimit && (
        <div>
          <Button size="xs" variant="outline" onClick={toggle}>
            {showSource ? t('viewWebpage') : t('viewSource')}
          </Button>
        </div>
      )}
      {exceedsLimit && <Alert variant="info" title={t('htmlTooLargeSourceOnly')} />}
      {(showSource || exceedsLimit) && (
        <CodeBlock code={source} language="html" highlightLine={line} />
      )}
      {visible && (
        <>
          {error && (
            <Alert variant="destructive" title={t('openHtmlFailed')}>
              {error}
            </Alert>
          )}
          <div
            ref={container}
            aria-hidden="true"
            className="h-144 min-w-0 rounded-md bg-background ring-shadow forced-colors:border forced-colors:border-border"
          />
        </>
      )}
    </div>
  );
});
