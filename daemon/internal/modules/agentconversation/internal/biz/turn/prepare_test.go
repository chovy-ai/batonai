package turn

import (
	"context"
	"encoding/json"
	"errors"
	"reflect"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
)

func tooling() Tooling {
	return Tooling{Executable: "/bin/batonai", Endpoint: "https://127.0.0.1:1", CertSHA256: "abc", Sign: func(subject string) string { return "token:" + subject }}
}

func request(trigger contract.TurnTrigger) *Request {
	return &Request{
		Input: contract.TurnInput{
			Session: contract.Session{ID: "s1", Settings: contract.Settings{Model: "m1", PermissionMode: contract.PermissionModeDefault}},
			Trigger: trigger,
		},
		Context: "submission context",
		Tools:   tooling(),
	}
}

func part(p *contract.TurnPart) contract.TurnSource {
	return func(context.Context, contract.TurnInput) (contract.TurnPart, error) { return *p, nil }
}

func TestPrepareMergesInSlotOrder(t *testing.T) {
	t.Parallel()
	var committed []string
	sources := map[contract.TurnSlot]contract.TurnSource{
		contract.SlotDelegation: part(&contract.TurnPart{
			Context: "delegation context",
			Launch: contract.LaunchPart{
				Instructions: "delegation", Env: map[string]string{"K": "delegation"},
				Tools: []contract.LaunchTool{{Name: "batonai_delegation", Args: []string{"mcp", "delegation"}, Tools: []string{"mcp__batonai_delegation__delegate"}}},
			},
			AfterCommit: func() { committed = append(committed, "delegation") },
		}),
		contract.SlotDefinition: part(&contract.TurnPart{Launch: contract.LaunchPart{
			Instructions: "definition", Skills: []contract.Skill{{Name: "s"}}, Env: map[string]string{"K": "definition", "D": "1"},
			MCPServers: []contract.MCPServer{{Name: "user"}}, Args: []string{"--a"}, DisabledRuntimeSkills: []string{"x"},
		}}),
		contract.SlotMemory: part(&contract.TurnPart{
			Context: "memory context",
			Launch: contract.LaunchPart{
				Instructions: "memory",
				Tools:        []contract.LaunchTool{{Name: "batonai_memory", Args: []string{"mcp", "memory"}, Tools: []string{"mcp__batonai_memory__memory_mark"}}},
			},
			AfterCommit: func() { committed = append(committed, "memory") },
		}),
	}
	got, err := Prepare(t.Context(), request(contract.TriggerSubmit), sources)
	if err != nil {
		t.Fatal(err)
	}
	if got.Hold {
		t.Fatal("prepared turn held")
	}
	if want := "definition\n\nmemory\n\ndelegation"; got.Launch.Instructions != want {
		t.Fatalf("instructions = %q, want %q", got.Launch.Instructions, want)
	}
	if want := "memory context\n\ndelegation context\n\nsubmission context"; got.Context != want {
		t.Fatalf("context = %q, want %q", got.Context, want)
	}
	if !got.Launch.DisableNativeSubagents {
		t.Fatal("native subagents enabled")
	}
	if want := map[string]string{"K": "delegation", "D": "1"}; !reflect.DeepEqual(got.Launch.Env, want) {
		t.Fatalf("env = %v, want %v", got.Launch.Env, want)
	}
	if len(got.Launch.Skills) != 1 || len(got.Launch.Args) != 1 || len(got.Launch.DisabledRuntimeSkills) != 1 {
		t.Fatalf("lists = %+v", got.Launch)
	}
	names := []string{}
	for _, server := range got.Launch.MCPServers {
		names = append(names, server.Name)
	}
	if want := []string{"user", "batonai_memory", "batonai_delegation"}; !reflect.DeepEqual(names, want) {
		t.Fatalf("servers = %v, want %v", names, want)
	}
	tool := got.Launch.MCPServers[1]
	wantEnv := map[string]string{
		contract.ToolEnvEndpoint: "https://127.0.0.1:1", contract.ToolEnvCert: "abc",
		contract.ToolEnvSession: "s1", contract.ToolEnvToken: "token:session/s1",
	}
	if tool.Command != "/bin/batonai" || !reflect.DeepEqual(tool.Args, []string{"mcp", "memory"}) || !reflect.DeepEqual(tool.Env, wantEnv) {
		t.Fatalf("tool server = %+v", tool)
	}
	if got.Launch.MCPServers[2].Env[contract.ToolEnvToken] != tool.Env[contract.ToolEnvToken] {
		t.Fatal("tools of one session must share one token")
	}
	if want := []string{"mcp__batonai_memory__memory_mark", "mcp__batonai_delegation__delegate"}; !reflect.DeepEqual(got.Launch.AllowedTools, want) {
		t.Fatalf("allowed tools = %v, want %v", got.Launch.AllowedTools, want)
	}
	for _, fn := range got.AfterCommit {
		fn()
	}
	if want := []string{"memory", "delegation"}; !reflect.DeepEqual(committed, want) {
		t.Fatalf("after commit order = %v, want %v", committed, want)
	}
}

