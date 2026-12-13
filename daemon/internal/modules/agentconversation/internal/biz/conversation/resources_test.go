package conversation

import (
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
)

func TestStoredUsageKeepsStoredFields(t *testing.T) {
	t.Parallel()
	zero := int64(0)
	usage := storedUsage(&contract.Usage{
		InputTokens: 1, CachedInputTokens: 2, OutputTokens: 3, ReasoningTokens: 4, CostUSD: 0.5,
		Context: &contract.ContextUsage{UsedTokens: 9, LimitTokens: &zero, Model: "m"},
	})
	if usage.Context == nil || usage.Context.LimitTokens != nil || usage.Context.UsedTokens != 9 || usage.InputTokens != 1 {
		t.Fatalf("stored usage = %+v", usage)
	}
	limit := int64(100)
	usage = storedUsage(&contract.Usage{Context: &contract.ContextUsage{LimitTokens: &limit}})
	if usage.Context.LimitTokens == nil || *usage.Context.LimitTokens != 100 || usage.Context.LimitTokens == &limit {
		t.Fatalf("positive limit not copied: %+v", usage.Context)
	}
}

func TestTurnResourceCopiesRow(t *testing.T) {
	t.Parallel()
	limit := int64(7)
	row := TurnRow{
		ID: "t", Seq: 2, Status: contract.TurnFailed, Reason: &contract.Reason{Code: 202010, Msg: "x"},
		Usage:     &contract.Usage{InputTokens: 1, Context: &contract.ContextUsage{UsedTokens: 3, LimitTokens: &limit}},
		StartedAt: 1_000, EndedAt: 2_000,
	}
	out := row.Resource()
	if out.Index != 2 || out.CompletedAt == nil || out.CompletedAt.UnixMilli() != 2_000 || out.Reason.Code != 202010 {
		t.Fatalf("resource = %+v", out)
	}
	*out.Usage.Context.LimitTokens = 8
	out.Reason.Msg = "y"
	if limit != 7 || row.Reason.Msg != "x" {
		t.Fatal("resource aliases the row")
	}
	if running := (&TurnRow{Status: contract.TurnRunning}).Resource(); running.CompletedAt != nil || running.Usage != nil || running.Reason != nil {
		t.Fatalf("running resource = %+v", running)
	}
}

func TestAffectsSummary(t *testing.T) {
	t.Parallel()
	cases := []struct {
		typ     string
		payload any
		want    bool
	}{
		{contract.EventTurnStarted, nil, true},
		{contract.EventMessageCreated, nil, false},
		{contract.EventItemStarted, &contract.Item{Kind: contract.ItemBackgroundTask}, true},
		{contract.EventItemCompleted, &contract.Item{Kind: contract.ItemAssistantText}, false},
		{contract.EventItemStarted, &contract.DelegationEntry{}, true},
		{contract.EventItemUpdated, &contract.Item{Kind: contract.ItemBackgroundTask}, false},
	}
	for _, c := range cases {
		if got := affectsSummary(c.typ, c.payload); got != c.want {
			t.Errorf("affectsSummary(%s, %T) = %v, want %v", c.typ, c.payload, got, c.want)
		}
	}
}
