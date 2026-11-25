import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, CodeBlock, ConversationMarkdown } from '@batonai/ui/components';
import { memo, useState } from 'react';
import { conversationMessages } from '../i18n';

export const SideTextPreview = memo(function SideTextPreview({
  name,
  text,
  line,
}: {
  readonly name: string;
  readonly text: string;
  readonly line?: number;
}) {
  const t = useTranslator(conversationMessages);
  const [source, setSource] = useState(line !== undefined);
  const markdown = /\.(?:md|markdown)$/i.test(name);
  const toggle = usePersistCallback(() => setSource((value) => !value));
  return (
    <div className="grid min-w-0 gap-2">
      {markdown && (
        <div>
          <Button size="xs" variant="outline" onClick={toggle}>
            {source ? t('previewMarkdown') : t('viewSource')}
          </Button>
        </div>
      )}
      {markdown && !source ? (
        <ConversationMarkdown text={text} />
      ) : (
        <CodeBlock title={name} code={text} highlightLine={line} />
      )}
    </div>
  );
});
