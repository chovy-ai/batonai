import {
  ClampedContent,
  ConversationMarkdown,
  ConversationMessage,
  ConversationMessageActions,
  ConversationSelection,
  ConversationSentAttachment,
} from '@batonai/ui/components';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = { title: 'Components/Conversation Message Body' } satisfies Meta;
export default meta;

const prompt = [
  '复查更新并阅读附件。',
  '',
  ...Array.from({ length: 14 }, () => '保留这条复查记录。'),
].join('\n');
const reply = [
  '## 验证结果',
  '',
  '已经更新会话正文。可以选中这一段文字。',
  '',
  '```ts',
  'clamp(12, 0, 10); // 10',
  'clamp(-3, 0, 10); // 0',
  '```',
].join('\n');
const timestamp = '2026-12-01T10:05:00+08:00';
const noop = () => {};

export const Messages: StoryObj = {
  render: () => (
    <div className="mx-auto min-w-0 max-w-(--baton-conversation-width) p-5">
      <ConversationSelection onQuote={noop}>
        <div className="grid min-w-0 gap-8">
          <ConversationMessage
            label="用户消息"
            variant="bubble"
            attachments={
              <ConversationSentAttachment
                kind="image"
                name="截图.png"
                error="文件暂不可用"
                onOpen={noop}
              />
            }
            footer={
              <ConversationMessageActions align="end" copyText={prompt} timestamp={timestamp} />
            }
          >
            <ClampedContent height="message" expandLabel="展开全文">
              <ConversationMarkdown text={prompt} appearance="prompt" />
            </ClampedContent>
          </ConversationMessage>
          <ConversationMessage
            label="智能体回复"
            footer={<ConversationMessageActions copyText={reply} timestamp={timestamp} />}
          >
            <div data-conversation-quote-source="sample-reply">
              <ConversationMarkdown text={reply} />
            </div>
          </ConversationMessage>
        </div>
      </ConversationSelection>
    </div>
  ),
};
