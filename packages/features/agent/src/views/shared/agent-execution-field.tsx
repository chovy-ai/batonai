import { useTranslator } from '@batonai/ui';
import {
  Button,
  ChoiceList,
  Combobox,
  Command,
  PropertyRow,
  Select,
  SettingsRow,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import type { AgentExecutionField as Field } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { useAgentExecutionField } from './use-agent-execution-field';

interface AgentExecutionFieldProps {
  agentId?: string;
  draftKey?: string;
  field: Field;
  appearance: 'settings' | 'property' | 'create';
}

export const AgentExecutionField = observer(function AgentExecutionField({
  agentId,
  draftKey,
  field,
  appearance,
}: AgentExecutionFieldProps) {
  const t = useTranslator(agentMessages);
  const data = useAgentExecutionField(field, appearance, agentId, draftKey);
  if (!data) {
    return null;
  }
  const {
    label,
    current,
    Icon,
    selected,
    open,
    readOnly,
    options,
    changeOpen,
    select,
    retry,
    loadStatus,
    errorMessage,
  } = data;
  const model = field === 'model';
  const error = model && loadStatus === 'error' && (
    <div className="grid gap-1 px-2 py-1 text-caption text-muted-foreground">
      <p role="alert">{t('loadModelsFailed', { message: errorMessage ?? '' })}</p>
      <div>
        <Button size="xs" variant="outline" onClick={retry}>
          {t('retry')}
        </Button>
      </div>
    </div>
  );
  if (appearance === 'property') {
    return (
      <PropertyRow
        label={label}
        density="compact"
        value={current}
        icon={Icon && <Icon />}
        readOnly={readOnly}
        open={open}
        onOpenChange={changeOpen}
        editor={
          model ? (
            <>
              {error}
              <Command
                label={t('searchModels')}
                placeholder={t('searchModels')}
                options={options}
                selectedValue={selected}
                onSelect={select}
                loading={loadStatus === 'loading'}
                autoFocus
              />
            </>
          ) : (
            <div className="p-2">
              <ChoiceList label={label} value={selected} options={options} onValueChange={select} />
            </div>
          )
        }
      />
    );
  }

  let control = <span className="text-label">{current}</span>;
  if (!readOnly) {
    control = model ? (
      <Combobox
        label={label}
        options={options}
        value={selected}
        selectedLabel={current}
        open={open}
        onOpenChange={changeOpen}
        onValueChange={select}
        loading={loadStatus === 'loading'}
      />
    ) : (
      <Select
        aria-label={label}
        options={options}
        value={selected}
        selectedLabel={current}
        selectedIcon={
          Icon && (
            <span className="flex items-center gap-2">
              <Icon size={16} />
              {current}
            </span>
          )
        }
        onValueChange={select}
      />
    );
  }
  if (appearance === 'create') {
    return field === 'permissionMode' ? (
      <div className="p-4">
        <ChoiceList label={label} options={options} value={selected} onValueChange={select} />
      </div>
    ) : (
      <div className="grid gap-2">
        <span className="text-label font-medium">{label}</span>
        {control}
        {error}
      </div>
    );
  }
  return (
    <SettingsRow label={label}>
      <div className="grid w-full gap-1 sm:w-76">
        {control}
        {error}
      </div>
    </SettingsRow>
  );
});
