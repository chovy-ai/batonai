package delegation

import (
	"context"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/task"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/tree"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/shared/errs"
)

// Manager implements contract.Service, event observation, startup recovery, deletion cascade, and TurnSource.
type Manager struct {
	repo             Repo
	tx               Tx
	sessions         Sessions
	agents           Agents
	providers        Providers
	jobs             Jobs
	publisher        Publisher
	clock            clock.Clock
	ids              idgen.Generator
	defaultWorkspace func() (string, error)
	logger           *slog.Logger
}

var _ contract.Service = (*Manager)(nil)

// Deps bundles the Manager's collaborators.
type Deps struct {
	Repo             Repo
	Tx               Tx
	Sessions         Sessions
	Agents           Agents
	Providers        Providers
	Jobs             Jobs
	Publisher        Publisher
	Clock            clock.Clock
	IDs              idgen.Generator
	DefaultWorkspace func() (string, error)
	Logger           *slog.Logger
}

// New constructs a delegation Manager.
func New(deps *Deps) *Manager {
	logger := deps.Logger
	if logger == nil {
		logger = slog.New(slog.DiscardHandler)
	}
	return &Manager{
		repo:             deps.Repo,
		tx:               deps.Tx,
		sessions:         deps.Sessions,
		agents:           deps.Agents,
		providers:        deps.Providers,
		jobs:             deps.Jobs,
		publisher:        deps.Publisher,
		clock:            deps.Clock,
		ids:              deps.IDs,
		defaultWorkspace: deps.DefaultWorkspace,
		logger:           logger.With("module", "delegation"),
	}
}

// PrepareTurn builds delegation's SlotDelegation TurnOutput purely from TurnInputInfo (no DB reads).
func (m *Manager) PrepareTurn(in *TurnInputInfo) TurnOutput {
	out := TurnOutput{
		Instructions: tree.Instructions(in.Depth),
		IncludeTools: !in.Compact && tree.CanDelegate(in.Depth),
	}
	if !in.Compact && tree.CanDelegate(in.Depth) {
		out.Context = tree.MentionsContext(in.Mentions)
	}
	return out
}

// Targets lists active preset workers (excluding router) and installed providers with models.
func (m *Manager) Targets(ctx context.Context) ([]contract.Target, error) {
	agents, err := m.agents.ListActiveWorkers(ctx)
	if err != nil {
		return nil, fmt.Errorf("list delegation agent targets: %w", err)
	}
	providers, err := m.providers.ListProviders(ctx)
	if err != nil {
		return nil, fmt.Errorf("list delegation provider targets: %w", err)
	}
	targets := make([]contract.Target, 0, len(agents)+len(providers))
	for i := range agents {
		a := &agents[i]
		targets = append(targets, contract.Target{
			Kind: contract.TargetAgent, ID: a.ID, Name: a.Name, Description: a.Description,
		})
	}
	for i := range providers {
		p := &providers[i]
		if !p.Available {
			continue
		}
		targets = append(targets, contract.Target{
			Kind: contract.TargetProvider, ID: p.ID, Name: p.Name, Models: p.Models,
		})
	}
	return targets, nil
}

// ToolTargets authenticates the caller and returns targets plus recently used child directories.
func (m *Manager) ToolTargets(ctx context.Context, caller contract.Caller) (contract.ToolTargetsResult, error) {
	if _, err := m.authenticateCaller(ctx, caller, true); err != nil {
		return contract.ToolTargetsResult{}, err
	}
	targets, err := m.Targets(ctx)
	if err != nil {
		return contract.ToolTargetsResult{}, err
	}
	cwds, err := m.sessions.RecentChildCwds(ctx, tree.MaxDirCount)
	if err != nil {
		return contract.ToolTargetsResult{}, fmt.Errorf("list recent child cwds: %w", err)
	}
	return contract.ToolTargetsResult{Targets: targets, RecentCwds: cwds}, nil
}

type resolvedTarget struct {
	agentID         string
	provider        string
	model           string
	reasoningEffort string
	serviceTier     string
}

