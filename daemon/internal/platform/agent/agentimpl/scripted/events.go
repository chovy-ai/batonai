//go:build dev

package scripted

import (
	"encoding/json"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agent"
)

// event converts an emit step into the contract's event. item.completed may omit the kind
// given by an earlier item.started for the same key.
func (c *conn) event(st *scenarioStep) *agent.Event {
	ev := &agent.Event{Type: st.Emit, TurnRef: st.TurnRef, TurnStatus: st.Status}
	switch st.Emit {
	case agent.EventSessionReady:
		ev.NativeRef = st.Text
	case agent.EventItemStarted, agent.EventItemCompleted:
		ev.Item = c.item(st)
	case agent.EventItemDelta:
		ev.Delta = &agent.Delta{Key: st.Key, Text: st.Text}
	case agent.EventRequestCreated:
		ev.Request = st.Request.request()
	case agent.EventRequestWithdrawn:
		ev.Request = &agent.Request{ID: st.Request.ID}
	case agent.EventTurnEnded:
		if ev.TurnStatus == "" {
			ev.TurnStatus = agent.TurnCompleted
		}
		if st.Failure != nil {
			ev.Failure = st.Failure.failure("scripted turn failure")
		}
	case agent.EventTurnStarted, agent.EventSessionExited:
		// the type and TurnRef are all they carry; validate rejects session.exited steps
	}
	return ev
}

func (c *conn) item(st *scenarioStep) *agent.Item {
	if st.Item == nil {
		return &agent.Item{Key: st.Key}
	}
	it := &agent.Item{Key: st.Item.Key, Kind: st.Item.Kind, Status: st.Item.Status, Text: st.Item.Text}
	c.mu.Lock()
	if it.Kind == "" {
		it.Kind = c.kinds[it.Key]
	} else {
		c.kinds[it.Key] = it.Kind
	}
	c.mu.Unlock()
	if it.Status == "" {
		it.Status = agent.ItemInProgress
		if st.Emit == agent.EventItemCompleted {
			it.Status = agent.ItemCompleted
		}
	}
	return it
}

// request builds the contract request from the payload validate decoded.
func (r *scenarioRequest) request() *agent.Request {
	req := &agent.Request{ID: r.ID, Kind: r.Kind, ItemKey: r.ItemKey}
	if r.Kind == agent.RequestQuestion {
		var q scenarioQuestions
		if r.questions != nil {
			q = *r.questions
		}
		for _, item := range q.Questions {
			req.Questions = append(req.Questions, agent.Question{
				ID: item.ID, Header: item.Header, Text: item.Text, Options: item.Options,
				MultiSelect: item.MultiSelect, AllowOther: item.AllowOther, Secret: item.Secret,
			})
		}
		return req
	}
	req.Kind = agent.RequestApproval
	var a scenarioApproval
	if r.approval != nil {
		a = *r.approval
	}
	req.Approval = &agent.Approval{
		Tool: a.Tool, Command: a.Command, WorkDir: a.WorkDir, Paths: a.Paths, Reason: a.Reason, Input: a.Input,
	}
	return req
}

// validate decodes the payload into the shape its kind needs and keeps it for request.
func (r *scenarioRequest) validate() error {
	if len(r.Payload) == 0 {
		return nil
	}
	if r.Kind == agent.RequestQuestion {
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

func (f *scenarioFailure) failure(fallback string) *agent.FailureError {
	msg := f.Message
	if msg == "" {
		msg = fallback
	}
	reason := f.Reason
	if reason == "" {
		reason = agent.FailureProvider
	}
	return &agent.FailureError{Reason: reason, Err: errors.New(msg)}
}
