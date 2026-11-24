import {
  Banner,
  Button,
  Command,
  type CommandOption,
  DetailLayout,
  Input,
  PageHeader,
  PropertyList,
  PropertyRow,
  SettingsRow,
  type SettingsSaveStatus,
  SettingsSection,
  Switch,
  Tooltip,
} from '@batonai/ui/components';
import { ListChecks, PanelRightClose, PanelRightOpen, User } from '@batonai/ui/icons';
import { useEffect, useRef, useState } from 'react';

const assigneeOptions: readonly CommandOption[] = [
  { value: '林晓', label: '林晓', description: '桌面端负责人' },
  { value: '陈扬', label: '陈扬', description: '本地服务负责人' },
  { value: '主智能体', label: '主智能体', description: '自动调度执行' },
];

const priorityOptions: readonly CommandOption[] = [
  { value: '高', label: '高' },
  { value: '中', label: '中' },
  { value: '低', label: '低' },
];

const detailWidthPresets = [
  { id: 'wide', label: '自适应宽度', width: 1280, maxWidth: '100%' },
  { id: 'medium', label: '最大 960px', width: 960, maxWidth: '960px' },
  { id: 'compact', label: '最大 390px', width: 390, maxWidth: '390px' },
] as const;

const saveStatusOptions: readonly { value: SettingsSaveStatus; label: string }[] = [
  { value: 'idle', label: '空闲' },
  { value: 'saving', label: '保存中' },
  { value: 'saved', label: '已保存' },
  { value: 'error', label: '保存失败' },
];

const taskTrail = [{ href: '#workbench-tasks', label: '任务' }];
const taskTitle = '校验构建产物与依赖边界';

