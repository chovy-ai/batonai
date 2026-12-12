import type { Meta, StoryObj } from '@storybook/react-vite';
import { Workbench as DateAndTime } from './date-and-time.stories';

// Preserve existing links to the combined workbench after the split.
const meta = {
  id: 'components-dates-and-details',
  title: 'Components/Date and Time',
  tags: ['catalog', '!dev', '!test', '!manifest'],
  parameters: { catalogNavigationId: 'components-date-and-time--workbench' },
} satisfies Meta;
export default meta;

export const Workbench: StoryObj<typeof meta> = { render: DateAndTime.render };
