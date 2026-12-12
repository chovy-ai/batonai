// Package runtime adapts infra/agentrun and infra/asyncjobqueue for modules/memory.
package runtime

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/modules/memory/contract"
	bizdreaming "github.com/chovy-ai/batonai/daemon/internal/modules/memory/internal/biz/dreaming"
	bizstore "github.com/chovy-ai/batonai/daemon/internal/modules/memory/internal/biz/store"
)

// DreamingOwnerKind identifies temporary dreaming consolidation sessions in agentrun.
const DreamingOwnerKind = "memory_dreaming"

const (
	dreamingTurnTimeout = 15 * time.Minute
	transcriptPageSize  = 50
)

// Gateway implements turn lookup, transcript reading, and isolated dreaming execution via infra/agentrun.
type Gateway struct {
	runtime agentrun.Service
	logger  *slog.Logger

	mu      sync.Mutex
	waiters map[string]chan error
}

var (
	_ bizstore.TurnLookup          = (*Gateway)(nil)
	_ bizdreaming.TranscriptReader = (*Gateway)(nil)
	_ bizdreaming.Runner           = (*Gateway)(nil)
	_ agentrun.Observer            = (*Gateway)(nil)
)

// NewGateway constructs a runtime Gateway backed by infra/agentrun.
func NewGateway(rt agentrun.Service, logger *slog.Logger) *Gateway {
	if logger == nil {
		logger = slog.Default()
	}
	return &Gateway{
		runtime: rt,
		logger:  logger.With("module", "memory.runtime"),
		waiters: make(map[string]chan error),
	}
}

// CurrentTurnIndex returns the index of the latest turn in sessionID (0 if none or unavailable).
func (g *Gateway) CurrentTurnIndex(ctx context.Context, sessionID string) int64 {
	if g.runtime == nil || sessionID == "" {
		return 0
	}
	page, err := g.runtime.ListTurns(ctx, sessionID, 0, 1)
	if err != nil || len(page.Turns) == 0 {
		return 0
	}
	return page.Turns[len(page.Turns)-1].Turn.Index
}

// ReadSessionTranscript paginates turns from agentrun and formats them into dreaming TranscriptTurns (§7.2.2).
func (g *Gateway) ReadSessionTranscript(
	ctx context.Context,
	sessionID string,
	source string,
	after *time.Time,
	alwaysInclude bool,
) (bizdreaming.ExportedSession, bool, error) {
	if g.runtime == nil || sessionID == "" {
		return bizdreaming.ExportedSession{}, false, nil
	}
	allTurns, err := g.listAllTurns(ctx, sessionID)
	if err != nil {
		return bizdreaming.ExportedSession{}, false, err
	}
	if len(allTurns) == 0 || (!alwaysInclude && !hasTurnAfter(allTurns, after)) {
		return bizdreaming.ExportedSession{}, false, nil
	}

	out := bizdreaming.ExportedSession{
		SessionID:   sessionID,
		Source:      source,
		FirstTurnAt: allTurns[0].Turn.StartedAt,
		LastTurnAt:  allTurns[len(allTurns)-1].Turn.StartedAt,
		TurnCount:   len(allTurns),
		Turns:       make([]bizdreaming.TranscriptTurn, 0, len(allTurns)),
	}
	for i := range allTurns {
		tt := extractTranscriptTurn(&allTurns[i])
		if out.FirstUserMessage == "" && tt.UserText != "" {
			out.FirstUserMessage = tt.UserText
		}
		out.Turns = append(out.Turns, tt)
	}
	return out, true, nil
}

func extractTranscriptTurn(tc *agentrun.TurnContent) bizdreaming.TranscriptTurn {
	tt := bizdreaming.TranscriptTurn{
		Index:       tc.Turn.Index,
		StartedAt:   tc.Turn.StartedAt,
		CompletedAt: tc.Turn.CompletedAt,
	}
	var userParts []string
	for i := range tc.Messages {
		msg := &tc.Messages[i]
		if strings.TrimSpace(msg.Text) == "" {
			continue
		}
		switch msg.Role {
		case agentrun.RoleUser:
			userParts = append(userParts, msg.Text)
		case agentrun.RoleAssistant:
			tt.Assistant = append(tt.Assistant, msg.Text)
		}
	}
	tt.UserText = strings.Join(userParts, "\n")
	tt.Tools = extractTranscriptTools(tc.Events)
	return tt
}

