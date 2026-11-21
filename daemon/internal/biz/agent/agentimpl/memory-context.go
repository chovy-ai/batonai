package agentimpl

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agentmemory"
	db "github.com/chovy-ai/batonai/daemon/internal/platform/store/agent"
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

type memoryContext struct {
	instructions string
	reminder     string
	snapshot     *memorySnapshot
}

func (s *Service) prepareMemory(ctx context.Context, row *db.AgentSession, first bool) memoryContext {
	root := s.memory.Root(row.AgentID)
	snapshot, reminder, err := s.loadMemory(ctx, row, first)
	if err != nil {
		s.logger.WarnContext(ctx, "prepare agent memory", "agent_session_id", row.ID, "error", err)
		return memoryContext{instructions: fmt.Sprintf(memoryInstructions, root, "(unavailable)")}
	}
	return memoryContext{
		instructions: fmt.Sprintf(memoryInstructions, root, snapshot.Index),
		reminder:     reminder, snapshot: &snapshot,
	}
}

func (s *Service) loadMemory(ctx context.Context, row *db.AgentSession, first bool) (memorySnapshot, string, error) {
	entries, err := s.memory.List(ctx, row.AgentID)
	if err != nil {
		return memorySnapshot{}, "", fmt.Errorf("list entries for memory context: %w", err)
	}
	current := newSnapshot(entries)
	if first {
		// Persist the frozen index before dispatch. The told state is committed separately.
		if err := s.freezeMemory(ctx, row, current.Index); err != nil {
			return memorySnapshot{}, "", err
		}
		return current, "", nil
	}
	data, err := s.memory.ReadSnapshot(ctx, row.AgentID, row.ID)
	if err != nil {
		return memorySnapshot{}, "", fmt.Errorf("read frozen memory snapshot: %w", err)
	}
	var frozen memorySnapshot
	if err := json.Unmarshal(data, &frozen); err != nil {
		return memorySnapshot{}, "", fmt.Errorf("decode frozen memory snapshot: %w", err)
	}
	if frozen.Index == "" || len(frozen.Index) > memoryLimit || frozen.Told == nil {
		return memorySnapshot{}, "", errors.New("invalid frozen memory snapshot")
	}
	reminder := memoryReminder(frozen.Told, current.Told)
	frozen.Told = current.Told
	return frozen, reminder, nil
}

func (s *Service) freezeMemory(ctx context.Context, row *db.AgentSession, index string) error {
	initial := memorySnapshot{Index: index, Told: map[string]memoryLine{}}
	data, err := json.Marshal(&initial)
	if err != nil {
		return fmt.Errorf("encode frozen memory snapshot: %w", err)
	}
	if err := s.memory.WriteSnapshot(ctx, row.AgentID, row.ID, data); err != nil {
		return fmt.Errorf("store frozen memory snapshot: %w", err)
	}
	return nil
}

func newSnapshot(entries []agentmemory.Entry) memorySnapshot {
	slices.SortStableFunc(entries, func(a, b agentmemory.Entry) int {
		return b.UpdatedAt.Compare(a.UpdatedAt)
	})
	current := make(map[string]memoryLine)
	var index strings.Builder
	for i := range entries {
		entry := &entries[i]
		line := snapshotLine(entry)
		text := fmt.Sprintf("- %s\n", lineText(entry.Path, line))
		if index.Len()+len(text) > memoryLimit {
			break
		}
		index.WriteString(text)
		current[entry.Path] = line
	}
	if index.Len() == 0 {
		index.WriteString("- (empty)\n")
	}
	return memorySnapshot{Index: index.String(), Told: current}
}

func snapshotLine(entry *agentmemory.Entry) memoryLine {
	return memoryLine{Title: entry.Title, Description: entry.Description, UpdatedAt: entry.UpdatedAt}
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

func (s *Service) saveMemory(ctx context.Context, row *db.AgentSession, snapshot *memorySnapshot) {
	data, err := json.Marshal(snapshot)
	if err == nil {
		err = s.memory.ReplaceSnapshot(ctx, row.AgentID, row.ID, data)
	}
	if err != nil {
		s.logger.WarnContext(ctx, "save agent memory snapshot", "agent_session_id", row.ID, "error", err)
	}
}
