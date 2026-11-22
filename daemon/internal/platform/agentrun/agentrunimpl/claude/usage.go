package claude

import (
	"context"
	"encoding/json"
	"fmt"
	"strconv"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun/agentrunimpl/adapter"
	"github.com/chovy-ai/batonai/daemon/internal/platform/process"
)

type quota struct {
	Label    string          `json:"display_name"`
	Used     *float64        `json:"utilization"`
	ResetsAt json.RawMessage `json:"resets_at"`
}

// ReadAccountUsage reads quotas without starting a model execution.
func (a *Adapter) ReadAccountUsage(ctx context.Context, scope agentrun.UsageScope) (agentrun.AccountUsage, error) {
	path, err := a.executable(ctx)
	if err != nil {
		return agentrun.AccountUsage{}, err
	}
	args := append(claudeBaseArgs(), "--no-session-persistence")
	if scope.NativeRef != "" {
		ref, err := decodeClaudeRef(scope.NativeRef)
		if err != nil {
			return agentrun.AccountUsage{}, err
		}
		if !ref.Pending {
			args = append(args, "--resume", ref.Session)
		}
	}
	proc := &process.Spec{Path: path, Dir: scope.Cwd, Args: args, Env: claudeEnv(path)}
	c, err := a.launch(ctx, proc, claudeRef{}, func(*agentrun.Event) {}, nil, "usage", launchHooks{redact: adapter.ProviderRedactor(proc.Env, nil)})
	if err != nil {
		return agentrun.AccountUsage{}, err
	}
	defer func() {
		if err := c.Close(context.WithoutCancel(ctx)); err != nil {
			a.logger.WarnContext(ctx, "stop claude usage probe", "error", err)
		}
	}()
	raw, err := c.control(ctx, map[string]any{"subtype": "get_usage", "skip_behaviors": true})
	if err != nil {
		return agentrun.AccountUsage{}, fmt.Errorf("read claude account quotas: %w", err)
	}
	return decodeAccountUsage(raw)
}

func decodeAccountUsage(raw json.RawMessage) (agentrun.AccountUsage, error) {
	var reply struct {
		Plan   string `json:"subscription_type"`
		Limits struct {
			FiveHour quota   `json:"five_hour"`
			SevenDay quota   `json:"seven_day"`
			Scoped   []quota `json:"model_scoped"`
		} `json:"rate_limits"`
		Session struct {
			Models map[string]struct {
				Limit int64 `json:"contextWindow"`
			} `json:"model_usage"`
		} `json:"session"`
	}
	if err := json.Unmarshal(raw, &reply); err != nil {
		return agentrun.AccountUsage{}, fmt.Errorf("decode claude account quotas: %w", err)
	}
	usage := agentrun.AccountUsage{Plan: reply.Plan, ModelLimits: make(map[string]int64)}
	record := func(id, label string, value quota) {
		if window, ok := adapter.UsageWindow(id, label, value.Used, value.ResetsAt); ok {
			usage.Windows = append(usage.Windows, window)
		}
	}
	record("five_hour", "5h", reply.Limits.FiveHour)
	record("seven_day", "7d", reply.Limits.SevenDay)
	for i, value := range reply.Limits.Scoped {
		label := value.Label
		if label == "" {
			label = "Model"
		}
		record("model:"+strconv.Itoa(i), label, value)
	}
	for id, model := range reply.Session.Models {
		if model.Limit > 0 {
			usage.ModelLimits[id] = model.Limit
		}
	}
	return usage, nil
}
