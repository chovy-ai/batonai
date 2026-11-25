import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  Input,
  KeyValueEditor,
  type KeyValueRow,
  Label,
  ListEditor,
} from '@batonai/ui/components';
import { Monitor, Terminal } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type ChangeEvent, type MouseEvent, useId, useMemo, useState } from 'react';
import { IAgentService, type McpServer } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { emptyServer, useAgentMcpDraft } from './use-agent-mcp-draft';

interface AgentMcpFormProps {
  agentId: string;
  originalName?: string;
  onPendingChange: (pending: boolean) => void;
}

export const AgentMcpForm = observer(function AgentMcpForm({
  agentId,
  originalName,
  onPendingChange,
}: AgentMcpFormProps) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const { name, server } = useAgentMcpDraft(agentId, originalName);
  const onChange = usePersistCallback((server: McpServer) => {
    service.setEditDraft(agentId, 'mcpServer', { originalName, name, server });
  });
  const [http, setHttp] = useState(Boolean(server.url));
  const [rows, setRows] = useState<readonly KeyValueRow[]>();
  const [invalid, setInvalid] = useState<string>();
  const [argsPending, setArgsPending] = useState(false);
  const fieldId = useId();
  const currentRows = useMemo(
    () => Object.entries(server.env).map(([key, value]) => ({ id: key, key, value })),
    [server.env],
  );
  const switchTransport = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const next = event.currentTarget.dataset.transport === 'http';
    if (next === http) {
      return;
    }
    setHttp(next);
    setRows(undefined);
    setInvalid(undefined);
    setArgsPending(false);
    onPendingChange(false);
    onChange(emptyServer);
  });
  const field = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    onChange({ ...server, [http ? 'url' : 'command']: event.currentTarget.value });
  });
  const changeArgs = usePersistCallback((args: readonly string[]) => onChange({ ...server, args }));
  const changeEnv = usePersistCallback((next: readonly KeyValueRow[]) => {
    setRows(next);
    const env = service.parseEnvironment(next);
    const error = typeof env === 'string' ? env : undefined;
    setInvalid(error);
    onPendingChange(Boolean(error) || argsPending);
    if (typeof env !== 'string') {
      onChange({ ...server, env });
    }
  });
  const changePending = usePersistCallback((pending: boolean) => {
    setArgsPending(pending);
    onPendingChange(pending || Boolean(invalid));
  });
  return (
    <div className="grid gap-4">
      <div className="grid gap-1.5">
        <h3 className="text-label font-medium">{t('mcpTransportLabel')}</h3>
        <div className="grid gap-2 sm:grid-cols-2">
          <Button
            size="lg"
            variant={http ? 'outline' : 'selected'}
            aria-pressed={!http}
            data-transport="stdio"
            onClick={switchTransport}
          >
            <Terminal />
            STDIO
          </Button>
          <Button
            size="lg"
            variant={http ? 'selected' : 'outline'}
            aria-pressed={http}
            data-transport="http"
            onClick={switchTransport}
          >
            <Monitor />
            Streamable HTTP
          </Button>
        </div>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={fieldId}>{http ? t('mcpUrlLabel') : t('mcpCommandLabel')}</Label>
        <Input
          id={fieldId}
          value={http ? server.url : server.command}
          onChange={field}
          placeholder={http ? 'https://example.com/mcp' : 'npx'}
        />
      </div>
      {!http && (
        <>
          <ListEditor
            title={t('mcpLaunchArgs')}
            description={t('argsItemDescription')}
            label={t('mcpLaunchArgs')}
            addLabel={t('addArgument')}
            items={server.args}
            onChange={changeArgs}
            onDraftDirtyChange={changePending}
          />
          <KeyValueEditor
            label={t('settingsTabEnvironment')}
            description={t('mcpEnvDescription')}
            rows={rows ?? currentRows}
            onChange={changeEnv}
            allowBulk={false}
          />
          {invalid && (
            <p className="text-caption text-destructive" role="alert">
              {invalid}
            </p>
          )}
        </>
      )}
    </div>
  );
});