// Create validates the target and cwd outside the transaction, then creates the child and round 1 atomically.
func (m *Manager) Create(ctx context.Context, caller contract.Caller, in *contract.CreateInput) (contract.TaskState, error) {
	if in == nil || strings.TrimSpace(in.Title) == "" || strings.TrimSpace(in.Task) == "" {
		return contract.TaskState{}, errs.ErrInvalidArgument
	}
	callerInfo, err := m.authenticateCaller(ctx, caller, true)
	if err != nil {
		return contract.TaskState{}, err
	}
	spec, err := m.resolveTarget(ctx, in)
	if err != nil {
		return contract.TaskState{}, err
	}
	callerNode := callerInfo.Node()
	cwd, err := m.resolveCwd(&callerNode, in.Cwd)
	if err != nil {
		return contract.TaskState{}, err
	}
	rawID, err := m.ids.New()
	if err != nil {
		return contract.TaskState{}, fmt.Errorf("assign delegated task ID: %w", err)
	}
	childID := rawID.String()
	err = m.tx.InTx(ctx, func(ctx context.Context) error {
		freshCaller, ok, err := m.sessions.Get(ctx, callerInfo.ID)
		if err != nil {
			return fmt.Errorf("read calling session: %w", err)
		}
		if !ok {
			return contract.ErrCallerInvalid
		}
		freshNode := freshCaller.Node()
		if err := tree.ValidateCaller(&freshNode, true); err != nil {
			return fmt.Errorf("validate caller in transaction: %w", err)
		}
		rootID := tree.RootOf(freshCaller.ID, freshCaller.RootSessionID)
		if err := m.sessions.CreateChild(ctx, &ChildCreateSpec{
			ID:              childID,
			ParentSessionID: freshCaller.ID,
			RootSessionID:   rootID,
			AgentID:         spec.agentID,
			Provider:        spec.provider,
			Cwd:             cwd,
			Title:           strings.TrimSpace(in.Title),
			Model:           spec.model,
			ReasoningEffort: spec.reasoningEffort,
			ServiceTier:     spec.serviceTier,
			PermissionMode:  freshCaller.PermissionMode,
		}); err != nil {
			return fmt.Errorf("create delegated child session: %w", err)
		}
		sent, err := m.sessions.Send(ctx, childID, &SendSpec{Text: in.Task, Paths: in.Paths})
		if err != nil {
			return fmt.Errorf("send initial delegated task: %w", err)
		}
		round := &task.Round{
			ChildSessionID: childID,
			Number:         1,
			Origin:         contract.OriginAssigned,
			SubmissionID:   sent.SubmissionID,
			TurnID:         sent.TurnID,
		}
		if err := m.repo.InsertRound(ctx, round); err != nil {
			return fmt.Errorf("insert initial delegation round: %w", err)
		}
		return m.publishChild(ctx, childID)
	})
	if err != nil {
		return contract.TaskState{}, fmt.Errorf("create delegation: %w", err)
	}
	return m.getTaskByID(ctx, childID)
}

// Send assigns a new round on an existing direct child, attaching any unreported grandchild results if previously cancelled.
func (m *Manager) Send(ctx context.Context, caller contract.Caller, taskID string, in *contract.SendInput) (contract.TaskState, error) {
	if in == nil || strings.TrimSpace(in.Text) == "" {
		return contract.TaskState{}, errs.ErrInvalidArgument
	}
	err := m.tx.InTx(ctx, func(ctx context.Context) error {
		parent, err := m.authenticateCaller(ctx, caller, true)
		if err != nil {
			return err
		}
		child, err := m.ownedChild(ctx, parent.ID, taskID)
		if err != nil {
			return err
		}
		rounds, err := m.repo.ListRoundsByChild(ctx, child.ID)
		if err != nil {
			return fmt.Errorf("read child rounds: %w", err)
		}
		var attachedContext string
		if task.IsCancelledTask(rounds) {
			attachedContext, err = m.attachUnreportedGrandchildren(ctx, child.ID)
			if err != nil {
				return err
			}
		}
		if err := m.sessions.AddChildEntry(ctx, parent.ID, child.ID); err != nil {
			return fmt.Errorf("add child entry: %w", err)
		}
		sent, err := m.sessions.Send(ctx, child.ID, &SendSpec{
			Text:    in.Text,
			Paths:   in.Paths,
			Context: attachedContext,
		})
		if err != nil {
			return fmt.Errorf("send delegation round: %w", err)
		}
		round := &task.Round{
			ChildSessionID: child.ID,
			Number:         task.NextRoundNumber(rounds),
			Origin:         contract.OriginAssigned,
			SubmissionID:   sent.SubmissionID,
			TurnID:         sent.TurnID,
		}
		if err := m.repo.InsertRound(ctx, round); err != nil {
			return fmt.Errorf("insert delegation round: %w", err)
		}
		return m.publishChild(ctx, child.ID)
	})
	if err != nil {
		return contract.TaskState{}, fmt.Errorf("send delegation: %w", err)
	}
	return m.getTaskByID(ctx, taskID)
}

