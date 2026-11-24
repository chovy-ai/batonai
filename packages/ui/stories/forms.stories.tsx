import { Button } from '@batonai/ui/components';
import { RotateCcw } from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { CatalogPage, CatalogPanel } from './catalog-layout';
import { FormControlSizes } from './form-control-sizes';
import { FormControlStates } from './form-control-states';
import { FormScenarios } from './form-scenarios';
import { TaskFormExample } from './task-form-example';

const meta = {
  title: 'Components/Forms',
  tags: ['catalog'],
} satisfies Meta;
export default meta;

function FormsWorkbench() {
  const [revision, setRevision] = useState(0);

  return (
    <CatalogPage
      title="表单控件"
      actions={
        <Button variant="ghost" size="sm" onClick={() => setRevision((value) => value + 1)}>
          <RotateCcw aria-hidden="true" />
          重置样例
        </Button>
      }
    >
      <div key={revision} className="@container mx-auto grid w-full min-w-0 max-w-3xl gap-5">
        <CatalogPanel title="交互预览">
          <div className="rounded-lg border border-border bg-composer p-3 @lg:p-4">
            <TaskFormExample />
          </div>
        </CatalogPanel>
        <CatalogPanel title="状态对照">
          <FormControlStates />
        </CatalogPanel>
        <CatalogPanel title="尺寸">
          <div className="min-w-0 border-y border-divider">
            <FormControlSizes />
          </div>
        </CatalogPanel>
        <CatalogPanel title="使用示例">
          <FormScenarios />
        </CatalogPanel>
      </div>
    </CatalogPage>
  );
}

export const Workbench: StoryObj<typeof meta> = { render: () => <FormsWorkbench /> };
