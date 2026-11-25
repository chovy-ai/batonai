import { useTranslator } from '@batonai/ui';
import { Button, Carousel, GuideEmptyState } from '@batonai/ui/components';
import { BookOpen, Bot, Check, Plus } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { agentMessages } from '../i18n';
import { skillColumnLabelKeys } from './skill-list-design';

const columnKeys = Object.values(skillColumnLabelKeys);

export const SkillListGuide = observer(function SkillListGuide({
  onCreate,
}: {
  onCreate: () => void;
}) {
  const t = useTranslator(agentMessages);
  const columns = useMemo(() => columnKeys.map((key) => t(key)), [t]);
  const slides = useMemo(
    () => [
      {
        id: 'assign',
        title: t('guideSkillSlideTitle'),
        description: t('guideSkillSlideDescription'),
        content: (
          <div className="grid w-full gap-2 rounded-lg border border-border bg-card p-3">
            <div className="flex items-center gap-2 font-mono text-label font-medium">
              <BookOpen size={14} /> a11y-review
            </div>
            <p className="text-caption text-muted-foreground">{t('guideSkillSampleDescription')}</p>
            <ul className="grid gap-2 border-t border-border pt-2 text-caption">
              <li className="flex items-center gap-2">
                <Bot size={14} /> {t('guideSkillSampleAgent1')}
                <Check size={14} className="ml-auto text-success-foreground" />
              </li>
              <li className="flex items-center gap-2">
                <Bot size={14} /> {t('guideSkillSampleAgent2')}
                <Check size={14} className="ml-auto text-success-foreground" />
              </li>
            </ul>
          </div>
        ),
      },
    ],
    [t],
  );

  return (
    <GuideEmptyState
      label={t('skill')}
      icon={<BookOpen size={14} />}
      title={t('guideSkillTitle')}
      description={t('guideSkillDescription')}
      columns={columns}
      action={
        <Button onClick={onCreate}>
          <Plus />
          {t('createSkill')}
        </Button>
      }
      illustration={<Carousel label={t('guideSkillCarouselLabel')} slides={slides} />}
    />
  );
});
