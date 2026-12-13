//go:build legacy && dev

// Disabled in step 1 of the business-layer rewrite (docs/business-layer-design.md §10, B13): the
// modules it exercises were removed. The step that rebuilds them rewrites it and drops the tag.

package main

import (
	"encoding/json"
	"log/slog"
	"testing"

	agent "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/sessioncontext/sessioncontextimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/stream"
	biz "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	moddelegation "github.com/chovy-ai/batonai/daemon/internal/modules/delegation"
	delegation "github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
)

const delegationScenario = `{
  "version":1,
  "runtime":{"available":true,"version":"fixture"},
  "start":{"native_ref":"fixture"},
  "turns":[
    {"steps":[
      {"emit":"turn.started","turn_ref":"turn-1"},
      {"emit":"interaction.requested","interaction":{"id":"hold","kind":"approval","payload":{"tool":"Bash","input":{}}}},
      {"await_respond":"hold","approved":[{"emit":"item.completed","item":{"item_id":"reply","kind":"assistant_text","text":"result one"}}]},
      {"emit":"turn.completed","status":"completed"}
    ]},
    {"steps":[
      {"emit":"turn.started","turn_ref":"turn-2"},
      {"emit":"item.completed","item":{"item_id":"review","kind":"assistant_text","text":"reviewed"}},
      {"emit":"turn.completed","status":"completed"}
    ]}
  ]
}`

type delegationFixture struct {
	*conversationFixture
	managed *managedFixture
	parent  string
	caller  delegation.Caller
	tasks   delegation.Service
	updates stream.Client
}

func newDelegationFixture(t *testing.T) *delegationFixture {
	t.Helper()
	return newDelegationFixtureWithScenario(t, delegationScenario)
}

func newDelegationFixtureWithScenario(t *testing.T, scenario string) *delegationFixture {
	t.Helper()
	managed := newManagedFixtureWithTurns(t, scenario, 4)
	f := managed.conversation
	logger := slog.New(slog.DiscardHandler)
	module := moddelegation.New(&moddelegation.Deps{Store: f.storage, Clock: clock.System{}, Runtime: f.sessions, Context: sessioncontextimpl.New(f.sessions, f.storage, logger), Conversations: f.service.module.Conversations, Queue: f.service.module.Queue, AgentDefinitions: managed.mod.Definitions, AgentSessions: managed.mod.Sessions, Credentials: f.keys, Jobs: f.jobs, Stream: f.hub, Logger: logger})
	parent := f.create(t)
	f.submit(t, parent, `{"text":"parent task"}`)
	f.wait(t, parent, f.subscribe(t, parent), func(value *biz.Snapshot) bool { return value.Conversation.PendingInteractionCount == 1 })
	var sessionID string
	if err := f.storage.DB(f.ctx).QueryRowContext(f.ctx, `SELECT session_id FROM conversation WHERE id=?`, parent).Scan(&sessionID); err != nil {
		t.Fatal(err)
	}
	return &delegationFixture{conversationFixture: f, managed: managed, parent: parent, tasks: module.Service, updates: f.subscribeTopics(t, []string{delegation.Topic}), caller: delegation.Caller{SessionID: sessionID, Token: f.keys.Sign(delegation.TokenPrefix + sessionID)}}
}

func (f *delegationFixture) delegate(t *testing.T) delegation.TaskState {
	t.Helper()
	value, err := f.tasks.Create(f.ctx, f.caller, &delegation.CreateInput{Target: delegation.Target{Kind: delegation.TargetProvider, ID: string(agent.ProviderScripted)}, Title: "child task", Task: "child task\nwith details"})
	if err != nil {
		t.Fatal(err)
	}
	return value
}

func (f *delegationFixture) waitTask(t *testing.T, id string, ready func(*delegation.TaskState) bool) delegation.TaskState {
	t.Helper()
	for {
		tasks, err := f.tasks.GetTasks(f.ctx, []string{id})
		if err != nil || len(tasks) != 1 {
			t.Fatalf("read task %s = %+v %v", id, tasks, err)
		}
		if ready(&tasks[0]) {
			return tasks[0]
		}
		select {
		case <-f.updates.Deliveries():
		case <-f.ctx.Done():
			t.Fatal(f.ctx.Err())
		}
	}
}

func (f *delegationFixture) approve(t *testing.T, id string) {
	t.Helper()
	value := f.wait(t, id, f.subscribe(t, id), func(value *biz.Snapshot) bool { return value.Conversation.PendingInteractionCount == 1 })
	last := value.Turns.Turns[len(value.Turns.Turns)-1]
	if err := f.service.AnswerInteraction(f.ctx, id, last.Interactions[0].ID, agent.InteractionApproved, `{"scope":"once"}`); err != nil {
		t.Fatal(err)
	}
}

func (f *delegationFixture) approveTask(t *testing.T, id string) {
	t.Helper()
	task := f.waitTask(t, id, func(task *delegation.TaskState) bool { return task.Status == delegation.WaitingApproval })
	if err := f.tasks.AnswerApproval(f.ctx, id, task.Interaction.ID, "approved", "once"); err != nil {
		t.Fatal(err)
	}
}

func entryStatus(t *testing.T, value *biz.Snapshot) agent.ItemStatus {
	t.Helper()
	var status agent.ItemStatus
	for i := range value.Turns.Turns[0].Events {
		event := &value.Turns.Turns[0].Events[i]
		var item agent.Item
		if json.Unmarshal(event.Payload, &item) == nil && item.Kind == agent.ItemDelegation {
			status = item.Status
		}
	}
	return status
}