export function DetailAndSettingsDemo() {
  const [widthPreset, setWidthPreset] = useState<'wide' | 'medium' | 'compact'>('wide');
  const [readOnly, setReadOnly] = useState(false);
  const [assignee, setAssignee] = useState<string | undefined>('林晓');
  const [priority, setPriority] = useState<string | undefined>('高');
  const [savingField, setSavingField] = useState(false);

  const [saveStatus, setSaveStatus] = useState<SettingsSaveStatus>('saved');
  const [workspaceName, setWorkspaceName] = useState('BatonAI 工作区');
  const [autoUpdate, setAutoUpdate] = useState(true);
  const workspaceNameRef = useRef<HTMLInputElement>(null);
  const fieldTimerRef = useRef<number>(undefined);
  const settingsTimerRef = useRef<number>(undefined);

  useEffect(
    () => () => {
      window.clearTimeout(fieldTimerRef.current);
      window.clearTimeout(settingsTimerRef.current);
    },
    [],
  );

  const currentWidthPreset =
    detailWidthPresets.find((item) => item.id === widthPreset) ?? detailWidthPresets[0];

  const scheduleSettingsSave = () => {
    window.clearTimeout(settingsTimerRef.current);
    setSaveStatus('saving');
    settingsTimerRef.current = window.setTimeout(() => setSaveStatus('saved'), 600);
  };

  const updateAssignee = (value: string, close: () => void) => {
    setAssignee(value);
    setSavingField(true);
    close();
    window.clearTimeout(fieldTimerRef.current);
    fieldTimerRef.current = window.setTimeout(() => setSavingField(false), 600);
  };

  return (
    <>
      <section
        aria-labelledby="workbench-detail"
        className="grid min-w-0 gap-3 border-t border-divider pt-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="workbench-detail" className="text-section font-medium">
            任务详情
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {detailWidthPresets.map((item) => (
              <Button
                key={item.id}
                size="sm"
                variant={widthPreset === item.id ? 'selected' : 'ghost'}
                aria-pressed={widthPreset === item.id}
                onClick={() => setWidthPreset(item.id)}
              >
                {item.label}
              </Button>
            ))}
            <Button
              size="sm"
              variant={readOnly ? 'selected' : 'ghost'}
              aria-pressed={readOnly}
              onClick={() => setReadOnly((previous) => !previous)}
            >
              切换只读模式
            </Button>
          </div>
        </div>

        <p className="hidden text-caption text-muted-foreground @min-[40rem]:block @min-[75rem]:hidden">
          收起目录可为详情预览留出更多空间。宽屏下可以拖动属性面板的分隔线。
        </p>

        <div
          className="isolate flex h-80 flex-col overflow-hidden rounded-lg border border-border"
          style={{ maxWidth: currentWidthPreset.maxWidth }}
        >
          <DetailLayout
            key={widthPreset}
            initialWidth={currentWidthPreset.width}
            header={({ inspectorOpen, setInspectorOpen }) => {
              const inspectorActionLabel = inspectorOpen ? '收起属性面板' : '展开属性面板';
              return (
                <>
                  <PageHeader
                    variant="detail"
                    breadcrumbs={taskTrail}
                    title={taskTitle}
                    actions={
                      <Tooltip content={inspectorActionLabel}>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label={inspectorActionLabel}
                          aria-expanded={inspectorOpen}
                          onClick={() => setInspectorOpen(!inspectorOpen)}
                        >
                          {inspectorOpen ? (
                            <PanelRightClose aria-hidden="true" />
                          ) : (
                            <PanelRightOpen aria-hidden="true" />
                          )}
                        </Button>
                      </Tooltip>
                    }
                  />
                  {readOnly && (
                    <Banner
                      variant="neutral"
                      title="当前页面为只读模式"
                      description="你没有编辑此任务的权限，请联系工作区管理员开通。"
                    />
                  )}
                </>
              );
            }}
            inspector={
              <PropertyList title="任务属性">
                <PropertyRow
                  label="负责人"
                  icon={<User />}
                  value={assignee}
                  readOnly={readOnly}
                  saving={savingField}
                  editor={({ close }) => (
                    <div className="w-56">
                      <Command
                        label="选择负责人"
                        options={assigneeOptions}
                        selectedValue={assignee}
                        onSelect={(value) => updateAssignee(value, close)}
                      />
                    </div>
                  )}
                />
                <PropertyRow
                  label="优先级"
                  value={priority}
                  readOnly={readOnly}
                  editor={({ close }) => (
                    <div className="w-44">
                      <Command
                        label="选择优先级"
                        options={priorityOptions}
                        selectedValue={priority}
                        onSelect={(value) => {
                          setPriority(value);
                          close();
                        }}
                      />
                    </div>
                  )}
                />
                <PropertyRow
                  label="执行环境"
                  value="本地服务"
                  readOnly={readOnly}
                  disabled
                  editor={<div className="p-2 text-caption">仅管理员可修改</div>}
                />
                <PropertyRow
                  label="标签"
                  value="设计规范"
                  readOnly={readOnly}
                  error={readOnly ? undefined : '保存失败。检查网络连接后重试。'}
                  editor={<div className="p-2 text-caption">标签选择器</div>}
                />
                <PropertyRow label="截止日期" value={undefined} readOnly={readOnly} />
              </PropertyList>
            }
          >
            <div className="grid gap-2">
              <h3 className="flex items-center gap-2 text-heading font-medium">
                <ListChecks aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                {taskTitle}
              </h3>
              <p className="text-body text-muted-foreground">
                核对桌面端产物，定位跨包的内部引用。
              </p>
            </div>
          </DetailLayout>
        </div>
      </section>

      <div className="min-w-0 border-t border-divider pt-4">
        <div className="mx-auto max-w-3xl">
          <SettingsSection
            title="工作区设置"
            saveStatus={saveStatus}
            saveMessage={saveStatus === 'error' ? '连接中断，设置未保存' : undefined}
            onRetry={() => {
              scheduleSettingsSave();
              workspaceNameRef.current?.focus({ preventScroll: true });
            }}
            action={
              <fieldset
                aria-label="保存状态示例"
                className="flex min-w-0 flex-wrap items-center gap-2"
              >
                {saveStatusOptions.map((option) => (
                  <Button
                    key={option.value}
                    size="sm"
                    variant={saveStatus === option.value ? 'selected' : 'ghost'}
                    aria-pressed={saveStatus === option.value}
                    onClick={() => {
                      window.clearTimeout(settingsTimerRef.current);
                      setSaveStatus(option.value);
                    }}
                  >
                    {option.label}
                  </Button>
                ))}
              </fieldset>
            }
          >
            <SettingsRow
              label="工作区名称"
              description="显示在侧栏顶部与系统通知中。"
              htmlFor="demo-workspace-name"
            >
              <div className="w-56 max-w-full">
                <Input
                  ref={workspaceNameRef}
                  id="demo-workspace-name"
                  value={workspaceName}
                  onChange={(event) => {
                    setWorkspaceName(event.target.value);
                    scheduleSettingsSave();
                  }}
                />
              </div>
            </SettingsRow>
            <SettingsRow label="自动检查更新" description="桌面端启动时在后台检查新版本。">
              <Switch
                aria-label="自动检查更新"
                checked={autoUpdate}
                onCheckedChange={(checked) => {
                  setAutoUpdate(checked);
                  scheduleSettingsSave();
                }}
              />
            </SettingsRow>
          </SettingsSection>
        </div>
      </div>
    </>
  );
}
