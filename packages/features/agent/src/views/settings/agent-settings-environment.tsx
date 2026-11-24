import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Button, KeyValueEditor, type KeyValueRow } from '@batonai/ui/components';
import { Check, Lock, LockOpen, Save } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo, useState } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { reportedFailure } from '../shared/agent-presentation';

interface AgentSettingsEnvironmentProps {
  agentId: string;
  onDirtyChange: (dirty: boolean) => void;
}
const empty: Readonly<Record<string, string>> = {};

export const AgentSettingsEnvironment = observer(function AgentSettingsEnvironment({
  agentId,
  onDirtyChange,
}: AgentSettingsEnvironmentProps) {
  const service = useService(IAgentService);
  const agent = service.agent(agentId);
  const model = service.edit(agentId)?.customEnv;
  const env = model?.value ?? agent?.customEnv ?? empty;
  const [unlocked, setUnlocked] = useState(Boolean(model?.dirty));
  const [rows, setRows] = useState<readonly KeyValueRow[]>();
  const [invalid, setInvalid] = useState<string>();
  const [bulkDirty, setBulkDirty] = useState(false);
  const [saved, setSaved] = useState(false);
  const storedRows = useMemo(
    () => Object.entries(env).map(([key, value]) => ({ id: key, key, value })),
    [env],
  );
  const showError =
    model?.error?.message ?? (rows?.some(({ key, value }) => key || value) ? invalid : undefined);
  const count = Object.keys(agent?.customEnv ?? empty).length;
  const unlock = usePersistCallback(() => setUnlocked(true));
  const change = usePersistCallback((next: readonly KeyValueRow[]) => {
    setSaved(false);
    setRows(next);
    const error = service.stageCustomEnv(agentId, next);
    setInvalid(error);
    onDirtyChange(Boolean(error));
  });
  const bulk = usePersistCallback((dirty: boolean) => {
    if (dirty) {
      setSaved(false);
    }
    setBulkDirty(dirty);
    onDirtyChange(dirty || Boolean(invalid));
  });
  const save = usePersistCallback(() => {
    void service
      .saveCustomEnv(agentId)
      .then(() => {
        setRows(undefined);
        setSaved(true);
      })
      .catch(reportedFailure);
  });

  if (!unlocked || agent?.archivedAt) {
    return (
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <p className="flex items-center gap-2 text-label font-medium">
            <Lock size={14} />
            环境变量已锁定
          </p>
          <p className="text-caption text-muted-foreground">{`已配置 ${count} 个环境变量。`}</p>
        </div>
        {!agent?.archivedAt && (
          <Button size="sm" variant="outline" onClick={unlock}>
            <LockOpen />
            解锁并编辑
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="grid gap-2">
      <KeyValueEditor
        label="环境变量"
        rows={rows ?? storedRows}
        onChange={change}
        onBulkDirtyChange={bulk}
        description="这些环境变量会传给 Provider 的 CLI 进程。"
        empty={
          <p className="rounded-lg border border-dashed border-border p-4 text-caption text-muted-foreground">
            还没有环境变量
          </p>
        }
        actions={
          <>
            {(model?.dirty || bulkDirty) && (
              <span className="self-center text-caption text-muted-foreground">未保存的修改</span>
            )}
            <Button
              size="sm"
              disabled={Boolean(invalid) || bulkDirty || !model?.dirty || model.saving}
              onClick={save}
            >
              {saved && !model?.dirty ? <Check /> : <Save />}
              {model?.saving ? '保存中…' : saved && !model?.dirty ? '已保存' : '保存'}
            </Button>
            <span role="status" className="sr-only">
              {saved && !model?.dirty ? '已保存环境变量' : ''}
            </span>
          </>
        }
      />
      {showError && (
        <p role="alert" className="text-caption text-destructive">
          {showError}
        </p>
      )}
    </div>
  );
});
