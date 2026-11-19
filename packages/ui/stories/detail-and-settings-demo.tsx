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
import { PanelRightClose, PanelRightOpen, User } from '@batonai/ui/icons';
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
  { id: 'wide', label: '宽屏 1280px', width: 1280, maxWidth: '100%' },
  { id: 'medium', label: '中等 960px', width: 960, maxWidth: '960px' },
  { id: 'compact', label: '窄屏 390px', width: 390, maxWidth: '390px' },
] as const;

const saveStatusOptions: readonly { value: SettingsSaveStatus; label: string }[] = [
  { value: 'idle', label: '空闲' },
  { value: 'saving', label: '保存中' },
  { value: 'saved', label: '已保存' },
  { value: 'error', label: '保存失败' },
];

const taskTrail = [{ href: '#tasks', label: '任务' }];

export function DetailAndSettingsDemo() {
  const [widthPreset, setWidthPreset] = useState<'wide' | 'medium' | 'compact'>('wide');
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [readOnly, setReadOnly] = useState(false);
  const [assignee, setAssignee] = useState<string | undefined>('林晓');
  const [priority, setPriority] = useState<string | undefined>('高');
  const [savingField, setSavingField] = useState(false);

  const [saveStatus, setSaveStatus] = useState<SettingsSaveStatus>('saved');
  const [workspaceName, setWorkspaceName] = useState('BatonAI 工作区');
  const [autoUpdate, setAutoUpdate] = useState(true);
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

  const inspectorActionLabel = inspectorOpen ? '收起属性面板' : '展开属性面板';

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {detailWidthPresets.map((item) => (
            <Button
              key={item.id}
              size="sm"
              variant={widthPreset === item.id ? 'selected' : 'outline'}
              onClick={() => {
                setWidthPreset(item.id);
                setInspectorOpen(item.id === 'wide');
              }}
            >
              {item.label}
            </Button>
          ))}
          <Button
            size="sm"
            variant={readOnly ? 'selected' : 'outline'}
            aria-pressed={readOnly}
            onClick={() => setReadOnly((previous) => !previous)}
          >
            切换只读模式
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setInspectorOpen((previous) => !previous)}
          >
            {inspectorOpen ? (
              <PanelRightClose aria-hidden="true" />
            ) : (
              <PanelRightOpen aria-hidden="true" />
            )}
            {inspectorActionLabel}
          </Button>
        </div>

        <div
          className="flex h-88 flex-col overflow-hidden rounded-xl border border-border"
          style={{ maxWidth: currentWidthPreset.maxWidth }}
        >
          <DetailLayout
            key={widthPreset}
            initialWidth={currentWidthPreset.width}
            inspectorOpen={inspectorOpen}
            onInspectorOpenChange={setInspectorOpen}
            header={
              <>
                <PageHeader
                  variant="detail"
                  breadcrumbs={taskTrail}
                  title="梳理共享页面骨架与组件边界"
                  actions={
                    <Tooltip content={inspectorActionLabel}>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={inspectorActionLabel}
                        onClick={() => setInspectorOpen((previous) => !previous)}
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
            }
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
              <h2 className="text-heading font-medium">梳理共享页面骨架</h2>
              <p className="text-body text-muted-foreground">
                右侧属性面板在宽屏下支持 260–420px
                拖拽或方向键调宽，中等宽度浮盖、窄屏转为侧边抽屉；点击属性值打开 Popover
                选择后立即保存。
              </p>
            </div>
          </DetailLayout>
        </div>
      </div>

      <div className="grid gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {saveStatusOptions.map((option) => (
            <Button
              key={option.value}
              size="sm"
              variant={saveStatus === option.value ? 'selected' : 'outline'}
              onClick={() => {
                window.clearTimeout(settingsTimerRef.current);
                setSaveStatus(option.value);
              }}
            >
              {option.label}
            </Button>
          ))}
        </div>

        <SettingsSection
          title="通用设置"
          description="文本修改在停顿后自动保存，开关在变更时立即保存。"
          saveStatus={saveStatus}
          onRetry={scheduleSettingsSave}
        >
          <SettingsRow
            label="工作区名称"
            description="显示在侧栏顶部与系统通知中。"
            htmlFor="demo-workspace-name"
          >
            <div className="w-56 max-w-full">
              <Input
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
  );
}
