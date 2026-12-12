import { InstantiationContext } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { memo, useEffect } from 'react';
import { AgentCreatePage } from '../src/views/create/agent-create-page';
import type { AgentConfigFixture } from './agent-config-fixture';

const noop = () => {};
export const AgentCreateScene = memo(function AgentCreateScene({
  fixture,
}: {
  fixture: AgentConfigFixture;
}) {
  useEffect(() => () => fixture.dispose(), [fixture]);
  const changeStep = usePersistCallback((step: 1 | 2 | 3) => {
    if (step !== 3) {
      fixture.feature.updateDraft(fixture.draftKey, { step });
    }
  });
  return (
    <InstantiationContext instantiationService={fixture.container}>
      <div className="h-dvh">
        <AgentCreatePage
          draftKey={fixture.draftKey}
          onStep={changeStep}
          onCancel={noop}
          onOpenAgent={noop}
          onOpenList={noop}
        />
      </div>
    </InstantiationContext>
  );
});
