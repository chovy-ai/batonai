//go:build dev

// Package scripted is the dev-build adapter that replays a scenario file (§9.3.16) as a
// provider, so biz and app tests can run turns without a real CLI.
package scripted

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/adapterkit"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

// ScenarioSource locates the scripted scenario file: file is relative to home and may not leave it.
type ScenarioSource interface {
	Scenario() (home, file string)
}

// Adapter replays a scenario file (§9.3.16) as a provider. It is compiled into dev
// builds only and lets biz and app tests run turns without a real CLI.
type Adapter struct {
	scenario scenario
	clock    clock.Clock
	ids      idgen.Generator
	logger   *slog.Logger
}

// New loads the scenario and returns the scripted adapterkit. Load errors are returned so the
// daemon refuses to start with a broken scenario.
func New(src ScenarioSource, clk clock.Clock, ids idgen.Generator, logger *slog.Logger) (*Adapter, error) {
	home, file := src.Scenario()
	scn, err := loadScenario(home, file, logger)
	if err != nil {
		return nil, err
	}
	return &Adapter{scenario: scn, clock: clk, ids: ids, logger: logger}, nil
}

// loadScenario reads file under home. A failure to close the read-only root changes nothing
// already read, so it is logged rather than returned.
func loadScenario(home, file string, logger *slog.Logger) (scenario, error) {
	root, err := os.OpenRoot(home)
	if err != nil {
		return scenario{}, fmt.Errorf("open daemon home: %w", err)
	}
	data, err := root.ReadFile(file)
	if cerr := root.Close(); cerr != nil {
		logger.Warn("close daemon home after reading scenario", "error", cerr)
	}
	if err != nil {
		return scenario{}, fmt.Errorf("read scenario %s: %w", file, err)
	}
	var scn scenario
	dec := json.NewDecoder(bytes.NewReader(data))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&scn); err != nil {
		return scenario{}, fmt.Errorf("decode scenario %s: %w", file, err)
	}
	if err := scn.validate(); err != nil {
		return scenario{}, fmt.Errorf("validate scenario %s: %w", file, err)
	}
	return scn, nil
}

// Models implements adapterkit.Adapter.
func (a *Adapter) Models(context.Context) ([]agentrun.Model, error) {
	models := make([]agentrun.Model, 0, len(a.scenario.Models))
	for index := range a.scenario.Models {
		m := &a.scenario.Models[index]
		efforts := make([]agentrun.ReasoningEffort, 0, len(m.ReasoningEfforts))
		for _, e := range m.ReasoningEfforts {
			efforts = append(efforts, agentrun.ReasoningEffort{ID: e.ID, Description: e.Description})
		}
		models = append(models, agentrun.Model{
			ID: m.ID, Name: m.Name, Description: m.Description, Default: m.Default,
			ReasoningEfforts: efforts, DefaultReasoningEffort: m.DefaultReasoningEffort, ServiceTiers: m.ServiceTiers, DefaultServiceTier: m.DefaultServiceTier,
		})
	}
	return models, nil
}

// Probe implements adapterkit.Adapter.
func (a *Adapter) Probe(context.Context) (agentrun.Runtime, error) {
	r := a.scenario.Runtime
	return agentrun.Runtime{
		Available: r.Available, Path: r.Path, Version: r.Version, Reason: agentrun.RuntimeReason(r.Reason),
	}, nil
}

// Open starts, resumes or forks a scripted session. A fork may fail or be delayed as the
// scenario's fork step says; the delay uses the injected clock and ends with ctx.
func (a *Adapter) Open(ctx context.Context, spec *adapterkit.OpenSpec, emit adapterkit.Emit) (adapterkit.Conn, error) {
	ref := spec.NativeRef
	if spec.Fork != nil {
		var err error
		if ref, err = a.fork(ctx); err != nil {
			return nil, err
		}
	} else if ref == "" {
		ref = a.scenario.Start.NativeRef
	}
	c := newConn(a, spec, emit)
	if ref != spec.NativeRef {
		emit(&agentrun.Event{Type: agentrun.EventSessionUpdated, NativeRef: ref})
	}
	return c, nil
}

// fork plays the scenario's fork step and returns the forked session's NativeRef.
func (a *Adapter) fork(ctx context.Context) (string, error) {
	fork := a.scenario.Fork
	if fork.DelayMS > 0 {
		if err := a.wait(ctx.Done(), nil, fork.DelayMS); err != nil {
			return "", fmt.Errorf("delay scripted fork: %w", context.Cause(ctx))
		}
	}
	if fork.Fail != "" {
		return "", &agentrun.FailureError{Reason: agentrun.FailureReason(fork.Fail), Err: errors.New("scenario fork failure")}
	}
	return fork.NativeRef, nil
}

// wait blocks for ms milliseconds of the injected clock, done closing (errScriptClosed), or
// stop closing (errScriptInterrupted).
func (a *Adapter) wait(done, stop <-chan struct{}, ms int) error {
	t := a.clock.NewTimer(time.Duration(ms) * time.Millisecond)
	defer t.Stop()
	select {
	case <-t.C():
		return nil
	case <-stop:
		return errScriptInterrupted
	case <-done:
		return errScriptClosed
	}
}

var (
	errScriptInterrupted = errors.New("scripted turn interrupted")
	errScriptClosed      = errors.New("scripted session closed")
)

// scenario is the file format documented in §9.3.16.
type scenario struct {
	Version     int             `json:"version"`
	Runtime     scenarioRuntime `json:"runtime"`
	Models      []scenarioModel `json:"models"`
	Start       scenarioStart   `json:"start"`
	Fork        scenarioFork    `json:"fork"`
	Turns       []scenarioTurn  `json:"turns"`
	OnInterrupt []scenarioStep  `json:"on_interrupt"`
}

