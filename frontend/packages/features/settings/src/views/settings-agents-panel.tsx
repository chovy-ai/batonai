import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Alert,
  AlertDescription,
  Button,
  SettingsSection,
  Spinner,
  Textarea,
} from '@batonai/ui/components';
import { Check, RefreshCw } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type ChangeEvent, useEffect, useId, useState } from 'react';
import { AGENT_ROUTER_ID, ISettingsService } from '../settings/contract/settings.interface';
import { SettingsAgentWorkersSection } from './settings-agent-workers-section';
import { settingsMessages } from './settings-i18n';

export const SettingsAgentsPanel = observer(function SettingsAgentsPanel() {
  const settings = useService(ISettingsService);
  const t = useTranslator(settingsMessages);
  const routerFieldId = useId();
  const { agents, agentsLoading, agentsMutating, agentsError } = settings.model;

  const router = agents.find((item) => item.agentId === AGENT_ROUTER_ID);
  const [routerInstructions, setRouterInstructions] = useState(router?.instructions ?? '');
  const [routerSaved, setRouterSaved] = useState(false);

  useEffect(() => {
    setRouterInstructions(router?.instructions ?? '');
    setRouterSaved(false);
  }, [router?.instructions]);

  const handleRefresh = usePersistCallback(() => {
    void settings.refreshAgents();
  });

  const handleRouterChange = usePersistCallback((event: ChangeEvent<HTMLTextAreaElement>) => {
    setRouterInstructions(event.target.value);
    setRouterSaved(false);
  });

  const handleSaveRouter = usePersistCallback(() => {
    void settings.updateRouterInstructions(routerInstructions).then((ok) => {
      if (ok) {
        setRouterSaved(true);
      }
    });
  });

  const routerDirty = router !== undefined && routerInstructions !== router.instructions;

  return (
    <div className="flex flex-col gap-8">
      {agentsError ? (
        <Alert variant="error">
          <AlertDescription>{agentsError}</AlertDescription>
        </Alert>
      ) : null}

      <SettingsSection
        title={t('agentsRouterSection')}
        description={t('agentsRouterHint')}
        action={
          <Button size="xs" variant="outline" disabled={agentsLoading} onClick={handleRefresh}>
            <RefreshCw className="size-3.5" aria-hidden />
            <span>{t('providersRefresh')}</span>
          </Button>
        }
      >
        {agentsLoading && !router ? (
          <div className="flex items-center gap-2 px-4 py-6 text-sm text-muted-foreground">
            <Spinner className="size-4" />
            <span>{t('agentsLoading')}</span>
          </div>
        ) : (
          <div className="flex flex-col gap-3 p-4">
            <div className="flex flex-col gap-1.5 text-xs">
              <label htmlFor={routerFieldId} className="font-medium text-muted-foreground">
                {t('agentsInstructionsLabel')}
              </label>
              <Textarea
                id={routerFieldId}
                rows={5}
                value={routerInstructions}
                onChange={handleRouterChange}
              />
            </div>
            <div className="flex justify-end">
              <Button
                size="sm"
                disabled={agentsMutating || !routerDirty}
                onClick={handleSaveRouter}
              >
                <Check className="size-3.5" aria-hidden />
                <span>{routerSaved && !routerDirty ? t('agentsSaved') : t('agentsSave')}</span>
              </Button>
            </div>
          </div>
        )}
      </SettingsSection>

      <SettingsAgentWorkersSection />
    </div>
  );
});
