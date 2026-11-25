import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Alert, Button, ImagePreview, PathText, Spinner } from '@batonai/ui/components';
import { ArrowLeft, RefreshCw } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useEffect, useState } from 'react';
import {
  IAgentConversationService,
  workspaceResourceKey,
} from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';
import { SideHtmlPreview } from './side-html-preview';
import { SidePdfPreview } from './side-pdf-preview';
import { SideTextPreview } from './side-text-preview';

interface WorkspaceFilePreviewProps {
  readonly conversationId: string;
  readonly path: string;
  readonly active: boolean;
  readonly onClose?: () => void;
  readonly line?: number;
  readonly grantId?: string;
}

export const WorkspaceFilePreview = observer(function WorkspaceFilePreview({
  conversationId,
  path,
  active,
  onClose,
  line,
  grantId,
}: WorkspaceFilePreviewProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const resource = service
    .workspace(conversationId)
    ?.files.get(workspaceResourceKey(path, grantId));
  const preview = resource?.status === 'ready' ? resource.value : undefined;
  const blob = preview?.kind === 'image' ? preview.image : undefined;
  const [image, setImage] = useState<{ blob: Blob; url: string }>();
  useEffect(() => {
    if (blob) {
      const url = URL.createObjectURL(blob);
      setImage({ blob, url });
      return () => URL.revokeObjectURL(url);
    }
  }, [blob]);
  const refresh = usePersistCallback(() =>
    service.previewWorkspaceFile(conversationId, path, grantId),
  );
  return (
    <section className="grid min-w-0 gap-2" aria-label={t('workspaceFilePreviewRegion')}>
      <div className="flex min-w-0 items-center gap-2">
        {onClose && (
          <Button size="icon-xs" variant="ghost" aria-label={t('backToFileList')} onClick={onClose}>
            <ArrowLeft aria-hidden="true" />
          </Button>
        )}
        <div className="min-w-0 flex-1">
          <PathText value={path} copyable={false} />
        </div>
        <Button size="icon-xs" variant="ghost" aria-label={t('refreshFile')} onClick={refresh}>
          <RefreshCw aria-hidden="true" />
        </Button>
      </div>
      {line !== undefined && (
        <p className="text-caption text-muted-foreground">{t('lineNumber', { line })}</p>
      )}
      {resource?.status === 'loading' && <Spinner size="sm" aria-label={t('loadingFile')} />}
      {resource?.status === 'error' && (
        <Alert variant="destructive" title={t('previewFileFailed')} announce>
          {resource.error.message}
        </Alert>
      )}
      {preview?.kind === 'text' && (
        <SideTextPreview key={line} text={preview.text} name={path} line={line} />
      )}
      {preview?.kind === 'html' && (
        <SideHtmlPreview key={line} source={preview.text} active={active} line={line} />
      )}
      {(preview?.kind === 'text' || preview?.kind === 'html') && preview.truncated && (
        <p className="text-caption text-muted-foreground">{t('filePreviewTruncated')}</p>
      )}
      {preview?.kind === 'pdf' && (
        <SidePdfPreview
          blob={preview.document}
          name={path.split('/').at(-1) ?? path}
          active={active}
        />
      )}
      {blob && image?.blob === blob && <ImagePreview src={image.url} name={path} />}
    </section>
  );
});