type scenarioRuntime struct {
	Available bool   `json:"available"`
	Path      string `json:"path"`
	Version   string `json:"version"`
	Reason    string `json:"reason"`
}

type scenarioModel struct {
	ID                     string                 `json:"id"`
	Name                   string                 `json:"name"`
	Description            string                 `json:"description"`
	Default                bool                   `json:"default"`
	ReasoningEfforts       []scenarioEffort       `json:"reasoning_efforts"`
	DefaultReasoningEffort string                 `json:"default_reasoning_effort"`
	ServiceTiers           []agentrun.ServiceTier `json:"service_tiers"`
	DefaultServiceTier     string                 `json:"default_service_tier"`
}

type scenarioEffort struct {
	ID          string `json:"id"`
	Description string `json:"description"`
}

type scenarioStart struct {
	NativeRef string `json:"native_ref"`
}

type scenarioFork struct {
	NativeRef string `json:"native_ref"`
	Fail      string `json:"fail"`
	DelayMS   int    `json:"delay_ms"`
}

type scenarioTurn struct {
	Match *struct {
		TextContains    string  `json:"text_contains"`
		Model           *string `json:"model"`
		ReasoningEffort *string `json:"reasoning_effort"`
		ServiceTier     *string `json:"service_tier"`
	} `json:"match"`
	Steps []scenarioStep `json:"steps"`
}

// scenarioStep is exactly one of emit, wait_ms, await_respond or exit.
type scenarioStep struct {
	Emit        agentrun.EventType       `json:"emit"`
	TurnRef     string                   `json:"turn_ref"`
	Status      agentrun.TurnStatus      `json:"status"`
	Item        *agentrun.Item           `json:"item"`
	Task        *agentrun.BackgroundTask `json:"task"`
	ID          string                   `json:"item_id"`
	Field       agentrun.DeltaField      `json:"field"`
	Text        string                   `json:"text"`
	Interaction *scenarioInteraction     `json:"interaction"`
	Failure     *scenarioFailure         `json:"failure"`

	WaitMS int `json:"wait_ms"`

	AwaitRespond string         `json:"await_respond"`
	Approved     []scenarioStep `json:"approved"`
	Declined     []scenarioStep `json:"declined"`
	Answered     []scenarioStep `json:"answered"`
	Cancelled    []scenarioStep `json:"cancelled"`

	Exit *scenarioFailure `json:"exit"`
}

type scenarioInteraction struct {
	ID      string                     `json:"id"`
	Kind    agentrun.InteractionKind   `json:"kind"`
	Status  agentrun.InteractionStatus `json:"status"`
	ItemID  string                     `json:"item_id"`
	Payload json.RawMessage            `json:"payload"`

	// Filled by validate from Payload, by kind; nil when Payload is empty.
	questions *scenarioQuestions
	approval  *scenarioApproval
}

type scenarioFailure struct {
	Reason agentrun.FailureReason `json:"reason"`
	Msg    string                 `json:"msg"`
}

// scenarioQuestions is a question request's payload.
type scenarioQuestions struct {
	Questions []struct {
		ID          string            `json:"id"`
		Header      string            `json:"header"`
		Text        string            `json:"text"`
		Options     []agentrun.Option `json:"options"`
		MultiSelect bool              `json:"multi_select"`
		AllowOther  bool              `json:"allow_other"`
		Secret      bool              `json:"secret"`
	} `json:"questions"`
}

// scenarioApproval is an approval request's payload.
type scenarioApproval struct {
	Tool    string          `json:"tool"`
	Command string          `json:"command"`
	Cwd     string          `json:"cwd"`
	Paths   []string        `json:"paths"`
	Reason  string          `json:"reason"`
	Input   json.RawMessage `json:"input"`
}

func (s *scenario) validate() error {
	if s.Version != 1 {
		return fmt.Errorf("unsupported version %d", s.Version)
	}
	for i, t := range s.Turns {
		if err := validateSteps(t.Steps); err != nil {
			return fmt.Errorf("turn %d: %w", i, err)
		}
	}
	if err := validateSteps(s.OnInterrupt); err != nil {
		return fmt.Errorf("on_interrupt: %w", err)
	}
	return nil
}

func validateSteps(steps []scenarioStep) error {
	for i := range steps {
		if err := steps[i].validate(); err != nil {
			return fmt.Errorf("step %d: %w", i, err)
		}
	}
	return nil
}

func (st *scenarioStep) validate() error {
	switch {
	case st.AwaitRespond != "":
		return errors.Join(validateSteps(st.Approved), validateSteps(st.Declined), validateSteps(st.Answered), validateSteps(st.Cancelled))
	case st.WaitMS > 0, st.Exit != nil:
		return nil
	}
	switch st.Emit {
	case agentrun.EventSessionUpdated, agentrun.EventTurnStarted, agentrun.EventItemStarted, agentrun.EventItemDelta,
		agentrun.EventItemUpdated, agentrun.EventItemCompleted, agentrun.EventTurnCompleted:
		return nil
	case agentrun.EventBackgroundTask:
		if st.Task == nil || st.Task.NativeID == "" || st.Task.Status == "" {
			return errors.New("background_task.changed needs task.native_id and task.status")
		}
		return nil
	case agentrun.EventInteractionRequested, agentrun.EventInteractionResolved:
		if st.Interaction == nil || st.Interaction.ID == "" {
			return fmt.Errorf("%s needs interaction.id", st.Emit)
		}
		return st.Interaction.validate()
	case agentrun.EventSessionFailed:
		return errors.New("session.failed is not an emit step; use exit")
	default: // a misspelt event name in the file
		return fmt.Errorf("unknown step (emit %q)", st.Emit)
	}
}
