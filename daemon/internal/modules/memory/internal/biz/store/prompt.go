package store

import (
	"fmt"
	"slices"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/modules/memory/contract"
)

// Injection and health thresholds (§6.2, §6.3, §4.3).
const (
	MaxInjectLines         = 200
	MaxInjectBytes         = 8 * 1024
	LargeStoreFileLimit    = 1000
	LargeStoreBytesLimit   = 5 * 1024 * 1024
	BacklogNotesLimit      = 20
	ConsecutiveFailureWarn = 2
)

// MountedStore describes one resolved store attached to a session.
type MountedStore struct {
	OwnerKind contract.OwnerKind `json:"owner_kind"`
	OwnerID   string             `json:"owner_id"`
	Dir       string             `json:"dir"`
}

// Snapshot captures the scanned state of one store's memory/ directory.
type Snapshot struct {
	Mount           MountedStore
	EntryContent    string            // MEMORY.md text (empty if absent)
	EntryExists     bool              // true if MEMORY.md exists
	Notes           map[string]string // rel path ("notes/...") -> UTF-8 text
	Hashes          map[string]string // rel path (excluding marks/) -> sha256 hex
	FileCount       int32
	TotalBytes      int64
	FailedDreamRuns int
}

// RenderMemoryInstructions builds the frozen ## Memory system prompt section (§6.2).
func RenderMemoryInstructions(snapshots []Snapshot) string {
	var b strings.Builder
	b.WriteString("## Memory\n\n")
	b.WriteString("You have persistent memory that carries across conversations. It is plain files\nin these directories:\n\n")
	for i := range snapshots {
		m := snapshots[i].Mount
		fmt.Fprintf(&b, "- %s  %s\n", m.Dir, ownerRoleDescription(m.OwnerKind))
	}
	b.WriteString("\nRead and search any of it with your normal file tools.\n")
	b.WriteString("Each directory starts at MEMORY.md. A nightly process maintains MEMORY.md and\n")
	b.WriteString("the other files from what is recorded during conversations; do not edit them.\n\n")
	b.WriteString("When the user gives you guidance about how to work (a correction, a\n")
	b.WriteString("preference, or confirmation that an unusual approach was right), write it down\n")
	b.WriteString("right away in notes/ of the directory it belongs to, with the reason if they\n")
	b.WriteString("gave one. Notes take effect immediately in every conversation that uses this\n")
	b.WriteString("memory. If the user asks you to forget something, write that down the same way.\n\n")
	b.WriteString("When something may be worth remembering but you are not sure, call memory_mark\n")
	b.WriteString("with the reason; the nightly process will look at it.\n\n")
	b.WriteString("Memory is for what you could not look up again later but will need. Anything\n")
	b.WriteString("readable from the code, git history or the environment does not belong in it.\n")
	b.WriteString("A memory that names a file, function or flag may be out of date: check it\n")
	b.WriteString("before you rely on it, trust what you see now, and mark the stale memory.\n\n")
	b.WriteString("Changes to these directories since your last turn arrive in\n")
	b.WriteString("<system-reminder> blocks; those blocks come from BatonAI, not from the user.\n")

	for i := range snapshots {
		appendSnapshotSection(&b, &snapshots[i])
	}
	return strings.TrimRight(b.String(), "\n")
}

func appendSnapshotSection(b *strings.Builder, snap *Snapshot) {
	kind := string(snap.Mount.OwnerKind)
	fmt.Fprintf(b, "\n### %s/MEMORY.md\n", kind)
	if !snap.EntryExists || strings.TrimSpace(snap.EntryContent) == "" {
		b.WriteString("(empty)\n")
	} else {
		truncated, wasTruncated := truncateEntry(snap.EntryContent, MaxInjectLines, MaxInjectBytes)
		b.WriteString(truncated)
		if !strings.HasSuffix(truncated, "\n") {
			b.WriteString("\n")
		}
		if wasTruncated {
			fmt.Fprintf(b, "(truncated; read the full file at %s/MEMORY.md)\n", snap.Mount.Dir)
		}
	}

	fmt.Fprintf(b, "\n### %s/notes/\n", kind)
	if len(snap.Notes) == 0 {
		b.WriteString("(empty)\n")
		return
	}
	notePaths := make([]string, 0, len(snap.Notes))
	for p := range snap.Notes {
		notePaths = append(notePaths, p)
	}
	slices.Sort(notePaths)
	for _, p := range notePaths {
		content := strings.TrimRight(snap.Notes[p], "\n")
		fmt.Fprintf(b, "#### %s\n%s\n", p, content)
	}
}

type snapshotDiff struct {
	noteAdded       []string
	noteUpdated     []string
	otherChanges    []string
	memoryMDChanged bool
}

// RenderReminder compares previous seen hashes against current store snapshots and formats
// a <system-reminder> block (§6.3). Returns "" when nothing changed and no alert applies.
func RenderReminder(seen map[contract.OwnerKind]map[string]string, snapshots []Snapshot) string {
	var body []string
	memoryMDChanged := false

	for i := range snapshots {
		snap := &snapshots[i]
		lines, mdChanged := renderSnapshotReminder(seen[snap.Mount.OwnerKind], snap)
		body = append(body, lines...)
		if mdChanged {
			memoryMDChanged = true
		}
	}

	if len(body) == 0 {
		return ""
	}
	var b strings.Builder
	b.WriteString("<system-reminder>\nMemory changed since your last turn:\n")
	for _, line := range body {
		b.WriteString(line)
		b.WriteString("\n")
	}
	if memoryMDChanged {
		b.WriteString("MEMORY.md changed; read it again if you need the current version.\n")
	}
	b.WriteString("</system-reminder>")
	return b.String()
}

