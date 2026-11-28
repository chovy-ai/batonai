import { defineMessages } from '@batonai/bedrock/i18n';

export const conversationCoreMessages = defineMessages('agentConversationCore', {
  'zh-CN': {
    errorUnavailable: '无法连接本地服务。请检查服务是否已启动，然后重试。',
    errorConversationNotFound: '找不到这条对话。请刷新对话列表。',
    errorConversationArchived: '对话已归档。请恢复后重试。',
    errorInvalidSubmitItem: '消息内容无效。请检查后重试。',
    errorQueueFull: '消息队列已满。请移除一条排队的消息后重试。',
    errorQueueRevisionMismatch: '消息队列已更新。请确认当前队列后重试。',
    errorSubmissionNotQueued: '这条消息已离开队列。请查看当前对话。',
    errorInteractionNotPending: '该交互已结束。请查看当前对话。',
    errorAgentContextExhausted: '对话超出了模型的上下文限制。请在新对话中重试。',
    errorAgentAuth: 'Provider 登录失败。请重新登录后重试。',
    errorAgentRateLimit: '已达到 Provider 的请求限制。请稍后重试。',
    errorAgentTransport: '与 Provider 的连接中断。请重试。',
    errorAgentInvalidPermission: 'Provider 不支持当前权限设置。请调整权限后重试。',
    errorAgentTurnLimit: '同时运行的回合已达上限。请稍后重试。',
    errorAgentDaemonRestarted: '本地服务已重启。请重试。',
    errorAgentSessionBusy: '智能体正在运行。请稍后重试。',
    errorRequestFailed: '无法完成请求。请重试。',
    errorRunFailed: '无法完成这次运行。请重试。',
    errorQueuePaused: '上一个回合未完成。恢复队列后可继续发送消息。',
    errorQueueDaemonRestarted: '本地服务已重启。恢复队列后可继续发送消息。',
    errorQueueSendFailed: '无法发送排队的消息。请恢复队列后重试。',
    errorToolFailed: '无法完成这次工具调用。请重试。',
    workspaceLookupMissing: '找不到此文件。请确认文件仍然存在，或从对话资源中打开。',
    workspaceLookupDenied: '无法访问此文件。请从对话资源中选择文件或所在文件夹。',
    workspaceLookupAmbiguous: '找到多个文件位置。请使用完整路径，或从对话资源中打开。',
    workspaceLookupIncomplete: '无法确定文件位置。请使用完整路径，或从对话资源中打开。',
    workspaceLinkLocalOnly: '请使用本地文件路径',
    workspaceLinkNoParentTraversal: '请使用不含上级目录跳转的文件路径',
    invalidWebUrl: '网页地址无效',
    fileOutsideWorkspace: '此文件不在当前工作目录中',
    uncertainSendOnClose: '应用关闭时尚未收到发送确认',
    queueUpdatedReorder: '队列已更新，请重新调整顺序。',
    importConversationFailed: '无法导入这条对话。请重试。',
    subscribeConversationFailed: '无法订阅对话',
    snapshotOlderThanEvents: '对话快照早于已读取的事件',
    sideTabLimitReached: '右侧工作区最多打开 {max} 个内容标签，请先关闭一个标签。',
    uncertainSideCreateOnClose: '应用关闭时尚未收到旁支创建确认',
    uncertainCreateOrSendOnClose: '应用关闭时尚未收到创建或发送确认',
    syncCreatedConversationFailed: '无法同步已创建的对话，请重试',
    pastedFilename: '粘贴文本.txt',
    queueEditAttachmentsPending: '请先完成或移除当前草稿中未完成的附件，再编辑排队消息。',
  },
  'en-US': {
    errorUnavailable:
      'Unable to connect to the local service. Check that it is running and try again.',
    errorConversationNotFound: 'Conversation not found. Refresh the conversation list.',
    errorConversationArchived: 'This conversation is archived. Restore it and try again.',
    errorInvalidSubmitItem: 'Invalid message content. Check your input and try again.',
    errorQueueFull: 'The message queue is full. Remove a queued message and try again.',
    errorQueueRevisionMismatch:
      'The message queue has changed. Review the current queue and try again.',
    errorSubmissionNotQueued: 'This message is no longer queued. Check the current conversation.',
    errorInteractionNotPending:
      'This interaction has already ended. Check the current conversation.',
    errorAgentContextExhausted:
      'This conversation exceeded the model context limit. Try again in a new conversation.',
    errorAgentAuth: 'Provider sign-in failed. Sign in again and retry.',
    errorAgentRateLimit: 'Provider rate limit reached. Please try again later.',
    errorAgentTransport: 'Connection to the provider was interrupted. Please try again.',
    errorAgentInvalidPermission:
      'The provider does not support the current permission setting. Adjust it and try again.',
    errorAgentTurnLimit: 'The concurrent turn limit has been reached. Please try again later.',
    errorAgentDaemonRestarted: 'The local service restarted. Please try again.',
    errorAgentSessionBusy: 'The agent is currently running. Please try again later.',
    errorRequestFailed: 'Unable to complete the request. Please try again.',
    errorRunFailed: 'Unable to complete this run. Please try again.',
    errorQueuePaused:
      'The previous turn did not finish. Resume the queue to keep sending messages.',
    errorQueueDaemonRestarted:
      'The local service restarted. Resume the queue to keep sending messages.',
    errorQueueSendFailed: 'Unable to send the queued message. Resume the queue and try again.',
    errorToolFailed: 'Unable to complete this tool call. Please try again.',
    workspaceLookupMissing:
      'File not found. Verify that it still exists, or open it from Conversation resources.',
    workspaceLookupDenied:
      'Unable to access this file. Select the file or its folder from Conversation resources.',
    workspaceLookupAmbiguous:
      'Multiple matching file locations were found. Use a full path, or open it from Conversation resources.',
    workspaceLookupIncomplete:
      'Unable to determine the file location. Use a full path, or open it from Conversation resources.',
    workspaceLinkLocalOnly: 'Please use a local file path',
    workspaceLinkNoParentTraversal: 'Please use a file path without parent directory traversal',
    invalidWebUrl: 'Invalid web address',
    fileOutsideWorkspace: 'This file is outside the current working directory',
    uncertainSendOnClose: 'Send confirmation was not received before the app closed',
    queueUpdatedReorder: 'The queue was updated. Please reorder again.',
    importConversationFailed: 'Unable to import this conversation. Please try again.',
    subscribeConversationFailed: 'Unable to subscribe to the conversation',
    snapshotOlderThanEvents: 'The conversation snapshot is older than the received events',
    sideTabLimitReached:
      'You can open up to {max} content tabs in the side workspace. Close a tab first.',
    uncertainSideCreateOnClose:
      'Side conversation creation was not confirmed before the app closed',
    uncertainCreateOrSendOnClose:
      'Creation or send confirmation was not received before the app closed',
    syncCreatedConversationFailed: 'Unable to sync the created conversation. Please try again.',
    pastedFilename: 'pasted-text.txt',
    queueEditAttachmentsPending:
      'Finish or remove pending attachments in the current draft before editing a queued message.',
  },
});
