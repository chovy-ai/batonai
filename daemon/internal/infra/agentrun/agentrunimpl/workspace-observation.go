package agentrunimpl

import (
	"context"
	"io/fs"
	"path/filepath"
	"sync"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	db "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/persistence"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/workspacecapture"
)

type workspaceRun struct {
	root   string
	turnID string
	before workspacecapture.Snapshot

	mu       sync.Mutex
	reported map[string]bool
}

type workspaceObservation struct {
	turnID string
	items  []agentrun.FileEdit
	full   bool
}

const workspaceCaptureTimeout = 2 * time.Second

func (s *Sessions) beginWorkspaceObservation(ctx context.Context, id, root, turnID string) {
	if !filepath.IsAbs(root) || filepath.Clean(root) == string(filepath.Separator) {
		return
	}
	bounded, cancel := context.WithTimeout(ctx, workspaceCaptureTimeout)
	defer cancel()
	canonical, err := filepath.EvalSymlinks(root)
	if err != nil {
		s.logger.DebugContext(ctx, "resolve workspace observation directory", "error", err)
		return
	}
	snapshot, err := workspacecapture.Read(bounded, canonical, s.processes)
	if err != nil {
		s.logger.DebugContext(ctx, "observe workspace before turn", "error", err)
		return
	}
	s.workspaceMu.Lock()
	defer s.workspaceMu.Unlock()
	s.workspaceRuns[id] = &workspaceRun{
		turnID: turnID, root: canonical, before: snapshot, reported: make(map[string]bool),
	}
}

func (s *Sessions) noteProviderChanges(id string, item *agentrun.Item) {
	if item == nil || item.Status != agentrun.ItemCompleted || item.Changes == nil {
		return
	}
	s.workspaceMu.Lock()
	run := s.workspaceRuns[id]
	s.workspaceMu.Unlock()
	if run == nil {
		return
	}
	run.mu.Lock()
	defer run.mu.Unlock()
	for _, edit := range *item.Changes {
		run.note(edit.Path)
		run.note(edit.MovePath)
	}
}

func (run *workspaceRun) note(name string) {
	if name == "" {
		return
	}
	if filepath.IsAbs(name) {
		relative, err := filepath.Rel(run.root, name)
		if err != nil {
			return
		}
		name = relative
	}
	if clean := filepath.ToSlash(filepath.Clean(name)); fs.ValidPath(clean) {
		run.reported[clean] = true
	}
}

func (s *Sessions) takeWorkspaceRun(id, turnID string) *workspaceRun {
	s.workspaceMu.Lock()
	defer s.workspaceMu.Unlock()
	run := s.workspaceRuns[id]
	if run != nil && (turnID == "" || turnID == run.turnID) {
		delete(s.workspaceRuns, id)
		return run
	}
	return nil
}

func (s *Sessions) endWorkspaceObservation(ctx context.Context, id, turnID string) workspaceObservation {
	run := s.takeWorkspaceRun(id, turnID)
	if run == nil {
		return workspaceObservation{}
	}
	bounded, cancel := context.WithTimeout(ctx, workspaceCaptureTimeout)
	defer cancel()
	snapshot, err := workspacecapture.Read(bounded, run.root, s.processes)
	if err != nil {
		s.logger.DebugContext(ctx, "observe workspace after turn", "error", err)
		return workspaceObservation{turnID: run.turnID}
	}
	run.mu.Lock()
	defer run.mu.Unlock()
	edits, full := workspacecapture.Changes(run.before, snapshot, run.reported)
	return workspaceObservation{turnID: run.turnID, items: edits, full: full}
}

func (s *Sessions) recordWorkspaceObservation(tx *change, turn *db.Turn, observed workspaceObservation) error {
	if turn.ID != observed.turnID || (observed.full && len(observed.items) == 0) {
		return nil
	}
	return s.recordItem(tx, turn, agentrun.EventItemCompleted, &agentrun.Item{
		ID: "workspace:" + turn.ID, Kind: agentrun.ItemFileChange, Status: agentrun.ItemCompleted,
		Changes: &observed.items, ChangesIncomplete: !observed.full,
	})
}
