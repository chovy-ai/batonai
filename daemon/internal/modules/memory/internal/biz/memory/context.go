package memory

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/memory/contract"
)

const memoryInstructions = `## Memory

You have a persistent memory that belongs to you as this agent and carries across tasks and conversations. It lives at %q. Read and change it only with the batonai_memory tools; never edit those files directly.

### What to save
- feedback/ — corrections or approvals of how you work that apply to future tasks. The body must include **Why:** (what happened) and **How to apply:** (when it applies).
- project/general/ — decisions, constraints, conventions and pitfalls across projects that the code does not show.
- reference/ — where to find things: dashboards, documents, commands, and who to hand work to.

Save when you learn something that will matter in a later task: an explicit "remember this", a correction you should not repeat, or context you would otherwise have to ask for again. Do not save code structure or file paths, git history, anything already in your instructions or skills, issue status or task progress, or raw tool output. Before creating an entry, check the index below; update an existing entry instead of creating a near-duplicate. Use absolute dates.

### Tools
- memory_read(path) — read an entry
- memory_search(query) — search titles, descriptions and bodies
- memory_write(path, title, description, body, update) — save an entry; set update to true to replace an existing entry
- memory_delete(path) — move an entry to the trash
- memory_list() — list the full index

### Index
This index was taken when this conversation started and does not change while it lasts. Entries you save, and any other changes to your memory, arrive in a <system-reminder> block at the end of a later message in this conversation; those blocks come from BatonAI, not from the user.

%s`

type memoryLine struct {
	Title       string    `json:"title"`
	Description string    `json:"description"`
	UpdatedAt   time.Time `json:"updated_at"`
}

type memorySnapshot struct {
	Index string                `json:"index"`
	Told  map[string]memoryLine `json:"told"`
}

// PrepareContext builds the memory prompt instructions, incremental reminder, and post-commit snapshot saver.
// On compaction turns (compact == true), only instructions are returned: no reminder is emitted and told does not advance.
func (m *Manager) PrepareContext(
	ctx context.Context,
	agentID, sessionID string,
	first, compact bool,
) (instructions, reminder string, commit func(context.Context)) {
	if agentID == "" {
		return "", "", nil
	}
	root := m.store.Root(agentID)
	snapshot, delta, err := m.loadMemory(ctx, agentID, sessionID, first, compact)
	if err != nil {
		m.logger.WarnContext(ctx, "prepare agent memory", "session_id", sessionID, "error", err)
		return fmt.Sprintf(memoryInstructions, root, "(unavailable)"), "", nil
	}
	if compact {
		return fmt.Sprintf(memoryInstructions, root, snapshot.Index), "", nil
	}
	return fmt.Sprintf(memoryInstructions, root, snapshot.Index), delta, func(postCtx context.Context) {
		if first {
			if err := m.freezeMemory(postCtx, agentID, sessionID, snapshot.Index); err != nil {
				m.logger.WarnContext(postCtx, "freeze agent memory snapshot", "error", err)
				return
			}
		}
		m.saveMemory(postCtx, agentID, sessionID, &snapshot)
	}
}

// DeleteSnapshot discards a deleted session's frozen memory snapshot.
func (m *Manager) DeleteSnapshot(ctx context.Context, agentID, sessionID string) {
	if agentID == "" {
		return
	}
	if err := m.store.DeleteSnapshot(ctx, agentID, sessionID); err != nil {
		m.logger.WarnContext(ctx, "delete session memory snapshot", "session_id", sessionID, "error", err)
	}
}

func (m *Manager) loadMemory(ctx context.Context, agentID, sessionID string, first, compact bool) (memorySnapshot, string, error) {
	if compact && !first {
		frozen, err := m.readFrozen(ctx, agentID, sessionID)
		if err != nil {
			return memorySnapshot{}, "", err
		}
		return frozen, "", nil
	}
	entries, err := m.store.List(ctx, agentID)
	if err != nil {
		return memorySnapshot{}, "", fmt.Errorf("list entries for memory context: %w", err)
	}
	current := newSnapshot(entries)
	if first {
		return current, "", nil
	}
	frozen, err := m.readFrozen(ctx, agentID, sessionID)
	if err != nil {
		return memorySnapshot{}, "", err
	}
	reminder := memoryReminder(frozen.Told, current.Told)
	frozen.Told = current.Told
	return frozen, reminder, nil
}

func (m *Manager) readFrozen(ctx context.Context, agentID, sessionID string) (memorySnapshot, error) {
	data, err := m.store.ReadSnapshot(ctx, agentID, sessionID)
	if err != nil {
		return memorySnapshot{}, fmt.Errorf("read frozen memory snapshot: %w", err)
	}
	var frozen memorySnapshot
	if err := json.Unmarshal(data, &frozen); err != nil {
		return memorySnapshot{}, fmt.Errorf("decode frozen memory snapshot: %w", err)
	}
	if frozen.Index == "" || len(frozen.Index) > memoryLimit || frozen.Told == nil {
		return memorySnapshot{}, errors.New("invalid frozen memory snapshot")
	}
	return frozen, nil
}

func (m *Manager) freezeMemory(ctx context.Context, agentID, sessionID, index string) error {
	initial := memorySnapshot{Index: index, Told: map[string]memoryLine{}}
	data, err := json.Marshal(&initial)
	if err != nil {
		return fmt.Errorf("encode frozen memory snapshot: %w", err)
	}
	if err := m.store.WriteSnapshot(ctx, agentID, sessionID, data); err != nil {
		return fmt.Errorf("store frozen memory snapshot: %w", err)
	}
	return nil
}

func (m *Manager) saveMemory(ctx context.Context, agentID, sessionID string, snapshot *memorySnapshot) {
	data, err := json.Marshal(snapshot)
	if err == nil {
		err = m.store.ReplaceSnapshot(ctx, agentID, sessionID, data)
	}
	if err != nil {
		m.logger.WarnContext(ctx, "save agent memory snapshot", "session_id", sessionID, "error", err)
	}
}

func newSnapshot(entries []contract.MemoryEntry) memorySnapshot {
	index, included := contract.FormatMemoryIndex(entries, memoryLimit)
	current := make(map[string]memoryLine, len(included))
	for i := range included {
		entry := &included[i]
		current[entry.Path] = memoryLine{Title: entry.Title, Description: entry.Description, UpdatedAt: entry.UpdatedAt}
	}
	return memorySnapshot{Index: index, Told: current}
}

func lineText(path string, line memoryLine) string {
	return fmt.Sprintf("%s — %s: %s (%s)", path, line.Title, line.Description, line.UpdatedAt.Format("2006-01-02"))
}

func memoryReminder(previous, current map[string]memoryLine) string {
	var added, changed, removed []string
	for path, line := range current {
		old, ok := previous[path]
		switch {
		case !ok:
			added = append(added, "+ "+lineText(path, line))
		case old != line:
			changed = append(changed, "~ "+lineText(path, line))
		}
	}
	for path := range previous {
		if _, ok := current[path]; !ok {
			removed = append(removed, "- "+path)
		}
	}
	if len(added)+len(changed)+len(removed) == 0 {
		return ""
	}
	slices.Sort(added)
	slices.Sort(changed)
	slices.Sort(removed)
	lines := slices.Concat(added, changed, removed)
	return "<system-reminder>\nMemory index changes since your last turn:\n" + strings.Join(lines, "\n") + "\n</system-reminder>"
}
