import type { Meta, StoryObj } from '@storybook/react-vite';
import { VideoPreview } from '../src/components';

const meta = {
  title: 'Conversation/Video preview',
  component: VideoPreview,
  args: { name: 'Recording', src: new URL('../browser/assets/preview.mp4', import.meta.url).href },
  decorators: [
    (Story) => (
      <div className="w-90 max-w-full p-3">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof VideoPreview>;
export default meta;
export const Playable: StoryObj<typeof meta> = {};
export const Unavailable: StoryObj<typeof meta> = { args: { src: 'data:video/mp4;base64,AA==' } };
