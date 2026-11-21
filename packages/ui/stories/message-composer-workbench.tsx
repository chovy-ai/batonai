import { usePersistCallback } from '@batonai/ui';
import {
  Button,
  type ComposerAction,
  type ComposerAttachment,
  type ComposerModelProvider,
  type ComposerModelValue,
  type ComposerUsageDetails,
  ConversationComposer,
  type ConversationComposerProps,
  ConversationLayout,
} from '@batonai/ui/components';
import { Bot, ClaudeLogo, LockOpen, OpenAIBlossom, ShieldCheck } from '@batonai/ui/icons';
import { useMemo, useRef, useState } from 'react';
import { CatalogPage } from './catalog-layout';
import { composerReferenceExamples } from './composer-reference-examples';
import type { ConversationTurn } from './conversation/preview-conversation-types';
import { PreviewTranscript } from './conversation/preview-transcript';
import { conversationHistory } from './conversation-preview-turns';
import { useConversationPreview } from './use-conversation-preview';

const permissions = [
  { value: 'default', label: '请求批准', icon: <ShieldCheck /> },
  { value: 'auto', label: '帮我批准', icon: <Bot /> },
  {
    value: 'full_access',
    label: '完全访问权限',
    selectedLabel: '完全访问',
    icon: <LockOpen />,
  },
];
const standardEfforts = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
] as const;
const claudeEfforts = [...standardEfforts, { value: 'xhigh', label: 'Extra High' }];
const modelProviders = [
  {
    id: 'claude',
    label: 'Claude Code',
    icon: <ClaudeLogo size={16} aria-hidden="true" />,
    models: [
      { id: 'opus-5.5', label: 'Claude Opus 5.5', efforts: claudeEfforts, defaultEffort: 'medium' },
      {
        id: 'sonnet-5.5',
        label: 'Claude Sonnet 5.5',
        efforts: standardEfforts,
        defaultEffort: 'medium',
      },
      {
        id: 'fable-5.2',
        label: 'Claude Fable 5.2',
        shortLabel: 'Fable 5.2',
        efforts: [...claudeEfforts, { value: 'max', label: 'Max' }],
        defaultEffort: 'medium',
      },
      {
        id: 'haiku-5.5',
        label: 'Claude Haiku 5.5',
        efforts: standardEfforts.slice(0, 2),
        defaultEffort: 'medium',
      },
      { id: 'sonnet-4.6', label: 'Claude Sonnet 4.6', hiddenByDefault: true },
    ],
  },
  {
    id: 'codex',
    label: 'Codex',
    icon: (
      <span className="flex size-4 shrink-0 items-center justify-center overflow-hidden">
        <OpenAIBlossom size={32} aria-hidden="true" />
      </span>
    ),
    models: [
      {
        id: 'gpt-5.4',
        label: 'GPT-5.4',
        efforts: standardEfforts,
        defaultEffort: 'medium',
      },
      {
        id: 'gpt-5.4-mini',
        label: 'GPT-5.4 Mini',
        efforts: standardEfforts.slice(0, 2),
        defaultEffort: 'low',
      },
      {
        id: 'gpt-5.3-codex',
        label: 'GPT-5.3 Codex',
        hiddenByDefault: true,
        efforts: standardEfforts,
        defaultEffort: 'high',
      },
    ],
  },
] satisfies readonly ComposerModelProvider[];
const usage = {
  context: { usedTokens: 200_134, limitTokens: 475_000 },
  weeklyQuota: { remainingPercent: 83, resetAt: '2026-11-25T11:35:00+08:00' },
} satisfies ComposerUsageDetails;

export function MessageComposerWorkbench({
  initialTurns = conversationHistory,
}: {
  initialTurns?: readonly ConversationTurn[];
}) {
  const [draft, setDraft] = useState('');
  const [sentCount, setSentCount] = useState(0);
  const [attachments, setAttachments] = useState<ComposerAttachment[]>([]);
  const [permission, setPermission] = useState('default');
  const [model, setModel] = useState<ComposerModelValue>({
    providerId: 'claude',
    modelId: 'fable-5.2',
    effort: 'high',
  });
  const fileSequence = useRef(0);
  const { turns, running, start, stop, fork, inFork, returnToOriginal } =
    useConversationPreview(initialTurns);
  const canSend = draft.trim().length > 0 || attachments.length > 0;

  const send = usePersistCallback(() => {
    if (
      !canSend ||
      !start(
        draft,
        attachments.map(({ name }) => name),
      )
    ) {
      return;
    }
    setSentCount((count) => count + 1);
    setDraft('');
    setAttachments([]);
  });
  const addFiles = usePersistCallback((files: readonly File[]) => {
    const added = files.map((file) => ({ id: String(++fileSequence.current), name: file.name }));
    setAttachments((current) => [...current, ...added]);
  });
  const removeAttachment = usePersistCallback((id: string) => {
    setAttachments((current) => current.filter((item) => item.id !== id));
  });

  const submitAction = useMemo<ComposerAction>(
    () =>
      running
        ? { label: '停止', onActivate: stop, status: 'ready', intent: 'stop' }
        : { label: '发送', onActivate: send, status: canSend ? 'ready' : 'disabled' },
    [canSend, running, stop],
  );
  const permissionSelection = useMemo(
    () => ({
      value: permission,
      options: permissions,
      selectedLabel: permissions.find((option) => option.value === permission)?.selectedLabel,
      onValueChange: setPermission,
    }),
    [permission],
  );
  const modelSelection = useMemo(
    () => ({ value: model, providers: modelProviders, onValueChange: setModel }),
    [model],
  );
  const composer = useMemo<ConversationComposerProps>(
    () => ({
      label: '撰写消息',
      value: draft,
      onValueChange: setDraft,
      placeholder: '描述你想完成的工作',
      submitAction,
      attachments,
      onFilesAdded: addFiles,
      onRemoveAttachment: removeAttachment,
      references: composerReferenceExamples,
      permission: permissionSelection,
      model: modelSelection,
      usage,
      feedback: (
        <p role="status" className="sr-only">
          {sentCount > 0 && `已发送 ${sentCount} 条样例消息`}
        </p>
      ),
    }),
    [draft, submitAction, attachments, permissionSelection, modelSelection, sentCount],
  );

  return (
    <CatalogPage title="Agent 对话模块">
      {inFork && (
        <Button variant="outline" size="sm" onClick={returnToOriginal} disabled={running}>
          返回原对话
        </Button>
      )}
      <div className="h-[clamp(25rem,calc(100dvh-12rem),50rem)] max-w-3xl sm:h-[clamp(25rem,calc(100dvh-8rem),50rem)]">
        <ConversationLayout
          transcript={<PreviewTranscript turns={turns} onForkTurn={running ? undefined : fork} />}
          composer={<ConversationComposer {...composer} />}
        />
      </div>
    </CatalogPage>
  );
}