// Cancel stops only the latest assigned round (skipping woken rounds) and withdraws queued wakes to that child.
func (m *Manager) Cancel(ctx context.Context, caller contract.Caller, taskID string) (contract.TaskState, error) {
	err := m.tx.InTx(ctx, func(ctx context.Context) error {
		parent, err := m.authenticateCaller(ctx, caller, true)
		if err != nil {
			return err
		}
		child, err := m.ownedChild(ctx, parent.ID, taskID)
		if err != nil {
			return err
		}
		rounds, err := m.repo.ListRoundsByChild(ctx, child.ID)
		if err != nil {
			return fmt.Errorf("read child rounds: %w", err)
		}
		latest, ok := task.LatestAssigned(rounds)
		if !ok || latest.Cancelled {
			return nil
		}
		if err := m.cancelAssignedRound(ctx, parent.ID, child.ID, &latest); err != nil {
			return err
		}
		if child.Depth == tree.DepthChild {
			if err := m.withdrawChildWakes(ctx, child.ID); err != nil {
				return err
			}
		}
		return m.publishChild(ctx, child.ID)
	})
	if err != nil {
		return contract.TaskState{}, fmt.Errorf("cancel delegation: %w", err)
	}
	return m.getTaskByID(ctx, taskID)
}

// BeforeDelete cascades deletion to direct children via Sessions.DeleteChild and removes delegation rows.
func (m *Manager) BeforeDelete(ctx context.Context, sessionID, parentSessionID string) error {
	children, err := m.sessions.ChildSessions(ctx, sessionID)
	if err != nil {
		return fmt.Errorf("list children for delete: %w", err)
	}
	for i := range children {
		if err := m.sessions.DeleteChild(ctx, children[i].ID); err != nil {
			return fmt.Errorf("delete child session %q: %w", children[i].ID, err)
		}
	}
	if err := m.repo.DeleteRoundsByChild(ctx, sessionID); err != nil {
		return fmt.Errorf("delete delegation rounds: %w", err)
	}
	if err := m.repo.DeleteQuestionsByChild(ctx, sessionID); err != nil {
		return fmt.Errorf("delete delegation questions: %w", err)
	}
	if err := m.repo.DeleteGrantUsesByChild(ctx, sessionID); err != nil {
		return fmt.Errorf("delete delegation grant uses: %w", err)
	}
	if parentSessionID == "" {
		if err := m.repo.DeleteGrantsByRoot(ctx, sessionID); err != nil {
			return fmt.Errorf("delete root delegation grants: %w", err)
		}
	}
	return nil
}

func (m *Manager) cancelAssignedRound(ctx context.Context, parentID, childID string, r *task.Round) error {
	snap, err := m.roundSnapshot(ctx, childID, r)
	if err != nil {
		return err
	}
	status := task.DeriveStatus(r, snap)
	if status != contract.Queued && status != contract.Running {
		return nil
	}
	switch {
	case status == contract.Running && r.TurnID != "":
		if err := m.sessions.CancelChild(ctx, parentID, childID, r.TurnID); err != nil {
			return fmt.Errorf("cancel child turn: %w", err)
		}
	case r.ContinueSubmissionID != "":
		if _, err := m.sessions.Withdraw(ctx, childID, r.ContinueSubmissionID); err != nil {
			return fmt.Errorf("withdraw continuation submission: %w", err)
		}
	default:
		_, rev, err := m.sessions.QueuedSubmissionIDs(ctx, childID)
		if err != nil {
			return fmt.Errorf("read child queue for cancel: %w", err)
		}
		if err := m.sessions.RemoveQueued(ctx, childID, r.SubmissionID, rev); err != nil {
			return fmt.Errorf("remove queued assigned submission: %w", err)
		}
	}
	r.Cancelled = true
	r.Reported = true
	if err := m.repo.UpdateRound(ctx, r); err != nil {
		return fmt.Errorf("mark round cancelled: %w", err)
	}
	return nil
}

func (m *Manager) authenticateCaller(ctx context.Context, caller contract.Caller, requireRunning bool) (SessionInfo, error) {
	if caller.SessionID == "" || caller.Token == "" {
		return SessionInfo{}, contract.ErrCallerInvalid
	}
	if err := m.sessions.VerifyToken(ctx, caller.SessionID, caller.Token); err != nil {
		return SessionInfo{}, fmt.Errorf("%w: %w", contract.ErrCallerInvalid, err)
	}
	info, ok, err := m.sessions.Get(ctx, caller.SessionID)
	if err != nil {
		return SessionInfo{}, fmt.Errorf("read caller session: %w", err)
	}
	if !ok {
		return SessionInfo{}, contract.ErrCallerInvalid
	}
	infoNode := info.Node()
	if err := tree.ValidateCaller(&infoNode, requireRunning); err != nil {
		return SessionInfo{}, fmt.Errorf("validate delegation caller: %w", err)
	}
	return info, nil
}

