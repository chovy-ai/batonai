import { memo, type ReactNode } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Settings, Terminal } from '../../icons';
import { CodeBlock } from '../code-block/code-block';
import { Collapsible } from '../collapsible/collapsible';

export interface ConversationToolDetailsProps {
  title: string;
  detail?: string;
  monospaceTitle?: boolean;
  icon?: ReactNode;
  summary?: ReactNode;
  command?: string;
  output?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export const ConversationToolDetails = memo(function ConversationToolDetails({
  title,
  detail,
  monospaceTitle,
  icon,
  summary,
  command,
  output,
  open,
  onOpenChange,
}: ConversationToolDetailsProps) {
  const t = useTranslator(uiMessages);
  const trimmedCommand = command?.trim() ?? '';
  const firstBreak = trimmedCommand.indexOf('\n');
  const preview =
    firstBreak < 0 ? trimmedCommand : `${trimmedCommand.slice(0, firstBreak).trimEnd()}…`;

  return (
    <Collapsible
      title={preview || title}
      subtitle={detail}
      monospaceTitle={monospaceTitle ?? Boolean(preview)}
      triggerDescription={preview ? title : undefined}
      icon={icon ?? (preview ? <Terminal /> : <Settings />)}
      summary={summary}
      appearance="log-entry"
      open={open}
      onOpenChange={onOpenChange}
    >
      <div className="grid min-w-0 gap-1.5">
        {command && preview && (
          <CodeBlock code={command} title={t('conversationToolCommand')} appearance="frameless" />
        )}
        {output && (
          <CodeBlock code={output} title={t('conversationToolOutput')} appearance="frameless" />
        )}
        {!preview && !output && (
          <p className="text-muted-foreground">{t('conversationToolNoOutput')}</p>
        )}
      </div>
    </Collapsible>
  );
});
