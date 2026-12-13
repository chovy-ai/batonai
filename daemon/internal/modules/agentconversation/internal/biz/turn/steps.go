package turn

import (
	"fmt"
	"unicode/utf8"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
)

// Bounded keeps text within limit bytes by replacing its middle with an omission marker,
// cutting only at UTF-8 code point boundaries.
func Bounded(text string, limit int) string {
	if len(text) <= limit {
		return text
	}
	// Leave room for the omission marker.
	half := max((limit-80)/2, 0)
	head, tail := half, len(text)-half
	for head > 0 && !utf8.RuneStart(text[head]) {
		head--
	}
	for tail < len(text) && !utf8.RuneStart(text[tail]) {
		tail++
	}
	return fmt.Sprintf("%s\n… [%d bytes omitted] …\n%s", text[:head], tail-head, text[tail:])
}

// IsStep reports whether item is a step: a top-level command, file_change or tool_call.
func IsStep(item *contract.Item) bool {
	if item.ParentItemID != "" {
		return false
	}
	return item.Kind == contract.ItemCommand || item.Kind == contract.ItemFileChange || item.Kind == contract.ItemToolCall
}

// StepOf summarizes a step without its content.
func StepOf(item *contract.Item) contract.Step {
	out := contract.Step{ID: item.ID, Kind: item.Kind, Status: item.Status, Command: item.Command, ExitCode: item.ExitCode, Tool: item.Tool}
	if item.Changes != nil {
		for i := range *item.Changes {
			out.Paths = append(out.Paths, (*item.Changes)[i].Path)
		}
	}
	return out
}

// StepDetailOf returns a step with its output, input and result bounded by MaxDetailBytes. The
// caller reads and bounds the file changes, which are stored outside the item.
func StepDetailOf(item *contract.Item) contract.StepDetail {
	return contract.StepDetail{
		Step:   StepOf(item),
		Output: Bounded(item.Output, contract.MaxDetailBytes),
		Input:  Bounded(string(item.Input), contract.MaxDetailBytes),
		Result: Bounded(string(item.Result), contract.MaxDetailBytes),
	}
}

// StepPage pages steps after the step ID after (exclusive), at most limit (MaxSteps when limit
// is not positive or larger). An unknown after fails with contract.ErrStepNotFound.
func StepPage(steps []contract.Item, after string, limit int32) (contract.StepPage, error) {
	if limit <= 0 || limit > contract.MaxSteps {
		limit = contract.MaxSteps
	}
	start := 0
	if after != "" {
		found := false
		for i := range steps {
			if steps[i].ID == after {
				start, found = i+1, true
				break
			}
		}
		if !found {
			return contract.StepPage{}, contract.ErrStepNotFound
		}
	}
	end := min(len(steps), start+int(limit))
	out := contract.StepPage{Steps: []contract.Step{}}
	for i := start; i < end; i++ {
		out.Steps = append(out.Steps, StepOf(&steps[i]))
	}
	if end < len(steps) {
		out.NextAfter = steps[end-1].ID
	}
	return out, nil
}

// ResultOf is a turn's outcome with its last non-empty assistant text bounded by MaxResultBytes.
func ResultOf(status contract.TurnStatus, reason *contract.Reason, text string) contract.Result {
	return contract.Result{Status: status, Error: reason, Text: Bounded(text, contract.MaxResultBytes)}
}
