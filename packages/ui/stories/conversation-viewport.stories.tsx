import {
  Button,
  ConversationMarkdown,
  ConversationToolDetails,
  ConversationViewport,
  type ConversationViewportPosition,
  Image,
  Input,
} from '@batonai/ui/components';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useMemo, useRef, useState } from 'react';

const timelineMeta = { title: 'Components/Conversation Viewport' } satisfies Meta;
export default timelineMeta;

const starterRows = Array.from({ length: 38 }, (_, index) => `turn-${index + 11}`);
const earlierRows = Array.from({ length: 10 }, (_, index) => `turn-${index + 1}`);
const otherRows = ['other-turn'];
const mediaSource =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';
const wrappedPrompt = Array.from(
  { length: 42 },
  (_, index) =>
    `Sentence ${index + 1} stays visible when the resource panel changes the reading width.`,
).join(' ');

function TimelineFixture() {
  const [showHistory, setShowHistory] = useState(false);
  const [showOther, setShowOther] = useState(false);
  const [showMedia, setShowMedia] = useState(false);
  const [showLongPrompt, setShowLongPrompt] = useState(false);
  const [showResources, setShowResources] = useState(false);
  const [removed, setRemoved] = useState(false);
  const positions = useRef(new Map<boolean, ConversationViewportPosition | undefined>());
  const itemIds = useMemo(() => {
    if (showOther) {
      return otherRows;
    }
    const rows = showHistory ? [...earlierRows, ...starterRows] : starterRows;
    return removed ? rows.filter((id) => id !== 'turn-24') : rows;
  }, [showHistory, showOther, removed]);

  return (
    <div className="flex h-dvh flex-col gap-2 bg-background p-3">
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setShowHistory(true)}>Load earlier turns</Button>
        <Button onClick={() => setShowOther((value) => !value)}>Switch conversation</Button>
        <Button onClick={() => setShowMedia(true)}>Load image</Button>
        <Button onClick={() => setShowLongPrompt(true)}>Show long prompt</Button>
        <Button onClick={() => setShowResources((value) => !value)}>Toggle resources</Button>
        <Button onClick={() => setRemoved(true)}>Remove reading turn</Button>
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1">
          <ConversationViewport
            key={String(showOther)}
            label="Conversation timeline"
            virtualized={itemIds.length > 40}
            estimateItemHeight={78}
            itemIds={itemIds}
            initialPosition={positions.current.get(showOther)}
            onPositionChange={(position) => positions.current.set(showOther, position)}
            renderItem={(id) => (
              <div className="min-h-16">
                {id === 'turn-23' && showMedia && (
                  <Image className="block w-56" src={mediaSource} alt="Timeline fixture" />
                )}
                <ConversationMarkdown text={`Reading marker ${id}`} />
                {id === 'turn-24' && showLongPrompt && (
                  <ConversationMarkdown text={wrappedPrompt} />
                )}
                {id === 'turn-24' && (
                  <ConversationToolDetails
                    title="Fixture tool"
                    output={'Tool output\n'.repeat(24)}
                  />
                )}
              </div>
            )}
          />
        </div>
        {showResources && <aside className="w-80 max-w-[45%] shrink-0 bg-sidebar">Resources</aside>}
      </div>
      <Input aria-label="Draft" placeholder="Draft" />
    </div>
  );
}

export const DynamicHistory: StoryObj = { render: () => <TimelineFixture /> };
