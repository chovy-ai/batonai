package persistence

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/definition"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/launch"
	bizskill "github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/skill"
)

// SkillRepo persists skill definitions and supporting files in SQLite.
type SkillRepo struct {
	store store.Store
}

var (
	_ bizskill.Repo           = (*SkillRepo)(nil)
	_ definition.SkillChecker = (*SkillRepo)(nil)
	_ launch.SkillReader      = (*SkillRepo)(nil)
)

// NewSkillRepo constructs a SkillRepo backed by store.Store.
func NewSkillRepo(storage store.Store) *SkillRepo {
	return &SkillRepo{store: storage}
}

// CreateSkill inserts a new skill row.
func (r *SkillRepo) CreateSkill(ctx context.Context, id, name, description string, now time.Time) (contract.Skill, error) {
	ts := now.UnixMilli()
	row, err := r.queries(ctx).CreateSkill(ctx, CreateSkillParams{
		ID: id, Name: name, Description: description, CreatedAt: ts, UpdatedAt: ts,
	})
	if errors.Is(err, sql.ErrNoRows) {
		return contract.Skill{}, fmt.Errorf("insert skill: %w: %w", contract.ErrSkillNameUsed, err)
	}
	if err != nil {
		return contract.Skill{}, fmt.Errorf("insert skill: %w", err)
	}
	return skillFromRow(&row), nil
}

// GetSkill reads one skill row.
func (r *SkillRepo) GetSkill(ctx context.Context, id string) (contract.Skill, error) {
	row, err := readSkillRow(ctx, r.queries(ctx), id)
	if err != nil {
		return contract.Skill{}, err
	}
	return skillFromRow(&row), nil
}

// SkillExists verifies that a skill row exists.
func (r *SkillRepo) SkillExists(ctx context.Context, id string) error {
	_, err := readSkillRow(ctx, r.queries(ctx), id)
	return err
}

// ListSkills reads all skills together with the agents using each skill.
func (r *SkillRepo) ListSkills(ctx context.Context) ([]contract.ListedSkill, error) {
	q := r.queries(ctx)
	rows, err := q.ListSkills(ctx)
	if err != nil {
		return nil, fmt.Errorf("read skills: %w", err)
	}
	links, err := q.ListSkillAgents(ctx)
	if err != nil {
		return nil, fmt.Errorf("read agents using skills: %w", err)
	}
	agents := make(map[string][]contract.SkillAgent)
	for _, link := range links {
		agents[link.SkillID] = append(agents[link.SkillID], contract.SkillAgent{ID: link.ID, Name: link.Name})
	}
	values := make([]contract.ListedSkill, 0, len(rows))
	for i := range rows {
		values = append(values, contract.ListedSkill{Skill: skillFromRow(&rows[i]), Agents: agents[rows[i].ID]})
	}
	return values, nil
}

// SkillNameUsed reports whether another skill already uses name.
func (r *SkillRepo) SkillNameUsed(ctx context.Context, name, excludeID string) (bool, error) {
	used, err := r.queries(ctx).SkillNameUsed(ctx, SkillNameUsedParams{Name: name, ID: excludeID})
	if err != nil {
		return false, fmt.Errorf("check skill name: %w", err)
	}
	return used, nil
}

// UpdateSkill saves edits to a skill row.
func (r *SkillRepo) UpdateSkill(ctx context.Context, id, name, description, content string, now time.Time) (contract.Skill, error) {
	row, err := r.queries(ctx).UpdateSkill(ctx, UpdateSkillParams{
		ID: id, Name: name, Description: description, Content: content, UpdatedAt: now.UnixMilli(),
	})
	if err != nil {
		return contract.Skill{}, fmt.Errorf("save skill definition: %w", err)
	}
	return skillFromRow(&row), nil
}

// DeleteSkill removes a skill row and cascades to files and attachments.
func (r *SkillRepo) DeleteSkill(ctx context.Context, id string) (int64, error) {
	affected, err := r.queries(ctx).DeleteSkill(ctx, id)
	if err != nil {
		return 0, fmt.Errorf("delete skill row: %w", err)
	}
	return affected, nil
}

