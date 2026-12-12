import {
  Button,
  ConversationDelegationCard,
  ConversationMarkdown,
  ConversationMessage,
  ConversationPlanSteps,
  ConversationToolDetails,
  ConversationTurnBlock,
  ConversationViewport,
  ConversationWorkTimeline,
} from '@batonai/ui/components';
import { ListTodo, Sparkle } from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

const meta = { title: 'Compositions/ConversationTurnActivity' } satisfies Meta;
export default meta;

function TurnActivity() {
  const [settled, setSettled] = useState(false);
  return (
    <div className="flex h-[85vh] flex-col gap-2 bg-background p-4">
      <div className="self-start">
        <Button size="sm" variant="outline" onClick={() => setSettled(true)}>
          Complete turn
        </Button>
      </div>
      <div className="min-h-0 flex-1">
        <ConversationViewport
          label="Conversation activity"
          itemIds={['activity']}
          renderItem={() => (
            <ConversationTurnBlock
              header={
                <ConversationMessage label="Your message" variant="bubble">
                  Check this change.
                </ConversationMessage>
              }
              defaultWorkOpen
              workToggle={{
                label: settled ? 'Worked for 12s' : 'Work',
                summary: 'One failed command',
              }}
              work={
                <ConversationWorkTimeline density="compact">
                  <ConversationToolDetails
                    anchorId="thought"
                    title={settled ? 'Thought' : 'Thinking'}
                    appearance="reasoning"
                    icon={<Sparkle />}
                    status={settled ? 'completed' : 'in_progress'}
                    output={
                      'I am checking the trace.\n\nI will run a local test.\n\nI can compare the results with the workspace.'
                    }
                  />
                  <ConversationMessage label="Agent reply">
                    <ConversationMarkdown text="I’ve found the affected file. I’ll run the checks next." />
                  </ConversationMessage>
                  <ConversationToolDetails
                    anchorId="check"
                    title="Run command"
                    command={'printf "Check output"\nprintf "Second command"'}
                    status={settled ? 'completed' : 'in_progress'}
                    output={settled ? 'Check output\nSecond command' : 'Check output'}
                    exitCode={settled ? 0 : undefined}
                  />
                  <ConversationToolDetails
                    anchorId="failed"
                    title="Run command"
                    command="pnpm test"
                    status="failed"
                    output="Test output is still available."
                    error="The fixture check failed."
                    exitCode={1}
                  />
                  <ConversationToolDetails
                    title="Update plan"
                    icon={<ListTodo />}
                    status="completed"
                  >
                    <ConversationPlanSteps
                      steps={[
                        { content: 'Inspect the affected file', status: 'completed' },
                        { content: 'Check the trace and share the result', status: 'in_progress' },
                      ]}
                    />
                  </ConversationToolDetails>
                </ConversationWorkTimeline>
              }
            >
              <ConversationDelegationCard
                title="Review the change"
                provider="Codex"
                status={settled ? 'completed' : 'running'}
                compact
              />
              {settled && (
                <ConversationMessage label="Agent reply">
                  The check exited successfully.
                </ConversationMessage>
              )}
            </ConversationTurnBlock>
          )}
        />
      </div>
    </div>
  );
}

export const Activity: StoryObj<typeof meta> = { render: () => <TurnActivity /> };
