import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import {
  AlertDialog,
  Button,
  type DetailHeaderControls,
  DetailLayout,
  EmptyState,
  Spinner,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo, useState } from 'react';
import { IAgentService, mainSkillFile } from '../../agent/agent.interface';
import { DeleteSkillDialog } from '../skill-shared/delete-skill-dialog';
import { SkillAddToAgentsDialog } from '../skill-shared/skill-add-to-agents-dialog';
import { SkillDetailHeader } from './skill-detail-header';
import { SkillFilesEditor } from './skill-files-editor';
import { SkillOverview } from './skill-overview';
import { SkillPropertyPanel } from './skill-property-panel';

interface SkillDetailPageProps {
  skillId: string;
  onOpenList: () => void;
  onOpenAgent: (agentId: string) => void;
  onDeleted: () => void;
}

export const SkillDetailPage = observer(function SkillDetailPage({
  skillId,
  onOpenList,
  onOpenAgent,
  onDeleted,
}: SkillDetailPageProps) {
  const service = useService(IAgentService);
  const model = service.skill(skillId);
  const [dialog, setDialog] = useState<'add' | 'delete'>();
  const [leave, setLeave] = useState<'list' | 'overview'>();
  const [addingFile, setAddingFile] = useState(false);
  const [mode, setMode] = useState<'edit' | 'preview'>('edit');
  const openFile = usePersistCallback((path: string, edit = false) => {
    setMode(edit ? 'edit' : 'preview');
    service.selectSkillFile(skillId, path);
  });
  const startAdding = usePersistCallback(() => {
    setAddingFile(true);
    openFile(mainSkillFile, true);
  });
  const navigate = usePersistCallback((target: 'list' | 'overview') => {
    service.selectSkillFile(skillId);
    setAddingFile(false);
    if (target === 'list') {
      onOpenList();
    }
  });
  const tryLeave = usePersistCallback((target: 'list' | 'overview') => {
    if (!model?.saving) {
      if (model?.dirtyCount) {
        setLeave(target);
      } else {
        navigate(target);
      }
    }
  });
  const list = usePersistCallback(() => tryLeave('list'));
  const overview = usePersistCallback(() => tryLeave('overview'));
  const cancelLeave = usePersistCallback((open: boolean) => {
    if (!open) {
      setLeave(undefined);
    }
  });
  const discardAndLeave = usePersistCallback(() => {
    if (leave) {
      service.discardSkill(skillId);
      navigate(leave);
      setLeave(undefined);
    }
  });
  const add = usePersistCallback(() => setDialog('add'));
  const remove = usePersistCallback(() => setDialog('delete'));
  const close = usePersistCallback(() => setDialog(undefined));
  const inspector = service.inspectorLayout;
  const changeInspectorOpen = usePersistCallback((open: boolean) =>
    service.setInspectorLayout({ open }),
  );
  const changeInspectorWidth = usePersistCallback((width: number) =>
    service.setInspectorLayout({ width }),
  );
  const header = useMemo(
    () => (controls: DetailHeaderControls) => (
      <SkillDetailHeader
        skillId={skillId}
        inspectorOpen={controls.inspectorOpen}
        onInspectorOpenChange={controls.setInspectorOpen}
        onOpenList={list}
        onOverview={overview}
        onAdd={add}
        onDelete={remove}
      />
    ),
    [skillId],
  );
  const filesOpen = Boolean(model?.selectedFile);
  const readingSpacing = filesOpen ? 'default' : 'roomy';
  const skill = model?.skill;

  return (
    <DetailLayout
      header={header}
      bodyLayout={filesOpen ? 'fill' : undefined}
      readingSpacing={readingSpacing}
      defaultInspectorOpen={inspector.open}
      onInspectorOpenChange={changeInspectorOpen}
      inspectorWidth={inspector.width}
      onInspectorWidthChange={changeInspectorWidth}
      inspector={skill && <SkillPropertyPanel skillId={skillId} />}
    >
      {skill ? (
        filesOpen ? (
          <SkillFilesEditor
            skillId={skillId}
            startAdding={addingFile}
            mode={mode}
            onSelect={openFile}
          />
        ) : (
          <SkillOverview
            skillId={skillId}
            onOpenFile={openFile}
            onAddFile={startAdding}
            onAddToAgents={add}
            onOpenAgent={onOpenAgent}
          />
        )
      ) : model?.status === 'error' || model?.status === 'idle' ? (
        <EmptyState
          title="无法打开技能"
          description={model.error?.message}
          action={<Button onClick={onOpenList}>返回技能列表</Button>}
        />
      ) : (
        <div className="flex justify-center py-8" role="status">
          <Spinner />
          <span className="sr-only">加载中…</span>
        </div>
      )}
      {dialog === 'add' && <SkillAddToAgentsDialog skillId={skillId} onClose={close} />}
      {dialog === 'delete' && (
        <DeleteSkillDialog skillId={skillId} onClose={close} onDeleted={onDeleted} />
      )}
      <AlertDialog
        open={Boolean(leave)}
        onOpenChange={cancelLeave}
        onConfirm={discardAndLeave}
        title="放弃文件修改？"
        description="离开后，未保存的技能文件修改将被丢弃。"
        confirmLabel="放弃"
      />
    </DetailLayout>
  );
});
