import { useTranslator } from '@batonai/ui';
import { Button, Carousel, GuideEmptyState } from '@batonai/ui/components';
import { Bot, ClipboardList, FileText, Plus, Search } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { type AgentMessageKey, agentMessages } from '../i18n';

const slideDefs: readonly (readonly [
  string,
  AgentMessageKey,
  AgentMessageKey,
  typeof ClipboardList,
])[] = [
  ['review', 'guideAgentReviewTitle', 'guideAgentReviewDetail', ClipboardList],
  ['research', 'guideAgentResearchTitle', 'guideAgentResearchDetail', Search],
  ['docs', 'guideAgentDocsTitle', 'guideAgentDocsDetail', FileText],
];

interface AgentListGuideProps {
  onCreate: () => void;
}

export const AgentListGuide = observer(function AgentListGuide({ onCreate }: AgentListGuideProps) {
  const t = useTranslator(agentMessages);
  const columns = useMemo(
    () => [t('agent'), t('status'), t('provider'), t('model'), t('createdAt')],
    [t],
  );
  const guideSlides = useMemo(
    () =>
      slideDefs.map(([id, titleKey, detailKey, Icon]) => {
        const title = t(titleKey);
        const detail = t(detailKey);
        return {
          id,
          title,
          description: detail,
          content: (
            <div className="w-full rounded-lg border border-border bg-card p-4">
              <p className="flex items-center gap-2 text-body font-medium">
                <Icon />
                {title}
              </p>
              <p className="mt-3 rounded-md border border-border p-3 text-caption">{detail}</p>
            </div>
          ),
        };
      }),
    [t],
  );

  return (
    <GuideEmptyState
      label={t('agent')}
      icon={<Bot />}
      title={t('guideAgentTitle')}
      description={t('guideAgentDescription')}
      columns={columns}
      action={
        <Button onClick={onCreate}>
          <Plus aria-hidden="true" />
          {t('createAgent')}
        </Button>
      }
      illustration={<Carousel label={t('guideAgentCarouselLabel')} slides={guideSlides} />}
    />
  );
});
