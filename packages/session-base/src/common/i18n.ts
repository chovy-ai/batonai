import { defineMessages } from '@batonai/bedrock/i18n';

export const conversationCoreMessages = defineMessages('sessionCore', {
  'zh-CN': {
    uncertainSendOnClose: '应用关闭时尚未收到发送确认',
    queueUpdatedReorder: '队列已更新，请重新调整顺序。',
    subscribeConversationFailed: '无法订阅对话',
    snapshotOlderThanEvents: '对话快照早于已读取的事件',
  },
  'en-US': {
    uncertainSendOnClose: 'Send confirmation was not received before the app closed',
    queueUpdatedReorder: 'The queue was updated. Please reorder again.',
    subscribeConversationFailed: 'Unable to subscribe to the conversation',
    snapshotOlderThanEvents: 'The conversation snapshot is older than the received events',
  },
});
