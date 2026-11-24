import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Button, ListEditor } from '@batonai/ui/components';
import { Check, Save, Terminal } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { reportedFailure } from '../shared/agent-presentation';

const noArguments: readonly string[] = [];

interface AgentSettingsArgumentsProps {
  agentId: string;
  onDirtyChange: (dirty: boolean) => void;
}

export const AgentSettingsArguments = observer(function AgentSettingsArguments({
  agentId,
  onDirtyChange,
}: AgentSettingsArgumentsProps) {
  const service = useService(IAgentService);
  const agent = service.agent(agentId);
  const model = service.edit(agentId)?.customArgs;
  const items = model?.value ?? agent?.customArgs ?? noArguments;
  const command = service.providers.providers.find(
    ({ provider }) => provider === agent?.provider,
  )?.command;
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const changePending = usePersistCallback((dirty: boolean) => {
    if (dirty) {
      setSaved(false);
    }
    setPending(dirty);
    onDirtyChange(dirty);
  });
  const change = usePersistCallback((value: readonly string[]) => {
    setSaved(false);
    service.setEditDraft(agentId, 'customArgs', value);
  });
  const save = usePersistCallback(() => {
    void service
      .saveCustomArgs(agentId)
      .then(() => setSaved(true))
      .catch(reportedFailure);
  });
  return (
    <div className="grid gap-6">
      <p className="text-label text-muted-foreground">
        在启动智能体时向 Provider 的 CLI 传入额外参数。
      </p>
      <ListEditor
        title="参数"
        label="自定义参数"
        items={items}
        onChange={change}
        onDraftDirtyChange={changePending}
        readOnly={Boolean(agent?.archivedAt)}
        addLabel="添加参数"
        description="每一项作为一个独立的参数传入。"
        empty={
          <div className="grid justify-items-center gap-2 rounded-lg border border-dashed border-border p-6 text-caption text-muted-foreground">
            <Terminal size={16} />
            还没有参数
          </div>
        }
      />
      <div className="grid gap-2">
        <h3 className="text-label font-medium">命令预览</h3>
        <p className="flex items-start gap-2 rounded-lg border border-border p-3">
          <Terminal size={16} className="shrink-0 text-muted-foreground" />
          <code className="break-all text-caption">
            {[command, ...items.map((arg) => (/\s/u.test(arg) ? JSON.stringify(arg) : arg))]
              .filter(Boolean)
              .join(' ') || '—'}
          </code>
        </p>
      </div>
      {model?.error && (
        <p role="alert" className="text-caption text-destructive">
          {model.error.message}
        </p>
      )}
      {!agent?.archivedAt && (
        <div className="flex items-center justify-end gap-2">
          {(model?.dirty || pending) && (
            <span className="text-caption text-muted-foreground">未保存的修改</span>
          )}
          <Button size="sm" disabled={pending || !model?.dirty || model.saving} onClick={save}>
            {saved && !model?.dirty ? <Check /> : <Save />}
            {model?.saving ? '保存中…' : saved && !model?.dirty ? '已保存' : '保存'}
          </Button>
          <span role="status" className="sr-only">
            {saved && !model?.dirty ? '已保存自定义参数' : ''}
          </span>
        </div>
      )}
    </div>
  );
});
