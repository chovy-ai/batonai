import { usePersistCallback } from '@batonai/ui';
import {
  AgentMedallion,
  Badge,
  CopyButton,
  DocumentStatus,
  LabelBadge,
  Progress,
  RemovableChip,
  SearchInput,
  SegmentedControl,
  SemanticIcon,
  SettingsRow,
  SettingsSection,
  Switch,
} from '@batonai/ui/components';
import { BookOpen, Folder, List, Terminal } from '@batonai/ui/icons';
import { memo, useState } from 'react';

const effortOptions = ['默认', '低', '中', '高'].map((label) => ({ label, value: label }));
const modes = [
  { value: 'document', label: '文档' },
  { value: 'source', label: '源码' },
];
const views = [
  { value: 'list', label: '平铺列表', icon: <List /> },
  { value: 'tree', label: '目录树', icon: <Folder /> },
];
export const ConfigControlsExample = memo(function ConfigControlsExample() {
  const [effort, setEffort] = useState('高');
  const [mode, setMode] = useState('document');
  const [view, setView] = useState('list');
  const [edited, setEdited] = useState(false);
  const [query, setQuery] = useState('');
  const edit = usePersistCallback(() => setEdited(true));
  return (
    <div className="agent-config-surface grid max-w-204 gap-6 bg-card p-10">
      <div className="flex items-start gap-8">
        <AgentMedallion name="代码审查员" size="breadcrumb" />
        <AgentMedallion name="代码审查员" size="navigation" />
        <AgentMedallion name="代码审查员" size="hero" status="available" />
        <AgentMedallion
          name="代码审查员"
          size="profile"
          editLabel={edited ? '已打开' : '点击更换'}
          onEdit={edit}
        />
      </div>
      <SettingsSection title="执行配置" headingSize="compact">
        <SettingsRow label="推理强度" controlWidth="standard">
          <SegmentedControl
            label="推理强度"
            value={effort}
            onValueChange={setEffort}
            options={effortOptions}
          />
        </SettingsRow>
        <SettingsRow label="文档模式">
          <SegmentedControl
            label="文档模式"
            value={mode}
            onValueChange={setMode}
            options={modes}
            size="document"
          />
        </SettingsRow>
        <SettingsRow label="记忆视图">
          <SegmentedControl
            label="记忆视图"
            value={view}
            onValueChange={setView}
            options={views}
            size="icon"
          />
        </SettingsRow>
      </SettingsSection>
      <RemovableChip label="界面审查" onOpen={edit} onRemove={edit} removeLabel="移除界面审查" />
      <div className="w-40">
        <LabelBadge label="用于验证超长名称截断的本地浏览器服务">
          <Badge variant="mcp" size="tag">
            STDIO
          </Badge>
        </LabelBadge>
      </div>
      <SearchInput
        size="document"
        aria-label="搜索记忆"
        placeholder="搜索记忆标题或内容…"
        value={query}
        onValueChange={setQuery}
      />
      <DocumentStatus value="---\ntitle: 审查\n---\n# 检查原则" editable />
      <div className="flex items-center gap-4">
        <Switch
          appearance="tonal"
          aria-label="启用技能"
          checked={edited}
          onCheckedChange={setEdited}
        />
        <SemanticIcon>
          <BookOpen />
        </SemanticIcon>
        <SemanticIcon tone="mcp">
          <Terminal />
        </SemanticIcon>
        <SemanticIcon size="compact">
          <BookOpen />
        </SemanticIcon>
        <CopyButton value="agt_9f2a8c1d4b" text="复制" size="compact-copy" variant="secondary" />
        <div className="w-11.5">
          <Progress label="记忆容量" value={318} max={8192} variant="bar-only" />
        </div>
      </div>
    </div>
  );
});
