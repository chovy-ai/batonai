package persistence

import (
	"encoding/json"
	"testing"

	"google.golang.org/protobuf/encoding/protojson"
	"google.golang.org/protobuf/proto"

	"github.com/chovy-ai/batonai/server/internal/core/modules/conversation/internal/biz"
	executorv1 "github.com/chovy-ai/batonai/shared/gen/batonai/executor/v1"
)

// Command payloads must decode strictly (no unknown fields) into the executor requests the sandbox
// forwards (docs/domains/cloud-agent-design.md 7.1).
func TestCommandPayloadsDecodeIntoExecutorRequests(t *testing.T) {
	t.Parallel()
	launch := &biz.LaunchPayload{Instructions: "be helpful", DisableNativeSubagents: true}
	turn := biz.TurnCommandPayload{
		Open: biz.OpenPayload{ConversationID: "c-1", Spec: biz.OpenSpecPayload{
			Provider: "claude", Cwd: "/work", Model: "m", ReasoningEffort: "high",
			PermissionMode: "default", NativeRef: "ref", Launch: launch,
		}},
		Send: biz.SendPayload{TurnID: "t-1", Input: biz.TurnInputPayload{
			Text: "hi", Launch: launch, Compact: true, Model: "m", ReasoningEffort: "high", Speed: "fast",
		}},
	}
	raw, err := json.Marshal(turn)
	if err != nil {
		t.Fatalf("marshal turn payload: %v", err)
	}
	var parts map[string]json.RawMessage
	if err := json.Unmarshal(raw, &parts); err != nil {
		t.Fatalf("split turn payload: %v", err)
	}
	open := &executorv1.OpenRequest{}
	decodeStrict(t, parts["open"], open)
	if open.GetSpec().GetLaunch().GetInstructions() != "be helpful" || !open.GetSpec().GetLaunch().GetDisableNativeSubagents() {
		t.Fatalf("open launch lost: %v", open)
	}
	send := &executorv1.SendRequest{}
	decodeStrict(t, parts["send"], send)
	if send.GetTurnId() != "t-1" || !send.GetInput().GetCompact() || send.GetInput().GetSpeed() != "fast" {
		t.Fatalf("send fields lost: %v", send)
	}

	cases := []struct {
		name    string
		payload any
		msg     proto.Message
	}{
		{"steer", biz.SteerPayload{MessageID: "m-1", Input: biz.TurnInputPayload{Text: "more"}}, &executorv1.SteerRequest{}},
		{"respond", biz.RespondPayload{InteractionID: "i-1", Response: biz.InteractionResponsePayload{
			Status: "answered", Scope: "once", Answers: map[string]biz.AnswerValuesPayload{"q": {Values: []string{"a"}}}, Msg: "ok",
		}}, &executorv1.RespondRequest{}},
		{"interrupt", biz.InterruptPayload{TurnID: "t-1"}, &executorv1.InterruptRequest{}},
		{"set_permission_mode", biz.SetPermissionModePayload{PermissionMode: "plan"}, &executorv1.SetPermissionModeRequest{}},
		{"stop_background_tasks", biz.StopBackgroundTasksPayload{TaskRefs: []string{"bg-1"}}, &executorv1.StopBackgroundTasksRequest{}},
	}
	for _, tc := range cases {
		s, err := biz.EncodePayload(tc.payload)
		if err != nil {
			t.Fatalf("%s: encode: %v", tc.name, err)
		}
		decodeStrict(t, []byte(s), tc.msg)
	}
}

func decodeStrict(t *testing.T, raw []byte, msg proto.Message) {
	t.Helper()
	if err := (protojson.UnmarshalOptions{}).Unmarshal(raw, msg); err != nil {
		t.Fatalf("decode %T from %s: %v", msg, raw, err)
	}
}

func TestIngestItemDecodesCanonicalItemID(t *testing.T) {
	t.Parallel()
	var canonical ingestPayload
	if err := json.Unmarshal([]byte(`{"item":{"item_id":"item-1","kind":"assistant_text","status":"completed","text":"hello"}}`), &canonical); err != nil {
		t.Fatalf("unmarshal canonical payload: %v", err)
	}
	if canonical.Item.itemID() != "item-1" || canonical.Item.Kind != "assistant_text" {
		t.Fatalf("canonical item = %+v", canonical.Item)
	}

	var legacy ingestPayload
	if err := json.Unmarshal([]byte(`{"item":{"id":"item-2","kind":"reasoning","status":"in_progress"}}`), &legacy); err != nil {
		t.Fatalf("unmarshal legacy payload: %v", err)
	}
	if legacy.Item.itemID() != "item-2" {
		t.Fatalf("legacy item = %+v", legacy.Item)
	}
}