func TestPrepareHold(t *testing.T) {
	t.Parallel()
	called := false
	sources := map[contract.TurnSlot]contract.TurnSource{
		contract.SlotDefinition: func(context.Context, contract.TurnInput) (contract.TurnPart, error) {
			called = true
			return contract.TurnPart{Hold: true, AfterCommit: func() {}}, nil
		},
	}
	req := request(contract.TriggerSubmit)
	req.Archived = true
	got, err := Prepare(t.Context(), req, sources)
	if err != nil || !got.Hold || called {
		t.Fatalf("archived root: %+v, %v, called=%v", got, err, called)
	}
	got, err = Prepare(t.Context(), request(contract.TriggerNext), sources)
	if err != nil || !got.Hold || got.AfterCommit != nil {
		t.Fatalf("held by source: %+v, %v", got, err)
	}
	req = request(contract.TriggerResume)
	req.Archived = true
	got, err = Prepare(t.Context(), req, sources)
	if err != nil || got.Hold || len(got.AfterCommit) != 1 {
		t.Fatalf("resume ignores hold: %+v, %v", got, err)
	}
}

func TestPrepareSettingsDiff(t *testing.T) {
	t.Parallel()
	req := request(contract.TriggerSubmit)
	req.Input.Item = contract.SubmitItem{Model: json.RawMessage(`""`), PermissionMode: json.RawMessage(`"auto"`)}
	got, err := Prepare(t.Context(), req, nil)
	if err != nil {
		t.Fatal(err)
	}
	if want := (contract.Settings{PermissionMode: contract.PermissionModeAuto}); got.Settings != want {
		t.Fatalf("settings = %+v, want %+v", got.Settings, want)
	}
	if got.Reset.Model == nil || *got.Reset.Model != "" || got.Reset.ReasoningEffort != nil {
		t.Fatalf("reset = %+v", got.Reset)
	}
	if want := map[string]string{"model": "", "permission_mode": "auto"}; got.Event == nil || !reflect.DeepEqual(got.Event.Settings, want) {
		t.Fatalf("event = %+v, want %v", got.Event, want)
	}
	if got.Context != "submission context" {
		t.Fatalf("context = %q", got.Context)
	}
	req.Input.Item = contract.SubmitItem{PermissionMode: json.RawMessage(`"root"`)}
	if _, err := Prepare(t.Context(), req, nil); !errors.Is(err, contract.ErrInvalidPermission) {
		t.Fatalf("invalid permission error = %v", err)
	}
	unchanged, err := Prepare(t.Context(), request(contract.TriggerSubmit), nil)
	if err != nil || unchanged.Event != nil {
		t.Fatalf("no patch: %+v, %v", unchanged.Event, err)
	}
}

func TestPrepareErrors(t *testing.T) {
	t.Parallel()
	failure := errors.New("source failed")
	_, err := Prepare(t.Context(), request(contract.TriggerSubmit), map[contract.TurnSlot]contract.TurnSource{
		contract.SlotMemory: func(context.Context, contract.TurnInput) (contract.TurnPart, error) {
			return contract.TurnPart{}, failure
		},
	})
	if !errors.Is(err, failure) {
		t.Fatalf("source error = %v", err)
	}
	req := request(contract.TriggerSubmit)
	req.Tools = Tooling{}
	_, err = Prepare(t.Context(), req, map[contract.TurnSlot]contract.TurnSource{
		contract.SlotDelegation: part(&contract.TurnPart{Launch: contract.LaunchPart{Tools: []contract.LaunchTool{{Name: "t"}}}}),
	})
	if err == nil {
		t.Fatal("tool without tooling succeeded")
	}
}
