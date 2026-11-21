package agentimpl

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/biz/agent"
	queries "github.com/chovy-ai/batonai/daemon/internal/platform/store/agent"
)

// CreateSkill saves the name and description of a new skill, with an empty body.
func (s *Service) CreateSkill(ctx context.Context, input agent.SkillInput) (agent.Skill, error) {
	if err := validateSkillName(input.Name); err != nil {
		return agent.Skill{}, err
	}
	id, err := s.newID()
	if err != nil {
		return agent.Skill{}, fmt.Errorf("assign skill ID: %w", err)
	}
	var value agent.Skill
	err = s.store.InTx(ctx, func(ctx context.Context) error {
		now := s.clock.Now().UnixMilli()
		row, err := s.queries(ctx).CreateSkill(ctx, queries.CreateSkillParams{
			ID: id, Name: input.Name, Description: input.Description, CreatedAt: now, UpdatedAt: now,
		})
		if errors.Is(err, sql.ErrNoRows) {
			return fmt.Errorf("insert skill: %w: %w", agent.ErrSkillNameUsed, err)
		}
		if err != nil {
			return fmt.Errorf("insert skill: %w", err)
		}
		value = skillFromRow(&row)
		return nil
	})
	if err != nil {
		return agent.Skill{}, fmt.Errorf("create skill: %w", err)
	}
	return value, nil
}

// UpdateSkill saves supplied edits and optionally replaces the file set in one transaction.
func (s *Service) UpdateSkill(ctx context.Context, id string, input agent.SkillUpdate) (agent.Skill, error) {
	if input.Name != nil {
		if err := validateSkillName(*input.Name); err != nil {
			return agent.Skill{}, err
		}
	}
	if input.Files != nil {
		if err := validateSkillFiles(*input.Files); err != nil {
			return agent.Skill{}, err
		}
	}
	var value agent.Skill
	err := s.store.InTx(ctx, func(ctx context.Context) error {
		q := s.queries(ctx)
		row, err := readSkillRow(ctx, q, id)
		if err != nil {
			return err
		}
		params := queries.UpdateSkillParams{
			ID: id, Name: row.Name, Description: row.Description, Content: row.Content, UpdatedAt: s.clock.Now().UnixMilli(),
		}
		apply(&params.Name, input.Name)
		apply(&params.Description, input.Description)
		apply(&params.Content, input.Content)
		updated, err := updateSkillRow(ctx, q, row.Name, params)
		if err != nil {
			return err
		}
		if input.Files != nil {
			if err := s.replaceSkillFiles(ctx, q, id, *input.Files, params.UpdatedAt); err != nil {
				return err
			}
		}
		value, err = skillWithFiles(ctx, q, &updated)
		return err
	})
	if err != nil {
		return agent.Skill{}, fmt.Errorf("update skill %q: %w", id, err)
	}
	return value, nil
}

func updateSkillRow(ctx context.Context, q *queries.Queries, oldName string, params queries.UpdateSkillParams) (queries.Skill, error) {
	if params.Name != oldName {
		used, err := q.SkillNameUsed(ctx, queries.SkillNameUsedParams{Name: params.Name, ID: params.ID})
		if err != nil {
			return queries.Skill{}, fmt.Errorf("check skill name: %w", err)
		}
		if used {
			return queries.Skill{}, agent.ErrSkillNameUsed
		}
	}
	row, err := q.UpdateSkill(ctx, params)
	if err != nil {
		return row, fmt.Errorf("save skill definition: %w", err)
	}
	return row, nil
}

// DeleteSkill removes the skill, its files, and every attachment by cascade.
func (s *Service) DeleteSkill(ctx context.Context, id string) error {
	err := s.store.InTx(ctx, func(ctx context.Context) error {
		affected, err := s.queries(ctx).DeleteSkill(ctx, id)
		if err != nil {
			return fmt.Errorf("delete skill row: %w", err)
		}
		if affected == 0 {
			return agent.ErrSkillNotFound
		}
		return nil
	})
	if err != nil {
		return fmt.Errorf("delete skill %q: %w", id, err)
	}
	return nil
}

