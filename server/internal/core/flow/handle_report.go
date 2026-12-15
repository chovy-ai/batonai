package flow

import (
	"context"
	"fmt"
	"time"

	convcontract "github.com/chovy-ai/batonai/server/internal/core/modules/conversation/contract"
	sbcontract "github.com/chovy-ai/batonai/server/internal/core/modules/sandbox/contract"
)

// HandleReportHello processes a sandbox Hello uplink frame:
// monotonically updates the sandbox's executor instance (C19), runs restart recovery if the
// instance advanced (§7.6), and computes per-session Resume cursors (§6.2).
func (f *Flows) HandleReportHello(
	ctx context.Context,
	sandboxID, instanceID string,
	startedAt time.Time,
	floors []convcontract.SessionFloor,
) ([]convcontract.SessionCursor, error) {
	if instanceID != "" && !startedAt.IsZero() {
		res, err := f.Sandboxes.RecordInstance(ctx, sandboxID, sbcontract.ExecutorInstance{
			InstanceID: instanceID,
			StartedAt:  startedAt,
		})
		if err != nil {
			return nil, fmt.Errorf("record sandbox executor instance: %w", err)
		}
		if res.Advanced {
			if err := f.Conversations.RecoverExecutorRestart(ctx, sandboxID, instanceID); err != nil {
				return nil, fmt.Errorf("recover conversations after executor restart: %w", err)
			}
		}
	}
	cursors, err := f.Conversations.HandleHello(ctx, sandboxID, instanceID, floors)
	if err != nil {
		return nil, fmt.Errorf("handle conversation hello: %w", err)
	}
	return cursors, nil
}

// HandleReportEvents verifies that the incoming Events batch belongs to the sandbox's current
// (or accepted) executor instance and forwards ingestion to conversation (§5.3, §7.3).
func (f *Flows) HandleReportEvents(
	ctx context.Context,
	sandboxID, instanceID string,
	sessions []convcontract.SessionEvents,
) ([]convcontract.SessionCursor, error) {
	cursors, err := f.Conversations.HandleEvents(ctx, sandboxID, instanceID, sessions)
	if err != nil {
		return nil, fmt.Errorf("handle conversation events: %w", err)
	}
	return cursors, nil
}
