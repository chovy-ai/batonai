import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
  Input,
  Label,
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type ChangeEvent, useEffect, useState } from 'react';
import { IMemoryService } from '../memory/memory.interface';
import {
  AUTO_OPTION_VALUE,
  DREAMING_HOURS,
  formatScheduleHour,
  isKnownProvider,
  REASONING_EFFORTS,
} from './memory-format';
import { memoryMessages } from './memory-i18n';

export interface MemorySettingsDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
}

export const MemorySettingsDialog = observer(function MemorySettingsDialog({
  open,
  onOpenChange,
}: MemorySettingsDialogProps) {
  const memory = useService(IMemoryService);
  const t = useTranslator(memoryMessages);
  const [provider, setProvider] = useState(memory.model.settings.dreamingProvider);
  const [model, setModel] = useState(memory.model.settings.dreamingModel);
  const [effort, setEffort] = useState(memory.model.settings.dreamingReasoningEffort);
  const [hour, setHour] = useState(memory.model.settings.dreamingHour);

  useEffect(() => {
    if (!open) {
      return;
    }
    const current = memory.model.settings;
    setProvider(current.dreamingProvider);
    setModel(current.dreamingModel);
    setEffort(current.dreamingReasoningEffort);
    setHour(current.dreamingHour);
    if (isKnownProvider(current.dreamingProvider)) {
      void memory.loadProviderModels(current.dreamingProvider);
    }
  }, [memory, memory.model.settings, open]);

  const handleProviderChange = usePersistCallback((value: string | null) => {
    const next = !value || value === AUTO_OPTION_VALUE ? '' : value;
    setProvider(next);
    setModel('');
    if (isKnownProvider(next)) {
      void memory.loadProviderModels(next);
    }
  });
  const handleModelSelect = usePersistCallback((value: string | null) => {
    setModel(!value || value === AUTO_OPTION_VALUE ? '' : value);
  });
  const handleModelInputChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setModel(event.target.value);
  });
  const handleEffortChange = usePersistCallback((value: string | null) => {
    setEffort(!value || value === AUTO_OPTION_VALUE ? '' : value);
  });
  const handleHourChange = usePersistCallback((value: string | null) => {
    const parsed = Number.parseInt(value ?? '3', 10);
    if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 23) {
      setHour(parsed);
    }
  });
  const handleSave = usePersistCallback(() => {
    void memory
      .saveSettings({
        dreamingProvider: provider.trim(),
        dreamingModel: model.trim(),
        dreamingReasoningEffort: effort.trim(),
        dreamingHour: hour,
      })
      .then((ok) => {
        if (ok) {
          onOpenChange(false);
        }
      });
  });
  const handleCancel = usePersistCallback(() => onOpenChange(false));

  const availableModels = isKnownProvider(provider)
    ? (memory.model.modelsByProvider[provider] ?? [])
    : [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t('settingsTitle')}</DialogTitle>
          <DialogDescription>{t('settingsDescription')}</DialogDescription>
        </DialogHeader>
        <DialogPanel className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label>{t('providerLabel')}</Label>
            <Select value={provider || AUTO_OPTION_VALUE} onValueChange={handleProviderChange}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectPopup>
                <SelectItem value={AUTO_OPTION_VALUE}>{t('providerAuto')}</SelectItem>
                {memory.model.providers.map((item) => (
                  <SelectItem key={item.provider} value={item.provider}>
                    {item.provider}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>{t('modelLabel')}</Label>
            {availableModels.length > 0 ? (
              <Select value={model || AUTO_OPTION_VALUE} onValueChange={handleModelSelect}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectPopup>
                  <SelectItem value={AUTO_OPTION_VALUE}>{t('modelAuto')}</SelectItem>
                  {availableModels.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.name || item.id}
                    </SelectItem>
                  ))}
                </SelectPopup>
              </Select>
            ) : (
              <Input
                value={model}
                placeholder={t('modelPlaceholder')}
                onChange={handleModelInputChange}
              />
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label>{t('reasoningLabel')}</Label>
              <Select value={effort || AUTO_OPTION_VALUE} onValueChange={handleEffortChange}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectPopup>
                  <SelectItem value={AUTO_OPTION_VALUE}>{t('reasoningAuto')}</SelectItem>
                  {REASONING_EFFORTS.map((item) => (
                    <SelectItem key={item} value={item}>
                      {item}
                    </SelectItem>
                  ))}
                </SelectPopup>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>{t('hourLabel')}</Label>
              <Select value={String(hour)} onValueChange={handleHourChange}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectPopup>
                  {DREAMING_HOURS.map((item) => (
                    <SelectItem key={item} value={String(item)}>
                      {formatScheduleHour(item)}
                    </SelectItem>
                  ))}
                </SelectPopup>
              </Select>
            </div>
          </div>
        </DialogPanel>
        <DialogFooter>
          <Button variant="ghost" onClick={handleCancel}>
            {t('cancel')}
          </Button>
          <Button disabled={memory.model.savingSettings} onClick={handleSave}>
            {memory.model.savingSettings ? t('saving') : t('save')}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
});