// GetSkill reads one definition and its files.
func (s *Service) GetSkill(ctx context.Context, id string) (agent.Skill, error) {
	var value agent.Skill
	err := s.store.InReadTx(ctx, func(ctx context.Context) error {
		q := s.queries(ctx)
		row, err := readSkillRow(ctx, q, id)
		if err != nil {
			return err
		}
		value, err = skillWithFiles(ctx, q, &row)
		return err
	})
	if err != nil {
		return agent.Skill{}, fmt.Errorf("get skill: %w", err)
	}
	return value, nil
}

// ListSkills returns definitions with the agents using each skill.
func (s *Service) ListSkills(ctx context.Context) ([]agent.ListedSkill, error) {
	var values []agent.ListedSkill
	err := s.store.InReadTx(ctx, func(ctx context.Context) error {
		q := s.queries(ctx)
		rows, err := q.ListSkills(ctx)
		if err != nil {
			return fmt.Errorf("read skills: %w", err)
		}
		links, err := q.ListSkillAgents(ctx)
		if err != nil {
			return fmt.Errorf("read agents using skills: %w", err)
		}
		agents := make(map[string][]agent.SkillAgent)
		for _, link := range links {
			agents[link.SkillID] = append(agents[link.SkillID], agent.SkillAgent{ID: link.ID, Name: link.Name})
		}
		values = make([]agent.ListedSkill, 0, len(rows))
		for _, row := range rows {
			values = append(values, agent.ListedSkill{Skill: skillFromRow(&row), Agents: agents[row.ID]})
		}
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("list skills: %w", err)
	}
	return values, nil
}

func readSkillRow(ctx context.Context, q *queries.Queries, id string) (queries.Skill, error) {
	row, err := q.GetSkill(ctx, id)
	if errors.Is(err, sql.ErrNoRows) {
		return row, fmt.Errorf("read skill %q: %w: %w", id, agent.ErrSkillNotFound, err)
	}
	if err != nil {
		return row, fmt.Errorf("read skill %q: %w", id, err)
	}
	return row, nil
}

func skillFromRow(row *queries.Skill) agent.Skill {
	return agent.Skill{
		ID: row.ID, Name: row.Name, Description: row.Description, Content: row.Content,
		CreatedAt: instant(row.CreatedAt), UpdatedAt: instant(row.UpdatedAt),
	}
}

func skillWithFiles(ctx context.Context, q *queries.Queries, row *queries.Skill) (agent.Skill, error) {
	value := skillFromRow(row)
	files, err := q.ListSkillFiles(ctx, row.ID)
	if err != nil {
		return agent.Skill{}, fmt.Errorf("read files for skill %q: %w", row.ID, err)
	}
	for _, file := range files {
		value.Files = append(value.Files, agent.SkillFile{Path: file.Path, Content: file.Content})
	}
	return value, nil
}

func (s *Service) replaceSkillFiles(ctx context.Context, q *queries.Queries, id string, files []agent.SkillFile, now int64) error {
	rows, err := q.ListSkillFiles(ctx, id)
	if err != nil {
		return fmt.Errorf("read existing skill files: %w", err)
	}
	existing := make(map[string]queries.SkillFile, len(rows))
	for _, row := range rows {
		existing[row.Path] = row
	}
	for _, file := range files {
		row, found := existing[file.Path]
		delete(existing, file.Path)
		if !found {
			if err := s.createSkillFile(ctx, q, id, file, now); err != nil {
				return err
			}
		} else if row.Content != file.Content {
			if err := q.UpdateSkillFile(ctx, queries.UpdateSkillFileParams{ID: row.ID, Content: file.Content, UpdatedAt: now}); err != nil {
				return fmt.Errorf("update skill file %q: %w", file.Path, err)
			}
		}
	}
	for _, row := range existing {
		if err := q.DeleteSkillFile(ctx, row.ID); err != nil {
			return fmt.Errorf("delete skill file %q: %w", row.Path, err)
		}
	}
	return nil
}

func (s *Service) createSkillFile(ctx context.Context, q *queries.Queries, id string, file agent.SkillFile, now int64) error {
	fileID, err := s.newID()
	if err != nil {
		return fmt.Errorf("assign skill file ID: %w", err)
	}
	if err := q.CreateSkillFile(ctx, queries.CreateSkillFileParams{
		ID: fileID, SkillID: id, Path: file.Path, Content: file.Content, CreatedAt: now, UpdatedAt: now,
	}); err != nil {
		return fmt.Errorf("insert skill file %q: %w", file.Path, err)
	}
	return nil
}
