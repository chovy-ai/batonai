import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import {
  type ComposerAttachmentItem,
  type ComposerTriggerOption,
  formatAttachmentBytes,
  type ImageLightboxItem,
} from '@batonai/ui/components';
import { useMemo } from 'react';
import {
  ISessionBaseService,
  type ISessionModel,
} from '../session-base/contract/session-base.interface';
import {
  type IComposerModel,
  ISessionComposerService,
} from '../session-composer/contract/session-composer.interface';

function formatPastedAttachmentMeta(
  text: string | undefined,
  sizeBytes: number,
): string | undefined {
  if (!text) {
    return undefined;
  }
  const lineCount = text.split('\n').length;
  const linesLabel = `${lineCount}L`;
  const sizeLabel = formatAttachmentBytes(sizeBytes);
  return sizeLabel ? `${linesLabel} · ${sizeLabel}` : linesLabel;
}

export interface SessionComposerSubmitPayload {
  readonly text: string;
  readonly attachments: IComposerModel['attachments'];
}

export interface SessionComposerPreferences {
  readonly sendShortcut: 'modifier_enter' | 'enter' | 'single_line_enter';
  readonly runningAction: 'steer' | 'queue';
}

export function buildComposerLabels(t: (key: never) => string) {
  const tr = t as unknown as (key: string) => string;
  return {
    trigger: {
      compactCommandDesc: tr('compactCommandDesc'),
      clearCommandDesc: tr('clearCommandDesc'),
      commandBadge: tr('commandBadge'),
      skillBadge: tr('skillBadge'),
      folderBadge: tr('folderBadge'),
    },
    menu: {
      filesListboxLabel: tr('filesListboxLabel'),
      commandsListboxLabel: tr('commandsListboxLabel'),
      loadingFiles: tr('loadingFiles'),
      loadingSkills: tr('loadingSkills'),
      noMatchingFiles: tr('noMatchingFiles'),
      noMatchingCommands: tr('noMatchingCommands'),
    },
    primary: {
      send: tr('send'),
      stop: tr('stop'),
      stopping: tr('stopping'),
      steer: tr('steer'),
      queue: tr('queue'),
      saveEdit: tr('saveEdit'),
      steerTooltip: tr('steerTooltip'),
      queueTooltip: tr('queueTooltip'),
    },
  };
}

export function buildComposerTriggerMenuProps(
  listId: string,
  triggers: {
    readonly trigger: { readonly kind: 'mention' | 'command' } | undefined;
    readonly options: readonly ComposerTriggerOption[];
    readonly activeIndex: number;
    readonly loading: boolean;
    readonly setActiveIndex: (index: number) => void;
    readonly handleSelectOption: (option: ComposerTriggerOption) => void;
  },
  labels: ReturnType<typeof buildComposerLabels>['menu'],
) {
  const isCommand = triggers.trigger?.kind === 'command';
  return {
    open: triggers.trigger !== undefined,
    listId,
    items: triggers.options,
    activeIndex: triggers.activeIndex,
    loading: triggers.loading,
    ariaLabel: isCommand ? labels.commandsListboxLabel : labels.filesListboxLabel,
    loadingLabel: isCommand ? labels.loadingSkills : labels.loadingFiles,
    emptyLabel: isCommand ? labels.noMatchingCommands : labels.noMatchingFiles,
    onActiveIndexChange: triggers.setActiveIndex,
    onSelect: triggers.handleSelectOption,
  };
}

/** The editing-queue banner and the quote banner, shown while a quote has no citations. */
export function buildComposerBanners(
  model: IComposerModel,
  labels: { readonly editing: string; readonly cancelEdit: string; readonly clearQuote: string },
  actions: { readonly handleCancelEdit: () => void; readonly handleClearQuote: () => void },
) {
  return {
    editBanner: model.editingSubmissionId
      ? {
          label: labels.editing,
          cancelLabel: labels.cancelEdit,
          onCancel: actions.handleCancelEdit,
        }
      : undefined,
    quoteBanner:
      model.quote && model.citations.length === 0
        ? { text: model.quote, clearLabel: labels.clearQuote, onClear: actions.handleClearQuote }
        : undefined,
  };
}

export function buildComposerPrimaryActions(
  model: IComposerModel,
  session: ISessionModel | undefined,
  runningAction: 'steer' | 'queue',
  labels: ReturnType<typeof buildComposerLabels>['primary'],
  actions: {
    readonly handleSubmit: () => void;
    readonly handleAlternateSubmit: () => void;
    readonly handleInterrupt: () => void;
  },
) {
  return {
    isRunning: session?.isRunning ?? false,
    runId: session?.activeTurnId,
    canSend: model.canSend,
    isEditing: Boolean(model.editingSubmissionId),
    isSending: model.isSending,
    runningAction,
    labels,
    onSubmit: actions.handleSubmit,
    onAlternateSubmit: actions.handleAlternateSubmit,
    onInterrupt: actions.handleInterrupt,
  };
}

