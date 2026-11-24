import {
  Button,
  Checkbox,
  ChoiceList,
  Dropzone,
  Field,
  type FileRejection,
  Switch,
} from '@batonai/ui/components';
import { useId, useRef, useState } from 'react';

const checks = ['类型检查', '单元测试', '构建产物'] as const;
type Check = (typeof checks)[number];

function BatchChecks() {
  const headingId = useId();
  const errorId = useId();
  const selectAll = useRef<HTMLButtonElement>(null);
  const [selected, setSelected] = useState<readonly Check[]>(['类型检查']);
  const [invalid, setInvalid] = useState(false);
  const [result, setResult] = useState('');
  const allChecked = selected.length === checks.length;
  const checked = allChecked || (selected.length ? 'indeterminate' : false);

  function changeSelection(next: readonly Check[]) {
    setSelected(next);
    setInvalid(false);
    setResult('');
  }

  return (
    <form
      aria-labelledby={headingId}
      className="grid min-w-0 content-start gap-3 border-t border-divider pt-3"
      onSubmit={(event) => {
        event.preventDefault();
        setInvalid(selected.length === 0);
        if (selected.length) {
          setResult(`已启动 ${selected.length} 项检查`);
        } else {
          selectAll.current?.focus();
        }
      }}
    >
      <h3 id={headingId} className="text-body font-medium">
        批量检查
      </h3>
      <Field label="全选检查" layout="inline">
        {(control) => (
          <Checkbox
            {...control}
            ref={selectAll}
            aria-invalid={invalid || undefined}
            aria-describedby={invalid ? errorId : undefined}
            checked={checked}
            onCheckedChange={(next) => changeSelection(next === true ? checks : [])}
          />
        )}
      </Field>
      {invalid && (
        <p id={errorId} className="text-caption text-destructive">
          至少选择一项检查。
        </p>
      )}
      <div className="grid gap-2 border-t border-divider pt-2">
        {checks.map((check) => (
          <Field key={check} label={check} layout="inline">
            {(control) => (
              <Checkbox
                {...control}
                checked={selected.includes(check)}
                onCheckedChange={(next) =>
                  changeSelection(
                    next === true
                      ? [...selected, check]
                      : selected.filter((item) => item !== check),
                  )
                }
              />
            )}
          </Field>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <p role="status" className="text-caption text-muted-foreground">
          {result}
        </p>
        <Button type="submit" size="sm">
          运行检查
        </Button>
      </div>
    </form>
  );
}

const notificationOptions = [
  { value: 'failure', label: '仅失败时' },
  { value: 'all', label: '每次运行' },
  { value: 'digest', label: '每日汇总', disabled: true },
] as const;

function NotificationSettings() {
  const headingId = useId();
  const [enabled, setEnabled] = useState(true);

  return (
    <section
      aria-labelledby={headingId}
      className="grid min-w-0 content-start gap-3 border-t border-divider pt-3"
    >
      <h3 id={headingId} className="text-body font-medium">
        通知设置
      </h3>
      <Field layout="inline" label="运行通知" description="关闭后保留已选通知规则。">
        {(control) => <Switch {...control} checked={enabled} onCheckedChange={setEnabled} />}
      </Field>
      <ChoiceList
        label="通知规则"
        options={notificationOptions}
        defaultValue="failure"
        disabled={!enabled}
      />
    </section>
  );
}

function AttachmentUpload() {
  const headingId = useId();
  const [files, setFiles] = useState<string[]>([]);
  const [error, setError] = useState<string | undefined>();

  function handleRejected(rejections: FileRejection[]) {
    const first = rejections[0];
    if (!first) {
      return;
    }
    if (first.reasons.includes('file-invalid-type')) {
      setError(`「${first.file.name}」格式不受支持。请选择 Markdown、JSON 或图片文件。`);
    } else if (first.reasons.includes('file-too-large')) {
      setError(`「${first.file.name}」超出 2 MB 限制，请压缩或拆分后重新添加。`);
    } else {
      setError('单次最多添加 3 个文件，请精简后再试。');
    }
  }

  return (
    <section
      aria-labelledby={headingId}
      className="grid min-w-0 content-start gap-2 border-t border-divider pt-3 @xl:col-span-2 @3xl:col-span-1"
    >
      <h3 id={headingId} className="mb-1 text-body font-medium">
        附件上传
      </h3>
      <Dropzone
        accept={['.md', '.json', 'image/*']}
        maxFiles={3}
        maxSizeBytes={2 * 1024 * 1024}
        description="支持 Markdown、JSON 或图片，单文件不超过 2 MB，单次最多添加 3 个。"
        error={error}
        onFilesAccepted={(accepted) => {
          setError(undefined);
          setFiles((previous) => [...previous, ...accepted.map((file) => file.name)]);
        }}
        onFilesRejected={handleRejected}
      />
      <Dropzone
        size="compact"
        title="紧凑拖放区"
        description="适用于弹窗和侧栏"
        onFilesAccepted={(accepted) => {
          setFiles((previous) => [...previous, ...accepted.map((file) => file.name)]);
        }}
      />
      <Dropzone
        size="compact"
        title="已归档工作区不可上传"
        description="仅工作区成员可添加附件"
        disabled
        onFilesAccepted={() => {}}
      />
      {files.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-caption text-muted-foreground">
          <span className="min-w-0 wrap-break-word">
            已添加 {files.length} 个文件：{files.join('、')}
          </span>
          <Button size="xs" variant="ghost" onClick={() => setFiles([])}>
            清空列表
          </Button>
        </div>
      )}
    </section>
  );
}

export function FormScenarios() {
  return (
    <div className="grid min-w-0 gap-x-4 gap-y-5 @xl:grid-cols-2 @3xl:grid-cols-3">
      <BatchChecks />
      <NotificationSettings />
      <AttachmentUpload />
    </div>
  );
}
