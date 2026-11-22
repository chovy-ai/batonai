//go:build dev

package scripted

import (
	"encoding/json"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
)

// event converts an emit step into the contract's event. item.completed may omit the kind
// given by an earlier item.started for the same item ID.
func (c *conn) event(st *scenarioStep) (*agentrun.Event, error) {
	ev := &agentrun.Event{Type: st.Emit, TurnRef: st.TurnRef, TurnStatus: st.Status}
	switch st.Emit {
	case agentrun.EventSessionUpdated:
		ev.NativeRef = st.Text
	case agentrun.EventItemStarted, agentrun.EventItemUpdated, agentrun.EventItemCompleted:
		ev.Item = c.item(st)
	case agentrun.EventItemDelta:
		field := st.Field
		if field == "" {
			field = agentrun.DeltaText
		}
		ev.Delta = &agentrun.Delta{ID: st.ID, Field: field, Text: st.Text}
	case agentrun.EventBackgroundTask:
		ev.Task = st.Task
	case agentrun.EventInteractionRequested:
		ev.Interaction = st.Interaction.interaction()
	case agentrun.EventInteractionResolved:
		status := st.Interaction.Status
		if status == "" {
			status = agentrun.InteractionCancelled
		}
		ev.Interaction = &agentrun.Interaction{ID: st.Interaction.ID, Kind: st.Interaction.Kind, Status: status}
	case agentrun.EventTurnCompleted:
		if ev.TurnStatus == "" {
			ev.TurnStatus = agentrun.TurnCompleted
		}
		if st.Failure != nil {
			ev.Failure = st.Failure.failure("scripted turn failure")
		}
	case agentrun.EventTurnStarted:
		ev.TurnStatus = agentrun.TurnRunning
	case agentrun.EventSessionFailed:
		// the type and TurnRef are all they carry; validate rejects session.failed steps
	}
	return ev, c.assignEventIDs(ev)
}

func (c *conn) item(st *scenarioStep) *agentrun.Item {
	if st.Item == nil {
		return &agentrun.Item{ID: st.ID}
	}
	it := *st.Item
	c.mu.Lock()
	if it.Kind == "" {
		it.Kind = c.kinds[it.ID]
	} else {
		c.kinds[it.ID] = it.Kind
	}
	c.mu.Unlock()
	if it.Status == "" {
		it.Status = agentrun.ItemInProgress
		if st.Emit == agentrun.EventItemCompleted {
			it.Status = agentrun.ItemCompleted
		}
	}
	if (it.Kind == agentrun.ItemAssistantText || it.Kind == agentrun.ItemReasoning) && it.Text == nil {
		it.Text = new("")
	}
	if it.Kind == agentrun.ItemFileChange && it.Changes == nil {
		it.Changes = new([]agentrun.FileEdit{})
	}
	return &it
}

// request builds the contract request from the payload validate decoded.
func (r *scenarioInteraction) interaction() *agentrun.Interaction {
	req := &agentrun.Interaction{ID: r.ID, Kind: r.Kind, Status: agentrun.InteractionPending, ItemID: r.ItemID}
	if r.Kind == agentrun.InteractionQuestion {
		var q scenarioQuestions
		if r.questions != nil {
			q = *r.questions
		}
		for _, item := range q.Questions {
			req.Questions = append(req.Questions, agentrun.Question{
				ID: item.ID, Header: item.Header, Text: item.Text, Options: item.Options,
				MultiSelect: item.MultiSelect, AllowOther: item.AllowOther, Secret: item.Secret,
			})
		}
		return req
	}
	req.Kind = agentrun.InteractionApproval
	var a scenarioApproval
	if r.approval != nil {
		a = *r.approval
	}
	req.Approval = &agentrun.Approval{
		Tool: a.Tool, Command: a.Command, Cwd: a.Cwd, Paths: a.Paths, Reason: a.Reason, Input: a.Input,
	}
	return req
}

// validate decodes the payload into the shape its kind needs and keeps it for request.
func (r *scenarioInteraction) validate() error {
	if len(r.Payload) == 0 {
		return nil
	}
	if r.Kind == agentrun.InteractionQuestion {
		r.questions = new(scenarioQuestions)
		if err := json.Unmarshal(r.Payload, r.questions); err != nil {
			return fmt.Errorf("decode question payload: %w", err)
		}
		return nil
	}
	r.approval = new(scenarioApproval)
	if err := json.Unmarshal(r.Payload, r.approval); err != nil {
		return fmt.Errorf("decode approval payload: %w", err)
	}
	return nil
}

func (f *scenarioFailure) failure(fallback string) *agentrun.FailureError {
	msg := f.Msg
	if msg == "" {
		msg = fallback
	}
	reason := f.Reason
	if reason == "" {
		reason = agentrun.FailureProvider
	}
	return &agentrun.FailureError{Reason: reason, Err: errors.New(msg)}
}

func (c *conn) assignEventIDs(ev *agentrun.Event) error {
	var err error
	switch {
	case ev.Item != nil:
		ev.Item.ID, err = c.eventID("item", ev.Item.ID)
		if err == nil {
			ev.Item.ParentItemID, err = c.eventID("item", ev.Item.ParentItemID)
		}
	case ev.Delta != nil:
		ev.Delta.ID, err = c.eventID("item", ev.Delta.ID)
	case ev.Interaction != nil:
		ev.Interaction.ID, err = c.eventID("interaction", ev.Interaction.ID)
		if err == nil {
			ev.Interaction.ItemID, err = c.eventID("item", ev.Interaction.ItemID)
		}
	}
	return err
}

func (c *conn) eventID(kind, alias string) (string, error) {
	if alias == "" {
		return "", nil
	}
	key := kind + ":" + alias
	if existing := c.keys[key]; existing != "" {
		return existing, nil
	}
	id, err := c.adapter.ids.New()
	if err != nil {
		return "", fmt.Errorf("assign scripted %s ID: %w", kind, err)
	}
	c.keys[key] = id.String()
	return id.String(), nil
}
