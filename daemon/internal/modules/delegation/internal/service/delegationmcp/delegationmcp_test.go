package delegationmcp

import (
	"context"
	"encoding/json"
	"testing"

	"connectrpc.com/connect"

	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

type answerClient struct {
	daemonv1connect.DelegationToolServiceClient
	request *v1.AnswerDelegationRequest
}

func (c *answerClient) AnswerDelegation(_ context.Context, in *connect.Request[v1.AnswerDelegationRequest]) (*connect.Response[v1.AnswerDelegationResponse], error) {
	c.request = in.Msg
	return connect.NewResponse(&v1.AnswerDelegationResponse{Data: &v1.AnswerDelegationData{Applied: true}}), nil
}

func TestAnswerWrapsStructuredSelectionsForRuntime(t *testing.T) {
	t.Parallel()
	client := &answerClient{}
	tools := delegationTools{client: client, caller: &v1.DelegationCaller{SessionId: "parent", Token: "signed"}}
	var input answerInput
	if err := json.Unmarshal([]byte(`{"task_id":"child","interaction_id":"question","answers":{"choice":["yes"]}}`), &input); err != nil {
		t.Fatal(err)
	}
	if _, err := tools.answer(t.Context(), &input); err != nil {
		t.Fatal(err)
	}
	if client.request.GetAnswers() != `{"answers":{"choice":["yes"]}}` || client.request.GetCaller().GetSessionId() != "parent" || client.request.GetInteractionId() != "question" {
		t.Fatalf("request=%+v", client.request)
	}
}
