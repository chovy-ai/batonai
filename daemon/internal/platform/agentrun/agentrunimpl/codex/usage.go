package codex

import (
	"context"
	"encoding/json"
	"fmt"
	"maps"
	"slices"
	"strconv"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun/agentrunimpl/adapter"
)

type rateLimit struct {
	Used     *float64        `json:"usedPercent"`
	Minutes  *int            `json:"windowDurationMins"`
	ResetsAt json.RawMessage `json:"resetsAt"`
}

type limitBucket struct {
	Plan      string    `json:"planType"`
	Primary   rateLimit `json:"primary"`
	Secondary rateLimit `json:"secondary"`
}

// ReadAccountUsage reads quotas without starting a model execution.
func (a *Adapter) ReadAccountUsage(ctx context.Context, _ agentrun.UsageScope) (agentrun.AccountUsage, error) {
	_, server, err := a.getServer(ctx)
	if err != nil {
		return agentrun.AccountUsage{}, err
	}
	raw, err := server.call(ctx, "account/rateLimits/read", map[string]any{})
	if err != nil {
		return agentrun.AccountUsage{}, fmt.Errorf("read codex account quotas: %w", err)
	}
	var reply struct {
		Default limitBucket            `json:"rateLimits"`
		Buckets map[string]limitBucket `json:"rateLimitsByLimitId"`
	}
	if err := json.Unmarshal(raw, &reply); err != nil {
		return agentrun.AccountUsage{}, fmt.Errorf("decode codex account quotas: %w", err)
	}
	buckets := reply.Buckets
	if len(buckets) == 0 {
		buckets = map[string]limitBucket{"codex": reply.Default}
	}
	var usage agentrun.AccountUsage
	for _, id := range slices.Sorted(maps.Keys(buckets)) {
		bucket := buckets[id]
		if usage.Plan == "" {
			usage.Plan = bucket.Plan
		}
		usage.Windows = appendRateLimit(usage.Windows, id, "primary", bucket.Primary)
		usage.Windows = appendRateLimit(usage.Windows, id, "secondary", bucket.Secondary)
	}
	return usage, nil
}

func appendRateLimit(windows []agentrun.UsageWindow, bucket, key string, value rateLimit) []agentrun.UsageWindow {
	label := key
	if value.Minutes != nil && *value.Minutes > 0 {
		minutes := *value.Minutes
		switch {
		case minutes%1440 == 0:
			label = strconv.Itoa(minutes/1440) + "d"
		case minutes%60 == 0:
			label = strconv.Itoa(minutes/60) + "h"
		default:
			label = strconv.Itoa(minutes) + "m"
		}
	}
	if bucket != "codex" {
		label = bucket + " · " + label
	}
	if window, ok := adapter.UsageWindow(bucket+":"+key, label, value.Used, value.ResetsAt); ok {
		return append(windows, window)
	}
	return windows
}
