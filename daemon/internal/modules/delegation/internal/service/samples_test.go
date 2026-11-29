package service

import (
	"bytes"
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
	"time"

	"google.golang.org/protobuf/encoding/protojson"
	"google.golang.org/protobuf/proto"

	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
)

func TestDelegationProtocolSamples(t *testing.T) {
	t.Parallel()
	at := time.Date(2026, 11, 29, 0, 0, 0, 0, time.UTC)
	state := contract.TaskState{TaskID: "runtime-child", Parent: contract.Owner{Kind: "agentconversation", ID: "parent"}, Owner: contract.Owner{Kind: "agent", ID: "child-chat", AgentID: "reviewer"}, Target: contract.Target{Kind: "agent", ID: "reviewer", Name: "Reviewer"}, Title: "Review changes", Status: "waiting_answer", Rounds: 2, LastMessagePreview: "Need a decision", GrantUses: 1, UpdatedAt: at.Add(123456789 * time.Nanosecond), Question: &contract.Question{Route: "user", Note: "Choose the intended behavior"}, Interaction: &contract.Interaction{ID: "question", TurnID: "turn", Kind: "question", Status: "pending", CreatedAt: at, Request: json.RawMessage(`{"questions":[{"id":"choice","header":"Choose","text":"Which behavior?","options":[],"multi_select":false,"allow_other":true,"secret":false}]}`)}}
	checkSample(t, "task-push", struct {
		Type string              `json:"type"`
		Task *contract.TaskState `json:"task"`
	}{contract.EventTaskUpdated, &state})
	approval := state
	approval.TaskID = "runtime-approval"
	approval.Status = contract.WaitingApproval
	approval.Question = nil
	approval.Interaction = &contract.Interaction{ID: "approval", TurnID: "turn-approval", Kind: "approval", Status: "pending", CreatedAt: at, Request: json.RawMessage(`{"tool":"Bash","command":"git status","cwd":"/repo","paths":[],"reason":"Inspect changes","input":null}`)}
	checkSample(t, "approval-push", struct {
		Type string              `json:"type"`
		Task *contract.TaskState `json:"task"`
	}{contract.EventTaskUpdated, &approval})
	checkSample(t, "get-tasks-response", &v1.GetTasksResponse{Data: &v1.GetTasksData{Tasks: []*v1.DelegationTask{taskView(&state), taskView(&approval)}}})
}

func checkSample(t *testing.T, name string, value any) {
	t.Helper()
	var data []byte
	var err error
	if message, ok := value.(proto.Message); ok {
		data, err = (protojson.MarshalOptions{UseProtoNames: true, EmitDefaultValues: true, Indent: "  "}).Marshal(message)
	} else {
		data, err = json.MarshalIndent(value, "", "  ")
	}
	if err != nil {
		t.Fatal(err)
	}
	root, err := os.OpenRoot(filepath.Join("..", "..", "..", "..", "..", "..", "samples", "delegation"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := root.Close(); err != nil {
			t.Error(err)
		}
	})
	data = append(data, '\n')
	if os.Getenv("BATONAI_UPDATE_DELEGATION_SAMPLES") == "1" {
		if err := root.WriteFile(name+".json", data, 0o600); err != nil {
			t.Fatal(err)
		}
		return
	}
	existing, err := root.ReadFile(name + ".json")
	if err != nil {
		t.Fatal(err)
	}
	var expected, actual bytes.Buffer
	if err := json.Compact(&expected, data); err != nil {
		t.Fatal(err)
	}
	if err := json.Compact(&actual, existing); err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(expected.Bytes(), actual.Bytes()) {
		t.Fatalf("stale sample %s; rerun BATONAI_UPDATE_DELEGATION_SAMPLES=1", name)
	}
}