func extractTranscriptTools(events []agentrun.SessionEvent) []bizdreaming.TranscriptTool {
	var tools []bizdreaming.TranscriptTool
	for i := range events {
		ev := &events[i]
		if ev.Type != string(agentrun.EventItemCompleted) || len(ev.Payload) == 0 {
			continue
		}
		var item agentrun.Item
		if err := json.Unmarshal(ev.Payload, &item); err != nil {
			continue
		}
		if tl, ok := itemToTranscriptTool(&item); ok {
			tools = append(tools, tl)
		}
	}
	return tools
}

func itemToTranscriptTool(item *agentrun.Item) (bizdreaming.TranscriptTool, bool) {
	if item.Kind == agentrun.ItemToolCall {
		name := item.Tool
		if item.Server != "" {
			name = item.Server + "/" + item.Tool
		}
		outText := item.Output
		if outText == "" && len(item.Result) > 0 {
			outText = string(item.Result)
		}
		return bizdreaming.TranscriptTool{
			Name:   name,
			Input:  string(item.Input),
			Output: outText,
		}, true
	}
	if item.Kind == agentrun.ItemCommand {
		return bizdreaming.TranscriptTool{
			Name:   "command",
			Input:  item.Command,
			Output: item.Output,
		}, true
	}
	return bizdreaming.TranscriptTool{}, false
}

// ResolveModel selects the configured dreaming provider/model or picks a strong default from available providers (M22).
func (g *Gateway) ResolveModel(ctx context.Context, settings contract.Settings) (bizdreaming.ModelChoice, error) {
	if g.runtime == nil {
		return bizdreaming.ModelChoice{}, contract.ErrDreamingUnavailable
	}
	if settings.DreamingProvider != "" {
		provider := agentrun.Provider(settings.DreamingProvider)
		rt, err := g.runtime.Probe(ctx, provider)
		if err != nil || !rt.Available {
			return bizdreaming.ModelChoice{}, fmt.Errorf("dreaming provider %q unavailable: %w", provider, contract.ErrDreamingUnavailable)
		}
		model := settings.DreamingModel
		if model == "" {
			model = g.pickStrongModel(ctx, provider)
		}
		return bizdreaming.ModelChoice{
			Provider:        string(provider),
			Model:           model,
			ReasoningEffort: settings.DreamingReasoningEffort,
		}, nil
	}

	candidates := []agentrun.Provider{
		agentrun.ProviderClaude,
		agentrun.ProviderCodex,
		agentrun.ProviderAntigravity,
		agentrun.ProviderScripted,
	}
	for _, provider := range candidates {
		rt, err := g.runtime.Probe(ctx, provider)
		if err != nil || !rt.Available {
			continue
		}
		return bizdreaming.ModelChoice{
			Provider:        string(provider),
			Model:           g.pickStrongModel(ctx, provider),
			ReasoningEffort: settings.DreamingReasoningEffort,
		}, nil
	}
	return bizdreaming.ModelChoice{}, contract.ErrDreamingUnavailable
}

// Run executes one isolated dreaming turn and blocks until the turn finishes or times out (§7.2).
func (g *Gateway) Run(ctx context.Context, req *bizdreaming.RunRequest) error {
	if g.runtime == nil {
		return contract.ErrDreamingUnavailable
	}
	provider := agentrun.Provider(req.Choice.Provider)
	perm := agentrun.PermissionModeFullAccess
	if provider == agentrun.ProviderCodex || provider == agentrun.ProviderAntigravity {
		// Codex uses workspace-write + approvalPolicy:never when DisableNetwork is true, confining writes to StoreDir.
		perm = agentrun.PermissionModeAuto
	}

	sess, err := g.runtime.Create(ctx, &agentrun.CreateInput{
		Owner:    agentrun.Owner{Kind: DreamingOwnerKind, ID: string(req.Ref.OwnerKind) + ":" + req.Ref.OwnerID},
		Provider: provider,
		Cwd:      req.StoreDir,
		Settings: agentrun.Settings{
			Model:           req.Choice.Model,
			ReasoningEffort: req.Choice.ReasoningEffort,
			PermissionMode:  perm,
		},
	})
	if err != nil {
		return fmt.Errorf("create dreaming runtime session: %w", err)
	}

	waitCh := make(chan error, 1)
	g.registerWaiter(sess.ID, waitCh)
	defer func() {
		g.unregisterWaiter(sess.ID)
		delCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 15*time.Second)
		defer cancel()
		followup, delErr := g.runtime.Delete(delCtx, sess.ID)
		if delErr != nil {
			g.logger.WarnContext(delCtx, "delete dreaming runtime session", "session_id", sess.ID, "error", delErr)
			return
		}
		if followup != nil {
			if fErr := followup(delCtx); fErr != nil {
				g.logger.WarnContext(delCtx, "close dreaming runtime session", "session_id", sess.ID, "error", fErr)
			}
		}
	}()

	launch := &agentrun.Launch{
		Instructions:           req.Instructions,
		WritableDirs:           []string{req.StoreDir},
		ReadOnlyDirs:           slices.DeleteFunc([]string{req.ExportDir}, func(s string) bool { return s == "" }),
		DisableNativeMemory:    true,
		DisableNativeSubagents: true,
		DisableNetwork:         true,
		IsolateMCP:             true,
	}

	sent, err := g.runtime.Send(ctx, sess.ID, &agentrun.SessionInput{
		Text:   req.Prompt,
		Launch: launch,
	})
	if err != nil {
		return fmt.Errorf("send dreaming turn: %w", err)
	}
	if sent.Followup != nil {
		if err := sent.Followup(ctx); err != nil {
			return fmt.Errorf("deliver dreaming turn: %w", err)
		}
	}

	timeoutCtx, cancel := context.WithTimeout(ctx, dreamingTurnTimeout)
	defer cancel()

	select {
	case err := <-waitCh:
		return err
	case <-timeoutCtx.Done():
		return fmt.Errorf("wait for dreaming turn completion: %w", timeoutCtx.Err())
	}
}