// ListSkillFiles reads all supporting files belonging to a skill.
func (r *SkillRepo) ListSkillFiles(ctx context.Context, skillID string) ([]bizskill.StoredSkillFile, error) {
	rows, err := r.queries(ctx).ListSkillFiles(ctx, skillID)
	if err != nil {
		return nil, fmt.Errorf("read files for skill %q: %w", skillID, err)
	}
	out := make([]bizskill.StoredSkillFile, 0, len(rows))
	for _, row := range rows {
		out = append(out, bizskill.StoredSkillFile{ID: row.ID, Path: row.Path, Content: row.Content})
	}
	return out, nil
}

// CreateSkillFile inserts one supporting skill file row.
func (r *SkillRepo) CreateSkillFile(ctx context.Context, fileID, skillID, filePath, content string) error {
	if err := r.queries(ctx).CreateSkillFile(ctx, CreateSkillFileParams{
		ID: fileID, SkillID: skillID, Path: filePath, Content: content,
	}); err != nil {
		return fmt.Errorf("insert skill file %q: %w", filePath, err)
	}
	return nil
}

// UpdateSkillFile updates the content of one supporting skill file row.
func (r *SkillRepo) UpdateSkillFile(ctx context.Context, fileID, content string) error {
	if err := r.queries(ctx).UpdateSkillFile(ctx, UpdateSkillFileParams{
		ID: fileID, Content: content,
	}); err != nil {
		return fmt.Errorf("update skill file %q: %w", fileID, err)
	}
	return nil
}

// DeleteSkillFile removes one supporting skill file row.
func (r *SkillRepo) DeleteSkillFile(ctx context.Context, fileID string) error {
	if err := r.queries(ctx).DeleteSkillFile(ctx, fileID); err != nil {
		return fmt.Errorf("delete skill file %q: %w", fileID, err)
	}
	return nil
}

// ListEnabledSkillsForAgent loads enabled skill definitions and files for one agent snapshot.
func (r *SkillRepo) ListEnabledSkillsForAgent(ctx context.Context, agentID string) ([]contract.Skill, error) {
	q := r.queries(ctx)
	if _, err := readAgentRow(ctx, q, agentID); err != nil {
		return nil, err
	}
	rows, err := q.ListEnabledSkills(ctx, agentID)
	if err != nil {
		return nil, fmt.Errorf("read enabled skills: %w", err)
	}
	files, err := q.ListEnabledSkillFiles(ctx, agentID)
	if err != nil {
		return nil, fmt.Errorf("read enabled skill files: %w", err)
	}
	skillFiles := make(map[string][]contract.SkillFile)
	for _, file := range files {
		skillFiles[file.SkillID] = append(skillFiles[file.SkillID], contract.SkillFile{Path: file.Path, Content: file.Content})
	}
	result := make([]contract.Skill, 0, len(rows))
	for i := range rows {
		s := skillFromRow(&rows[i])
		s.Files = skillFiles[rows[i].ID]
		result = append(result, s)
	}
	return result, nil
}

func (r *SkillRepo) queries(ctx context.Context) *Queries {
	return New(r.store.DB(ctx))
}

func readSkillRow(ctx context.Context, q *Queries, id string) (Skill, error) {
	row, err := q.GetSkill(ctx, id)
	if errors.Is(err, sql.ErrNoRows) {
		return row, fmt.Errorf("read skill %q: %w: %w", id, contract.ErrSkillNotFound, err)
	}
	if err != nil {
		return row, fmt.Errorf("read skill %q: %w", id, err)
	}
	return row, nil
}

func skillFromRow(row *Skill) contract.Skill {
	return contract.Skill{
		ID: row.ID, Name: row.Name, Description: row.Description, Content: row.Content,
		CreatedAt: instant(row.CreatedAt), UpdatedAt: instant(row.UpdatedAt),
	}
}
