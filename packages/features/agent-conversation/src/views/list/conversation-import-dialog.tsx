import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import {
  Alert,
  Banner,
  Button,
  Dialog,
  EmptyState,
  Input,
  Select,
  Skeleton,
  Spinner,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type ChangeEvent, useMemo, useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { ConversationImportRow } from './conversation-import-row';

interface ConversationImportDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onOpenConversation: (id: string) => void;
}

const providers = [
  { value: 'codex', label: 'Codex' },
  { value: 'claude', label: 'Claude Code' },
] as const;
const useSourceDirectory = 'source-directory';

export const ConversationImportDialog = observer(function ConversationImportDialog({
  open,
  onOpenChange,
  onOpenConversation,
}: ConversationImportDialogProps) {
  const service = useService(IAgentConversationService);
  const state = service.nativeHistory;
  const projects = service.list.projects;
  const [query, setQuery] = useState('');
  const [project, setProject] = useState(useSourceDirectory);
  const search = usePersistCallback((event: ChangeEvent<HTMLInputElement>) =>
    setQuery(event.target.value),
  );
  const chooseProvider = usePersistCallback((provider: string) => {
    if (provider === 'codex' || provider === 'claude') {
      service.selectHistoryProvider(provider);
      setQuery('');
    }
  });
  const retry = usePersistCallback(() => service.loadNativeHistory());
  const more = usePersistCallback(() => service.loadNativeHistory(true));
  const cancel = usePersistCallback(() => service.cancelHistoryImport());
  const start = usePersistCallback(
    () => void service.importHistory(project === useSourceDirectory ? '' : project),
  );
  const openConversation = usePersistCallback((id: string) => {
    onOpenChange(false);
    onOpenConversation(id);
  });
  const choices = useMemo(
    () => [
      { value: useSourceDirectory, label: '按原工作目录归组' },
      ...projects.map(({ id, title }) => ({ value: id, label: title || '未分配项目' })),
    ],
    [projects],
  );
  const keyword = query.trim().toLowerCase();
  const matched = state.candidates.filter(
    ({ title, cwd }) =>
      title.toLowerCase().includes(keyword) || cwd.toLowerCase().includes(keyword),
  );
  const imported = state.outcomes.filter(({ status }) => status === 'imported').length;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="导入本地对话"
      description="从运行器的本机历史中选择要导入的对话。"
      width="wide"
      busy={state.importing}
      footer={
        state.importing ? (
          <>
            <Button variant="outline" onClick={cancel}>
              取消导入
            </Button>
            <Button disabled aria-busy>
              <Spinner size="sm" />
              正在导入
            </Button>
          </>
        ) : (
          <Button disabled={state.selected.size === 0} onClick={start}>
            导入所选（{state.selected.size}）
          </Button>
        )
      }
    >
      <div className="grid grid-cols-2 gap-2">
        <Select
          aria-label="历史来源"
          options={providers}
          value={state.provider}
          onValueChange={chooseProvider}
          disabled={state.importing}
        />
        <Select
          aria-label="导入到项目"
          options={choices}
          value={project}
          onValueChange={setProject}
          disabled={state.importing}
        />
      </div>
      <Input
        aria-label="筛选历史对话"
        placeholder="按标题或工作目录筛选…"
        value={query}
        onChange={search}
      />
      {state.loading && state.candidates.length === 0 && <Skeleton shape="block" />}
      {state.error && (
        <Banner
          variant="destructive"
          title="无法读取或导入对话"
          description={state.error.message}
          action={
            <Button size="xs" variant="outline" onClick={retry}>
              重试读取
            </Button>
          }
        />
      )}
      {state.cancelled && <Alert variant="info" title="已取消后续导入" />}
      {imported > 0 && <Alert variant="success" title={`已导入 ${imported} 条对话`} />}
      {!state.loading && !state.error && matched.length === 0 && (
        <EmptyState title="没有匹配的本地历史" />
      )}
      <ul aria-label="可导入历史" className="baton-scrollbar grid max-h-72 gap-2 overflow-y-auto">
        {matched.map(({ sourceId }) => (
          <ConversationImportRow key={sourceId} sourceId={sourceId} onOpen={openConversation} />
        ))}
      </ul>
      {state.nextCursor && (
        <Button
          size="xs"
          variant="outline"
          disabled={state.loading || state.importing}
          onClick={more}
        >
          加载更多历史
        </Button>
      )}
    </Dialog>
  );
});
