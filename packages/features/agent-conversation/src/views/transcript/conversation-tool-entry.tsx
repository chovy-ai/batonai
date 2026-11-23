import { useService } from '@batonai/bedrock/di/react';
import { ConversationToolDetails } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import {
  IAgentConversationService,
  type IItemModel,
} from '../../agent-conversation/agent-conversation.interface';

import { ConversationImage } from './conversation-image';

const toolLabels = new Map<IItemModel['kind'], string>([
  ['command', '运行命令'],
  ['file_change', '文件改动'],
  ['tool_call', '工具调用'],
  ['image', '图片'],
  ['compaction', '整理上下文'],
  ['background_task', '后台任务'],
  ['error', '执行错误'],
  ['reasoning', '思考过程'],
]);

interface ConversationToolEntryProps {
  readonly conversationId: string;
  readonly itemId: string;
}

export const ConversationToolEntry = observer(function ConversationToolEntry({
  conversationId,
  itemId,
}: ConversationToolEntryProps) {
  const item = useService(IAgentConversationService)
    .conversation(conversationId)
    ?.items.get(itemId);
  if (!item) {
    return null;
  }
  const { data, errorMessage, kind, output, text } = item;
  if (kind === 'image' && data.fileId) {
    return <ConversationImage fileId={data.fileId} label="智能体生成的图片" />;
  }
  if (kind === 'compaction') {
    return (
      <p className="text-label text-muted-foreground" role="status">
        {item.status === 'in_progress' ? '正在整理上下文' : '整理上下文'}
      </p>
    );
  }
  const result = output || text || errorMessage || data.changes?.map(({ path }) => path).join('\n');
  return (
    <ConversationToolDetails
      title={data.tool || toolLabels.get(kind) || '工作过程'}
      command={data.command}
      output={result}
      summary={
        item.status === 'failed' ? '失败' : item.status === 'in_progress' ? '进行中' : undefined
      }
    />
  );
});
