import { useTranslator } from '@batonai/ui';
import {
  Badge,
  Button,
  ChoiceList,
  Combobox,
  Command,
  PropertyRow,
  SegmentedControl,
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

const barHeights = ['h-1.5', 'h-2.5', 'h-3.25'];
const propertyValueStyles: Partial<Record<Field, string>> = {
  model: 'font-mono text-task-property',
  provider: 'font-medium',
  reasoningEffort: 'font-medium',
};
const selectedValueStyles: Readonly<Record<string, string>> = {
  'settings.provider': 'flex w-full items-center gap-1.75 text-task-body font-medium',
  'settings.permissionMode': 'flex w-full items-center gap-1.25 text-label',
};
function renderReasoningIcon(value: string) {
  const strength = value === 'low' ? 1 : value === 'medium' ? 2 : value === 'high' ? 3 : 0;
  return (
    <span aria-hidden="true" className="inline-flex h-3.25 items-end gap-0.5">
      {barHeights.map((height, index) => (
        <span
          key={height}
          className={`${height} w-0.75 rounded-sm ${index < strength ? 'bg-accent' : 'bg-muted-foreground/30'}`}
        />
      ))}
    </span>
  );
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
    loadStatus,
  } = data;
  const model = field === 'model';
  const propertyIcon =
    field === 'reasoningEffort' ? renderReasoningIcon(selected) : Icon && <Icon size={14} />;
  const providerBadge = field === 'provider' && (
    <Badge variant="success" size="local" className="relative -left-0.5">
      {t('localProvider')}
    </Badge>
  );
  const selectedIcon = Icon && (
    <span
      className={selectedValueStyles[`${appearance}.${field}`] ?? 'flex w-full items-center gap-2'}
    >
      <Icon size={14} />
      {current}
    </span>
  );
  const error = modelLoadError(data, t, model);
  if (appearance === 'property') {
    return (
      <PropertyRow
        label={label}
        density="inspector"
        value={<span className={propertyValueStyles[field]}>{current}</span>}
        icon={propertyIcon}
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
    control =
      field === 'reasoningEffort' && appearance === 'settings' ? (
        <SegmentedControl label={label} options={options} value={selected} onValueChange={select} />
      ) : model ? (
        <Combobox
          label={label}
          options={options}
          valueAppearance="mono"
          indicator="chevron"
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
          selectedIcon={selectedIcon}
          selectedSuffix={providerBadge}
          showChevron={field !== 'provider' || appearance !== 'settings'}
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
    <SettingsRow label={label} controlWidth="standard">
      <div className="grid w-full gap-1 sm:w-70">
        {control}
        {error}
      </div>
    </SettingsRow>
  );
});

function modelLoadError(
  data: NonNullable<ReturnType<typeof useAgentExecutionField>>,
  t: (key: 'loadModelsFailed' | 'retry', values?: { message: string }) => string,
  model: boolean,
) {
  const { loadStatus, errorMessage, retry } = data;
  return (
    model &&
    loadStatus === 'error' && (
      <div className="grid gap-1 px-2 py-1 text-caption text-muted-foreground">
        <p role="alert">{t('loadModelsFailed', { message: errorMessage ?? '' })}</p>
        <div>
          <Button size="xs" variant="outline" onClick={retry}>
            {t('retry')}
          </Button>
        </div>
      </div>
    )
  );
}
