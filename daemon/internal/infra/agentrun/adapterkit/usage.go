package adapterkit

import (
	"context"
	"encoding/json"
	"math"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
)

// UsageReader reads quota details through a provider's control protocol without sending prompts.
type UsageReader interface {
	ReadAccountUsage(context.Context, agentrun.UsageScope) (agentrun.AccountUsage, error)
}

// UsageWindow accepts a provider-reported percentage and optional reset time.
func UsageWindow(id, label string, used *float64, reset json.RawMessage) (agentrun.UsageWindow, bool) {
	if used == nil || *used < 0 || math.IsInf(*used, 0) || math.IsNaN(*used) {
		return agentrun.UsageWindow{}, false
	}
	return agentrun.UsageWindow{ID: id, Label: label, UsedPercent: min(100, *used), ResetsAt: resetTimestamp(reset)}, true
}

func resetTimestamp(raw json.RawMessage) *time.Time {
	var number int64
	if len(raw) == 0 || string(raw) == "null" {
		return nil
	}
	if json.Unmarshal(raw, &number) == nil && number > 0 {
		reset := time.Unix(number, 0).UTC()
		return &reset
	}
	var text string
	if json.Unmarshal(raw, &text) == nil {
		reset, err := time.Parse(time.RFC3339, text)
		if err == nil {
			return &reset
		}
	}
	return nil
}