func (m *Manager) ownedChild(ctx context.Context, parentID, childID string) (SessionInfo, error) {
	child, ok, err := m.sessions.Get(ctx, childID)
	if err != nil {
		return SessionInfo{}, fmt.Errorf("read child session: %w", err)
	}
	if !ok {
		return SessionInfo{}, contract.ErrTaskNotFound
	}
	childNode := child.Node()
	if err := tree.CheckOwned(parentID, &childNode); err != nil {
		return SessionInfo{}, fmt.Errorf("verify child ownership: %w", err)
	}
	return child, nil
}

func (m *Manager) resolveTarget(ctx context.Context, in *contract.CreateInput) (resolvedTarget, error) {
	switch in.Target.Kind {
	case contract.TargetAgent:
		if in.Model != "" || in.ReasoningEffort != "" {
			return resolvedTarget{}, errs.ErrInvalidArgument
		}
		if in.Target.ID == "" || in.Target.ID == "router" {
			return resolvedTarget{}, contract.ErrTargetUnavailable
		}
		spec, ok, err := m.agents.GetAgent(ctx, in.Target.ID)
		if err != nil {
			return resolvedTarget{}, fmt.Errorf("read agent target: %w", err)
		}
		if !ok || spec.Archived || spec.Provider == "" {
			return resolvedTarget{}, contract.ErrTargetUnavailable
		}
		return resolvedTarget{
			agentID:         spec.ID,
			provider:        spec.Provider,
			model:           spec.Model,
			reasoningEffort: spec.ReasoningEffort,
			serviceTier:     spec.ServiceTier,
		}, nil
	case contract.TargetProvider:
		return m.resolveProviderTarget(ctx, in)
	default:
		return resolvedTarget{}, errs.ErrInvalidArgument
	}
}

func (m *Manager) resolveProviderTarget(ctx context.Context, in *contract.CreateInput) (resolvedTarget, error) {
	if in.Target.ID == "" {
		return resolvedTarget{}, contract.ErrTargetUnavailable
	}
	providers, err := m.providers.ListProviders(ctx)
	if err != nil {
		return resolvedTarget{}, fmt.Errorf("list providers for target check: %w", err)
	}
	found := false
	for i := range providers {
		if providers[i].ID == in.Target.ID && providers[i].Available {
			found = true
			break
		}
	}
	if !found {
		return resolvedTarget{}, contract.ErrTargetUnavailable
	}
	if in.Model != "" || in.ReasoningEffort != "" {
		models, err := m.providers.ListModels(ctx, in.Target.ID)
		if err != nil {
			return resolvedTarget{}, fmt.Errorf("list models for target check: %w", err)
		}
		if err := validateModelAndEffort(models, in.Model, in.ReasoningEffort); err != nil {
			return resolvedTarget{}, err
		}
	}
	return resolvedTarget{
		provider:        in.Target.ID,
		model:           in.Model,
		reasoningEffort: in.ReasoningEffort,
	}, nil
}

func validateModelAndEffort(models []contract.Model, modelID, effort string) error {
	var selected *contract.Model
	if modelID != "" {
		for i := range models {
			if models[i].ID == modelID {
				selected = &models[i]
				break
			}
		}
		if selected == nil {
			return errs.ErrInvalidArgument
		}
	} else {
		for i := range models {
			if models[i].Default {
				selected = &models[i]
				break
			}
		}
	}
	if effort == "" {
		return nil
	}
	if selected == nil {
		return errs.ErrInvalidArgument
	}
	for _, e := range selected.ReasoningEfforts {
		if e.ID == effort {
			return nil
		}
	}
	return errs.ErrInvalidArgument
}

func (m *Manager) resolveCwd(caller *tree.Node, requested string) (string, error) {
	requested = strings.TrimSpace(requested)
	if requested == "" {
		var defaultDir string
		if caller.Depth == tree.DepthMain && m.defaultWorkspace != nil {
			dir, err := m.defaultWorkspace()
			if err != nil {
				return "", fmt.Errorf("prepare default workspace: %w", err)
			}
			defaultDir = dir
		}
		return tree.DefaultCwd(caller, defaultDir), nil
	}
	if !filepath.IsAbs(requested) {
		return "", errs.ErrInvalidArgument
	}
	info, err := os.Stat(requested)
	if err != nil || !info.IsDir() {
		return "", errs.ErrInvalidArgument
	}
	return filepath.Clean(requested), nil
}
