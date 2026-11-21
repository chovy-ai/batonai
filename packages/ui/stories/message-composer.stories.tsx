import type { Meta, StoryObj } from '@storybook/react-vite';
import { longConversationHistory } from './conversation-preview-turns';
import { MessageComposerWorkbench } from './message-composer-workbench';

interface WorkbenchArgs {
  fixture: 'default' | 'long-history';
}

const meta = {
  title: 'Components/Agent 对话模块',
  id: 'components-message-composer',
  tags: ['catalog'],
  parameters: { controls: { disable: true } },
} satisfies Meta<WorkbenchArgs>;
export default meta;

export const Workbench: StoryObj<WorkbenchArgs> = {
  args: { fixture: 'default' },
  argTypes: { fixture: { table: { disable: true }, control: false } },
  // Browser tests exercise long histories through the same workbench.
  render: ({ fixture }) => (
    <MessageComposerWorkbench
      key={fixture}
      initialTurns={fixture === 'long-history' ? longConversationHistory : undefined}
    />
  ),
};
