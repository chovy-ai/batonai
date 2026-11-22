import {
  Avatar,
  Button,
  Input,
  SettingsRow,
  SettingsSection,
  Textarea,
} from '@batonai/ui/components';
import { ClaudeLogo, MessageSquare, Plus } from '@batonai/ui/icons';
import { memo } from 'react';
import { reviewerName, reviewerSummary } from './sample-documents';

export const SettingsProfileExample = memo(function SettingsProfileExample() {
  return (
    <div className="grid gap-8">
      <SettingsSection headingSize="compact" title="资料">
        <SettingsRow label="头像">
          <Avatar size="profile" name={reviewerName} fallback="🌈" />
        </SettingsRow>
        <SettingsRow label="名称">
          <div className="w-96 max-w-full">
            <Input aria-label="名称" defaultValue={reviewerName} />
          </div>
        </SettingsRow>
        <SettingsRow label="描述" align="start">
          <div className="w-96 max-w-full">
            <Textarea
              variant="description"
              aria-label="描述"
              defaultValue={reviewerSummary}
              rows={2}
            />
            <p className="text-right text-caption text-muted-foreground">
              {reviewerSummary.length} / 255
            </p>
          </div>
        </SettingsRow>
        <SettingsRow
          label="对话开场建议"
          description="新建对话时显示，点击后填入输入框。不会发送。"
        >
          <div className="flex items-center gap-3 text-caption text-muted-foreground">
            <MessageSquare size={14} aria-hidden="true" />
            正在使用 3 条内置建议
            <Button size="xs" variant="outline">
              <Plus aria-hidden="true" />
              自定义
            </Button>
          </div>
        </SettingsRow>
      </SettingsSection>
      <SettingsSection headingSize="compact" title="执行配置">
        <SettingsRow label="Provider">
          <Button size="sm" variant="outline">
            <ClaudeLogo />
            Claude Code · Super-MacBook-Pro.local
          </Button>
        </SettingsRow>
        <SettingsRow label="模型">
          <Button size="sm" variant="outline">
            默认
          </Button>
        </SettingsRow>
      </SettingsSection>
    </div>
  );
});