// OnEvents implements agentrun.Observer for DreamingOwnerKind sessions.
func (g *Gateway) OnEvents(_ context.Context, sess *agentrun.Session, events []agentrun.SessionEvent) error {
	if sess == nil {
		return nil
	}
	for i := range events {
		ev := &events[i]
		switch ev.Type {
		case string(agentrun.EventTurnCompleted):
			var turn agentrun.Turn
			if err := json.Unmarshal(ev.Payload, &turn); err != nil {
				g.resolveWaiter(sess.ID, fmt.Errorf("decode dreaming turn result: %w", err))
				return nil
			}
			if turn.Status == agentrun.TurnCompleted {
				g.resolveWaiter(sess.ID, nil)
				return nil
			}
			msg := string(turn.Status)
			if turn.Reason != nil && turn.Reason.Msg != "" {
				msg = turn.Reason.Msg
			}
			g.resolveWaiter(sess.ID, fmt.Errorf("dreaming turn ended with %s: %s", turn.Status, msg))
			return nil
		case string(agentrun.EventSessionFailed):
			g.resolveWaiter(sess.ID, errors.New("dreaming runtime session failed"))
			return nil
		}
	}
	return nil
}

func (g *Gateway) listAllTurns(ctx context.Context, sessionID string) ([]agentrun.TurnContent, error) {
	var allTurns []agentrun.TurnContent
	var before int64
	for {
		page, err := g.runtime.ListTurns(ctx, sessionID, before, transcriptPageSize)
		if err != nil {
			return nil, fmt.Errorf("list turns for session %q: %w", sessionID, err)
		}
		if len(page.Turns) == 0 {
			break
		}
		allTurns = append(page.Turns, allTurns...)
		if !page.HasOlderTurns {
			break
		}
		before = page.Turns[0].Turn.Index
		if before <= 1 {
			break
		}
	}
	return allTurns, nil
}

func hasTurnAfter(turns []agentrun.TurnContent, after *time.Time) bool {
	if after == nil {
		return true
	}
	for i := range turns {
		t := &turns[i].Turn
		if t.StartedAt.After(*after) || (t.CompletedAt != nil && t.CompletedAt.After(*after)) {
			return true
		}
	}
	return false
}

func (g *Gateway) pickStrongModel(ctx context.Context, provider agentrun.Provider) string {
	models, err := g.runtime.Models(ctx, provider)
	if err != nil || len(models) == 0 {
		return ""
	}
	// Prefer Opus-class models for Claude dreaming when available (M22).
	if provider == agentrun.ProviderClaude {
		for i := range models {
			if strings.Contains(strings.ToLower(models[i].ID), "opus") {
				return models[i].ID
			}
		}
	}
	for i := range models {
		if models[i].Default {
			return models[i].ID
		}
	}
	return models[0].ID
}

func (g *Gateway) registerWaiter(sessionID string, ch chan error) {
	g.mu.Lock()
	g.waiters[sessionID] = ch
	g.mu.Unlock()
}

func (g *Gateway) unregisterWaiter(sessionID string) {
	g.mu.Lock()
	delete(g.waiters, sessionID)
	g.mu.Unlock()
}

func (g *Gateway) resolveWaiter(sessionID string, err error) {
	g.mu.Lock()
	ch := g.waiters[sessionID]
	g.mu.Unlock()
	if ch != nil {
		select {
		case ch <- err:
		default:
		}
	}
}
