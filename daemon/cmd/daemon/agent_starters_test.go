//go:build legacy

// Disabled in step 1 of the business-layer rewrite (docs/business-layer-design.md §10, B13): the
// modules it exercises were removed. The step that rebuilds them rewrites it and drops the tag.

package main

import (
	"slices"
	"strings"
	"testing"

	"connectrpc.com/connect"

	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

func TestAgentStarterValidation(t *testing.T) {
	t.Parallel()
	mod, _, _ := newAgentDefinitions(t)
	srv := mountConnectRoutes(t, mod.ConnectRoutes)
	client := daemonv1connect.NewAgentServiceClient(srv.Client(), srv.URL)
	valid := &v1.ConversationStarter{Label: "Review", Prompt: "Review my changes"}
	for _, tc := range []struct {
		name        string
		starters    []*v1.ConversationStarter
		description string
		code        int32
	}{
		{name: "too many", starters: []*v1.ConversationStarter{valid, valid, valid, valid}, code: 206023},
		{name: "long label", starters: []*v1.ConversationStarter{{Label: strings.Repeat("界", 81), Prompt: "Prompt"}}, code: 206023},
		{name: "long prompt", starters: []*v1.ConversationStarter{{Label: "Label", Prompt: strings.Repeat("界", 4001)}}, code: 206023},
		{name: "blank label", starters: []*v1.ConversationStarter{{Label: "\n\t　", Prompt: "Prompt"}}, code: 206023},
		{name: "blank prompt", starters: []*v1.ConversationStarter{{Label: "Label", Prompt: " \n"}}, code: 206023},
		{name: "missing label", starters: []*v1.ConversationStarter{{Prompt: "Prompt"}}, code: 206023},
		{name: "missing prompt", starters: []*v1.ConversationStarter{{Label: "Label"}}, code: 206023},
		{name: "description", description: strings.Repeat("界", 256), code: 206024},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			response, err := client.CreateAgent(t.Context(), connect.NewRequest(&v1.CreateAgentRequest{Agent: &v1.AgentInput{
				Name: new(tc.name), Provider: new("codex"), Description: &tc.description,
				ConversationStarters: &v1.ConversationStarters{Values: tc.starters},
			}}))
			if err != nil || response.Msg.GetCode() != tc.code || response.Msg.GetData() != nil {
				t.Fatalf("CreateAgent = %v, %v, want code %d with empty data", response, err, tc.code)
			}
		})
	}
}

func TestAgentStartersRoundTripAndClear(t *testing.T) {
	t.Parallel()
	mod, _, _ := newAgentDefinitions(t)
	srv := mountConnectRoutes(t, mod.ConnectRoutes)
	client := daemonv1connect.NewAgentServiceClient(srv.Client(), srv.URL)
	ctx := t.Context()
	starters := []*v1.ConversationStarter{
		{Label: strings.Repeat("界", 80), Prompt: strings.Repeat("界", 4000)},
		{Label: " A ", Prompt: " Prompt\n"},
		{Label: "B", Prompt: "Another prompt"},
	}
	created, err := client.CreateAgent(ctx, connect.NewRequest(&v1.CreateAgentRequest{Agent: &v1.AgentInput{
		Name: new("Fixture"), Provider: new("codex"), Description: new(strings.Repeat("界", 255)),
		ConversationStarters: &v1.ConversationStarters{Values: starters},
	}}))
	if err != nil || created.Msg.GetCode() != 0 {
		t.Fatalf("CreateAgent = %v, %v", created, err)
	}
	id := created.Msg.GetData().GetAgent().GetAgentId()
	preserved, err := client.UpdateAgent(ctx, connect.NewRequest(&v1.UpdateAgentRequest{AgentId: id, Agent: &v1.AgentInput{
		Name: new("Renamed"),
	}}))
	if err != nil || preserved.Msg.GetCode() != 0 {
		t.Fatalf("UpdateAgent = %v, %v", preserved, err)
	}
	got := preserved.Msg.GetData().GetAgent().GetConversationStarters()
	if !slices.EqualFunc(got, starters, func(a, b *v1.ConversationStarter) bool {
		return a.GetLabel() == b.GetLabel() && a.GetPrompt() == b.GetPrompt()
	}) {
		t.Fatal("omitted starters changed after update")
	}
	cleared, err := client.UpdateAgent(ctx, connect.NewRequest(&v1.UpdateAgentRequest{AgentId: id, Agent: &v1.AgentInput{
		ConversationStarters: &v1.ConversationStarters{},
	}}))
	if err != nil || cleared.Msg.GetCode() != 0 || len(cleared.Msg.GetData().GetAgent().GetConversationStarters()) != 0 {
		t.Fatalf("clear starters = %v, %v", cleared, err)
	}
}