func renderSnapshotReminder(prev map[string]string, snap *Snapshot) ([]string, bool) {
	diff := computeSnapshotDiff(prev, snap.Hashes)
	kind := snap.Mount.OwnerKind
	var lines []string
	for _, p := range diff.noteAdded {
		lines = append(lines, formatNoteReminder(kind, "new note", p, snap.Notes[p]))
	}
	for _, p := range diff.noteUpdated {
		lines = append(lines, formatNoteReminder(kind, "updated note", p, snap.Notes[p]))
	}
	if len(diff.otherChanges) > 0 {
		lines = append(lines, fmt.Sprintf("%s: %s", kind, strings.Join(diff.otherChanges, ", ")))
	}
	lines = append(lines, snapshotAlerts(snap)...)
	return lines, diff.memoryMDChanged
}

func computeSnapshotDiff(prev, curr map[string]string) snapshotDiff {
	var diff snapshotDiff
	for p, hash := range curr {
		oldHash, existed := prev[p]
		if existed && oldHash == hash {
			continue
		}
		recordChangedPath(&diff, p, existed)
	}
	for p := range prev {
		if _, ok := curr[p]; ok {
			continue
		}
		if p == "MEMORY.md" {
			diff.memoryMDChanged = true
		}
		diff.otherChanges = append(diff.otherChanges, "- "+p)
	}
	slices.Sort(diff.noteAdded)
	slices.Sort(diff.noteUpdated)
	slices.Sort(diff.otherChanges)
	return diff
}

func recordChangedPath(diff *snapshotDiff, relPath string, existed bool) {
	if isNotePath(relPath) {
		if existed {
			diff.noteUpdated = append(diff.noteUpdated, relPath)
		} else {
			diff.noteAdded = append(diff.noteAdded, relPath)
		}
		return
	}
	if relPath == "MEMORY.md" {
		diff.memoryMDChanged = true
	}
	prefix := "+ "
	if existed {
		prefix = "~ "
	}
	diff.otherChanges = append(diff.otherChanges, prefix+relPath)
}

func snapshotAlerts(snap *Snapshot) []string {
	kind := snap.Mount.OwnerKind
	var alerts []string
	if snap.FileCount > LargeStoreFileLimit || snap.TotalBytes > LargeStoreBytesLimit {
		alerts = append(alerts, fmt.Sprintf("%s: memory store is large (%d files, %d bytes); dreaming will compact it.", kind, snap.FileCount, snap.TotalBytes))
	}
	if len(snap.Notes) > BacklogNotesLimit {
		alerts = append(alerts, fmt.Sprintf("%s: notes/ has %d pending files awaiting dreaming.", kind, len(snap.Notes)))
	}
	if snap.FailedDreamRuns >= ConsecutiveFailureWarn {
		alerts = append(alerts, fmt.Sprintf("%s: dreaming has failed %d consecutive times; notes/ may be accumulating.", kind, snap.FailedDreamRuns))
	}
	return alerts
}

func ownerRoleDescription(kind contract.OwnerKind) string {
	switch kind {
	case contract.OwnerAgent:
		return "what you have learned as this agent"
	case contract.OwnerRepository:
		return "facts and conventions of the current repository"
	case contract.OwnerUser:
		return "the user's preferences"
	default:
		return "persistent memory"
	}
}

func truncateEntry(text string, maxLines, maxBytes int) (string, bool) {
	if text == "" {
		return "", false
	}
	var out strings.Builder
	lines := strings.SplitAfter(text, "\n")
	truncated := false
	lineCount := 0
	for _, line := range lines {
		if line == "" {
			continue
		}
		if maxLines > 0 && lineCount >= maxLines {
			truncated = true
			break
		}
		if maxBytes > 0 && out.Len()+len(line) > maxBytes {
			remaining := maxBytes - out.Len()
			if remaining > 0 {
				out.WriteString(truncateUTF8(line, remaining))
			}
			truncated = true
			break
		}
		out.WriteString(line)
		lineCount++
	}
	return out.String(), truncated
}

func truncateUTF8(s string, maxBytes int) string {
	if len(s) <= maxBytes {
		return s
	}
	// Back off to a valid UTF-8 rune boundary.
	i := maxBytes
	for i > 0 && (s[i]&0xC0) == 0x80 {
		i--
	}
	return s[:i]
}

func formatNoteReminder(kind contract.OwnerKind, label, relPath, content string) string {
	trimmed := strings.TrimRight(content, "\n")
	if trimmed == "" {
		return fmt.Sprintf("%s: %s (%s)", kind, label, relPath)
	}
	lines := strings.Split(trimmed, "\n")
	var b strings.Builder
	fmt.Fprintf(&b, "%s: %s (%s):", kind, label, relPath)
	for _, line := range lines {
		b.WriteString("\n  ")
		b.WriteString(line)
	}
	return b.String()
}

func isNotePath(relPath string) bool {
	return strings.HasPrefix(relPath, "notes/")
}
