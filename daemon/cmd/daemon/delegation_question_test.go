//go:build legacy && dev

// Disabled in step 1 of the business-layer rewrite (docs/business-layer-design.md §10, B13): the
// modules it exercises were removed. The step that rebuilds them rewrites it and drops the tag.

package main

import (
	"encoding/json"
	"testing"

	agent "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	delegation "github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
)

const delegatedQuestionScenario = `{
 "version":1,"runtime":{"available":true,"version":"fixture"},"start":{"native_ref":"fixture"},
 "turns":[{"steps":[
 {"emit":"turn.started","turn_ref":"question-turn"},
 {"emit":"interaction.requested","interaction":{"id":"question","kind":"question","payload":{"questions":[{"id":"choice","text":"Continue?"}]}}},
 {"await_respond":"question"},
 {"emit":"item.completed","item":{"item_id":"answer","kind":"assistant_text","text":"Question answered"}},
 {"emit":"turn.completed","status":"completed"}
 ]}]
}`

func TestDevBuildDelegationAnswersOriginalChildQuestion(t *testing.T) {
	t.Parallel()
	f := newDelegationFixtureWithScenario(t, delegatedQuestionScenario)
	child := f.delegate(t)
	pending := f.waitTask(t, child.TaskID, func(task *delegation.TaskState) bool {
		return task.Status == delegation.WaitingAnswer && task.Question != nil
	})
	applied, err := f.tasks.Answer(f.ctx, f.caller, delegation.AnswerInput{TaskID: child.TaskID, InteractionID: pending.Interaction.ID, Answers: `{"answers":{"choice":["yes"]}}`})
	if err != nil || !applied {
		t.Fatalf("answer applied=%v err=%v", applied, err)
	}
	f.waitTask(t, child.TaskID, func(task *delegation.TaskState) bool { return task.Status == delegation.Completed })
	snapshot, err := f.service.GetConversation(f.ctx, child.Owner.ID, 10)
	if err != nil {
		t.Fatal(err)
	}
	interaction := snapshot.Turns.Turns[0].Interactions[0]
	var answer agent.Response
	if err := json.Unmarshal(interaction.Answer, &answer); err != nil {
		t.Fatal(err)
	}
	if interaction.Status != agent.InteractionAnswered || len(answer.Answers["choice"]) != 1 || answer.Answers["choice"][0] != "yes" {
		t.Fatalf("stored interaction=%+v answer=%+v", interaction, answer)
	}
	applied, err = f.tasks.Answer(f.ctx, f.caller, delegation.AnswerInput{TaskID: child.TaskID, InteractionID: pending.Interaction.ID, Answers: `{"answers":{"choice":["no"]}}`})
	if err != nil || applied {
		t.Fatalf("second answer won applied=%v err=%v", applied, err)
	}
}
