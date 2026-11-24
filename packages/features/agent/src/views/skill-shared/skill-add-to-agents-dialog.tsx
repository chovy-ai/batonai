import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Button, Command, Dialog, toast } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo, useState } from 'react';
import { type AddSkillResult, IAgentService } from '../../agent/agent.interface';
import { AgentAvatar } from '../shared/agent-avatar';

interface SkillAddToAgentsDialogProps {
  skillId: string;
  onClose: () => void;
}

export const SkillAddToAgentsDialog = observer(function SkillAddToAgentsDialog({
  skillId,
  onClose,
}: SkillAddToAgentsDialogProps) {
  const service = useService(IAgentService);
  const { catalog, status, error } = service.agents;
  const listed = service.skills.skills.get(skillId);
  const name = listed?.skill.name ?? service.skill(skillId)?.skill?.name;
  const [selected, setSelected] = useState<readonly string[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<AddSkillResult>();
  const options = useMemo(() => {
    const attached = new Set(listed?.agents.map(({ agentId }) => agentId));
    return catalog
      .filter(({ agentId, archivedAt }) => !archivedAt && !attached.has(agentId))
      .map(({ agentId, name, description }) => ({
        value: agentId,
        label: name,
        description,
        icon: <AgentAvatar agentId={agentId} size="xs" />,
      }));
  }, [catalog, listed]);
  const selectedOptions = selected.filter((id) => options.some(({ value }) => value === id));
  const toggle = usePersistCallback((value: string) => {
    if (!busy) {
      setSelected((current) =>
        current.includes(value) ? current.filter((id) => id !== value) : [...current, value],
      );
    }
  });
  const close = usePersistCallback((open: boolean) => {
    if (!open && !busy) {
      onClose();
    }
  });
  const retry = usePersistCallback(() => void service.refreshList('agents'));
  const add = usePersistCallback(async () => {
    if (busy || !selectedOptions.length) {
      return;
    }
    setBusy(true);
    setResult(undefined);
    try {
      const result = await service.addSkillToAgents(skillId, selectedOptions);
      const { succeeded, failed } = result;
      if (failed.length) {
        setResult(result);
        setSelected(failed.map(({ agentId }) => agentId));
      } else {
        if (succeeded.length) {
          toast.success(`已添加到 ${succeeded.length} 个智能体`);
        }
        onClose();
      }
    } finally {
      setBusy(false);
    }
  });

  return (
    <Dialog
      open
      title="添加到智能体"
      description={name}
      onOpenChange={close}
      busy={busy}
      backdrop="blur"
      width="compact"
      footer={
        <>
          <Button variant="outline" size="sm" disabled={busy} onClick={onClose}>
            取消
          </Button>
          <Button
            size="sm"
            disabled={busy || !selectedOptions.length}
            aria-busy={busy}
            onClick={add}
          >
            {busy ? '添加中…' : `添加（${selectedOptions.length}）`}
          </Button>
        </>
      }
    >
      <div className="min-h-88 overflow-hidden rounded-md border border-border">
        <Command
          label="添加到智能体"
          placeholder="搜索智能体…"
          emptyText="没有可选智能体"
          options={options}
          selectedValues={selectedOptions}
          onSelect={toggle}
          loading={status === 'loading' || status === 'idle'}
          autoFocus
        />
      </div>
      {status === 'error' && (
        <p role="alert" className="mt-2 text-caption text-destructive">
          {error?.message ?? '无法加载智能体'}
          <Button variant="link" size="xs" onClick={retry}>
            重试
          </Button>
        </p>
      )}
      {result && (
        <div className="grid gap-1 text-caption text-destructive" role="alert">
          <p>{`已添加到 ${result.succeeded.length} 个智能体，${result.failed.length} 个添加失败。`}</p>
          {result.failed.map(({ agentId, name, error }) => (
            <p key={agentId} className="wrap-anywhere">{`${name}：${error.message}`}</p>
          ))}
        </div>
      )}
    </Dialog>
  );
});
