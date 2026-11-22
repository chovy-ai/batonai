import { usePersistCallback } from '@batonai/ui';
import {
  Button,
  FlowShell,
  Input,
  SearchInput,
  SettingsRow,
  SettingsSection,
  Textarea,
} from '@batonai/ui/components';
import {
  Bot,
  ChevronDown,
  ChevronRight,
  ClaudeLogo,
  Monitor,
  OpenAIBlossom,
  Plus,
} from '@batonai/ui/icons';
import { memo, useState } from 'react';

export const flowSteps = ['选择 Provider', '配置', '完成'];

export const FlowExample = memo(function FlowExample({
  initialStep = 0,
}: {
  initialStep?: number;
}) {
  const [current, setCurrent] = useState(initialStep);
  const [search, setSearch] = useState('');
  const reset = usePersistCallback(() => setCurrent(0));
  const next = usePersistCallback(() => setCurrent((step) => (step + 1) % flowSteps.length));
  return (
    <div className="h-182 max-h-dvh w-full max-w-244 overflow-hidden border border-border">
      <FlowShell
        title="创建智能体"
        current={current}
        steps={flowSteps}
        onClose={reset}
        actions={
          <>
            <Button variant="ghost" onClick={reset}>
              取消
            </Button>
            <Button onClick={next}>
              {current === 2 ? '返回智能体列表' : current === 1 ? '创建智能体' : '下一步'}
              {current === 0 && <ChevronRight aria-hidden="true" />}
            </Button>
          </>
        }
      >
        {current === 0 && (
          <div className="mx-auto max-w-176 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-title font-medium">这个智能体在哪里运行？</h2>
              <div className="w-60">
                <SearchInput
                  placeholder="搜索 Provider 或机器"
                  aria-label="搜索 Provider 或机器"
                  value={search}
                  onValueChange={setSearch}
                  shortcut
                />
              </div>
            </div>
            <section className="divide-y divide-border overflow-hidden rounded-lg border border-border">
              <h3 className="flex h-9 items-center gap-2 px-4 text-caption font-medium">
                <Monitor size={14} />
                机器 <span className="font-normal text-muted-foreground">1</span>
              </h3>
              <div className="flex min-h-11 flex-wrap items-center gap-3 bg-card px-4 text-label">
                <ChevronDown size={14} className="text-muted-foreground" />
                <span className="grid size-7 place-items-center rounded-lg border border-border text-muted-foreground">
                  <Monitor size={14} />
                </span>
                <span className="font-medium">Super-MacBook-Pro.local</span>
                <span className="rounded-sm bg-muted px-1.5 text-micro text-muted-foreground">
                  本机
                </span>
                <span className="ml-auto text-caption text-muted-foreground">2 个 Provider</span>
                <span className="flex items-center gap-1.5 text-caption text-muted-foreground">
                  <span className="size-2 rounded-full bg-success-foreground" />
                  在线
                </span>
              </div>
              {[
                { name: 'Claude Code', version: '2.1.329', Icon: ClaudeLogo },
                { name: 'Codex', version: '0.170.0', Icon: OpenAIBlossom },
              ]
                .filter(({ name }) => name.toLowerCase().includes(search.toLowerCase()))
                .map(({ name, version, Icon }) => (
                  <div key={name} className="flex h-11 items-center gap-3 bg-card pl-11 text-body">
                    <span className="size-4 rounded-full border-2 border-border" />
                    <span className="grid size-7 place-items-center rounded-lg border border-border">
                      <Icon size={16} />
                    </span>
                    {name}
                    <code className="text-caption text-muted-foreground">{version}</code>
                  </div>
                ))}
            </section>
          </div>
        )}
        {current === 1 && (
          <div className="grid gap-8">
            <h2 className="text-title font-medium">配置智能体</h2>
            <SettingsSection headingSize="compact" title="身份">
              <SettingsRow label="更换头像">
                <span className="grid size-14 place-items-center rounded-full bg-muted text-muted-foreground">
                  <Bot size={20} aria-hidden="true" />
                </span>
              </SettingsRow>
              <SettingsRow label="名称">
                <div className="w-full sm:w-104">
                  <Input aria-label="名称" placeholder="例如：深度研究智能体" />
                </div>
              </SettingsRow>
              <SettingsRow label="描述" align="start">
                <div className="w-full sm:w-104">
                  <Textarea
                    variant="description"
                    aria-label="描述"
                    placeholder="这个智能体做什么？"
                    rows={2}
                  />
                  <p className="text-right text-caption text-muted-foreground">0 / 255</p>
                </div>
              </SettingsRow>
              <SettingsRow label="对话开场建议" description="可选。新建与这个智能体的对话时显示。">
                <span className="text-caption text-muted-foreground">正在使用 3 条内置建议</span>
                <Button size="xs" variant="outline">
                  <Plus aria-hidden="true" />
                  自定义
                </Button>
              </SettingsRow>
            </SettingsSection>
            <SettingsSection headingSize="compact" title="行为与能力">
              <div className="grid gap-2 p-4">
                <h3 className="text-label font-medium">指令</h3>
                <Textarea
                  aria-label="指令"
                  placeholder="写下这个智能体做什么、关注什么、要避开什么…"
                  rows={4}
                />
              </div>
            </SettingsSection>
          </div>
        )}
        {current === 2 && <h2 className="text-title font-medium">智能体已就绪</h2>}
      </FlowShell>
    </div>
  );
});