export function useSessionComposerActions(
  composerKey: string,
  model: IComposerModel | undefined,
  onSubmitOverride?: (payload: SessionComposerSubmitPayload) => void,
  runningAction: 'steer' | 'queue' = 'steer',
  onPreviewImage?: (src: string, alt?: string, index?: number) => void,
  onPreviewGallery?: (images: readonly ImageLightboxItem[], index: number) => void,
) {
  const composers = useService(ISessionComposerService);
  const sessionBase = useService(ISessionBaseService);
  const handleChange = usePersistCallback((text: string) =>
    composers.setDraftText(composerKey, text),
  );

  const dispatchSubmit = usePersistCallback((alternate: boolean) => {
    const current = composers.composer(composerKey);
    if (!current?.canSend) {
      return;
    }
    if (onSubmitOverride) {
      onSubmitOverride({
        text: current.draftText,
        attachments: [...current.attachments],
      });
      return;
    }
    if (sessionBase.session(composerKey)?.isRunning && !current.editingSubmissionId) {
      const action = alternate ? (runningAction === 'steer' ? 'queue' : 'steer') : runningAction;
      if (action === 'steer') {
        void composers.steer(composerKey);
        return;
      }
    }
    void composers.send(composerKey);
  });

  const handleSubmit = usePersistCallback(() => dispatchSubmit(false));
  const handleAlternateSubmit = usePersistCallback(() => dispatchSubmit(true));
  const handlePasteLargeText = usePersistCallback(
    (text: string) => void composers.addPastedText(composerKey, text),
  );
  const handleSelectFiles = usePersistCallback((files: readonly File[]) => {
    for (const file of files) {
      void composers.addFile(composerKey, file);
    }
  });
  const handleRetryUpload = usePersistCallback((pendingId: string) => {
    void composers.retryUpload(composerKey, pendingId);
  });
  const handleInterrupt = usePersistCallback(() => void sessionBase.interrupt(composerKey));
  const handleCancelEdit = usePersistCallback(() => composers.cancelEdit(composerKey));
  const handleClearQuote = usePersistCallback(() => composers.setQuote(composerKey, undefined));
  const handleRecallLatest = usePersistCallback(() => {
    const latest = sessionBase.session(composerKey)?.queuedSubmissions.at(-1);
    if (!latest) {
      return false;
    }
    composers.startEdit(composerKey, latest.submissionId, latest.input);
    return true;
  });
  const handleRemoveAttachment = usePersistCallback((id: string) => {
    composers.removeAttachment(composerKey, id);
  });
  // Read outside the memo so a URL signed later re-renders the composer with its preview.
  const signedPreviews = (model?.attachments ?? [])
    .map((file) =>
      file.mimeType.startsWith('image/') ? (sessionBase.attachmentUrl(file.resourceId) ?? '') : '',
    )
    .join('\n');

  const attachmentItems = useMemo<readonly ComposerAttachmentItem[]>(() => {
    if (!model) {
      return [];
    }
    const previews = signedPreviews.split('\n');
    const uploaded: ComposerAttachmentItem[] = model.attachments.map((file, index) => {
      const isPasted = model.pastedResourceIds.includes(file.resourceId);
      const pastedText = model.pastedTextByResourceId[file.resourceId];
      return {
        id: file.resourceId,
        name: file.name,
        kind: isPasted ? 'pasted' : file.mimeType.startsWith('image/') ? 'image' : 'file',
        previewUrl: previews[index] || undefined,
        meta: isPasted ? formatPastedAttachmentMeta(pastedText, file.size) : undefined,
        sizeBytes: file.size,
        pastedText,
      };
    });
    const pending: ComposerAttachmentItem[] = model.pendingUploads.map((item) => ({
      id: item.id,
      name: item.name,
      kind: item.mimeType.startsWith('image/') ? 'image' : 'file',
      previewUrl: item.previewUrl,
      sizeBytes: item.size,
      uploadProgress: item.error ? undefined : item.progress,
      uploadError: item.error,
    }));
    const references: ComposerAttachmentItem[] = model.references.map((item) => ({
      id: item.id,
      name: item.label,
      kind: 'file',
    }));
    return [...uploaded, ...pending, ...references];
  }, [
    model,
    model?.attachments,
    model?.pastedResourceIds,
    model?.pastedTextByResourceId,
    model?.pendingUploads,
    model?.references,
    signedPreviews,
  ]);

  const handlePreviewAttachmentImage = usePersistCallback(
    (src: string, alt?: string, index: number = 0) => {
      if (onPreviewGallery) {
        const gallery = attachmentItems
          .filter(
            (item): item is ComposerAttachmentItem & { previewUrl: string } =>
              item.kind === 'image' && Boolean(item.previewUrl),
          )
          .map((item) => ({ src: item.previewUrl, alt: item.name, name: item.name }));
        if (gallery.length > 0) {
          onPreviewGallery(gallery, Math.min(index, gallery.length - 1));
          return;
        }
      }
      onPreviewImage?.(src, alt, index);
    },
  );

  return {
    handleChange,
    handleSubmit,
    handleAlternateSubmit,
    handlePasteLargeText,
    handleSelectFiles,
    handleRetryUpload,
    handleInterrupt,
    handleCancelEdit,
    handleClearQuote,
    handleRecallLatest,
    handleRemoveAttachment,
    handlePreviewAttachmentImage,
    attachmentItems,
  };
}
